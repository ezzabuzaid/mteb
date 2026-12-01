# Compare two models beyond chance

Two means side by side do not say whether one model is better: on a few queries, a difference can come from chance. `PairedBootstrap` of `@zukhruf/evals` resamples the queries of the two runs together and gives a verdict for each score: better, worse or no difference, with the difference, its 95% interval and a p-value. `compare.ts` puts the verdicts on a page of `@zukhruf/evals/report`, with `Verdicts`, `Cutoffs` (the recall at each cut-off) and `TestScores` (the nDCG@10 of each query in the two runs), and prints the page as Markdown. With a fourth argument, it writes the page as HTML.

`compare.ts` reads any promptfoo output file of a retrieval eval whose tests carry `vars.queryId` and whose assertions give MTEB's score names, as the evals of `@zukhruf/mteb/promptfoo` do. It draws the resamples from a seeded generator, so two runs of the program give the same page.

## Run it

Run the [custom-task](../custom-task/) recipe first, for `out/faq.json`. Then, from this folder:

```sh
node compare.ts ../custom-task/out/faq.json bm25 hybrid ../custom-task/out/page.html
```

```md
# hybrid against bm25

## No difference beyond chance on ndcg_at_10 (-0.038 \[-0.103, +0.004]); of the other 2 scores, after Holm, 0 better and 0 worse

| score        | baseline | change | difference               | p     | Holm p | verdict       |
| ------------ | -------- | ------ | ------------------------ | ----- | ------ | ------------- |
| ndcg_at_10   | 0.928    | 0.890  | -0.038 \[-0.103, +0.004] | 0.176 | —      | no difference |
| recall_at_10 | 0.958    | 0.917  | -0.042 \[-0.125, 0.000]  | 0.696 | 1.000  | no difference |
| mrr_at_10    | 0.958    | 0.917  | -0.042 \[-0.125, 0.000]  | 0.699 | 1.000  | no difference |
```

The page goes on with the recall of each run at 1, 3, 5, 10 and 20, and with the nDCG@10 of each of the 12 queries, from the largest gain to the largest loss. The hybrid scores lower than BM25 on this set, but 12 queries cannot tell the two apart.
