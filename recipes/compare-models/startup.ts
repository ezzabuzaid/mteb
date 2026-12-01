import { z } from 'zod';

// The environment of the run, read once: MTEB_TASK names the task.
const env = z.object({
  MTEB_TASK: z.enum(['ArguAna', 'SCIDOCS']).default('ArguAna'),
});

export const { MTEB_TASK } = env.parse(process.env);
