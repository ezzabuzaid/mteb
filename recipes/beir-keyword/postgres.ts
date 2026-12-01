// PgvectorKeywordRetriever with DropMostFrequent({ dropTokensThreshold: 10 }),
// the former default, on a Postgres server of its own
// (#5669 step 6): a generated to_tsvector('english', text) column and a GIN
// index made after the load, then ANALYZE. Each statement of a search runs on
// a pooled client after SET statement_timeout = 20000, as the step 6 probe
// ran it. The server is @zukhruf/testing's, on the Docker engine that
// DOCKER_HOST or DOCKER_CONTEXT selects.
import {
  DropMostFrequent,
  PgvectorKeywordRetriever,
  PostgresKeywordIndex,
  PostgresPassageStore,
  type PostgresSession,
} from '@zukhruf/retrieval/postgres';
import { Postgres, type PostgresDatabase } from '@zukhruf/testing/postgres';

import type { Document } from './beir.ts';
import { type KeywordEngine, RetrieverProvider } from './retriever-provider.ts';

class PostgresEngine implements KeywordEngine {
  readonly #started: PostgresDatabase[] = [];

  async load(documents: AsyncIterable<Document>) {
    const database = await new Postgres({
      environment: process.env,
      image: 'postgres:18-alpine',
      tmpFs: { '/var/lib/postgresql': 'rw,size=2g' },
      labels: { 'org.zukhruf.harness': 'beir-keyword' },
    }).start();
    this.#started.push(database);
    const pool = database.pool({ max: 2 });
    const loader = await pool.connect();
    try {
      await loader.query(
        `CREATE TABLE passages (id text PRIMARY KEY, source text NOT NULL, seq int NOT NULL DEFAULT 0, start int NOT NULL DEFAULT 0, "end" int NOT NULL DEFAULT 0, text text NOT NULL, keywords tsvector GENERATED ALWAYS AS (to_tsvector('english', text)) STORED)`,
      );
      let ids: string[] = [];
      let texts: string[] = [];
      const flush = async () => {
        if (ids.length === 0) return;
        await loader.query(
          `INSERT INTO passages (id, source, text) SELECT i, i, t FROM unnest($1::text[], $2::text[]) AS u(i, t)`,
          [ids, texts],
        );
        ids = [];
        texts = [];
      };
      for await (const { id, text } of documents) {
        ids.push(id);
        texts.push(text);
        if (ids.length === 2000) await flush();
      }
      await flush();
      await loader.query(
        `CREATE INDEX passages_keywords ON passages USING GIN (keywords)`,
      );
      await loader.query(`ANALYZE passages`);
    } finally {
      loader.release();
    }
    const session: PostgresSession = {
      query: async (sql, parameters) => {
        const client = await pool.connect();
        try {
          await client.query('SET statement_timeout = 20000');
          return (await client.query(sql, [...parameters])).rows;
        } finally {
          client.release();
        }
      },
    };
    const store = new PostgresPassageStore({
      session,
      passages: 'passages',
      metadata: (columns) => columns,
    });
    return new PgvectorKeywordRetriever({
      matching: new DropMostFrequent(
        new PostgresKeywordIndex({ store, column: 'keywords' }),
        { dropTokensThreshold: 10 },
      ),
    });
  }

  async [Symbol.asyncDispose]() {
    for (const database of this.#started.splice(0))
      await database[Symbol.asyncDispose]();
  }
}

export default class PostgresProvider extends RetrieverProvider {
  constructor() {
    super('retrieval:postgres-keyword', new PostgresEngine());
  }
}
