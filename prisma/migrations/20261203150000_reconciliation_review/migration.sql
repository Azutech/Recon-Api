-- DropIndex
DROP INDEX "ReconciliationResult_invoiceId_key";

-- AlterTable
ALTER TABLE "ReconciliationResult" ADD COLUMN     "confidence" INTEGER,
ADD COLUMN     "reason" TEXT,
ADD COLUMN     "resolvedBy" TEXT;

-- CreateIndex
CREATE INDEX "Invoice_companyId_status_idx" ON "Invoice"("companyId", "status");

-- CreateIndex
CREATE INDEX "ReconciliationResult_companyId_flagged_idx" ON "ReconciliationResult"("companyId", "flagged");

-- CreateIndex
CREATE INDEX "ReconciliationResult_invoiceId_idx" ON "ReconciliationResult"("invoiceId");

