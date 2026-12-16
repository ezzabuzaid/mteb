// The BEIR sets of retrieval ADR 0018, from MTEB's copies on the HuggingFace
// Hub at the revisions that MTEB 2.26.28 pins for its tasks SciFact, NFCorpus
// and TRECCOVID. The first read of a set downloads it into the cache folder of
// huggingface_hub.
import type { BeirSet } from './startup.ts';

import { getHFHubCachePath } from '@huggingface/hub';

import { BeirLayout, type SplitData } from '@zukhruf/evals/ranking';
import { HfFileSystem } from '@zukhruf/fs/hugging-face';

const SETS: Readonly<
  Record<BeirSet, { readonly repository: string; readonly revision: string }>
> = {
  scifact: {
    repository: 'mteb/scifact',
    revision: 'd56462d0e63a25450459c4f213e49ffdb866f7f9',
  },
  nfcorpus: {
    repository: 'mteb/nfcorpus',
    revision: 'ec0fa4fe99da2ff19ca1214b7966684033a58814',
  },
  'trec-covid': {
    repository: 'mteb/trec-covid',
    revision: 'bb9466bac8153a0349341eb1b22e06409e78ef4e',
  },
};

export type Document = { readonly id: string; readonly text: string };
export type Query = {
  readonly id: string;
  readonly text: string;
  readonly qrels: Readonly<Record<string, number>>;
};

// The test split of the set: its corpus, its judged queries and its qrels.
function read(set: BeirSet): Promise<SplitData> {
  const { repository, revision } = SETS[set];
  return new BeirLayout({ split: 'test' }).read(
    new HfFileSystem({
      repo: { type: 'dataset', name: repository },
      revision,
      cacheDir: getHFHubCachePath(),
    }),
  );
}

// Each document of the corpus, its title and its text joined by a space, as
// the BEIR probes of ADR 0018 loaded them.
export async function* corpus(set: BeirSet): AsyncGenerator<Document> {
  for (const [id, { title, text }] of (await read(set)).corpus)
    yield { id, text: [title, text].filter(Boolean).join(' ') };
}

// The test queries, each with its judgments: the layout keeps only the
// queries that the qrels judge, as a query with no judgment is no test.
export async function queries(set: BeirSet): Promise<Query[]> {
  const split = await read(set);
  return [...split.queries].map(([id, text]) => ({
    id,
    text,
    qrels: Object.fromEntries(split.qrels.case(id).expected),
  }));
}
