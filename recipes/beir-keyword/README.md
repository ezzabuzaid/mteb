# BEIR keyword runs of @zukhruf/retrieval

This recipe runs the BEIR measurements behind `@zukhruf/retrieval` [ADR 0018](https://github.com/JanuaryLabs/zukhruf/blob/main/packages/retrieval/docs/adr/0018-each-keyword-retriever-matches-in-the-strongest-form-of-its-engine.md). It runs the keyword retriever of each engine on SciFact, NFCorpus and TREC-COVID, and scores each run with `@zukhruf/evals/ranking`:

- SQLite: `SqliteBM25Retriever`
- Postgres: `PgvectorKeywordRetriever`
- SQL Server: `SqlServerKeywordRetriever`

Each retriever runs at topK 100 with one match: `CommonTermsMatch` with `cutoffFrequency` 20,000 on SQLite, `DropMostFrequent` with `dropTokensThreshold` 10 on Postgres, and `FreeText` on SQL Server. The run is one promptfoo eval for each engine and set, and it asks one query at a time.

## Data

`beir.ts` reads MTEB's copy of each set from the HuggingFace Hub. It reads each set at the revision that MTEB 2.26.28 pins for that task:

| Set        | Repository        | Revision                                   |
| ---------- | ----------------- | ------------------------------------------ |
| scifact    | `mteb/scifact`    | `d56462d0e63a25450459c4f213e49ffdb866f7f9` |
| nfcorpus   | `mteb/nfcorpus`   | `ec0fa4fe99da2ff19ca1214b7966684033a58814` |
| trec-covid | `mteb/trec-covid` | `bb9466bac8153a0349341eb1b22e06409e78ef4e` |

It reads the test split with `BeirLayout` of `@zukhruf/evals/ranking` through `HfFileSystem` of `@zukhruf/fs/hugging-face`. A document is its title and its text joined by a space. A test is a query with at least one judgment.

The first read of a set downloads it into the cache folder of huggingface_hub, which `HF_HUB_CACHE` or `HF_HOME` moves as they move Python's. A later read finds it there and sends no request. Install the repository once, from its root, with `npm install`.

## Run

`BEIR_SET` selects the set and `--filter-providers` selects the engine:

```sh
BEIR_SET=scifact npx promptfoo eval -c promptfooconfig.ts --filter-providers sqlite -o out/sqlite-scifact.json
node scores.ts out/sqlite-scifact.json
```

```
sqlite	queries 300	errors 0	nDCG@10 0.6863	R@100 0.9177	median 8 ms	p95 14 ms
```

`scores.ts` prints three things for each provider:

- nDCG@10 and R@100: the mean over the tests of the assertions in `scorers.ts`.
- median and p95: the latency of each call as promptfoo records it, read at the nearest rank.

The first call of a provider loads the corpus into its engine and runs the first 5 queries once. Its row holds that time.

The score of each passage is its rank, counted from the end. So the run keeps the retriever's own order. `./ranking` sorts equal scores by id, as trec_eval 10.0 does. With raw scores, SQL Server's integer `RANK` would tie often, and those ties would be scored in an order that the retriever never gave.

## Engines

- **SQLite** opens a database file with `open` of `@zukhruf/sqlite-open`, with its journal off as in the probes of ADR 0018, in a temporary folder of `@zukhruf/fs`. The folder is removed at the end of the eval.
- **Postgres** starts its own `postgres:18-alpine` server through `@zukhruf/testing`, with its data folder on a 2 GiB tmpfs.
- **SQL Server** starts its own server with Full-Text Search through `@zukhruf/testing`. `SQLSERVER_IMAGE` names the image. ADR 0018's rows ran `mcr.microsoft.com/mssql/server:2022-latest`.

Postgres and SQL Server run on the Docker engine that `DOCKER_HOST` or `DOCKER_CONTEXT` selects. promptfoo calls the provider's `cleanup` at the end of the eval, which removes the container. The container carries the label `org.zukhruf.harness=beir-keyword`.

Microsoft supports SQL Server on amd64 only. On an arm64 Mac, the engine emulates amd64, so SQL Server's latency there is not a real number. Point the run at an amd64 engine instead:

```sh
DOCKER_HOST=ssh://devbox SQLSERVER_IMAGE=mcr.microsoft.com/mssql/server:2025-latest BEIR_SET=scifact \
  npx promptfoo eval -c promptfooconfig.ts --filter-providers sqlserver -o out/sqlserver-scifact.json
```

## Postgres on TREC-COVID varies from run to run

Postgres's `DropMostFrequent` drops terms by their frequency in `pg_stats`. On TREC-COVID, three runs gave nDCG@10 0.4234, 0.4272 and 0.4297. SciFact and NFCorpus gave the same numbers on every run.

The likely cause is how `ANALYZE` collects its statistics: it reads a random sample of 30,000 rows. TREC-COVID has 171,332 passages, so each run sees a different sample. SciFact and NFCorpus are smaller than the sample, so `ANALYZE` reads every row. This cause is inferred from Postgres's sampling and has not been tested.
