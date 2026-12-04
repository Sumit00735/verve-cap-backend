import { z } from 'zod';

export const acceptNdaSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
  })
  .strict();

export type AcceptNdaInput = z.infer<typeof acceptNdaSchema>;