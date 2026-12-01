import { AiSdkEncoder, HybridSearch, ModelMeta, bm25S } from '@zukhruf/mteb';
import { RetrievalProvider } from '@zukhruf/mteb/promptfoo';

import { Faq } from './task.ts';
import { trigramModel } from './trigram-model.ts';

// BM25 and the trigram encoder, fused by Reciprocal Rank Fusion.
export default RetrievalProvider.of({
  task: new Faq(),
  model: () =>
    new HybridSearch({
      models: [
        bm25S.loadModel(),
        new AiSdkEncoder({
          model: trigramModel,
          modelMeta: ModelMeta.createEmpty({
            name: 'recipes/trigram-hash-512',
            revision: '1',
            modalities: ['text'],
          }),
        }),
      ],
      fusionStrategy: 'rrf',
    }),
});
