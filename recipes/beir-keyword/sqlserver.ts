// SqlServerKeywordRetriever with FreeText, the former default, and no
// filter, so top_n_by_rank is the topK (#5669 step 7), on a SQL Server of its
// own with Full-Text Search: [text] LANGUAGE 1033, STOPLIST = OFF,
// CHANGE_TRACKING AUTO, waited on until populated. SQLSERVER_IMAGE
// names the server image (ADR 0018's rows ran
// mcr.microsoft.com/mssql/server:2022-latest); the server is
// @zukhruf/testing's, on the Docker engine that DOCKER_HOST or DOCKER_CONTEXT
// selects. Microsoft supports the server on amd64 only: point DOCKER_HOST at
// an amd64 engine, such as ssh://<host>, for numbers that hold.
import { SQLSERVER_IMAGE } from './startup.ts';

import {
  FreeText,
  SqlServerKeywordIndex,
  SqlServerKeywordRetriever,
  SqlServerPassageStore,
  type SqlServerSession,
} from '@zukhruf/retrieval/sqlserver';
import { waitFor } from '@zukhruf/testing/async';
import { SqlServer, type SqlServerDatabase } from '@zukhruf/testing/sqlserver';

import type { Document } from './beir.ts';
import { type KeywordEngine, RetrieverProvider } from './retriever-provider.ts';

class SqlServerEngine implements KeywordEngine {
  readonly #started: SqlServerDatabase[] = [];

  async load(documents: AsyncIterable<Document>) {
    const image = SQLSERVER_IMAGE;
    if (image === undefined)
      throw new Error(
        'SQLSERVER_IMAGE names the SQL Server image, such as mcr.microsoft.com/mssql/server:2022-latest',
      );
    const database = await new SqlServer({
      environment: process.env,
      image,
      fullTextSearch: true,
      labels: { 'org.zukhruf.harness': 'beir-keyword' },
    }).start();
    this.#started.push(database);
    const loader = await database.pool({ requestTimeout: 1_800_000 });
    const pool = await database.pool({ requestTimeout: 120_000 });
    const run = async (
      on: typeof pool,
      sql: string,
      parameters: Readonly<Record<string, unknown>> = {},
    ) => {
      const request = on.request();
      for (const [name, value] of Object.entries(parameters))
        request.input(name, value);
      return (await request.query(sql)).recordset ?? [];
    };
    await run(loader, `ALTER DATABASE CURRENT SET RECOVERY SIMPLE`);
    await run(loader, `CREATE FULLTEXT CATALOG passages_catalog AS DEFAULT`);
    await run(
      loader,
      `CREATE TABLE dbo.passages (id NVARCHAR(450) COLLATE Latin1_General_100_BIN2 NOT NULL CONSTRAINT pk_passages PRIMARY KEY, source NVARCHAR(450) NOT NULL, seq INT NOT NULL DEFAULT 0, start INT NOT NULL DEFAULT 0, [end] INT NOT NULL DEFAULT 0, [text] NVARCHAR(MAX) NOT NULL)`,
    );
    let batch: Document[] = [];
    const flush = async () => {
      if (batch.length === 0) return;
      await run(
        loader,
        `INSERT INTO dbo.passages (id, source, [text]) SELECT id, id, [text] FROM OPENJSON(@rows) WITH (id NVARCHAR(450) '$.id', [text] NVARCHAR(MAX) '$.text')`,
        { rows: JSON.stringify(batch) },
      );
      batch = [];
    };
    for await (const document of documents) {
      batch.push(document);
      if (batch.length === 500) await flush();
    }
    await flush();
    const [{ n: total }] = await run(
      loader,
      `SELECT COUNT(*) AS n FROM dbo.passages`,
    );
    await run(
      loader,
      `CREATE FULLTEXT INDEX ON dbo.passages ([text] LANGUAGE 1033) KEY INDEX pk_passages WITH STOPLIST = OFF, CHANGE_TRACKING AUTO`,
    );
    await waitFor(
      async () => {
        const [state] = await run(
          loader,
          `SELECT OBJECTPROPERTYEX(OBJECT_ID('dbo.passages'), 'TableFulltextPopulateStatus') AS status, OBJECTPROPERTYEX(OBJECT_ID('dbo.passages'), 'TableFulltextPendingChanges') AS pending, OBJECTPROPERTYEX(OBJECT_ID('dbo.passages'), 'TableFulltextItemCount') AS items`,
        );
        if (
          Number(state.status) !== 0 ||
          Number(state.pending) !== 0 ||
          Number(state.items) !== Number(total)
        )
          throw new Error(`populating: ${JSON.stringify(state)} of ${total}`);
      },
      { signal: AbortSignal.timeout(3_600_000), interval: 2_000 },
    );
    const session: SqlServerSession = {
      query: async (sql, parameters) => run(pool, sql, parameters),
    };
    const store = new SqlServerPassageStore({
      session,
      passages: 'passages',
      metadata: (columns) => columns,
    });
    return new SqlServerKeywordRetriever({
      matching: new FreeText(
        new SqlServerKeywordIndex({ store, table: 'passages' }),
      ),
    });
  }

  async [Symbol.asyncDispose]() {
    for (const database of this.#started.splice(0))
      await database[Symbol.asyncDispose]();
  }
}

export default class SqlServerProvider extends RetrieverProvider {
  constructor() {
    super('retrieval:sqlserver-keyword', new SqlServerEngine());
  }
}
