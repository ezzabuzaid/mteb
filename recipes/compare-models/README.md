# Compare embedding models on MTEB's tasks

Compares EmbeddingGemma 2 and Qwen3-Embedding-0.6B on MTEB's tasks ArguAna and SCIDOCS, one promptfoo eval for each task. The ported models add the prompts that MTEB's numbers used, so the scores can be compared with MTEB's leaderboard.

- `embeddinggemma.ts` and `qwen3.ts`: one provider for each model, through `embeddingGemma2.loadModel` and `qwen3Embedding0B6.loadModel` with the AI SDK embedding model of a llama.cpp server.
- `task.ts`: the task that `MTEB_TASK` names, `ArguAna` (the default) or `SCIDOCS`. `startup.ts` reads the variable once.
- `scores.ts`: the main score of each model, as MTEB writes it (5 digits).

## Run it

Two llama.cpp servers serve the Q8_0 weights of the models: EmbeddingGemma 2 on port 8110 and Qwen3-Embedding on port 8111. Serve each model so that it takes the longest text of a task whole: llama.cpp refuses a text with more tokens than its physical batch, and MTEB does not cut the texts of these models.

```sh
llama-server -m embeddinggemma-2-Q8_0.gguf --port 8110 \
  -c 8192 -b 8192 -ub 8192 --embedding
llama-server -m Qwen3-Embedding-0.6B-Q8_0.gguf --port 8111 \
  -c 8192 -b 8192 -ub 8192 --embedding --pooling last
```

From the root of the repository, build the package once (`npm install`, then `npx nx run mteb:build`). Then, from this folder:

```sh
MTEB_TASK=ArguAna npx promptfoo eval -c promptfooconfig.ts -o arguana.json
node scores.ts arguana.json
```

The task downloads its dataset from the HuggingFace Hub once, at the commit of its metadata, to the cache folder of huggingface_hub, which `HF_HUB_CACHE` or `HF_HOME` moves. [docs/ported-from-mteb.md](../../packages/mteb/docs/ported-from-mteb.md) has the scores of an earlier run beside MTEB's.
