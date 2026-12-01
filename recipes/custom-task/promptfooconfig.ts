import { retrievalScoreNames, scorers } from '@zukhruf/mteb/promptfoo';

export default {
  prompts: ['{{query}}'],
  providers: [
    { id: 'file://bm25.ts', label: 'bm25' },
    { id: 'file://encoder.ts', label: 'trigram' },
    { id: 'file://hybrid.ts', label: 'hybrid' },
  ],
  defaultTest: { assert: scorers.assert(...retrievalScoreNames) },
  tests: 'file://tests.ts',
};
