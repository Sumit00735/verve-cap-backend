-- Phase 2: platform role expansion, matters, matter members

ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'STAFF';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'EXTERNAL';

CREATE TYPE "MatterStatus" AS ENUM (
  'DRAFT',
  'ACTIVE',
  'UNDER_REVIEW',
  'COMPLETED',
  'ARCHIVED'
);

CREATE TYPE "MatterRole" AS ENUM (
  'MATTER_OWNER',
  'TEAM_MEMBER',
  'COMPANY_USER',
  'REVIEWER',
  'PROFESSIONAL_REVIEWER',
  'INVESTOR'
);

CREATE TABLE "Matter" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "reference" TEXT,
  "description" TEXT,
  "ownerId" TEXT NOT NULL,
  "status" "MatterStatus" NOT NULL DEFAULT 'DRAFT',
  "startDate" TIMESTAMP(3),
  "endDate" TIMESTAMP(3),
  "archivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "Matter_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MatterMember" (
  "id" TEXT NOT NULL,
  "matterId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "matterRole" "MatterRole" NOT NULL,
  "invitedById" TEXT,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "MatterMember_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MatterMember_matterId_userId_key" ON "MatterMember"("matterId", "userId");
CREATE INDEX "Matter_companyId_idx" ON "Matter"("companyId");
CREATE INDEX "Matter_ownerId_idx" ON "Matter"("ownerId");
CREATE INDEX "Matter_status_idx" ON "Matter"("status");
CREATE INDEX "MatterMember_userId_idx" ON "MatterMember"("userId");

ALTER TABLE "Matter" ADD CONSTRAINT "Matter_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Matter" ADD CONSTRAINT "Matter_ownerId_fkey"
  FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MatterMember" ADD CONSTRAINT "MatterMember_matterId_fkey"
  FOREIGN KEY ("matterId") REFERENCES "Matter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MatterMember" ADD CONSTRAINT "MatterMember_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MatterMember" ADD CONSTRAINT "MatterMember_invitedById_fkey"
  FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;