import { AiSdkReranker } from '@zukhruf/mteb';
import { RetrievalProvider } from '@zukhruf/mteb/promptfoo';

import { overlapModel } from './overlap-model.ts';
import { Kitchen } from './task.ts';

export default RetrievalProvider.of({
  task: new Kitchen(),
  model: () => new AiSdkReranker({ model: overlapModel }),
});
