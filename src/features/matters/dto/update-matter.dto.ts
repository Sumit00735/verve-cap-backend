import { MatterStatus } from '@prisma/client';
import { z } from 'zod';

export const updateMatterSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    reference: z.string().trim().max(80).nullable().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    status: z.nativeEnum(MatterStatus).optional(),
    startDate: z.string().datetime().nullable().optional(),
    endDate: z.string().datetime().nullable().optional(),
  })
  .strict();

export type UpdateMatterInput = z.infer<typeof updateMatterSchema>;