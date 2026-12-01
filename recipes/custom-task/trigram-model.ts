import type { EmbeddingModelV4 } from '@ai-sdk/provider';

const DIMENSIONS = 512;

// The 32-bit FNV-1a hash of a string.
function fnv1a(text: string): number {
  let hash = 0x81_1c_9d_c5;
  for (const character of text) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01_00_01_93);
  }
  return hash >>> 0;
}

// The character trigrams of each word of a text, in lower case, hashed into
// DIMENSIONS buckets and scaled to unit length.
function embed(text: string): number[] {
  const vector = Array.from({ length: DIMENSIONS }, () => 0);
  for (const word of text.toLowerCase().match(/\p{L}+|\p{N}+/gu) ?? []) {
    const padded = ` ${word} `;
    for (let start = 0; start + 3 <= padded.length; start += 1) {
      const bucket = fnv1a(padded.slice(start, start + 3)) % DIMENSIONS;
      vector[bucket] = (vector[bucket] ?? 0) + 1;
    }
  }
  const length = Math.hypot(...vector);
  return length === 0 ? vector : vector.map((value) => value / length);
}

// An embedding model of your own, as an AI SDK embedding model: no server, no
// weights, only hashed character trigrams. Any model with this interface,
// local or remote, plugs into AiSdkEncoder the same way.
export const trigramModel: EmbeddingModelV4 = {
  specificationVersion: 'v4',
  provider: 'recipes',
  modelId: 'trigram-hash-512',
  maxEmbeddingsPerCall: undefined,
  supportsParallelCalls: true,
  doEmbed: async ({ values }) => ({
    embeddings: values.map(embed),
    usage: { tokens: 0 },
    warnings: [],
  }),
};
