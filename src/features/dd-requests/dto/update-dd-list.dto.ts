import { z } from 'zod';

export const updateDdListSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
  })
  .strict();

export type UpdateDdListInput = z.infer<typeof updateDdListSchema>;