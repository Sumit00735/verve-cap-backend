CREATE TYPE "DdRequestStatus" AS ENUM (
  'PENDING',
  'SUBMITTED',
  'CLARIFICATION_REQUIRED',
  'APPROVED',
  'COMPLETED'
);

CREATE TABLE "DdList" (
  "id" TEXT NOT NULL,
  "matterId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "DdList_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DdRequest" (
  "id" TEXT NOT NULL,
  "matterId" TEXT NOT NULL,
  "listId" TEXT,
  "category" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "assigneeId" TEXT,
  "dueDate" TIMESTAMP(3),
  "status" "DdRequestStatus" NOT NULL DEFAULT 'PENDING',
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "DdRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DdRequestComment" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "DdRequestComment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DdList_matterId_idx" ON "DdList"("matterId");
CREATE INDEX "DdRequest_matterId_idx" ON "DdRequest"("matterId");
CREATE INDEX "DdRequest_matterId_status_idx" ON "DdRequest"("matterId", "status");
CREATE INDEX "DdRequest_listId_idx" ON "DdRequest"("listId");
CREATE INDEX "DdRequest_assigneeId_idx" ON "DdRequest"("assigneeId");
CREATE INDEX "DdRequestComment_requestId_idx" ON "DdRequestComment"("requestId");

ALTER TABLE "DdList"
  ADD CONSTRAINT "DdList_matterId_fkey"
  FOREIGN KEY ("matterId") REFERENCES "Matter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DdRequest"
  ADD CONSTRAINT "DdRequest_matterId_fkey"
  FOREIGN KEY ("matterId") REFERENCES "Matter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DdRequest"
  ADD CONSTRAINT "DdRequest_listId_fkey"
  FOREIGN KEY ("listId") REFERENCES "DdList"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "DdRequest"
  ADD CONSTRAINT "DdRequest_assigneeId_fkey"
  FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "DdRequestComment"
  ADD CONSTRAINT "DdRequestComment_requestId_fkey"
  FOREIGN KEY ("requestId") REFERENCES "DdRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DdRequestComment"
  ADD CONSTRAINT "DdRequestComment_authorId_fkey"
  FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;