import { z } from 'zod';

export const createDdCommentSchema = z
  .object({
    body: z.string().trim().min(1).max(4000),
  })
  .strict();

export type CreateDdCommentInput = z.infer<typeof createDdCommentSchema>;