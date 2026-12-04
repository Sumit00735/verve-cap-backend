CREATE TYPE "DocumentReviewDecision" AS ENUM (
  'APPROVED',
  'REJECTED',
  'CLARIFICATION_REQUIRED'
);

CREATE TABLE "DocumentReview" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "versionId" TEXT NOT NULL,
  "reviewerId" TEXT NOT NULL,
  "decision" "DocumentReviewDecision" NOT NULL,
  "comment" TEXT,
  "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "DocumentReview_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DocumentReview_documentId_idx" ON "DocumentReview"("documentId");
CREATE INDEX "DocumentReview_versionId_idx" ON "DocumentReview"("versionId");

ALTER TABLE "DocumentReview"
  ADD CONSTRAINT "DocumentReview_documentId_fkey"
  FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DocumentReview"
  ADD CONSTRAINT "DocumentReview_versionId_fkey"
  FOREIGN KEY ("versionId") REFERENCES "DocumentVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DocumentReview"
  ADD CONSTRAINT "DocumentReview_reviewerId_fkey"
  FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;