import { z } from 'zod';

export const setFolderGrantsSchema = z
  .object({
    userId: z.string().uuid(),
    folderIds: z.array(z.string().uuid()).max(200),
  })
  .strict();

export type SetFolderGrantsInput = z.infer<typeof setFolderGrantsSchema>;
