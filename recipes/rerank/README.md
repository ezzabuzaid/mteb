# Rerank the top ranked documents

A reranking task: for each query, the dataset holds the documents that a first search ranked, in `top_ranked.jsonl`, and a model reorders only those documents, as MTEB evaluates a reranking task. The task type is `Reranking`, and the dataset card names the `top_ranked` config.

The recipe runs two models on kitchen tips:

- `baseline.ts`: `noRerankingBaseline`, which keeps the order of the first search. Its score is the score that a reranker must beat.
- `reranker.ts`: a reranking model of your own through `AiSdkReranker`. `overlap-model.ts` is an AI SDK reranking model that scores the share of the words of the query that a document holds. A llama.cpp server with `--rerank`, through `@ai-sdk/cohere`, or one of MTEB's cross-encoders such as `bgeRerankerV2M3.loadModel({ model })`, takes its place.

## Run it

From the root of the repository, build the package once (`npm install`, then `npx nx run mteb:build`). Then, from this folder:

```sh
npx promptfoo eval -c promptfooconfig.ts -o out/kitchen.json
node scores.ts out/kitchen.json
```

```
provider            main_score          ndcg_at_10          recall_at_10        mrr_at_10           nauc_ndcg_at_10_max
first-search        0.61854             0.61854             1.00000             0.65278             0.00000
word-overlap        0.94495             0.94495             1.00000             0.91667             0.36471
```

The recall is the same for both models: a reranker reorders the documents of the first search and finds no other document. The nAUC of the first search is 0, since `noRerankingBaseline` gives no confidence.
