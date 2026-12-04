import { DdRequestStatus } from '@prisma/client';
import { z } from 'zod';

export const updateDdRequestSchema = z
  .object({
    listId: z.string().uuid().nullable().optional(),
    category: z.string().trim().min(1).max(120).optional(),
    title: z.string().trim().min(1).max(300).optional(),
    description: z.string().trim().max(4000).nullable().optional(),
    assigneeId: z.string().uuid().nullable().optional(),
    dueDate: z.string().datetime().nullable().optional(),
    status: z.nativeEnum(DdRequestStatus).optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
  })
  .strict();

export type UpdateDdRequestInput = z.infer<typeof updateDdRequestSchema>;