import { createHash } from "node:crypto";
import type {
  AuditLog as DbAuditLog,
  IngestBatch as DbIngestBatch,
  MediaItem as DbMediaItem,
  Prisma,
  Record as DbRecord
} from "@prisma/client";
import { normalizeArabicName, searchRecords } from "@wathiqa/search";
import type {
  AdminMonitoringSummary,
  AdminMediaItem,
  AdminRecord,
  AdminRecordUpdateRequest,
  AuditLogEntry,
  EntityType,
  IngestBatchReport,
  IngestBatchReportRow,
  IngestManifestRecord,
  Locale,
  MediaKind,
  MediaReferenceRequest,
  MediaRemoveRequest,
  MediaReorderRequest,
  MediaStatus,
  MediaStatusUpdateRequest,
  PublicMediaItem,
  PublicRecord,
  PublicRecordSummary,
  RecordCoverUpdateRequest,
  RecordActionRequest,
  RecordStatus,
  SearchResult
} from "@wathiqa/shared-types";
import { getPrismaClient, isDatabaseConfigured } from "../database/prisma";
import type { MediaDeliveryAsset } from "../media/media-signing";
import * as memoryStore from "./archive-store";
import { RecordTransitionError } from "./archive-store";

export { RecordTransitionError };

const recordStatuses: RecordStatus[] = ["INGESTED", "VERIFIED", "PUBLISHED", "WITHHELD"];
const entityTypes: EntityType[] = ["INDIVIDUAL", "FAMILY", "ORGANISATION", "MINISTRY"];
const mediaOrder: MediaKind[] = ["DOCUMENT", "PHOTO", "VIDEO"];

type DbRecordWithMedia = DbRecord & { mediaItems: DbMediaItem[] };
type DbMediaWithRecord = DbMediaItem & { record: DbRecord };

export async function listPublishedRecords(type: EntityType | "ALL" = "ALL"): Promise<PublicRecordSummary[]> {
  if (!shouldUseDatabase()) {
    return memoryStore.listPublishedRecords(type);
  }

  return listPublishedRecordsFromDatabase(type);
}

export async function searchPublishedRecords(
  query: string,
  type: EntityType | "ALL",
  limit: number,
  locale: Locale = "ar"
): Promise<SearchResult[]> {
  if (!shouldUseDatabase()) {
    return memoryStore.searchPublishedRecords(query, type, limit, locale);
  }

  const records = await listPublishedRecordsFromDatabase(type);
  return searchRecords({
    records,
    query,
    type: "ALL",
    limit,
    locale
  });
}

export async function findPublishedRecord(id: string): Promise<PublicRecord | undefined> {
  if (!shouldUseDatabase()) {
    return memoryStore.findPublishedRecord(id);
  }

  const prisma = getPrismaClient();
  const record = await prisma.record.findFirst({
    where: {
      id,
      status: "PUBLISHED"
    },
    include: {
      mediaItems: true
    }
  });

  return record ? toPublicRecord(record) : undefined;
}

export async function findPublishedMedia(mediaId: string): Promise<PublicMediaItem | undefined> {
  if (!shouldUseDatabase()) {
    return memoryStore.findPublishedMedia(mediaId);
  }

  const prisma = getPrismaClient();
  const media = await prisma.mediaItem.findUnique({
    where: {
      id: mediaId
    },
    include: {
      record: true
    }
  });

  if (!media || media.status !== "READY" || media.record.status !== "PUBLISHED") {
    return undefined;
  }

  return toPublicMediaItem(media);
}

export async function findPublishedMediaAsset(mediaId: string): Promise<MediaDeliveryAsset | undefined> {
  if (!shouldUseDatabase()) {
    return memoryStore.findPublishedMediaAsset(mediaId);
  }

  const prisma = getPrismaClient();
  const media = await prisma.mediaItem.findUnique({
    where: {
      id: mediaId
    },
    include: {
      record: true
    }
  });

  if (!media || media.status !== "READY" || media.record.status !== "PUBLISHED") {
    return undefined;
  }

  return toMediaDeliveryAsset(media);
}

export async function findAdminMediaAsset(mediaId: string): Promise<MediaDeliveryAsset | undefined> {
  if (!shouldUseDatabase()) {
    return memoryStore.findAdminMediaAsset(mediaId);
  }

  const prisma = getPrismaClient();
  const media = await prisma.mediaItem.findUnique({
    where: {
      id: mediaId
    },
    include: {
      record: true
    }
  });

  return media ? toMediaDeliveryAsset(media) : undefined;
}

export async function listAdminRecords(status: RecordStatus | "ALL" = "ALL"): Promise<AdminRecord[]> {
  if (!shouldUseDatabase()) {
    return memoryStore.listAdminRecords(status);
  }

  const prisma = getPrismaClient();
  const records = await prisma.record.findMany({
    where: status === "ALL" ? {} : { status },
    include: {
      mediaItems: true
    },
    orderBy: {
      updatedAt: "desc"
    }
  });

  return records.map(toAdminRecord);
}

export async function findAdminRecord(id: string): Promise<AdminRecord | undefined> {
  if (!shouldUseDatabase()) {
    return memoryStore.findAdminRecord(id);
  }

  const prisma = getPrismaClient();
  const record = await prisma.record.findUnique({
    where: {
      id
    },
    include: {
      mediaItems: true
    }
  });

  return record ? toAdminRecord(record) : undefined;
}

export async function updateRecordMetadata(
  id: string,
  input: AdminRecordUpdateRequest,
  actorId?: string
): Promise<AdminRecord | undefined> {
  if (!shouldUseDatabase()) {
    return memoryStore.updateRecordMetadata(id, input, actorId);
  }

  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const record = await tx.record.findUnique({
      where: { id },
      include: { mediaItems: true }
    });

    if (!record) {
      return undefined;
    }

    if (record.status === "PUBLISHED") {
      throw new RecordTransitionError("Published records must be withheld before editing.");
    }

    const now = new Date();
    const nextStatus = record.status === "VERIFIED" ? "INGESTED" : record.status;
    const updated = await tx.record.update({
      where: { id },
      data: {
        ...(input.entityType !== undefined ? { entityType: input.entityType } : {}),
        ...(input.displayNameAr !== undefined
          ? { displayNameAr: input.displayNameAr, nameNormalized: normalizeArabicName(input.displayNameAr) }
          : {}),
        ...(input.displayNameEn !== undefined ? { displayNameEn: input.displayNameEn || null } : {}),
        ...(input.regionAr !== undefined ? { regionAr: input.regionAr || null } : {}),
        ...(input.regionEn !== undefined ? { regionEn: input.regionEn || null } : {}),
        ...(input.year !== undefined ? { year: input.year } : {}),
        status: nextStatus,
        updatedAt: now,
        ...(nextStatus === "INGESTED" ? { verifiedAt: null, publishedAt: null } : {})
      },
      include: { mediaItems: true }
    });

    await tx.auditLog.create({
      data: {
        id: `audit_${createStableHash(`RECORD_UPDATED:${id}:${now.toISOString()}:${input.reason}`).slice(0, 16)}`,
        ...(actorId ? { actorId } : {}),
        action: "RECORD_UPDATED",
        targetType: "ARCHIVE_RECORD",
        targetId: id,
        before: toRecordMetadataAuditSnapshot(record) as Prisma.InputJsonObject,
        after: toRecordMetadataAuditSnapshot(updated) as Prisma.InputJsonObject,
        reason: input.reason,
        occurredAt: now
      }
    });

    return toAdminRecord(updated);
  });
}

export async function upsertRecordMedia(
  recordId: string,
  kind: MediaKind,
  input: MediaReferenceRequest,
  actorId?: string
): Promise<AdminRecord | undefined> {
  if (!shouldUseDatabase()) {
    return memoryStore.upsertRecordMedia(recordId, kind, input, actorId);
  }

  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const record = await tx.record.findUnique({
      where: {
        id: recordId
      },
      include: {
        mediaItems: true
      }
    });

    if (!record) {
      return undefined;
    }

    const before = record.mediaItems.find((item) => item.kind === kind);
    const storageKey = input.storageKey ?? (isHttpUrl(input.sourceRef) ? null : input.sourceRef);
    const mediaId = `${recordId}_${mediaSuffix(kind)}`;
    const media = await tx.mediaItem.upsert({
      where: {
        id: mediaId
      },
      create: {
        id: mediaId,
        recordId,
        kind,
        collection: input.collection ?? kind,
        status: input.status ?? "READY",
        sourceRef: input.sourceRef,
        storageKey,
        cdnPath: input.cdnPath ?? null,
        posterPath: input.posterPath ?? null,
        mimeType: input.mimeType ?? null,
        bytes: input.bytes ?? null,
        checksumSha256: input.checksumSha256 ?? null,
        width: input.width ?? null,
        height: input.height ?? null,
        durationSeconds: input.durationSeconds ?? null
      },
      update: {
        collection: input.collection ?? kind,
        status: input.status ?? "READY",
        sourceRef: input.sourceRef,
        storageKey,
        cdnPath: input.cdnPath ?? null,
        posterPath: input.posterPath ?? null,
        mimeType: input.mimeType ?? null,
        bytes: input.bytes ?? null,
        checksumSha256: input.checksumSha256 ?? null,
        width: input.width ?? null,
        height: input.height ?? null,
        durationSeconds: input.durationSeconds ?? null
      }
    });

    await tx.auditLog.create({
      data: {
        id: `audit_${createStableHash(`MEDIA_UPSERTED:${media.id}:${new Date().toISOString()}`).slice(0, 16)}`,
        ...(actorId ? { actorId } : {}),
        action: "MEDIA_UPSERTED",
        targetType: "MEDIA_ITEM",
        targetId: media.id,
        ...(before ? { before: toMediaAuditSnapshot(before) as Prisma.InputJsonObject } : {}),
        after: toMediaAuditSnapshot(media) as Prisma.InputJsonObject,
        reason: "Media asset attached or replaced from admin console"
      }
    });

    const updated = await tx.record.findUnique({
      where: {
        id: recordId
      },
      include: {
        mediaItems: true
      }
    });

    return updated ? toAdminRecord(updated) : undefined;
  });
}

export async function appendRecordMedia(
  recordId: string,
  kind: MediaKind,
  input: MediaReferenceRequest,
  actorId?: string
): Promise<AdminRecord | undefined> {
  if (!shouldUseDatabase()) {
    return memoryStore.appendRecordMedia(recordId, kind, input, actorId);
  }

  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const record = await tx.record.findUnique({
      where: { id: recordId },
      include: { mediaItems: true }
    });

    if (!record) {
      return undefined;
    }

    const now = new Date();
    const storageKey = input.storageKey ?? (isHttpUrl(input.sourceRef) ? null : input.sourceRef);
    const mediaId = `media_${createStableHash(`${recordId}:${kind}:${storageKey ?? input.sourceRef}:${now.toISOString()}`).slice(0, 18)}`;
    const media = await tx.mediaItem.create({
      data: {
        id: mediaId,
        recordId,
        kind,
        collection: input.collection ?? kind,
        status: input.status ?? "READY",
        sortOrder: record.mediaItems.reduce((highest, item) => Math.max(highest, item.sortOrder), 0) + 1,
        sourceRef: input.sourceRef,
        storageKey,
        cdnPath: input.cdnPath ?? null,
        posterPath: input.posterPath ?? null,
        mimeType: input.mimeType ?? null,
        bytes: input.bytes ?? null,
        checksumSha256: input.checksumSha256 ?? null,
        width: input.width ?? null,
        height: input.height ?? null,
        durationSeconds: input.durationSeconds ?? null
      }
    });

    await tx.auditLog.create({
      data: {
        id: `audit_${createStableHash(`MEDIA_ADDED:${media.id}:${now.toISOString()}`).slice(0, 16)}`,
        ...(actorId ? { actorId } : {}),
        action: "MEDIA_ADDED",
        targetType: "MEDIA_ITEM",
        targetId: media.id,
        after: toMediaAuditSnapshot(media) as Prisma.InputJsonObject,
        reason: "Media asset added from archive intake"
      }
    });

    const updated = await tx.record.findUnique({
      where: { id: recordId },
      include: { mediaItems: true }
    });

    return updated ? toAdminRecord(updated) : undefined;
  });
}

export async function setRecordCoverMedia(
  recordId: string,
  input: RecordCoverUpdateRequest,
  actorId?: string
): Promise<AdminRecord | undefined> {
  if (!shouldUseDatabase()) {
    return memoryStore.setRecordCoverMedia(recordId, input, actorId);
  }

  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const record = await tx.record.findUnique({
      where: { id: recordId },
      include: { mediaItems: true }
    });

    if (!record) {
      return undefined;
    }

    if (input.mediaId) {
      const media = record.mediaItems.find((item) => item.id === input.mediaId);
      if (!media || media.kind !== "PHOTO" || media.status !== "READY") {
        throw new RecordTransitionError("Listing image must be a ready photo attached to this record.");
      }
    }

    const updated = await tx.record.update({
      where: { id: recordId },
      data: { coverMediaId: input.mediaId },
      include: { mediaItems: true }
    });
    const now = new Date();

    await tx.auditLog.create({
      data: {
        id: `audit_${createStableHash(`RECORD_COVER_UPDATED:${recordId}:${now.toISOString()}`).slice(0, 16)}`,
        ...(actorId ? { actorId } : {}),
        action: "RECORD_COVER_UPDATED",
        targetType: "ARCHIVE_RECORD",
        targetId: recordId,
        before: { coverMediaId: record.coverMediaId } as Prisma.InputJsonObject,
        after: { coverMediaId: input.mediaId } as Prisma.InputJsonObject,
        reason: input.reason,
        occurredAt: now
      }
    });

    return toAdminRecord(updated);
  });
}

export async function removeRecordMedia(
  recordId: string,
  mediaId: string,
  input: MediaRemoveRequest,
  actorId?: string
): Promise<AdminRecord | undefined> {
  if (!shouldUseDatabase()) {
    return memoryStore.removeRecordMedia(recordId, mediaId, input, actorId);
  }

  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const record = await tx.record.findUnique({
      where: { id: recordId },
      include: { mediaItems: true }
    });
    const media = record?.mediaItems.find((item) => item.id === mediaId);
    if (!record || !media) return undefined;

    await tx.mediaItem.delete({ where: { id: mediaId } });
    if (record.coverMediaId === mediaId) {
      await tx.record.update({ where: { id: recordId }, data: { coverMediaId: null } });
    }

    const now = new Date();
    await tx.auditLog.create({
      data: {
        id: `audit_${createStableHash(`MEDIA_REMOVED:${mediaId}:${now.toISOString()}`).slice(0, 16)}`,
        ...(actorId ? { actorId } : {}),
        action: "MEDIA_REMOVED",
        targetType: "MEDIA_ITEM",
        targetId: mediaId,
        before: toMediaAuditSnapshot(media) as Prisma.InputJsonObject,
        reason: input.reason,
        occurredAt: now
      }
    });

    const updated = await tx.record.findUnique({
      where: { id: recordId },
      include: { mediaItems: true }
    });
    return updated ? toAdminRecord(updated) : undefined;
  });
}

export async function reorderRecordMedia(
  recordId: string,
  input: MediaReorderRequest,
  actorId?: string
): Promise<AdminRecord | undefined> {
  if (!shouldUseDatabase()) {
    return memoryStore.reorderRecordMedia(recordId, input, actorId);
  }

  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const record = await tx.record.findUnique({
      where: { id: recordId },
      include: { mediaItems: true }
    });
    if (!record) return undefined;

    const currentIds = record.mediaItems.map((item) => item.id);
    if (!containsExactly(input.orderedMediaIds, currentIds)) {
      throw new RecordTransitionError("Media order must include every attached media item exactly once.");
    }

    const beforeOrder = [...record.mediaItems]
      .sort((left, right) => left.sortOrder - right.sortOrder)
      .map((item) => item.id);
    await Promise.all(input.orderedMediaIds.map((id, index) => tx.mediaItem.update({
      where: { id },
      data: { sortOrder: index + 1 }
    })));

    const now = new Date();
    await tx.auditLog.create({
      data: {
        id: `audit_${createStableHash(`MEDIA_REORDERED:${recordId}:${now.toISOString()}`).slice(0, 16)}`,
        ...(actorId ? { actorId } : {}),
        action: "MEDIA_REORDERED",
        targetType: "ARCHIVE_RECORD",
        targetId: recordId,
        before: { orderedMediaIds: beforeOrder } as Prisma.InputJsonObject,
        after: { orderedMediaIds: input.orderedMediaIds } as Prisma.InputJsonObject,
        reason: input.reason,
        occurredAt: now
      }
    });

    const updated = await tx.record.findUnique({
      where: { id: recordId },
      include: { mediaItems: true }
    });
    return updated ? toAdminRecord(updated) : undefined;
  });
}

export async function updateRecordMediaStatus(
  recordId: string,
  kind: MediaKind,
  input: MediaStatusUpdateRequest,
  actorId?: string
): Promise<AdminRecord | undefined> {
  if (!shouldUseDatabase()) {
    return memoryStore.updateRecordMediaStatus(recordId, kind, input);
  }

  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const record = await tx.record.findUnique({
      where: {
        id: recordId
      },
      include: {
        mediaItems: true
      }
    });

    const before = record?.mediaItems.find((item) => item.kind === kind);

    if (!record || !before) {
      return undefined;
    }

    const media = await tx.mediaItem.update({
      where: {
        id: before.id
      },
      data: {
        status: input.status
      }
    });

    await tx.auditLog.create({
      data: {
        id: `audit_${createStableHash(`MEDIA_STATUS_UPDATED:${media.id}:${new Date().toISOString()}:${input.reason}`).slice(0, 16)}`,
        ...(actorId ? { actorId } : {}),
        action: "MEDIA_STATUS_UPDATED",
        targetType: "MEDIA_ITEM",
        targetId: media.id,
        before: toMediaAuditSnapshot(before) as Prisma.InputJsonObject,
        after: toMediaAuditSnapshot(media) as Prisma.InputJsonObject,
        reason: input.reason
      }
    });

    const updated = await tx.record.findUnique({
      where: {
        id: recordId
      },
      include: {
        mediaItems: true
      }
    });

    return updated ? toAdminRecord(updated) : undefined;
  });
}

export async function verifyRecord(id: string, input: RecordActionRequest): Promise<AdminRecord | undefined> {
  if (!shouldUseDatabase()) {
    return memoryStore.verifyRecord(id, input);
  }

  return transitionRecordStatusInDatabase(id, "VERIFIED", "RECORD_VERIFIED", input, (record) => {
    if (record.status === "PUBLISHED") {
      throw new RecordTransitionError("Published records cannot be moved back to verified.");
    }
  });
}

export async function publishRecord(id: string, input: RecordActionRequest): Promise<AdminRecord | undefined> {
  if (!shouldUseDatabase()) {
    return memoryStore.publishRecord(id, input);
  }

  return transitionRecordStatusInDatabase(id, "PUBLISHED", "RECORD_PUBLISHED", input, (record) => {
    if (record.status !== "VERIFIED" && record.status !== "PUBLISHED") {
      throw new RecordTransitionError("Record must be verified before publishing.");
    }
  });
}

export async function withholdRecord(id: string, input: RecordActionRequest): Promise<AdminRecord | undefined> {
  if (!shouldUseDatabase()) {
    return memoryStore.withholdRecord(id, input);
  }

  return transitionRecordStatusInDatabase(id, "WITHHELD", "RECORD_WITHHELD", input);
}

export async function listAuditLogs(): Promise<AuditLogEntry[]> {
  if (!shouldUseDatabase()) {
    return memoryStore.listAuditLogs();
  }

  const prisma = getPrismaClient();
  const logs = await prisma.auditLog.findMany({
    orderBy: {
      occurredAt: "desc"
    }
  });

  return logs.map(toAuditLogEntry);
}

export async function appendAuditLogEntry(input: {
  actorId?: string | undefined;
  action: string;
  targetType: string;
  targetId?: string | undefined;
  before?: unknown;
  after?: unknown;
  reason?: string | undefined;
}): Promise<AuditLogEntry> {
  if (!shouldUseDatabase()) {
    memoryStore.appendAuditLogEntry(input);
    return memoryStore.listAuditLogs()[0]!;
  }

  const prisma = getPrismaClient();
  const occurredAt = new Date();
  const log = await prisma.auditLog.create({
    data: {
      id: `audit_${createStableHash(`${input.action}:${input.targetType}:${input.targetId ?? "none"}:${occurredAt.toISOString()}`).slice(0, 16)}`,
      ...(input.actorId ? { actorId: input.actorId } : {}),
      action: input.action,
      targetType: input.targetType,
      ...(input.targetId ? { targetId: input.targetId } : {}),
      ...(input.before !== undefined ? { before: input.before as Prisma.InputJsonValue } : {}),
      ...(input.after !== undefined ? { after: input.after as Prisma.InputJsonValue } : {}),
      ...(input.reason ? { reason: input.reason } : {}),
      occurredAt
    }
  });

  return toAuditLogEntry(log);
}

export async function getArchiveMonitoringSummary(): Promise<AdminMonitoringSummary> {
  if (!shouldUseDatabase()) {
    return memoryStore.getArchiveMonitoringSummary();
  }

  const prisma = getPrismaClient();
  const [records, batches, auditTotal, recentAudit] = await Promise.all([
    prisma.record.findMany({
      include: {
        mediaItems: true
      }
    }),
    prisma.ingestBatch.findMany({
      orderBy: {
        startedAt: "desc"
      }
    }),
    prisma.auditLog.count(),
    prisma.auditLog.findMany({
      orderBy: {
        occurredAt: "desc"
      },
      take: 10
    })
  ]);
  const byStatus = createCountMap(recordStatuses);
  const byEntityType = createCountMap(entityTypes);
  let withDocument = 0;
  let withPhoto = 0;
  let withVideo = 0;
  let completeSet = 0;
  let missingAll = 0;

  for (const record of records) {
    byStatus[record.status] += 1;
    byEntityType[record.entityType] += 1;

    const media = mediaAvailability(record.mediaItems, true);
    if (media.document) {
      withDocument += 1;
    }
    if (media.photo) {
      withPhoto += 1;
    }
    if (media.video) {
      withVideo += 1;
    }
    if (media.document && media.photo && media.video) {
      completeSet += 1;
    }
    if (!media.document && !media.photo && !media.video) {
      missingAll += 1;
    }
  }

  const batchReports = batches.map(toIngestBatchReport);
  const ingestionTotals = batchReports.reduce(
    (totals, batch) => ({
      recordsReceived: totals.recordsReceived + batch.totals.records,
      created: totals.created + batch.totals.created,
      updated: totals.updated + batch.totals.updated,
      failed: totals.failed + batch.totals.failed,
      warnings: totals.warnings + batch.totals.warnings
    }),
    {
      recordsReceived: 0,
      created: 0,
      updated: 0,
      failed: 0,
      warnings: 0
    }
  );
  const publishedRecords = records.filter((record) => record.status === "PUBLISHED");
  const lastPublishedAt = publishedRecords
    .map((record) => record.publishedAt ?? record.updatedAt)
    .sort((left, right) => left.getTime() - right.getTime())
    .at(-1)
    ?.toISOString();

  return {
    generatedAt: new Date().toISOString(),
    records: {
      total: records.length,
      byStatus,
      byEntityType,
      pendingReview: byStatus.INGESTED + byStatus.VERIFIED,
      publicRecords: byStatus.PUBLISHED,
      withheldRecords: byStatus.WITHHELD
    },
    media: {
      withDocument,
      withPhoto,
      withVideo,
      completeSet,
      missingAll
    },
    ingestion: {
      batches: batches.length,
      ...ingestionTotals,
      ...(batchReports[0]?.receivedAt ? { latestBatchAt: batchReports[0].receivedAt } : {}),
      recentBatches: batchReports.slice(0, 6)
    },
    audit: {
      total: auditTotal,
      recent: recentAudit.map(toAuditLogEntry)
    },
    readiness: {
      publicArchiveOnline: byStatus.PUBLISHED > 0,
      hasAttractContent: publishedRecords.some((record) => {
        const media = mediaAvailability(record.mediaItems, true);
        return media.document || media.photo || media.video;
      }),
      hasPendingReview: byStatus.INGESTED + byStatus.VERIFIED > 0,
      ...(lastPublishedAt ? { lastPublishedAt } : {})
    }
  };
}

export async function ingestBatch(source: string, manifestRecords: IngestManifestRecord[]): Promise<IngestBatchReport> {
  if (!shouldUseDatabase()) {
    return memoryStore.ingestBatch(source, manifestRecords);
  }

  const prisma = getPrismaClient();
  const receivedAt = new Date();
  const receivedAtIso = receivedAt.toISOString();
  const batchId = `batch_${createStableHash(`${source}:${receivedAtIso}`).slice(0, 16)}`;
  const rows: IngestBatchReportRow[] = [];
  let created = 0;
  let updated = 0;
  let failed = 0;
  let mediaLinked = 0;
  let warningCount = 0;

  for (const manifestRecord of manifestRecords) {
    try {
      const warnings = collectWarnings(manifestRecord);
      const mediaRefs = mediaRefsFromManifest(manifestRecord);
      const now = new Date();

      const result = await prisma.$transaction(async (tx) => {
        const existing = await tx.record.findUnique({
          where: {
            externalKey: manifestRecord.externalKey
          }
        });
        const recordId = existing?.id ?? `rec_${createStableHash(manifestRecord.externalKey).slice(0, 18)}`;
        const record = await tx.record.upsert({
          where: {
            externalKey: manifestRecord.externalKey
          },
          create: {
            id: recordId,
            externalKey: manifestRecord.externalKey,
            entityType: manifestRecord.entityType,
            displayNameAr: manifestRecord.displayNameAr,
            displayNameEn: manifestRecord.displayNameEn ?? null,
            nameNormalized: normalizeArabicName(manifestRecord.displayNameAr),
            regionAr: manifestRecord.regionAr ?? null,
            regionEn: manifestRecord.regionEn ?? null,
            year: manifestRecord.year ?? null,
            status: "INGESTED",
            createdAt: now,
            updatedAt: now
          },
          update: {
            entityType: manifestRecord.entityType,
            displayNameAr: manifestRecord.displayNameAr,
            displayNameEn: manifestRecord.displayNameEn ?? null,
            nameNormalized: normalizeArabicName(manifestRecord.displayNameAr),
            regionAr: manifestRecord.regionAr ?? null,
            regionEn: manifestRecord.regionEn ?? null,
            year: manifestRecord.year ?? null,
            updatedAt: now
          }
        });

        await tx.mediaItem.deleteMany({
          where: {
            recordId: record.id
          }
        });

        for (const media of mediaDataForRefs(record.id, mediaRefs, now)) {
          await tx.mediaItem.create({
            data: media
          });
        }

        return {
          existing,
          record
        };
      });

      if (result.existing) {
        updated += 1;
      } else {
        created += 1;
      }

      mediaLinked += Object.keys(mediaRefs).length;
      warningCount += warnings.length;
      rows.push({
        externalKey: manifestRecord.externalKey,
        status: result.existing ? "UPDATED" : "CREATED",
        recordId: result.record.id,
        warnings,
        errors: []
      });
    } catch (error) {
      failed += 1;
      rows.push({
        externalKey: manifestRecord.externalKey,
        status: "FAILED",
        warnings: [],
        errors: [error instanceof Error ? error.message : "Unknown ingestion failure"]
      });
    }
  }

  const report: IngestBatchReport = {
    batchId,
    mode: "COMMIT",
    source,
    receivedAt: receivedAtIso,
    totals: {
      records: manifestRecords.length,
      created,
      updated,
      failed,
      mediaLinked,
      warnings: warningCount
    },
    rows
  };

  await prisma.ingestBatch.create({
    data: {
      id: batchId,
      source,
      status: "COMPLETE",
      totals: report.totals as Prisma.InputJsonValue,
      report: report as unknown as Prisma.InputJsonValue,
      startedAt: receivedAt,
      finishedAt: new Date()
    }
  });

  return report;
}

export async function dryRunIngestBatch(source: string, manifestRecords: IngestManifestRecord[]): Promise<IngestBatchReport> {
  if (!shouldUseDatabase()) {
    return memoryStore.dryRunIngestBatch(source, manifestRecords);
  }

  const prisma = getPrismaClient();
  const receivedAt = new Date().toISOString();
  const batchId = `dry_${createStableHash(`${source}:${receivedAt}`).slice(0, 16)}`;
  const externalKeys = [...new Set(manifestRecords.map((record) => record.externalKey))];
  const normalizedNames = [...new Set(manifestRecords.map((record) => normalizeArabicName(record.displayNameAr)))];
  const existingRecords = await prisma.record.findMany({
    where: {
      OR: [
        {
          externalKey: {
            in: externalKeys
          }
        },
        {
          nameNormalized: {
            in: normalizedNames
          }
        }
      ]
    }
  });
  const existingByExternalKey = new Map(existingRecords.map((record) => [record.externalKey, record]));
  const seenExternalKeys = new Set<string>();
  const rows: IngestBatchReportRow[] = [];
  let created = 0;
  let updated = 0;
  let failed = 0;
  let mediaLinked = 0;
  let warningCount = 0;

  for (const manifestRecord of manifestRecords) {
    try {
      const existing = existingByExternalKey.get(manifestRecord.externalKey);
      const isDuplicateInManifest = seenExternalKeys.has(manifestRecord.externalKey);
      const wouldUpdate = Boolean(existing || isDuplicateInManifest);
      const mediaRefs = mediaRefsFromManifest(manifestRecord);
      const warnings = [
        ...collectWarnings(manifestRecord),
        ...collectMigrationWarnings(manifestRecord, {
          duplicateInManifest: isDuplicateInManifest,
          possibleNameDuplicate: findPossibleNameDuplicate(manifestRecord, existingRecords)
        })
      ];
      const recordId = existing?.id ?? `rec_${createStableHash(manifestRecord.externalKey).slice(0, 18)}`;

      if (wouldUpdate) {
        updated += 1;
      } else {
        created += 1;
      }

      seenExternalKeys.add(manifestRecord.externalKey);
      mediaLinked += Object.keys(mediaRefs).length;
      warningCount += warnings.length;
      rows.push({
        externalKey: manifestRecord.externalKey,
        status: wouldUpdate ? "WOULD_UPDATE" : "WOULD_CREATE",
        recordId,
        warnings,
        errors: []
      });
    } catch (error) {
      failed += 1;
      rows.push({
        externalKey: manifestRecord.externalKey,
        status: "FAILED",
        warnings: [],
        errors: [error instanceof Error ? error.message : "Unknown dry-run validation failure"]
      });
    }
  }

  return {
    batchId,
    mode: "DRY_RUN",
    source,
    receivedAt,
    totals: {
      records: manifestRecords.length,
      created,
      updated,
      failed,
      mediaLinked,
      warnings: warningCount
    },
    rows
  };
}

export async function listIngestBatches(): Promise<IngestBatchReport[]> {
  if (!shouldUseDatabase()) {
    return memoryStore.listIngestBatches();
  }

  const prisma = getPrismaClient();
  const batches = await prisma.ingestBatch.findMany({
    orderBy: {
      startedAt: "desc"
    }
  });

  return batches.map(toIngestBatchReport);
}

export async function resetArchiveForTests() {
  memoryStore.resetArchiveForTests();

  if (!shouldUseDatabase()) {
    return;
  }

  const prisma = getPrismaClient();
  await prisma.$transaction([
    prisma.auditLog.deleteMany(),
    prisma.ingestBatch.deleteMany(),
    prisma.mediaItem.deleteMany(),
    prisma.record.deleteMany()
  ]);
}

async function listPublishedRecordsFromDatabase(type: EntityType | "ALL"): Promise<PublicRecordSummary[]> {
  const prisma = getPrismaClient();
  const records = await prisma.record.findMany({
    where: {
      status: "PUBLISHED",
      ...(type === "ALL" ? {} : { entityType: type })
    },
    include: {
      mediaItems: true
    },
    orderBy: {
      displayNameAr: "asc"
    }
  });

  return records.map((record) => toPublicSummary(record, true));
}

async function transitionRecordStatusInDatabase(
  id: string,
  status: RecordStatus,
  action: string,
  input: RecordActionRequest,
  validate?: (record: DbRecordWithMedia) => void
): Promise<AdminRecord | undefined> {
  const reason = input.reason.trim();
  if (!reason) {
    throw new RecordTransitionError("A reason is required for record status changes.");
  }

  const prisma = getPrismaClient();
  return prisma.$transaction(async (tx) => {
    const record = await tx.record.findUnique({
      where: {
        id
      },
      include: {
        mediaItems: true
      }
    });

    if (!record) {
      return undefined;
    }

    validate?.(record);

    const now = new Date();
    const updated = await tx.record.update({
      where: {
        id
      },
      data: {
        status,
        updatedAt: now,
        ...(status === "VERIFIED" || status === "PUBLISHED" ? { verifiedAt: record.verifiedAt ?? now } : {}),
        ...(status === "PUBLISHED" ? { publishedAt: record.publishedAt ?? now } : {})
      },
      include: {
        mediaItems: true
      }
    });

    await tx.auditLog.create({
      data: {
        id: `audit_${createStableHash(`${action}:${updated.id}:${now.toISOString()}:${reason}`).slice(0, 16)}`,
        ...(input.actorId ? { actorId: input.actorId } : {}),
        action,
        targetType: "ARCHIVE_RECORD",
        targetId: updated.id,
        before: toAuditSnapshot(record) as Prisma.InputJsonObject,
        after: toAuditSnapshot(updated) as Prisma.InputJsonObject,
        reason,
        occurredAt: now
      }
    });

    return toAdminRecord(updated);
  });
}

function shouldUseDatabase(): boolean {
  if (!isDatabaseConfigured()) {
    return false;
  }

  if (process.env.WATHIQA_ARCHIVE_STORE === "memory") {
    return false;
  }

  if ((process.env.NODE_ENV === "test" || process.env.VITEST) && process.env.WATHIQA_TEST_DATABASE !== "1") {
    return false;
  }

  return true;
}

function toPublicRecord(record: DbRecordWithMedia): PublicRecord {
  return {
    ...toPublicSummary(record, true),
    status: "PUBLISHED",
    mediaItems: buildMediaItems(record.mediaItems, true)
  };
}

function toPublicSummary(record: DbRecordWithMedia, readyOnly: boolean): PublicRecordSummary {
  const availableMedia = readyOnly ? record.mediaItems.filter((item) => item.status === "READY") : record.mediaItems;
  const documentMedia = availableMedia
    .filter((item) => item.status === "READY" && item.kind === "DOCUMENT" && item.collection === "DOCUMENT")
    .sort((left, right) => left.sortOrder - right.sortOrder)[0];
  const explicitCover = record.coverMediaId
    ? availableMedia.find((item) => item.id === record.coverMediaId && item.kind === "PHOTO")
    : undefined;
  const fallbackCover = [...availableMedia]
    .filter((item) => item.collection !== "LOGO")
    .sort((left, right) => {
      const photoPriority = Number(right.kind === "PHOTO") - Number(left.kind === "PHOTO");
      return photoPriority || left.sortOrder - right.sortOrder;
    })[0];
  const coverMedia = explicitCover ?? fallbackCover;
  return {
    id: record.id,
    entityType: record.entityType,
    displayNameAr: record.displayNameAr,
    ...(record.displayNameEn ? { displayNameEn: record.displayNameEn } : {}),
    ...(record.regionAr ? { regionAr: record.regionAr } : {}),
    ...(record.regionEn ? { regionEn: record.regionEn } : {}),
    ...(record.year ? { year: record.year } : {}),
    media: mediaAvailability(record.mediaItems, readyOnly),
    ...(coverMedia ? { coverMediaId: coverMedia.id } : {}),
    ...(documentMedia ? { documentMediaId: documentMedia.id } : {})
  };
}

function toAdminRecord(record: DbRecordWithMedia): AdminRecord {
  return {
    ...toPublicSummary(record, false),
    externalKey: record.externalKey,
    status: record.status,
    nameNormalized: record.nameNormalized,
    mediaItems: buildMediaItems(record.mediaItems, false),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    ...(record.verifiedAt ? { verifiedAt: record.verifiedAt.toISOString() } : {}),
    ...(record.publishedAt ? { publishedAt: record.publishedAt.toISOString() } : {})
  };
}

function mediaAvailability(mediaItems: DbMediaItem[], readyOnly: boolean) {
  const nonLogoItems = mediaItems.filter((item) => item.collection !== "LOGO");
  const items = readyOnly ? nonLogoItems.filter((item) => item.status === "READY") : nonLogoItems;
  return {
    document: items.some((item) => item.kind === "DOCUMENT"),
    photo: items.some((item) => item.kind === "PHOTO"),
    video: items.some((item) => item.kind === "VIDEO")
  };
}

function buildMediaItems(mediaItems: DbMediaItem[], readyOnly: true): PublicMediaItem[];
function buildMediaItems(mediaItems: DbMediaItem[], readyOnly: false): AdminMediaItem[];
function buildMediaItems(mediaItems: DbMediaItem[], readyOnly: boolean): PublicMediaItem[] | AdminMediaItem[] {
  return mediaItems
    .filter((item) => (!readyOnly || item.status === "READY") && (!readyOnly || item.collection !== "LOGO"))
    .sort((left, right) => left.sortOrder - right.sortOrder || mediaOrder.indexOf(left.kind) - mediaOrder.indexOf(right.kind))
    .map((item) => readyOnly ? toPublicMediaItem(item) : toAdminMediaItem(item));
}

function toPublicMediaItem(media: DbMediaItem | DbMediaWithRecord): PublicMediaItem {
  const titles = mediaTitles[media.kind];
  return {
    id: media.id,
    kind: media.kind,
    status: media.status as MediaStatus,
    titleAr: media.titleAr ?? titles.titleAr,
    titleEn: media.titleEn ?? titles.titleEn,
    ...(media.collection ? { collection: media.collection } : {}),
    sortOrder: media.sortOrder,
    ...(media.mimeType ? { mimeType: media.mimeType } : {}),
    ...(media.posterPath ? { posterUrl: toCdnUrl(media.posterPath) } : {})
  };
}

function toAdminMediaItem(media: DbMediaItem): AdminMediaItem {
  return {
    ...toPublicMediaItem(media),
    ...(media.sourceRef ? { sourceRef: media.sourceRef } : {}),
    ...(media.storageKey ? { storageKey: media.storageKey } : {}),
    ...(media.cdnPath ? { cdnPath: media.cdnPath } : {}),
    ...(media.mimeType ? { mimeType: media.mimeType } : {}),
    ...(media.bytes ? { bytes: media.bytes } : {}),
    ...(media.checksumSha256 ? { checksumSha256: media.checksumSha256 } : {}),
    ...(media.posterPath ? { posterPath: media.posterPath } : {}),
    ...(media.width ? { width: media.width } : {}),
    ...(media.height ? { height: media.height } : {}),
    ...(media.durationSeconds ? { durationSeconds: media.durationSeconds } : {}),
    updatedAt: media.updatedAt.toISOString()
  };
}

function containsExactly(candidate: string[], expected: string[]) {
  return candidate.length === expected.length
    && new Set(candidate).size === candidate.length
    && candidate.every((id) => expected.includes(id));
}

const mediaTitles: Record<MediaKind, { titleAr: string; titleEn: string }> = {
  DOCUMENT: {
    titleAr: "\u0627\u0644\u0648\u062b\u064a\u0642\u0629 \u0627\u0644\u0645\u0648\u0642\u0639\u0629",
    titleEn: "Signed pledge document"
  },
  PHOTO: {
    titleAr: "\u0635\u0648\u0631\u0629 \u0645\u0631\u0627\u0633\u0645 \u0627\u0644\u062a\u0648\u0642\u064a\u0639",
    titleEn: "Signing photograph"
  },
  VIDEO: {
    titleAr: "\u0641\u064a\u062f\u064a\u0648 \u0645\u0631\u0627\u0633\u0645 \u0627\u0644\u062a\u0648\u0642\u064a\u0639",
    titleEn: "Signing ceremony video"
  }
};

function toCdnUrl(path: string): string {
  const baseUrl = process.env.CDN_BASE_URL;
  if (!baseUrl) {
    return path;
  }

  return `${baseUrl.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
}

function mediaRefsFromManifest(record: IngestManifestRecord): Partial<Record<"document" | "photo" | "video", string>> {
  return {
    ...(record.documentRef ? { document: record.documentRef } : {}),
    ...(record.photoRef ? { photo: record.photoRef } : {}),
    ...(record.videoRef ? { video: record.videoRef } : {})
  };
}

function mediaDataForRefs(
  recordId: string,
  mediaRefs: Partial<Record<"document" | "photo" | "video", string>>,
  now: Date
): Prisma.MediaItemCreateInput[] {
  return Object.entries(mediaRefs).map(([suffix, sourceRef]) => ({
    id: `${recordId}_${suffix}`,
    record: {
      connect: {
        id: recordId
      }
    },
    kind: mediaKindForSuffix(suffix),
    status: "READY",
    sourceRef,
    storageKey: sourceRef,
    createdAt: now,
    updatedAt: now
  }));
}

function mediaKindForSuffix(suffix: string): MediaKind {
  if (suffix === "document") {
    return "DOCUMENT";
  }

  if (suffix === "photo") {
    return "PHOTO";
  }

  return "VIDEO";
}

function mediaSuffix(kind: MediaKind): "document" | "photo" | "video" {
  if (kind === "DOCUMENT") {
    return "document";
  }

  if (kind === "PHOTO") {
    return "photo";
  }

  return "video";
}

function toMediaDeliveryAsset(media: DbMediaWithRecord): MediaDeliveryAsset {
  return {
    id: media.id,
    kind: media.kind,
    ...(media.sourceRef ? { sourceRef: media.sourceRef } : {}),
    ...(media.storageKey ? { storageKey: media.storageKey } : {}),
    ...(media.cdnPath ? { cdnPath: media.cdnPath } : {}),
    ...(media.mimeType ? { mimeType: media.mimeType } : {})
  };
}

function toMediaAuditSnapshot(media: DbMediaItem) {
  return {
    id: media.id,
    recordId: media.recordId,
    kind: media.kind,
    status: media.status,
    ...(media.sourceRef ? { sourceRef: media.sourceRef } : {}),
    ...(media.storageKey ? { storageKey: media.storageKey } : {}),
    ...(media.cdnPath ? { cdnPath: media.cdnPath } : {}),
    ...(media.mimeType ? { mimeType: media.mimeType } : {}),
    ...(media.bytes ? { bytes: media.bytes } : {}),
    ...(media.checksumSha256 ? { checksumSha256: media.checksumSha256 } : {})
  };
}

function collectWarnings(record: IngestManifestRecord): string[] {
  const warnings: string[] = [];
  if (!record.documentRef && !record.photoRef && !record.videoRef) {
    warnings.push("No media references supplied");
  }
  if (!record.displayNameEn) {
    warnings.push("English/transliteration name is missing");
  }
  return warnings;
}

function collectMigrationWarnings(
  record: IngestManifestRecord,
  context: {
    duplicateInManifest: boolean;
    possibleNameDuplicate?: DbRecord | undefined;
  }
): string[] {
  const warnings: string[] = [];

  if (context.duplicateInManifest) {
    warnings.push("Duplicate externalKey appears earlier in this manifest; the later row will update the same record");
  }

  if (context.possibleNameDuplicate && context.possibleNameDuplicate.externalKey !== record.externalKey) {
    warnings.push(`Possible duplicate name match with externalKey ${context.possibleNameDuplicate.externalKey}`);
  }

  return warnings;
}

function findPossibleNameDuplicate(record: IngestManifestRecord, candidates: DbRecord[]): DbRecord | undefined {
  const normalizedName = normalizeArabicName(record.displayNameAr);
  return candidates.find((candidate) => {
    return candidate.entityType === record.entityType && candidate.nameNormalized === normalizedName && candidate.externalKey !== record.externalKey;
  });
}

function toAuditLogEntry(log: DbAuditLog): AuditLogEntry {
  return {
    id: log.id,
    ...(log.actorId ? { actorId: log.actorId } : {}),
    action: log.action,
    targetType: log.targetType,
    ...(log.targetId ? { targetId: log.targetId } : {}),
    ...(log.before === null ? {} : { before: log.before }),
    ...(log.after === null ? {} : { after: log.after }),
    ...(log.reason ? { reason: log.reason } : {}),
    occurredAt: log.occurredAt.toISOString()
  };
}

function toAuditSnapshot(record: DbRecord) {
  return {
    id: record.id,
    externalKey: record.externalKey,
    status: record.status,
    updatedAt: record.updatedAt.toISOString(),
    ...(record.verifiedAt ? { verifiedAt: record.verifiedAt.toISOString() } : {}),
    ...(record.publishedAt ? { publishedAt: record.publishedAt.toISOString() } : {})
  };
}

function toRecordMetadataAuditSnapshot(record: DbRecord) {
  return {
    ...toAuditSnapshot(record),
    entityType: record.entityType,
    displayNameAr: record.displayNameAr,
    displayNameEn: record.displayNameEn,
    regionAr: record.regionAr,
    regionEn: record.regionEn,
    year: record.year
  };
}

function toIngestBatchReport(batch: DbIngestBatch): IngestBatchReport {
  const report = batch.report;
  if (isIngestBatchReport(report)) {
    return {
      batchId: report.batchId,
      mode: report.mode ?? "COMMIT",
      source: report.source,
      receivedAt: report.receivedAt,
      totals: report.totals,
      rows: report.rows
    };
  }

  return {
    batchId: batch.id,
    mode: "COMMIT",
    source: batch.source,
    receivedAt: batch.startedAt.toISOString(),
    totals: isIngestBatchTotals(batch.totals)
      ? batch.totals
      : {
          records: 0,
          created: 0,
          updated: 0,
          failed: 0,
          mediaLinked: 0,
          warnings: 0
        },
    rows: []
  };
}

function isIngestBatchReport(value: unknown): value is IngestBatchReport {
  return Boolean(
    value &&
      typeof value === "object" &&
      "batchId" in value &&
      "source" in value &&
      "receivedAt" in value &&
      "totals" in value &&
      "rows" in value
  );
}

function isIngestBatchTotals(value: unknown): value is IngestBatchReport["totals"] {
  return Boolean(
    value &&
      typeof value === "object" &&
      "records" in value &&
      "created" in value &&
      "updated" in value &&
      "failed" in value &&
      "mediaLinked" in value &&
      "warnings" in value
  );
}

function createCountMap<const T extends string>(values: readonly T[]): Record<T, number> {
  return Object.fromEntries(values.map((value) => [value, 0])) as Record<T, number>;
}

function createStableHash(input: string): string {
  return createHash("sha1").update(input).digest("hex");
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
