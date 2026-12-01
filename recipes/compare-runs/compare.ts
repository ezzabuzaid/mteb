// Is the change better than the baseline beyond chance? Reads a promptfoo
// output file of a retrieval eval with two or more providers, and compares two
// of them, test by test, with the paired bootstrap of @zukhruf/evals:
//
//   node compare.ts <out.json> <baseline label> <change label> [page.html]
//
// It prints the page as Markdown, and writes it as HTML when a path is given.
import { readFile, writeFile } from 'node:fs/promises';

import { uniformInt } from 'pure-rand/distribution/uniformInt';
import { xoroshiro128plus } from 'pure-rand/generator/xoroshiro128plus';

import { Bootstrap, PairedBootstrap, RunLog, RunPair } from '@zukhruf/evals';
import {
  type PromptfooResult,
  PromptfooSamples,
} from '@zukhruf/evals/promptfoo';
import { QrelsVarsCase } from '@zukhruf/evals/ranking';
import {
  Cutoffs,
  HtmlRenderer,
  MarkdownRenderer,
  Page,
  TestScores,
  Verdicts,
} from '@zukhruf/evals/report';
import { Linear, PercentileInterval } from '@zukhruf/statistics';

const [file, baselineLabel, changeLabel, html] = process.argv.slice(2);
if (
  file === undefined ||
  baselineLabel === undefined ||
  changeLabel === undefined
)
  throw new Error(
    'node compare.ts <out.json> <baseline label> <change label> [page.html]',
  );

type Row = PromptfooResult & { readonly provider: { readonly label: string } };
const output: {
  readonly evalId: string;
  readonly results: { readonly timestamp: string; readonly results: Row[] };
} = JSON.parse(await readFile(file, 'utf8'));

// The run of one provider: one sample for each test, the query of vars.queryId,
// scored by the assertions of the eval under MTEB's names.
function runOf(label: string): RunLog<unknown, unknown> {
  const rows = output.results.results.filter(
    ({ provider }) => provider.label === label,
  );
  if (rows.length === 0)
    throw new RangeError(`The eval has no provider labelled ${label}`);
  return new RunLog(
    {
      id: output.evalId,
      label,
      requestModel: undefined,
      createdAt: new Date(output.results.timestamp),
    },
    new PromptfooSamples(rows, {
      test: (result) => String(result.vars['queryId']),
      cases: new QrelsVarsCase(),
      answer: (answer) => answer,
      responseModel: () => undefined,
    }),
  );
}

// A seeded generator, so a second run draws the same resamples.
const generator = xoroshiro128plus(2026);
const resampling = {
  nResamples: 2000,
  randomIndex: (n: number) => uniformInt(generator, 0, n - 1),
  interval: new PercentileInterval({
    low: 0.025,
    high: 0.975,
    method: new Linear(),
  }),
};

const pair = new RunPair(runOf(baselineLabel), runOf(changeLabel));
const page = new Page(`${changeLabel} against ${baselineLabel}`, [
  new Verdicts(pair, {
    scores: [
      { name: 'ndcg_at_10', higherIsBetter: true },
      { name: 'recall_at_10', higherIsBetter: true },
      { name: 'mrr_at_10', higherIsBetter: true },
    ],
    primary: 'ndcg_at_10',
    bootstrap: new PairedBootstrap(resampling),
  }),
  new Cutoffs(pair, {
    score: 'recall',
    cutoffs: [1, 3, 5, 10, 20],
    bootstrap: new Bootstrap(resampling),
  }),
  new TestScores(pair, { score: 'ndcg_at_10' }),
]);

console.log(new MarkdownRenderer().render(page));
if (html !== undefined) await writeFile(html, new HtmlRenderer().render(page));
