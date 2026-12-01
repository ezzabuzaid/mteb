# Evaluate a retrieval task of your own

A task on your own corpus, queries and qrels, scored by the rules of MTEB 2.26.28. It runs three models on the help pages of a note-taking app:

- `bm25.ts`: MTEB's BM25 baseline, `mteb/baseline-bm25s`. Its score is the score that a model must beat.
- `encoder.ts`: an embedding model of your own through `AiSdkEncoder`. `trigram-model.ts` is an AI SDK embedding model that hashes the character trigrams of each word, so the recipe needs no server and no weights. A model of a provider, such as `openai.embedding('text-embedding-3-small')`, takes its place.
- `hybrid.ts`: the two models in a `HybridSearch`, fused by Reciprocal Rank Fusion.

The folder `faq/` holds the dataset, in the layout of an MTEB dataset on the HuggingFace Hub: `corpus.jsonl`, `queries.jsonl`, `qrels/test.jsonl` and a dataset card, `README.md`, whose front matter names the file of each config. `task.ts` names the folder as the dataset path of the task.

## Run it

From the root of the repository, build the package once:

```sh
npm install
npx nx run mteb:build
```

Then, from this folder:

```sh
npx promptfoo eval -c promptfooconfig.ts -o out/faq.json
node scores.ts out/faq.json
```

```
provider            main_score          ndcg_at_10          recall_at_10        mrr_at_10           nauc_ndcg_at_10_max
bm25                0.92768             0.92768             0.95833             0.95833             0.63697
trigram             0.78929             0.78929             0.91667             0.78333             0.39143
hybrid              0.88956             0.88956             0.91667             0.91667             0.73036
```

`scores.ts` gives MTEB's score dict of each provider with `MtebScores.from`, and prints five of its 149 keys. Two other recipes read `out/faq.json`: [compare-runs](../compare-runs/) tests whether the hybrid beats BM25 beyond chance, and [abstention](../abstention/) computes the nAUC of each confidence.
