ALTER TYPE "MediaCollection" ADD VALUE 'LOGO';

ALTER TABLE "records"
  ADD COLUMN "coverMediaId" TEXT;
