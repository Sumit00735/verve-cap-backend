import { MatterRole } from '@prisma/client';
import { z } from 'zod';

export const updateMatterMemberSchema = z
  .object({
    matterRole: z.nativeEnum(MatterRole),
  })
  .strict();

export type UpdateMatterMemberInput = z.infer<typeof updateMatterMemberSchema>;