CREATE TYPE "InvitationStatus" AS ENUM ('SENT', 'ACCEPTED', 'EXPIRED', 'REVOKED');

CREATE TABLE "MatterInvitation" (
  "id" TEXT NOT NULL,
  "matterId" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "organisation" TEXT,
  "tokenHash" TEXT NOT NULL,
  "status" "InvitationStatus" NOT NULL DEFAULT 'SENT',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "acceptedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "invitedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "MatterInvitation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InvitationOtpChallenge" (
  "id" TEXT NOT NULL,
  "invitationId" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "InvitationOtpChallenge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MatterInvitation_tokenHash_key" ON "MatterInvitation"("tokenHash");
CREATE INDEX "MatterInvitation_matterId_idx" ON "MatterInvitation"("matterId");
CREATE INDEX "MatterInvitation_email_idx" ON "MatterInvitation"("email");
CREATE INDEX "MatterInvitation_status_idx" ON "MatterInvitation"("status");
CREATE INDEX "InvitationOtpChallenge_invitationId_idx" ON "InvitationOtpChallenge"("invitationId");

ALTER TABLE "MatterInvitation"
  ADD CONSTRAINT "MatterInvitation_matterId_fkey"
  FOREIGN KEY ("matterId") REFERENCES "Matter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MatterInvitation"
  ADD CONSTRAINT "MatterInvitation_invitedById_fkey"
  FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InvitationOtpChallenge"
  ADD CONSTRAINT "InvitationOtpChallenge_invitationId_fkey"
  FOREIGN KEY ("invitationId") REFERENCES "MatterInvitation"("id") ON DELETE CASCADE ON UPDATE CASCADE;