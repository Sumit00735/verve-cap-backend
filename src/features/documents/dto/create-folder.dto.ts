import { z } from 'zod';

export const createFolderSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    parentId: z.string().uuid().optional(),
  })
  .strict();

export type CreateFolderInput = z.infer<typeof createFolderSchema>;