// Is the change better than the baseline beyond chance? Reads a promptfoo
// output file of a retrieval eval with two or more providers, and compares two
// of them, test by test, with the paired comparison of @zukhruf/evals:
//
//   node compare.ts <out.json> <baseline label> <change label> [page.html]
//
// It prints the page as Markdown, and writes it as HTML when a path is given.
import { readFile, writeFile } from 'node:fs/promises';

import { uniformInt } from 'pure-rand/distribution/uniformInt';
import { xoroshiro128plus } from 'pure-rand/generator/xoroshiro128plus';

import {
  Bootstrap,
  type Call,
  ManyToOneVerdicts,
  PairedComparison,
  RunLog,
  RunPair,
} from '@zukhruf/evals';
import {
  PromptfooCall,
  type PromptfooResult,
  PromptfooSamples,
} from '@zukhruf/evals/promptfoo';
import { type QrelsCase, QrelsVarsCase } from '@zukhruf/evals/ranking';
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

// MTEB's name of a score at a cut-off, such as recall_at_10, as the
// ir_measures name that the report of @zukhruf/evals reads, recall@10: since
// zukhruf d8de32f4 (#8366) Cutoffs reads <measure>@<k>.
const irMeasuresName = (name: string) => name.replace(/_at_(\d+)$/, '@$1');

// The run of one provider: one sample for each test, the query of vars.queryId,
// scored by the assertions of the eval, each score under its ir_measures name.
// Its id is the eval's and the provider's, so the two runs of one eval have
// their own ids.
function runOf(
  label: string,
): RunLog<unknown, QrelsCase, { readonly call: Call }> {
  const rows = output.results.results.filter(
    ({ provider }) => provider.label === label,
  );
  if (rows.length === 0)
    throw new RangeError(`The eval has no provider labelled ${label}`);
  return new RunLog(
    {
      id: `${output.evalId}/${label}`,
      label,
      createdAt: new Date(output.results.timestamp),
    },
    [
      ...new PromptfooSamples(rows, {
        test: (result) => String(result.vars['queryId']),
        cases: new QrelsVarsCase(),
        answer: (answer) => answer,
        // A retriever calls no model.
        call: new PromptfooCall(),
      }),
    ].map((sample) => ({
      ...sample,
      scorecard: {
        ratios: new Map(
          sample.scorecard.ratios
            .entries()
            .map(([name, ratio]) => [irMeasuresName(name), ratio]),
        ),
      },
    })),
  );
}

// A new generator of one seed for each verdict and for the cut-offs, so a
// second run draws the same resamples.
const randomIndex = () => {
  const generator = xoroshiro128plus(2026);
  return (n: number) => uniformInt(generator, 0, n - 1);
};
const nResamples = 2000;
const interval = new PercentileInterval({
  low: 0.025,
  high: 0.975,
  method: new Linear(),
});

const pair = new RunPair(runOf(baselineLabel), runOf(changeLabel));
const [verdicts] = new ManyToOneVerdicts({
  primary: { name: 'ndcg@10', higherIsBetter: true },
  secondaries: [
    { name: 'recall@10', higherIsBetter: true },
    { name: 'mrr@10', higherIsBetter: true },
  ],
  comparison: new PairedComparison({
    nResamples,
    stream: randomIndex,
    interval,
  }),
}).verdicts({
  baseline: {
    id: pair.baseline.info.id,
    experiment: pair.baseline.experiment(),
  },
  changes: [{ id: pair.change.info.id, experiment: pair.change.experiment() }],
});
const page = new Page(`${changeLabel} against ${baselineLabel}`, [
  new Verdicts(pair, { verdicts }),
  new Cutoffs(pair, {
    score: 'recall',
    cutoffs: [1, 3, 5, 10, 20],
    bootstrap: new Bootstrap({
      nResamples,
      randomIndex: randomIndex(),
      interval,
    }),
  }),
  new TestScores(pair, { score: 'ndcg@10' }),
]);

console.log(new MarkdownRenderer().render(page));
if (html !== undefined) await writeFile(html, new HtmlRenderer().render(page));
