import type { RerankingModelV4 } from '@ai-sdk/provider';

const words = (text: string) =>
  new Set(text.toLowerCase().match(/\p{L}{3,}/gu) ?? []);

// A reranking model of your own, as an AI SDK reranking model: the share of
// the words of the query (3 letters or more) that the document holds. Any
// model with this interface, such as a llama.cpp server with --rerank through
// @ai-sdk/cohere, plugs into AiSdkReranker the same way.
export const overlapModel: RerankingModelV4 = {
  specificationVersion: 'v4',
  provider: 'recipes',
  modelId: 'word-overlap',
  doRerank: async ({ documents, query }) => {
    if (documents.type !== 'text')
      throw new TypeError('word-overlap reranks text documents only');
    const asked = words(query);
    const scores = documents.values.map((document) => {
      const held = words(document);
      return [...asked].filter((word) => held.has(word)).length / asked.size;
    });
    return {
      ranking: scores
        .map((relevanceScore, index) => ({ index, relevanceScore }))
        .sort((left, right) => right.relevanceScore - left.relevanceScore),
    };
  },
};
