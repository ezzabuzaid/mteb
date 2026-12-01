import { Recall, SampleAveraged, type Scorer } from '@zukhruf/evals';
import { AssertionModule, ScorerAssertion } from '@zukhruf/evals/promptfoo';
import {
  NormalizedDcg,
  QrelsVarsCase,
  RankedMatches,
  type Ranking,
  RankingComparer,
} from '@zukhruf/evals/ranking';

const ranking = {
  weight: 1,
  threshold: 0,
  comparer: new RankingComparer(),
  cases: new QrelsVarsCase(),
};

// The mean of the scores of the queries; a query with no relevant document
// scores 0.
const mean = (scorer: Scorer<Ranking>) =>
  new ScorerAssertion(new SampleAveraged(scorer, { whenEmpty: 0 }), ranking);

// The two scores of retrieval ADR 0018's tables.
const assertions = {
  ndcg_at_10: mean(new NormalizedDcg({ k: 10 })),
  recall_at_100: mean(new Recall(new RankedMatches({ k: 100 }))),
};

export const scorers = new AssertionModule(import.meta.url, assertions);

export default scorers.functions;
