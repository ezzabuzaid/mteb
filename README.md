# mteb

MTEB's retrieval and reranking evaluation in TypeScript. [MTEB](https://github.com/embeddings-benchmark/mteb) (Massive Text Embedding Benchmark) measures whether an embedding model finds the right documents. This repository ports its retrieval and reranking tasks, models and scores to TypeScript, and runs them on [promptfoo](https://www.promptfoo.dev/). Its scores are those of Python MTEB 2.26.28: golden tests compare them with what MTEB gives.

The package [`@zukhruf/mteb`](./packages/mteb/) is built on [`@zukhruf/evals`](https://github.com/JanuaryLabs/zukhruf/tree/main/packages/evals), which scores each ranked list as trec_eval does and compares runs, and on the other packages of [zukhruf](https://github.com/JanuaryLabs/zukhruf). Its [README](./packages/mteb/README.md) is the guide to the package, and [docs/ported-from-mteb.md](./packages/mteb/docs/ported-from-mteb.md) lists each ported module and each difference from MTEB.

## Install

The package is on GitHub only, not on npm. Clone the repository, install it and build the package:

```sh
git clone https://github.com/ezzabuzaid/mteb
cd mteb
npm install
npx nx run mteb:build
```

An eval of your own goes into a folder of `recipes/`, as a package of the workspace that names `@zukhruf/mteb` in its dependencies.

## Recipes

Each recipe is a folder with its own README, the command that runs it, and the output of a run.

| Recipe                                      | What it shows                                                                                                                                        | Needs                                             |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| [custom-task](./recipes/custom-task/)       | A retrieval task on your own corpus and qrels: MTEB's BM25 baseline, an embedding model of your own through `AiSdkEncoder`, and their hybrid search. | Nothing                                           |
| [rerank](./recipes/rerank/)                 | A reranking task with a `top_ranked` config: the order of a first search against a reranking model of your own through `AiSdkReranker`.              | Nothing                                           |
| [compare-runs](./recipes/compare-runs/)     | Whether one model beats another beyond chance: the paired bootstrap of `@zukhruf/evals` and a page of `@zukhruf/evals/report`.                       | The output of custom-task                         |
| [abstention](./recipes/abstention/)         | Whether the scores of a model predict its quality: MTEB's nAUC with `nauc` and `confidenceScores` of `@zukhruf/evals`.                               | The output of custom-task                         |
| [compare-models](./recipes/compare-models/) | EmbeddingGemma 2 against Qwen3-Embedding-0.6B on MTEB's tasks ArguAna and SCIDOCS, with the prompts of MTEB.                                         | Two llama.cpp servers and the models' weights     |
| [beir-keyword](./recipes/beir-keyword/)     | The keyword retrievers of `@zukhruf/retrieval` on SQLite, Postgres and SQL Server, on SciFact, NFCorpus and TREC-COVID, scored by `@zukhruf/evals`.  | The BEIR sets; Docker for Postgres and SQL Server |

## Work in the repository

The repository is an Nx workspace on npm workspaces: the package is in `packages/mteb`, and the recipes are in `recipes/`. Run each command through an Nx target, from the root:

```sh
npx nx run mteb:typecheck   # lint, format check, then tsc
npx nx run mteb:test        # the tests of the package, on its build
npx nx run @mteb/custom-task:typecheck
```

[AGENTS.md](./AGENTS.md) has the rules of the workspace.

## License

Apache License 2.0. The package is a port of MTEB, which is under the same license; [packages/mteb/NOTICE](./packages/mteb/NOTICE) names MTEB and each dependency whose behaviour the package ports.
