// SqliteBM25Retriever with CommonTermsMatch({ cutoffFrequency: 20_000 }), the
// former default, over an FTS5 index with the porter tokenizer, in a database
// file of its own (#5669 step 5).
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

import { type TemporaryDirectory, TemporaryFiles } from '@zukhruf/fs';
import {
  CommonTermsMatch,
  SqliteBM25Retriever,
  SqliteKeywordIndex,
  SqlitePassageStore,
} from '@zukhruf/retrieval/sqlite';
import { UnchangedJournal, open } from '@zukhruf/sqlite-open';

import type { Document } from './beir.ts';
import { type KeywordEngine, RetrieverProvider } from './retriever-provider.ts';

class SqliteEngine implements KeywordEngine {
  readonly #opened: { database: DatabaseSync; folder: TemporaryDirectory }[] =
    [];

  async load(documents: AsyncIterable<Document>) {
    const folder = await new TemporaryFiles().directory('beir-keyword-sqlite-');
    // The journal is off, as in the probe of ADR 0018: the file is thrown away.
    // SqliteKeywordIndex loads @zukhruf/retrieval's native scoring into this
    // connection, so it must allow extensions.
    const database = open(join(folder.path, 'passages.sqlite'), {
      journal: new UnchangedJournal(),
      allowExtension: true,
    });
    this.#opened.push({ database, folder });
    database.exec(`
      PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;
      CREATE TABLE passages (rowid INTEGER PRIMARY KEY, id TEXT NOT NULL, source TEXT NOT NULL, seq INTEGER NOT NULL, start INTEGER NOT NULL, "end" INTEGER NOT NULL, text TEXT NOT NULL);
      CREATE VIRTUAL TABLE idx USING fts5(text, content = 'passages', tokenize = 'porter unicode61');`);
    const insert = database.prepare(
      'INSERT INTO passages (id, source, seq, start, "end", text) VALUES (?, ?, 0, 0, ?, ?)',
    );
    database.exec('BEGIN');
    for await (const { id, text } of documents)
      insert.run(id, id, text.length, text);
    database.exec('COMMIT');
    database.exec(`INSERT INTO idx(idx) VALUES ('rebuild')`);
    const store = new SqlitePassageStore({
      database,
      passages: 'passages',
      metadata: (columns) => columns,
    });
    return new SqliteBM25Retriever({
      matching: new CommonTermsMatch(
        new SqliteKeywordIndex({ store, table: 'idx' }),
        { cutoffFrequency: 20_000 },
      ),
    });
  }

  async [Symbol.asyncDispose]() {
    for (const { database, folder } of this.#opened.splice(0)) {
      database.close();
      await folder[Symbol.asyncDispose]();
    }
  }
}

export default class SqliteProvider extends RetrieverProvider {
  constructor() {
    super('retrieval:sqlite-bm25', new SqliteEngine());
  }
}
