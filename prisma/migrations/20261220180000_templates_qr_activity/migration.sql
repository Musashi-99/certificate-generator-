-- AlterEnum
ALTER TYPE "TemplateStatus" ADD VALUE 'INACTIVE';

-- AlterTable
ALTER TABLE "Template" ADD COLUMN     "assetReferences" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "programmeId" TEXT,
ADD COLUMN     "qrEnabled" BOOLEAN;

-- AlterTable
ALTER TABLE "Certificate" ADD COLUMN     "qrEnabled" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Batch" ADD COLUMN     "qrEnabled" BOOLEAN;

-- CreateTable
CREATE TABLE "VerificationEvent" (
    "id" TEXT NOT NULL,
    "certificateNumber" TEXT NOT NULL,
    "labId" TEXT,
    "result" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VerificationEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VerificationEvent_createdAt_idx" ON "VerificationEvent"("createdAt");

-- CreateIndex
CREATE INDEX "VerificationEvent_labId_createdAt_idx" ON "VerificationEvent"("labId", "createdAt");

-- CreateIndex
CREATE INDEX "Template_programmeId_idx" ON "Template"("programmeId");

-- AddForeignKey
ALTER TABLE "Template" ADD CONSTRAINT "Template_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "Programme"("id") ON DELETE SET NULL ON UPDATE CASCADE;

