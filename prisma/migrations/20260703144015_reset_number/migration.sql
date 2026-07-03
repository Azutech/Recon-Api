/*
  Warnings:

  - You are about to drop the column `TIN` on the `Company` table. All the data in the column will be lost.
  - You are about to drop the column `rcNumber` on the `Company` table. All the data in the column will be lost.
  - Added the required column `verified` to the `Company` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Company" DROP COLUMN "TIN",
DROP COLUMN "rcNumber",
ADD COLUMN     "verified" BOOLEAN NOT NULL,
ALTER COLUMN "plan" DROP NOT NULL,
ALTER COLUMN "slug" DROP NOT NULL,
ALTER COLUMN "companyLogo" DROP NOT NULL;
