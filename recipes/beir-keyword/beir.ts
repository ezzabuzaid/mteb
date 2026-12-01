// The BEIR sets of retrieval ADR 0018, from MTEB's copies on the HuggingFace
// Hub at the revisions that MTEB 2.26.28 pins for its tasks SciFact, NFCorpus
// and TRECCOVID. `node beir.ts <set>...` downloads them into $BEIR_DATA.
import { BEIR_DATA, type BeirSet, beirSetName } from './startup.ts';

import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import { z } from 'zod';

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

const FILES = ['corpus.jsonl', 'queries.jsonl', 'qrels/test.tsv'] as const;

const corpusRow = z.object({
  _id: z.coerce.string(),
  title: z.string().optional(),
  text: z.string(),
});
const queryRow = z.object({ _id: z.coerce.string(), text: z.string() });

export type Document = { readonly id: string; readonly text: string };
export type Query = {
  readonly id: string;
  readonly text: string;
  readonly qrels: Readonly<Record<string, number>>;
};

function fileOf(set: BeirSet, file: string): string {
  const { repository, revision } = SETS[set];
  return join(BEIR_DATA, repository, revision, file);
}

// Whether an earlier run downloaded the file: a missing file is the one
// failure that means no.
async function downloaded(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if (Error.isError(error) && 'code' in error && error.code === 'ENOENT')
      return false;
    throw error;
  }
}

async function download(set: BeirSet): Promise<void> {
  const { repository, revision } = SETS[set];
  for (const file of FILES) {
    const target = fileOf(set, file);
    if (await downloaded(target)) continue;
    const response = await fetch(
      `https://huggingface.co/datasets/${repository}/resolve/${revision}/${file}`,
    );
    if (!response.ok || response.body === null)
      throw new Error(
        `${repository}@${revision}/${file}: HTTP ${response.status}`,
      );
    await mkdir(dirname(target), { recursive: true });
    await pipeline(
      Readable.fromWeb(response.body),
      createWriteStream(`${target}.part`),
    );
    await rename(`${target}.part`, target);
  }
}

// Each document of the corpus, its title and its text joined by a space, as
// the BEIR probes of ADR 0018 loaded them.
export async function* corpus(set: BeirSet): AsyncGenerator<Document> {
  const lines = createInterface({
    input: createReadStream(fileOf(set, 'corpus.jsonl')),
    crlfDelay: Infinity,
  });
  for await (const line of lines) {
    if (line === '') continue;
    const row = corpusRow.parse(JSON.parse(line));
    yield {
      id: row._id,
      text: [row.title, row.text].filter(Boolean).join(' '),
    };
  }
}

// The test queries, each with its judgments: a query with no judgment is no
// test.
export async function queries(set: BeirSet): Promise<Query[]> {
  const qrels = new Map<string, Record<string, number>>();
  const [, ...rows] = (
    await readFile(fileOf(set, 'qrels/test.tsv'), 'utf8')
  ).split('\n');
  for (const row of rows) {
    const [query, document, score] = row.split('\t');
    if (!query || !document) continue;
    const judged = qrels.get(query) ?? {};
    judged[document] = Number(score);
    qrels.set(query, judged);
  }
  return (await readFile(fileOf(set, 'queries.jsonl'), 'utf8'))
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => queryRow.parse(JSON.parse(line)))
    .flatMap((row) => {
      const judged = qrels.get(row._id);
      return judged === undefined
        ? []
        : [{ id: row._id, text: row.text, qrels: judged }];
    });
}

if (import.meta.main)
  for (const name of process.argv.slice(2))
    await download(beirSetName.parse(name));
