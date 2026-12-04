import { DocumentReviewDecision } from '@prisma/client';
import { z } from 'zod';

export const createDocumentReviewSchema = z
  .object({
    versionId: z.string().uuid(),
    decision: z.nativeEnum(DocumentReviewDecision),
    comment: z.string().trim().max(4000).optional(),
  })
  .strict();

export type CreateDocumentReviewInput = z.infer<typeof createDocumentReviewSchema>;