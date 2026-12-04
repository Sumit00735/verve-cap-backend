import { z } from 'zod';

export const invitationTokenSchema = z
  .object({
    token: z.string().trim().min(16).max(200),
  })
  .strict();

export const verifyInvitationOtpSchema = z
  .object({
    token: z.string().trim().min(16).max(200),
    code: z.string().regex(/^\d{6}$/),
  })
  .strict();