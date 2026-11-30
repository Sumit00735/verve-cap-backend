import { z } from 'zod';

export const verifyCodeSchema = z
  .object({
    contact: z.string().trim().regex(/^\d{5,15}$/, 'Enter 5–15 digits only'),
    verificationCode: z.string().trim().regex(/^\d{6}$/),
  })
  .strict();

export type VerifyCodeInput = z.infer<typeof verifyCodeSchema>;
