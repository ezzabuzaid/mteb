import { join } from 'node:path';

import { AbsTaskRetrieval, TaskMetadata } from '@zukhruf/mteb';

// A retrieval task of your own: the help pages of a note-taking app in the
// folder faq/, laid out as a dataset of MTEB on the HuggingFace Hub.
export class Faq extends AbsTaskRetrieval {
  constructor() {
    super({
      metadata: new TaskMetadata({
        name: 'Faq',
        description:
          'The help pages of a note-taking app, and the questions of its users.',
        dataset: { path: join(import.meta.dirname, 'faq'), revision: '1' },
        type: 'Retrieval',
        category: 't2t',
        modalities: ['text'],
        evalSplits: ['test'],
        evalLangs: ['eng-Latn'],
        mainScore: 'ndcg_at_10',
      }),
    });
  }
}
