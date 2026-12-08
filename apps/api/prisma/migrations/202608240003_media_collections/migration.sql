CREATE TYPE "MediaCollection" AS ENUM ('DOCUMENT', 'PHOTO', 'VIDEO', 'BOOK', 'CERTIFICATE');

DROP INDEX IF EXISTS "media_items_recordId_kind_key";

ALTER TABLE "media_items"
  ADD COLUMN "collection" "MediaCollection",
  ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "titleAr" TEXT,
  ADD COLUMN "titleEn" TEXT;

CREATE INDEX "media_items_recordId_sortOrder_idx" ON "media_items"("recordId", "sortOrder");
