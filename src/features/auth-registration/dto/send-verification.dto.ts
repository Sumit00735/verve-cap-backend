import { z } from 'zod';

export const sendVerificationSchema = z
  .object({
    contact: z.string().trim().regex(/^\d{5,15}$/, 'Enter 5–15 digits only'),
  })
  .strict();

export type SendVerificationInput = z.infer<typeof sendVerificationSchema>;
