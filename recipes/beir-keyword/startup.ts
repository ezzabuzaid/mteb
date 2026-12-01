import { z } from 'zod';

export const beirSetName = z.enum(['scifact', 'nfcorpus', 'trec-covid']);
export type BeirSet = z.infer<typeof beirSetName>;

// The environment of the run, read once. BEIR_DATA is the folder of the
// downloaded sets, BEIR_SET the set of an eval, and SQLSERVER_IMAGE the image
// of the SQL Server engine.
const env = z.object({
  BEIR_DATA: z.string().min(1),
  BEIR_SET: beirSetName.optional(),
  SQLSERVER_IMAGE: z.string().min(1).optional(),
});

export const { BEIR_DATA, BEIR_SET, SQLSERVER_IMAGE } = env.parse(process.env);

// The set of an eval: the download needs no BEIR_SET, an eval does.
export function evalSet(): BeirSet {
  if (BEIR_SET === undefined)
    throw new RangeError(
      `BEIR_SET names the set of the eval: ${beirSetName.options.join(', ')}`,
    );
  return BEIR_SET;
}
