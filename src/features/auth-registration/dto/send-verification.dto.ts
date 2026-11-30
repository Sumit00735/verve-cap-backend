import { z } from 'zod';
import {
  indianMobileMessage,
  indianMobilePattern,
  normalizeContact,
} from '../registration-taxonomy';

export const sendVerificationSchema = z
  .object({
    contact: z
      .string()
      .trim()
      .transform(normalizeContact)
      .refine((value) => indianMobilePattern.test(value), indianMobileMessage),
  })
  .strict();

export type SendVerificationInput = z.infer<typeof sendVerificationSchema>;
