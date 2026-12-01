import { evalSet } from './startup.ts';

import { queries } from './beir.ts';

// One promptfoo test for each judged query of $BEIR_SET: its text, its id
// and its judgments as the vars.expected that QrelsVarsCase reads.
export default async () =>
  (await queries(evalSet())).map(({ id, text, qrels }) => ({
    vars: { query: text, queryId: id, expected: qrels },
  }));
