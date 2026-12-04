import { z } from 'zod';

export const initVersionUploadSchema = z
  .object({
    fileName: z.string().trim().min(1).max(255),
    mimeType: z.string().trim().min(1).max(120),
    sizeBytes: z.number().int().positive(),
  })
  .strict();

export type InitVersionUploadInput = z.infer<typeof initVersionUploadSchema>;