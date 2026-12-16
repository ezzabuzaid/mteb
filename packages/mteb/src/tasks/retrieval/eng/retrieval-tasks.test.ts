import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { text } from 'node:stream/consumers';

import { z } from 'zod';

import { TemporaryFiles } from '@zukhruf/fs';
import { TcpEndpoint } from '@zukhruf/net';
import { HttpServer } from '@zukhruf/net/http';
import { test } from '@zukhruf/parameterized-test';

import { ArguAna } from './argu-ana-retrieval.ts';
import { SCIDOCS } from './scidocs-retrieval.ts';

// The metadata of each task as MTEB 2.26.28 dumps it (model_dump_json).
const MTEB_METADATA: Record<string, unknown> = JSON.parse(
  readFileSync(
    join(import.meta.dirname, '../../fixtures/task-metadata.json'),
    'utf8',
  ),
);

// A dataset repository in the layout of mteb/arguana: a dataset card whose
// configs name a JSON Lines file for each split.
const FILES: Readonly<Record<string, string>> = {
  'README.md': `---
configs:
  - config_name: default
    data_files:
      - split: test
        path: qrels/test.jsonl
  - config_name: corpus
    data_files:
      - split: corpus
        path: corpus.jsonl
  - config_name: queries
    data_files:
      - split: queries
        path: queries.jsonl
---
`,
  'corpus.jsonl': [
    { _id: 'd1', title: 'Cats', text: 'Cats sleep a lot.' },
    { _id: 'd2', title: '', text: 'Dogs bark.' },
    { _id: 3, title: 'Birds', text: 'Birds fly.' },
  ]
    .map((row) => JSON.stringify(row))
    .join('\n'),
  'queries.jsonl': [
    { _id: 'q1', text: 'Do cats sleep?' },
    { _id: 'q2', text: 'Do fish swim?' },
  ]
    .map((row) => JSON.stringify(row))
    .join('\n'),
  // mteb/arguana writes the score as a string; the card declares a number.
  'qrels/test.jsonl': [
    { 'query-id': 'q1', 'corpus-id': 'd1', score: '1' },
    { 'query-id': 'q1', 'corpus-id': 3, score: 0 },
  ]
    .map((row) => JSON.stringify(row))
    .join('\n'),
};

function gitBlobId(content: string): string {
  return createHash('sha1')
    .update(`blob ${Buffer.byteLength(content)}\0${content}`)
    .digest('hex');
}

// The HuggingFace Hub cannot be reached in CI. This server answers what
// @huggingface/hub 2.18.1 sends for a file of mteb/arguana at its commit: the
// paths-info POST of its path, and the resolve GET of the file, first with
// Range: bytes=0-0 and then whole, with the files above. Anything else is
// 404. It counts the requests.
async function hub(): Promise<{
  readonly origin: string;
  readonly requests: () => string[];
  [Symbol.asyncDispose](): Promise<void>;
}> {
  const commit = 'c22ab2a51041ffd869aaddef7af8d8215647e41a';
  const pathsInfo = `/api/datasets/mteb/arguana/paths-info/${commit}`;
  const resolve = `/datasets/mteb/arguana/resolve/${commit}/`;
  const requests: string[] = [];
  const server = await new HttpServer(async (request, response) => {
    const url = request.url ?? '';
    requests.push(url);
    const body = await text(request);
    if (request.method === 'POST' && url === pathsInfo) {
      const asked = z
        .object({ paths: z.array(z.string()) })
        .parse(JSON.parse(body)).paths;
      response.setHeader('Content-Type', 'application/json');
      response.end(
        JSON.stringify(
          asked.flatMap((path) => {
            const file = FILES[path];
            return file === undefined
              ? []
              : [
                  {
                    type: 'file',
                    path,
                    oid: gitBlobId(file),
                    size: Buffer.byteLength(file),
                  },
                ];
          }),
        ),
      );
      return;
    }
    const file =
      request.method === 'GET' && url.startsWith(resolve)
        ? FILES[decodeURIComponent(url.slice(resolve.length))]
        : undefined;
    if (file === undefined) {
      response.writeHead(404, { 'X-Error-Code': 'EntryNotFound' });
      response.end();
      return;
    }
    const bytes = Buffer.from(file);
    const etag = `"${gitBlobId(file)}"`;
    if (request.headers.range === 'bytes=0-0') {
      response.writeHead(206, {
        'Content-Range': `bytes 0-0/${bytes.length}`,
        ETag: etag,
      });
      response.end(bytes.subarray(0, 1));
      return;
    }
    response.writeHead(200, { ETag: etag });
    response.end(bytes);
  }).serve(new TcpEndpoint());
  return {
    origin: server.origin,
    requests: () => [...requests],
    [Symbol.asyncDispose]: () => server.close(),
  };
}

void test.each(
  [
    ['ArguAna', () => new ArguAna()],
    ['SCIDOCS', () => new SCIDOCS()],
  ] as const,
  ([name, task]) =>
    test(`the metadata of ${name} is the metadata of MTEB`, () => {
      const metadata = task().metadata;

      assert.deepEqual(metadata.toDict(), MTEB_METADATA[name]);
    }),
);

test('a task loads its split from the files that the dataset card names, and keeps only the queries with qrels', async () => {
  await using server = await hub();
  await using cache = await new TemporaryFiles().directory('mteb-datasets-');
  const task = new ArguAna({
    hub: { hubUrl: server.origin, cacheDir: cache.path },
  });

  await task.loadData();

  const split = task.dataset?.get('default')?.get('test');
  assert.deepEqual(split?.corpus, [
    { title: 'Cats', text: 'Cats sleep a lot.', id: 'd1' },
    { title: '', text: 'Dogs bark.', id: 'd2' },
    { title: 'Birds', text: 'Birds fly.', id: '3' },
  ]);
  assert.deepEqual(split?.queries, [{ text: 'Do cats sleep?', id: 'q1' }]);
  assert.deepEqual(
    split?.relevantDocs,
    new Map([
      [
        'q1',
        new Map([
          ['d1', 1],
          ['3', 0],
        ]),
      ],
    ]),
  );
  assert.equal(split?.topRanked, null);
});

test('a second load reads the files from the cache and asks the Hub nothing', async () => {
  await using server = await hub();
  await using cache = await new TemporaryFiles().directory('mteb-datasets-');
  const options = { hub: { hubUrl: server.origin, cacheDir: cache.path } };
  await new ArguAna(options).loadData();
  const asked = server.requests().length;

  await new ArguAna(options).loadData();

  assert.equal(server.requests().length, asked);
});
