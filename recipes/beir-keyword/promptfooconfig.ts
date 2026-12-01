// The BEIR runs of @zukhruf/retrieval ADR 0018: each engine's keyword
// retriever, with the match of its engine at topK 100, on one BEIR set, one
// query at a time:
//
//   node beir.ts scifact
//   BEIR_SET=scifact npx promptfoo eval -c promptfooconfig.ts --filter-providers sqlite -o sqlite-scifact.json
//   node scores.ts sqlite-scifact.json
import { scorers } from './scorers.ts';

export default {
  prompts: ['{{query}}'],
  providers: [
    { id: 'file://sqlite.ts', label: 'sqlite' },
    { id: 'file://postgres.ts', label: 'postgres' },
    { id: 'file://sqlserver.ts', label: 'sqlserver' },
  ],
  defaultTest: { assert: scorers.assert('ndcg_at_10', 'recall_at_100') },
  tests: 'file://tests.ts',
  evaluateOptions: { maxConcurrency: 1 },
};
