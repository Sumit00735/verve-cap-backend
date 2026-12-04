-- CreateTable
CREATE TABLE "NdaTemplate" (
    "id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "textHash" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NdaTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NdaAcceptance" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "matterId" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" TEXT,
    "userAgent" TEXT,

    CONSTRAINT "NdaAcceptance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NdaTemplate_version_key" ON "NdaTemplate"("version");

-- CreateIndex
CREATE INDEX "NdaAcceptance_matterId_idx" ON "NdaAcceptance"("matterId");

-- CreateIndex
CREATE INDEX "NdaAcceptance_userId_idx" ON "NdaAcceptance"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "NdaAcceptance_userId_matterId_templateId_key" ON "NdaAcceptance"("userId", "matterId", "templateId");

-- AddForeignKey
ALTER TABLE "NdaAcceptance" ADD CONSTRAINT "NdaAcceptance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NdaAcceptance" ADD CONSTRAINT "NdaAcceptance_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "Matter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NdaAcceptance" ADD CONSTRAINT "NdaAcceptance_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "NdaTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "NdaTemplate" ("id", "version", "textHash", "body", "isActive", "createdAt")
VALUES (
    gen_random_uuid(),
    1,
    'd63ed0f773b1c137d2b42cf1f093ed22683fc78d46f8cdca022b1e8fa1e2884c',
    $$DealDesk confidentiality undertaking (placeholder — replace with client-approved legal text before production).

You agree to treat all non-public information made available in this matter as confidential, use it only for evaluating the transaction, and not disclose it except to advisors bound by equivalent obligations.$$,
    true,
    CURRENT_TIMESTAMP
);