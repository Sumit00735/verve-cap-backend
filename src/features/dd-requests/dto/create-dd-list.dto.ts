import { z } from 'zod';

export const createDdListSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    sortOrder: z.number().int().min(0).max(10000).optional(),
  })
  .strict();

export type CreateDdListInput = z.infer<typeof createDdListSchema>;