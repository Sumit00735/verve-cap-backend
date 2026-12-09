-- CreateEnum
CREATE TYPE "ProbeEntityType" AS ENUM ('COMPANY', 'LLP', 'PNP', 'DIRECTOR');

-- CreateEnum
CREATE TYPE "ProbeEndpointKey" AS ENUM ('SEARCH', 'BASE', 'COMPREHENSIVE', 'DATASTATUS', 'DIRECTOR', 'NETWORK', 'DOCUMENT');

-- CreateEnum
CREATE TYPE "ApiConnectionStatus" AS ENUM ('CONNECTED', 'ERROR', 'DISABLED');

-- CreateEnum
CREATE TYPE "SyncRunType" AS ENUM ('DAILY_STATUS', 'COMPREHENSIVE_UPDATE', 'MANUAL_FETCH');

-- CreateEnum
CREATE TYPE "SyncRunStatus" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "ProbeUpdateJobStatus" AS ENUM ('REQUESTED', 'FULFILLED', 'CANCELLED');

-- CreateTable
CREATE TABLE "ApiConnection" (
    "id" TEXT NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "status" "ApiConnectionStatus" NOT NULL DEFAULT 'DISABLED',
    "lastSyncAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApiConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExternalRecord" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "companyId" TEXT,
    "entityType" "ProbeEntityType" NOT NULL,
    "externalId" TEXT NOT NULL,
    "endpointKey" "ProbeEndpointKey" NOT NULL,
    "payload" JSONB NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sourceUpdatedAt" TIMESTAMP(3),

    CONSTRAINT "ExternalRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncRun" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "type" "SyncRunType" NOT NULL,
    "status" "SyncRunStatus" NOT NULL DEFAULT 'RUNNING',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "recordsCount" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,

    CONSTRAINT "SyncRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProbeUpdateJob" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "entityType" "ProbeEntityType" NOT NULL,
    "externalId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "status" "ProbeUpdateJobStatus" NOT NULL DEFAULT 'REQUESTED',
    "lastPolledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProbeUpdateJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ApiConnection_sourceKey_key" ON "ApiConnection"("sourceKey");

-- CreateIndex
CREATE UNIQUE INDEX "ExternalRecord_endpointKey_entityType_externalId_key" ON "ExternalRecord"("endpointKey", "entityType", "externalId");

-- CreateIndex
CREATE INDEX "ExternalRecord_entityType_externalId_idx" ON "ExternalRecord"("entityType", "externalId");

-- CreateIndex
CREATE INDEX "ExternalRecord_companyId_idx" ON "ExternalRecord"("companyId");

-- CreateIndex
CREATE INDEX "ExternalRecord_fetchedAt_idx" ON "ExternalRecord"("fetchedAt");

-- CreateIndex
CREATE INDEX "SyncRun_connectionId_startedAt_idx" ON "SyncRun"("connectionId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ProbeUpdateJob_requestId_key" ON "ProbeUpdateJob"("requestId");

-- CreateIndex
CREATE INDEX "ProbeUpdateJob_entityType_externalId_status_idx" ON "ProbeUpdateJob"("entityType", "externalId", "status");

-- AddForeignKey
ALTER TABLE "ExternalRecord" ADD CONSTRAINT "ExternalRecord_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "ApiConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalRecord" ADD CONSTRAINT "ExternalRecord_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncRun" ADD CONSTRAINT "SyncRun_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "ApiConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProbeUpdateJob" ADD CONSTRAINT "ProbeUpdateJob_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "ApiConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "ApiConnection" ("id", "sourceKey", "status", "createdAt", "updatedAt")
VALUES (gen_random_uuid(), 'PROBE42', 'DISABLED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
