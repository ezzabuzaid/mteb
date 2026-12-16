# Compare two models beyond chance

Two means side by side do not say whether one model is better: on a few queries, a difference can come from chance. `PairedComparison` of `@zukhruf/evals` compares the two runs query by query: its paired bootstrap gives the difference of each score with its 95% interval, and its paired permutation test gives a p-value. `ManyToOneVerdicts` makes a verdict of each score from them: better, worse or no difference. nDCG@10 is the primary score, and the other scores can pass only when it is better. `compare.ts` puts the verdicts on a page of `@zukhruf/evals/report`, with `Verdicts`, `Cutoffs` (the recall at each cut-off) and `TestScores` (the nDCG@10 of each query in the two runs), and prints the page as Markdown. With a fourth argument, it writes the page as HTML.

`compare.ts` reads any promptfoo output file of a retrieval eval whose tests carry `vars.queryId` and whose assertions give MTEB's score names, as the evals of `@zukhruf/mteb/promptfoo` do. It names each score as `@zukhruf/evals` does, `ndcg@10` for MTEB's `ndcg_at_10`. Each verdict and the cut-offs draw their resamples from a new generator of one seed, so two runs of the program give the same page.

## Run it

Run the [custom-task](../custom-task/) recipe first, for `out/faq.json`. Then, from this folder:

```sh
node compare.ts ../custom-task/out/faq.json bm25 hybrid ../custom-task/out/page.html
```

```md
# hybrid against bm25

## No difference beyond chance on ndcg@10 (-0.038, simultaneous \[-0.103, +0.004] at 95%); the other 2 scores are not beyond chance: the primary score did not pass

| score     | baseline | change | difference, marginal interval | p     | adjusted p | simultaneous interval    | verdict       |
| --------- | -------- | ------ | ----------------------------- | ----- | ---------- | ------------------------ | ------------- |
| ndcg@10   | 0.928    | 0.890  | -0.038 \[-0.103, +0.004]      | 0.367 | 0.367      | \[-0.103, +0.004] at 95% | no difference |
| recall@10 | 0.958    | 0.917  | -0.042 \[-0.125, 0.000]       | 0.958 | 1.000      | (−∞, ∞)                  | no difference |
| mrr@10    | 0.958    | 0.917  | -0.042 \[-0.125, 0.000]       | 1.000 | 1.000      | (−∞, ∞)                  | no difference |
```

The page goes on with the recall of each run at 1, 3, 5, 10 and 20, and with the nDCG@10 of each of the 12 queries, from the largest gain to the largest loss. The hybrid scores lower than BM25 on this set, but 12 queries cannot tell the two apart.
