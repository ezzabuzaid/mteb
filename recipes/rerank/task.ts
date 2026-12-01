import { join } from 'node:path';

import { AbsTaskRetrieval, TaskMetadata } from '@zukhruf/mteb';

// A reranking task: the folder kitchen/ has a top_ranked config, the
// documents that a first search ranked for each query. A model reranks only
// those documents.
export class Kitchen extends AbsTaskRetrieval {
  constructor() {
    super({
      metadata: new TaskMetadata({
        name: 'Kitchen',
        description:
          'Kitchen tips, and the tips that a first search ranked for each question.',
        dataset: { path: join(import.meta.dirname, 'kitchen'), revision: '1' },
        type: 'Reranking',
        category: 't2t',
        modalities: ['text'],
        evalSplits: ['test'],
        evalLangs: ['eng-Latn'],
        mainScore: 'ndcg_at_10',
      }),
    });
  }
}
