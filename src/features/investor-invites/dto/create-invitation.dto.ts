import { z } from 'zod';

export const createInvitationSchema = z
  .object({
    email: z.string().trim().email().max(320),
    name: z.string().trim().min(1).max(120),
    organisation: z.string().trim().max(200).optional(),
  })
  .strict();

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;