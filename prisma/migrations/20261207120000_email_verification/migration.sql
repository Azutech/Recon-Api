-- Users who signed up before email verification existed keep access.
UPDATE "User" SET "isVerified" = true;

-- AlterTable
ALTER TABLE "User" ALTER COLUMN "isVerified" SET NOT NULL;

-- AlterTable
ALTER TABLE "Tokens" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0;
