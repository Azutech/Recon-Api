-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "narration" TEXT;

-- CreateIndex
CREATE INDEX "Transaction_companyId_paidAt_idx" ON "Transaction"("companyId", "paidAt");

-- CreateIndex
CREATE INDEX "Transaction_companyId_reference_idx" ON "Transaction"("companyId", "reference");

