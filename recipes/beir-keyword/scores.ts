// nDCG@10, R@100 and the latency of each provider of a promptfoo output file
// of promptfooconfig.ts: node scores.ts <out.json>
import { readFile } from 'node:fs/promises';

import { Totals } from '@zukhruf/evals';
import {
  PromptfooCall,
  type PromptfooResult,
  PromptfooSamples,
} from '@zukhruf/evals/promptfoo';
import { QrelsVarsCase } from '@zukhruf/evals/ranking';
import { InvertedCdf } from '@zukhruf/statistics';

const [file] = process.argv.slice(2);
if (file === undefined) throw new Error('node scores.ts <out.json>');
const output: {
  readonly results: {
    readonly results: readonly (PromptfooResult & {
      readonly provider: { readonly label: string };
    })[];
  };
} = JSON.parse(await readFile(file, 'utf8'));
const { results } = output.results;
const nearestRank = new InvertedCdf();
for (const label of new Set(results.map(({ provider }) => provider.label))) {
  const rows = results.filter(({ provider }) => provider.label === label);
  const totals = new Totals();
  for (const { scorecard, case: qrels } of new PromptfooSamples(rows, {
    test: (result) => String(result.vars['queryId']),
    cases: new QrelsVarsCase(),
    answer: (answer) => answer,
    call: new PromptfooCall(),
  }))
    totals.add(scorecard, qrels.weight);
  const latencies = rows
    .map(({ latencyMs }) => latencyMs)
    .sort((a, b) => a - b);
  console.log(
    [
      label,
      `queries ${rows.length}`,
      `errors ${rows.filter(({ error }) => error).length}`,
      `nDCG@10 ${totals.get('ndcg_at_10').value.toFixed(4)}`,
      `R@100 ${totals.get('recall_at_100').value.toFixed(4)}`,
      `median ${nearestRank.of(latencies, 0.5)} ms`,
      `p95 ${nearestRank.of(latencies, 0.95)} ms`,
    ].join('\t'),
  );
}
