import { z } from 'zod';
import {
  indianMobileMessage,
  indianMobilePattern,
  normalizeContact,
} from '../registration-taxonomy';

export const verifyCodeSchema = z
  .object({
    contact: z
      .string()
      .trim()
      .transform(normalizeContact)
      .refine((value) => indianMobilePattern.test(value), indianMobileMessage),
    verificationCode: z.string().trim().regex(/^\d{6}$/),
  })
  .strict();

export type VerifyCodeInput = z.infer<typeof verifyCodeSchema>;
