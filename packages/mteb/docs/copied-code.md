# Copied code

This package keeps no copy of code. It reads a file of the HuggingFace Hub in one place, `HfFileSystem` of `@zukhruf/fs/hugging-face` at a 40-character commit: the files of a dataset in `dependencies/datasets.ts` and `tokenizer.json` of a model in `dependencies/tokenizers.ts`. Its copy of the paired bootstrap of the information-filtering evals went with its statistics ([mteb ADR 0004](./adr/0004-the-package-runs-its-retrieval-evals-on-promptfoo-and-keeps-no-runner-result-files-or-report.md)); `PairedComparison` of `@zukhruf/evals` compares two promptfoo runs.
