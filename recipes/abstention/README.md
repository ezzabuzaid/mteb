# Measure whether the scores predict the quality

A model gives each document a score. When the scores of a query say how sure the model is, a system can abstain from the queries that it would answer badly. MTEB measures this with the normalized area under the abstention curve, nAUC (Gisserot-Boukhlef et al., 2024, [arXiv 2402.12997](https://arxiv.org/abs/2402.12997)): abstain on the least confident queries first, and compare the mean nDCG@10 that is left with abstaining at random (0) and with abstaining on the worst queries first (1).

`abstention.ts` reads a promptfoo output file of a retrieval eval and gives, for each provider, the nAUC of nDCG@10 for MTEB's three confidences of a query: `max` (the highest score of its list), `std` (the spread of the scores) and `diff1` (the margin between the two highest scores). It uses `confidenceScores` of `@zukhruf/evals/ranking` and `nauc` of `@zukhruf/evals`, which give MTEB's values to the bit.

## Run it

Run the [custom-task](../custom-task/) recipe first, for `out/faq.json`. Then, from this folder:

```sh
node abstention.ts ../custom-task/out/faq.json
```

```
provider                nauc_ndcg_at_10_max     nauc_ndcg_at_10_std     nauc_ndcg_at_10_diff1
bm25                    0.63697                 0.37816                 0.41475
trigram                 0.39143                 0.08171                 0.66944
hybrid                  0.73036                 0.43691                 0.68480
```

The `max` column equals `nauc_ndcg_at_10_max` of `MtebScores.from` in the custom-task recipe. For the trigram encoder, the margin between its two best documents predicts its quality better than its best score does.
