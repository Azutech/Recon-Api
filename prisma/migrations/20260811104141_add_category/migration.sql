/*
  Warnings:

  - Added the required column `category` to the `Invoice` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "category" TEXT NOT NULL;
