import { HfFileSystem } from '@zukhruf/fs/hugging-face';

import type { HubOptions } from './datasets.ts';

// The part of tokenizers 0.23.3 that MTEB's BM25 uses:
// Tokenizer.from_pretrained, which reads tokenizer.json of a model
// repository of the HuggingFace Hub through huggingface_hub's
// hf_hub_download, and encode(...).tokens. Here the file is read at a
// 40-character commit through HfFileSystem of @zukhruf/fs, which keeps it in
// the cache folder of huggingface_hub's layout. @huggingface/tokenizers 0.2.0
// runs the tokenizer.json.

export type Encoding = {
  readonly ids: readonly number[];
  readonly tokens: readonly string[];
};

// A model repository of the Hub at a 40-character commit.
export type PretrainedTokenizer = {
  readonly name: string;
  readonly revision: string;
};

type HfTokenizer = InstanceType<
  typeof import('@huggingface/tokenizers').Tokenizer
>;

export class Tokenizer {
  readonly #tokenizer: HfTokenizer;

  private constructor(tokenizer: HfTokenizer) {
    this.#tokenizer = tokenizer;
  }

  // Python's Tokenizer reads only tokenizer.json, never
  // tokenizer_config.json. The empty config keeps the options of
  // @huggingface/tokenizers that Python does not have (remove_space,
  // do_lowercase_and_remove_accent) off. The package loads on the first
  // call, so a host that never reads a Hub tokenizer does not need it.
  static async fromPretrained(
    pretrained: PretrainedTokenizer,
    hub: HubOptions,
  ): Promise<Tokenizer> {
    const model = new HfFileSystem({
      ...hub,
      repo: { type: 'model', name: pretrained.name },
      revision: pretrained.revision,
    });
    await using file = await model.open('tokenizer.json');
    const json: unknown = JSON.parse(await file.readFile('utf8'));
    const { Tokenizer: HfTokenizerClass } =
      await import('@huggingface/tokenizers');
    return new Tokenizer(new HfTokenizerClass(json, {}));
  }

  encode(text: string, options: { readonly addSpecialTokens: boolean }) {
    const { ids, tokens }: Encoding = this.#tokenizer.encode(text, {
      add_special_tokens: options.addSpecialTokens,
    });
    return { ids, tokens };
  }
}
