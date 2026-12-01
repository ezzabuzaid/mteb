import { MTEB_TASK } from './startup.ts';

import { ArguAna, SCIDOCS } from '@zukhruf/mteb';

// The task of the run: MTEB_TASK=SCIDOCS, or ArguAna.
export function task(): ArguAna | SCIDOCS {
  return MTEB_TASK === 'SCIDOCS' ? new SCIDOCS() : new ArguAna();
}
