import { z } from 'zod';

export const completeUploadSchema = z
  .object({
    versionId: z.string().uuid(),
    sha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/i)
      .optional(),
  })
  .strict();

export type CompleteUploadInput = z.infer<typeof completeUploadSchema>;