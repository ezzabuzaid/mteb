import { evalSet } from './startup.ts';

import pMemoize from 'p-memoize';

import type { Retriever } from '@zukhruf/retrieval';

import { type Document, corpus, queries } from './beir.ts';

// Retrieval ADR 0018 measured each keyword retriever at topK 100, after 5
// warm-up queries.
const TOP_K = 100;
const WARM_UP = 5;

// An engine that holds the passages of a corpus and searches them with one
// keyword retriever of @zukhruf/retrieval; its disposal stops what it started.
export interface KeywordEngine extends AsyncDisposable {
  load(documents: AsyncIterable<Document>): Promise<Retriever>;
}

// A promptfoo provider that answers each test with the passages that one
// keyword retriever gives for vars.query, as JSON [{ id, score }]. promptfoo
// constructs it once and calls callApi for each test: the first call loads
// the corpus of $BEIR_SET into the engine and runs the first queries of the
// set once, so its latency holds the load. The score of a passage is its rank
// counted from the end, so the run keeps the retriever's order: ./ranking
// would order equal scores (SQL Server's integer RANK) by id, which the
// retriever does not. promptfoo calls cleanup once the eval is done.
export abstract class RetrieverProvider {
  readonly #id: string;
  readonly #engine: KeywordEngine;
  readonly #retriever: () => Promise<Retriever>;

  constructor(id: string, engine: KeywordEngine) {
    this.#id = id;
    this.#engine = engine;
    const set = evalSet();
    this.#retriever = pMemoize(async () => {
      const retriever = await engine.load(corpus(set));
      for (const { text } of (await queries(set)).slice(0, WARM_UP))
        await retriever.retrieve(text, { topK: TOP_K });
      return retriever;
    });
  }

  id(): string {
    return this.#id;
  }

  async callApi(
    _prompt: string,
    context?: { readonly vars: Readonly<Record<string, unknown>> },
  ): Promise<{ readonly output: string }> {
    const query = context?.vars['query'];
    if (typeof query !== 'string')
      throw new TypeError(
        `vars.query is the text of a query, not ${JSON.stringify(query)}`,
      );
    const { passages } = await (
      await this.#retriever()
    ).retrieve(query, { topK: TOP_K });
    return {
      output: JSON.stringify(
        passages.map(({ passage }, rank) => ({
          id: passage.id,
          score: passages.length - rank,
        })),
      ),
    };
  }

  async cleanup(): Promise<void> {
    await this.#engine[Symbol.asyncDispose]();
  }
}
