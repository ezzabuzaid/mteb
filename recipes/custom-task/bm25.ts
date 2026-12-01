import { bm25S } from '@zukhruf/mteb';
import { RetrievalProvider } from '@zukhruf/mteb/promptfoo';

import { Faq } from './task.ts';

// MTEB's BM25 baseline, mteb/baseline-bm25s: the score that a model must beat.
export default RetrievalProvider.of({
  task: new Faq(),
  model: () => bm25S.loadModel(),
});
