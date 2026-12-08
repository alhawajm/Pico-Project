CREATE TYPE "EntityType" AS ENUM ('INDIVIDUAL', 'FAMILY', 'ORGANISATION', 'MINISTRY');
CREATE TYPE "MediaKind" AS ENUM ('DOCUMENT', 'PHOTO', 'VIDEO');
CREATE TYPE "MediaStatus" AS ENUM ('PROCESSING', 'READY', 'FAILED');
CREATE TYPE "RecordStatus" AS ENUM ('INGESTED', 'VERIFIED', 'PUBLISHED', 'WITHHELD');
CREATE TYPE "BatchStatus" AS ENUM ('RECEIVED', 'VALIDATING', 'PROCESSING', 'COMPLETE', 'FAILED');
CREATE TYPE "AdminRole" AS ENUM ('SUPER_ADMIN', 'CURATOR', 'INGEST_OPERATOR', 'VIEWER');

CREATE TABLE "records" (
  "id" TEXT NOT NULL,
  "externalKey" TEXT NOT NULL,
  "entityType" "EntityType" NOT NULL,
  "displayNameAr" TEXT NOT NULL,
  "displayNameEn" TEXT,
  "nameNormalized" TEXT NOT NULL,
  "regionAr" TEXT,
  "regionEn" TEXT,
  "year" INTEGER,
  "status" "RecordStatus" NOT NULL DEFAULT 'INGESTED',
  "verifiedAt" TIMESTAMP(3),
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "records_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "media_items" (
  "id" TEXT NOT NULL,
  "recordId" TEXT NOT NULL,
  "kind" "MediaKind" NOT NULL,
  "status" "MediaStatus" NOT NULL DEFAULT 'READY',
  "sourceRef" TEXT,
  "storageKey" TEXT,
  "mimeType" TEXT,
  "bytes" INTEGER,
  "checksumSha256" TEXT,
  "cdnPath" TEXT,
  "posterPath" TEXT,
  "pages" INTEGER,
  "width" INTEGER,
  "height" INTEGER,
  "durationSeconds" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "media_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ingest_batches" (
  "id" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "status" "BatchStatus" NOT NULL DEFAULT 'COMPLETE',
  "totals" JSONB NOT NULL,
  "report" JSONB NOT NULL,
  "startedByUserId" TEXT,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  CONSTRAINT "ingest_batches_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "admin_users" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "fullName" TEXT NOT NULL,
  "role" "AdminRole" NOT NULL,
  "mfaSecret" TEXT,
  "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
  "lastLoginAt" TIMESTAMP(3),
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "admin_users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "audit_logs" (
  "id" TEXT NOT NULL,
  "actorId" TEXT,
  "action" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT,
  "before" JSONB,
  "after" JSONB,
  "reason" TEXT,
  "ip" TEXT,
  "userAgent" TEXT,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "records_externalKey_key" ON "records"("externalKey");
CREATE INDEX "records_entityType_idx" ON "records"("entityType");
CREATE INDEX "records_status_idx" ON "records"("status");
CREATE INDEX "records_displayNameAr_idx" ON "records"("displayNameAr");
CREATE INDEX "records_displayNameEn_idx" ON "records"("displayNameEn");

CREATE UNIQUE INDEX "media_items_recordId_kind_key" ON "media_items"("recordId", "kind");
CREATE INDEX "media_items_status_idx" ON "media_items"("status");

CREATE INDEX "ingest_batches_startedAt_idx" ON "ingest_batches"("startedAt");

CREATE UNIQUE INDEX "admin_users_email_key" ON "admin_users"("email");
CREATE INDEX "admin_users_role_idx" ON "admin_users"("role");

CREATE INDEX "audit_logs_targetType_targetId_idx" ON "audit_logs"("targetType", "targetId");
CREATE INDEX "audit_logs_occurredAt_idx" ON "audit_logs"("occurredAt");

ALTER TABLE "media_items"
  ADD CONSTRAINT "media_items_recordId_fkey"
  FOREIGN KEY ("recordId") REFERENCES "records"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
