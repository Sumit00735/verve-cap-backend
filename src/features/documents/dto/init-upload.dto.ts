import { z } from 'zod';

export const initUploadSchema = z
  .object({
    title: z.string().trim().min(1).max(300),
    fileName: z.string().trim().min(1).max(255),
    mimeType: z.string().trim().min(1).max(120),
    sizeBytes: z.number().int().positive(),
    folderId: z.string().uuid().optional(),
    requestId: z.string().uuid().optional(),
    docType: z.string().trim().max(80).optional(),
  })
  .strict();

export type InitUploadInput = z.infer<typeof initUploadSchema>;