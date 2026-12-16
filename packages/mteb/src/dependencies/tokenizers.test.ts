import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { text } from 'node:stream/consumers';
import { test } from 'node:test';

import { HubApiError } from '@huggingface/hub';
import { z } from 'zod';

import { TemporaryFiles } from '@zukhruf/fs';
import { TcpEndpoint } from '@zukhruf/net';
import { HttpServer } from '@zukhruf/net/http';

import { Tokenizer } from './tokenizers.ts';

const COMMIT = '1111111111111111111111111111111111111111';

// A BPE tokenizer that merges "a b".
const MERGES = new TextEncoder().encode(
  JSON.stringify({
    version: '1.0',
    added_tokens: [],
    normalizer: null,
    pre_tokenizer: null,
    post_processor: null,
    decoder: null,
    model: {
      type: 'BPE',
      vocab: { a: 0, b: 1, ab: 2 },
      merges: [['a', 'b']],
    },
  }),
);

function gitBlobId(bytes: Uint8Array): string {
  return createHash('sha1')
    .update(`blob ${bytes.length}\0`)
    .update(bytes)
    .digest('hex');
}

// A stand-in for the HuggingFace Hub with one model repository, org/tok, and
// one file, tokenizer.json, at COMMIT. It answers what @huggingface/hub
// 2.18.1 sends for a file at a commit: the paths-info POST of its path, and
// the resolve GET of the file, first with Range: bytes=0-0 and then whole.
// A model repository has no prefix in these paths. Anything else is 404.
async function hub(bytes: Uint8Array) {
  const pathsInfo = `/api/models/org/tok/paths-info/${COMMIT}`;
  const resolve = `/org/tok/resolve/${COMMIT}/tokenizer.json`;
  const etag = `"${gitBlobId(bytes)}"`;
  const server = await new HttpServer(async (request, response) => {
    const { url, method } = request;
    const body = await text(request);
    if (method === 'POST' && url === pathsInfo) {
      const asked = z
        .object({ paths: z.array(z.string()) })
        .parse(JSON.parse(body)).paths;
      response.setHeader('Content-Type', 'application/json');
      response.end(
        JSON.stringify(
          asked
            .filter((path) => path === 'tokenizer.json')
            .map((path) => ({
              type: 'file',
              path,
              oid: gitBlobId(bytes),
              size: bytes.length,
            })),
        ),
      );
      return;
    }
    if (method === 'GET' && url === resolve) {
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
      return;
    }
    response.statusCode = 404;
    response.end('Entry not found');
  }).serve(new TcpEndpoint());
  return server;
}

function tokens(tokenizer: Tokenizer) {
  return tokenizer.encode('abab', { addSpecialTokens: false }).tokens;
}

function cachedTokenizerFiles(folder: string): string[] {
  return readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('tokenizer.json'))
    .map((path) => join(folder, path));
}

test('fromPretrained reads tokenizer.json at the commit, and the cache keeps it under that commit', async () => {
  await using server = await hub(MERGES);
  await using cache = await new TemporaryFiles().directory('mteb-tok-');

  const tokenizer = await Tokenizer.fromPretrained(
    { name: 'org/tok', revision: COMMIT },
    { hubUrl: server.origin, cacheDir: cache.path },
  );

  assert.deepEqual(tokens(tokenizer), ['ab', 'ab']);
  const files = cachedTokenizerFiles(cache.path);
  assert.equal(files.length, 1);
  assert.match(files[0] ?? '', new RegExp(COMMIT, 'u'));
});

test('a repository that the Hub does not have throws with the status of the Hub', async () => {
  await using server = await hub(MERGES);
  await using cache = await new TemporaryFiles().directory('mteb-tok-');

  await assert.rejects(
    Tokenizer.fromPretrained(
      { name: 'org/other', revision: COMMIT },
      { hubUrl: server.origin, cacheDir: cache.path },
    ),
    (error) => {
      assert.ok(error instanceof HubApiError);
      assert.equal(error.statusCode, 404);
      assert.equal(
        error.url,
        `${server.origin}/api/models/org/other/paths-info/${COMMIT}`,
      );
      return true;
    },
  );
});

test('encode adds the special tokens of the post-processor only when addSpecialTokens is true', async () => {
  const template = new TextEncoder().encode(
    JSON.stringify({
      version: '1.0',
      added_tokens: [
        { id: 3, content: '[CLS]', special: true, normalized: false },
      ],
      normalizer: null,
      pre_tokenizer: null,
      post_processor: {
        type: 'TemplateProcessing',
        single: [
          { SpecialToken: { id: '[CLS]', type_id: 0 } },
          { Sequence: { id: 'A', type_id: 0 } },
        ],
        pair: [],
        special_tokens: {
          '[CLS]': { id: '[CLS]', ids: [3], tokens: ['[CLS]'] },
        },
      },
      decoder: null,
      model: { type: 'BPE', vocab: { a: 0, b: 1, ab: 2 }, merges: [] },
    }),
  );
  await using server = await hub(template);
  await using cache = await new TemporaryFiles().directory('mteb-tok-');
  const tokenizer = await Tokenizer.fromPretrained(
    { name: 'org/tok', revision: COMMIT },
    { hubUrl: server.origin, cacheDir: cache.path },
  );

  const plain = tokenizer.encode('ab', { addSpecialTokens: false });
  const special = tokenizer.encode('ab', { addSpecialTokens: true });

  assert.deepEqual(plain, { ids: [0, 1], tokens: ['a', 'b'] });
  assert.deepEqual(special, { ids: [3, 0, 1], tokens: ['[CLS]', 'a', 'b'] });
});
