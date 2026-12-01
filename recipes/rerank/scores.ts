// MTEB's score dict of each provider of a promptfoo output file of
// promptfooconfig.ts: node scores.ts <out.json>
import { readFile } from 'node:fs/promises';

import type { PromptfooResult } from '@zukhruf/evals/promptfoo';
import { MtebScores } from '@zukhruf/mteb/promptfoo';

import { Kitchen } from './task.ts';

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
const task = new Kitchen();
const keys = [
  'main_score',
  'ndcg_at_10',
  'recall_at_10',
  'mrr_at_10',
  'nauc_ndcg_at_10_max',
];
console.log(['provider', ...keys].map((key) => key.padEnd(20)).join(''));
for (const label of new Set(results.map(({ provider }) => provider.label))) {
  const scores = MtebScores.from(
    results.filter(({ provider }) => provider.label === label),
    task,
  );
  console.log(
    [label, ...keys.map((key) => (scores[key] ?? Number.NaN).toFixed(5))]
      .map((cell) => cell.padEnd(20))
      .join(''),
  );
}
