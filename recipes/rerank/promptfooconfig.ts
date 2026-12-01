import { retrievalScoreNames, scorers } from '@zukhruf/mteb/promptfoo';

export default {
  prompts: ['{{query}}'],
  providers: [
    { id: 'file://baseline.ts', label: 'first-search' },
    { id: 'file://reranker.ts', label: 'word-overlap' },
  ],
  defaultTest: { assert: scorers.assert(...retrievalScoreNames) },
  tests: 'file://tests.ts',
};
