import { AiSdkEncoder, ModelMeta } from '@zukhruf/mteb';
import { RetrievalProvider } from '@zukhruf/mteb/promptfoo';

import { Faq } from './task.ts';
import { trigramModel } from './trigram-model.ts';

export default RetrievalProvider.of({
  task: new Faq(),
  model: () =>
    new AiSdkEncoder({
      model: trigramModel,
      modelMeta: ModelMeta.createEmpty({
        name: 'recipes/trigram-hash-512',
        revision: '1',
        modalities: ['text'],
      }),
    }),
});
