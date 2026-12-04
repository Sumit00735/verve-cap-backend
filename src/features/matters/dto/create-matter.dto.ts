import { z } from 'zod';

export const createMatterSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    companyId: z.string().uuid(),
    reference: z.string().trim().max(80).optional(),
    description: z.string().trim().max(2000).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
  })
  .strict();

export type CreateMatterInput = z.infer<typeof createMatterSchema>;