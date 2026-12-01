// How well do the scores of a model's ranked list predict the quality of that
// list? Reads a promptfoo output file of a retrieval eval, and gives for each
// provider MTEB's nAUC of nDCG@10 for each confidence of a query: the highest
// score of its list (max), their spread (std), and the margin between the two
// highest (diff1):
//
//   node abstention.ts <out.json>
//
// nAUC is 0 when abstaining on the least confident queries first helps no more
// than abstaining at random, and 1 when it drops the worst queries first.
import { readFile } from 'node:fs/promises';

import { nauc } from '@zukhruf/evals';
import type { PromptfooResult } from '@zukhruf/evals/promptfoo';
import { confidenceScores } from '@zukhruf/evals/ranking';

const [file] = process.argv.slice(2);
if (file === undefined) throw new Error('node abstention.ts <out.json>');

type Row = PromptfooResult & {
  readonly provider: { readonly label: string };
  readonly response?: { readonly output?: string };
};
const output: { readonly results: { readonly results: readonly Row[] } } =
  JSON.parse(await readFile(file, 'utf8'));
const { results } = output.results;

// The scores of an answer, in the order of the list: [{ id, score }] as JSON.
function scoresOf(row: Row): number[] {
  const answer: readonly { readonly score: number }[] = JSON.parse(
    row.response?.output ?? '[]',
  );
  return answer.map(({ score }) => score);
}

const confidences = ['max', 'std', 'diff1'] as const;
console.log(
  ['provider', ...confidences.map((name) => `nauc_ndcg_at_10_${name}`)]
    .map((cell) => cell.padEnd(24))
    .join(''),
);
for (const label of new Set(results.map(({ provider }) => provider.label))) {
  const rows = results.filter(({ provider }) => provider.label === label);
  const quality = rows.map(({ namedScores }) => namedScores['ndcg_at_10'] ?? 0);
  const confidence = rows.map((row) => confidenceScores(scoresOf(row)));
  console.log(
    [
      label,
      ...confidences.map((name) =>
        nauc(
          confidence.map((scores) => scores[name]),
          quality,
        ).toFixed(5),
      ),
    ]
      .map((cell) => cell.padEnd(24))
      .join(''),
  );
}
