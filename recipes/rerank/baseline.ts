import { noRerankingBaseline } from '@zukhruf/mteb';
import { RetrievalProvider } from '@zukhruf/mteb/promptfoo';

import { Kitchen } from './task.ts';

// The order of the first search, kept as it is: the score that a reranker
// must beat.
export default RetrievalProvider.of({
  task: new Kitchen(),
  model: () => noRerankingBaseline.loadModel(),
});
