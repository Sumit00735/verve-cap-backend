import { z } from 'zod';

export const createDdRequestSchema = z
  .object({
    listId: z.string().uuid().optional(),
    category: z.string().trim().min(1).max(120),
    title: z.string().trim().min(1).max(300),
    description: z.string().trim().max(4000).optional(),
    assigneeId: z.string().uuid().optional(),
    dueDate: z.string().datetime().optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
  })
  .strict();

export type CreateDdRequestInput = z.infer<typeof createDdRequestSchema>;