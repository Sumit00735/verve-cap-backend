import { z } from 'zod';

export const updateAdminUserProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    company: z.string().trim().min(1).max(200),
    contact: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number'),
  })
  .strict();

export type UpdateAdminUserProfileInput = z.infer<
  typeof updateAdminUserProfileSchema
>;