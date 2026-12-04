import { MatterRole } from '@prisma/client';
import { z } from 'zod';

export const addMatterMemberSchema = z
  .object({
    userId: z.string().uuid().optional(),
    email: z.string().trim().email().max(320).optional(),
    matterRole: z.nativeEnum(MatterRole),
  })
  .strict()
  .refine((value) => Boolean(value.userId ?? value.email), {
    message: 'userId or email is required',
  });

export type AddMatterMemberInput = z.infer<typeof addMatterMemberSchema>;