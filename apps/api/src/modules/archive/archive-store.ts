import { createHash } from "node:crypto";
import { normalizeArabicName, searchRecords, type SearchableRecord } from "@wathiqa/search";
import type {
  AdminMediaItem,
  AdminMonitoringSummary,
  AdminRecord,
  AdminRecordUpdateRequest,
  AuditLogEntry,
  EntityType,
  IngestBatchReport,
  IngestBatchReportRow,
  IngestManifestRecord,
  Locale,
  MediaCollection,
  MediaKind,
  MediaReferenceRequest,
  MediaRemoveRequest,
  MediaReorderRequest,
  MediaStatusUpdateRequest,
  PublicMediaItem,
  PublicRecord,
  PublicRecordSummary,
  RecordCoverUpdateRequest,
  RecordActionRequest,
  RecordStatus,
  SearchResult
} from "@wathiqa/shared-types";
import { sourceArchiveRecords, type SourceArchiveRecord } from "../../data/resilience-source-catalog";

const recordStatuses: RecordStatus[] = ["INGESTED", "VERIFIED", "PUBLISHED", "WITHHELD"];
const entityTypes: EntityType[] = ["INDIVIDUAL", "FAMILY", "ORGANISATION", "MINISTRY"];

interface InternalArchiveRecord extends SearchableRecord {
  externalKey: string;
  status: RecordStatus;
  nameNormalized: string;
  mediaRefs: {
    document?: string;
    photo?: string;
    video?: string;
  };
  supplementalMedia?: InternalArchiveMediaItem[];
  mediaSortOrder?: string[];
  coverMediaId?: string;
  createdAt: string;
  updatedAt: string;
  verifiedAt?: string;
  publishedAt?: string;
}

interface InternalArchiveMediaItem {
  id: string;
  kind: MediaKind;
  collection: MediaCollection;
  titleAr: string;
  titleEn: string;
  sortOrder: number;
  sourceRef: string;
  storageKey: string;
  mimeType: string;
  bytes?: number;
  checksumSha256?: string;
  posterPath?: string;
  width?: number;
  height?: number;
  durationSeconds?: number;
  sourcePath?: readonly string[];
  status: "READY";
}

export class RecordTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RecordTransitionError";
  }
}

const demoSeedRecords: InternalArchiveRecord[] = [
  createSeedRecord({
    id: "rec_mohamed_hawaj_001",
    externalKey: "seed-mohamed-hawaj-001",
    entityType: "INDIVIDUAL",
    displayNameAr: "محمد الحواج",
    displayNameEn: "Mohamed Al Hawaj",
    regionAr: "المنامة",
    regionEn: "Manama",
    year: 2026,
    status: "PUBLISHED",
    mediaRefs: {
      document: "seed/mohamed-hawaj/document.pdf",
      photo: "seed/mohamed-hawaj/photo.jpg",
      video: "seed/mohamed-hawaj/video.mp4"
    }
  }),
  createSeedRecord({
    id: "rec_al_hawaj_family",
    externalKey: "seed-al-hawaj-family",
    entityType: "FAMILY",
    displayNameAr: "عائلة الحواج",
    displayNameEn: "Al Hawaj Family",
    regionAr: "المحرق",
    regionEn: "Muharraq",
    year: 2026,
    status: "PUBLISHED",
    mediaRefs: {
      document: "seed/al-hawaj-family/document.pdf",
      photo: "seed/al-hawaj-family/photo.jpg"
    }
  }),
  createSeedRecord({
    id: "rec_unpublished_guard",
    externalKey: "seed-unpublished-guard",
    entityType: "ORGANISATION",
    displayNameAr: "سجل غير منشور",
    displayNameEn: "Unpublished Guard Record",
    regionAr: "المنامة",
    regionEn: "Manama",
    year: 2026,
    status: "VERIFIED",
    mediaRefs: {
      document: "seed/private/document.pdf",
      photo: "seed/private/photo.jpg",
      video: "seed/private/video.mp4"
    }
  })
];

const includeDemoRecords = process.env.NODE_ENV === "test" || process.env.WATHIQA_INCLUDE_DEMO_DATA === "1";
const includeSourceRecords = process.env.NODE_ENV !== "test" || process.env.WATHIQA_INCLUDE_SOURCE_DATA === "1";
const seedRecords: InternalArchiveRecord[] = [
  ...(includeDemoRecords ? demoSeedRecords : []),
  ...(includeSourceRecords ? sourceArchiveRecords.map(createSourceArchiveRecord) : [])
];

let records: InternalArchiveRecord[] = [...seedRecords];
const batches: IngestBatchReport[] = [];
const auditLogs: AuditLogEntry[] = [];

export function listPublishedRecords(type: EntityType | "ALL" = "ALL") {
  return records.filter((record) => {
    if (record.status !== "PUBLISHED") {
      return false;
    }

    return type === "ALL" || record.entityType === type;
  });
}

export function searchPublishedRecords(query: string, type: EntityType | "ALL", limit: number, locale: Locale = "ar"): SearchResult[] {
  return searchRecords({
    records: listPublishedRecords(type).map(toPublicSummary),
    query,
    type: "ALL",
    limit,
    locale
  });
}

export function findPublishedRecord(id: string): PublicRecord | undefined {
  const record = records.find((item) => item.id === id && item.status === "PUBLISHED");
  if (!record) {
    return undefined;
  }

  return {
    ...toPublicSummary(record),
    status: "PUBLISHED",
    mediaItems: buildMediaItems(record).filter((item) => item.collection !== "LOGO")
  };
}

export function findPublishedMedia(mediaId: string): PublicMediaItem | undefined {
  for (const record of listPublishedRecords("ALL")) {
    const media = buildMediaItems(record).find((item) => item.id === mediaId);
    if (media) {
      return media;
    }
  }

  return undefined;
}

export function findPublishedMediaAsset(mediaId: string):
  | { id: string; kind: MediaKind; sourceRef?: string; storageKey?: string; mimeType?: string }
  | undefined {
  for (const record of listPublishedRecords("ALL")) {
    const supplemental = record.supplementalMedia?.find((item) => item.id === mediaId);
    if (supplemental) {
      return {
        id: supplemental.id,
        kind: supplemental.kind,
        sourceRef: supplemental.sourceRef,
        storageKey: supplemental.storageKey,
        mimeType: supplemental.mimeType
      };
    }

    const slots: Array<{ slot: "document" | "photo" | "video"; kind: MediaKind; mimeType: string }> = [
      { slot: "document", kind: "DOCUMENT", mimeType: "application/pdf" },
      { slot: "photo", kind: "PHOTO", mimeType: "image/jpeg" },
      { slot: "video", kind: "VIDEO", mimeType: "video/mp4" }
    ];

    for (const definition of slots) {
      const sourceRef = record.mediaRefs[definition.slot];
      if (`${record.id}_${definition.slot}` === mediaId && sourceRef && record.media[definition.slot]) {
        return {
          id: mediaId,
          kind: definition.kind,
          sourceRef,
          storageKey: sourceRef,
          mimeType: definition.mimeType
        };
      }
    }
  }

  return undefined;
}

export function findAdminMediaAsset(mediaId: string):
  | { id: string; kind: MediaKind; sourceRef?: string; storageKey?: string; mimeType?: string }
  | undefined {
  for (const record of records) {
    const supplemental = record.supplementalMedia?.find((item) => item.id === mediaId);
    if (supplemental) {
      return {
        id: supplemental.id,
        kind: supplemental.kind,
        sourceRef: supplemental.sourceRef,
        storageKey: supplemental.storageKey,
        mimeType: supplemental.mimeType
      };
    }

    const slots: Array<{ slot: "document" | "photo" | "video"; kind: MediaKind; mimeType: string }> = [
      { slot: "document", kind: "DOCUMENT", mimeType: "application/pdf" },
      { slot: "photo", kind: "PHOTO", mimeType: "image/jpeg" },
      { slot: "video", kind: "VIDEO", mimeType: "video/mp4" }
    ];

    for (const definition of slots) {
      const sourceRef = record.mediaRefs[definition.slot];
      if (`${record.id}_${definition.slot}` === mediaId && sourceRef) {
        return {
          id: mediaId,
          kind: definition.kind,
          sourceRef,
          storageKey: sourceRef,
          mimeType: definition.mimeType
        };
      }
    }
  }

  return undefined;
}

export function listAdminRecords(status: RecordStatus | "ALL" = "ALL"): AdminRecord[] {
  return records
    .filter((record) => status === "ALL" || record.status === status)
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .map(toAdminRecord);
}

export function findAdminRecord(id: string): AdminRecord | undefined {
  const record = records.find((item) => item.id === id);
  return record ? toAdminRecord(record) : undefined;
}

export function updateRecordMetadata(
  id: string,
  input: AdminRecordUpdateRequest,
  actorId?: string
): AdminRecord | undefined {
  const index = records.findIndex((item) => item.id === id);
  const record = records[index];
  if (!record) {
    return undefined;
  }

  if (record.status === "PUBLISHED") {
    throw new RecordTransitionError("Published records must be withheld before editing.");
  }

  const nextStatus = record.status === "VERIFIED" ? "INGESTED" : record.status;
  const nextRecord: InternalArchiveRecord = {
    ...record,
    status: nextStatus,
    updatedAt: new Date().toISOString()
  };

  if (input.entityType !== undefined) {
    nextRecord.entityType = input.entityType;
  }
  if (input.displayNameAr !== undefined) {
    nextRecord.displayNameAr = input.displayNameAr;
    nextRecord.nameNormalized = normalizeArabicName(input.displayNameAr);
  }
  assignOptionalText(nextRecord, "displayNameEn", input.displayNameEn);
  assignOptionalText(nextRecord, "regionAr", input.regionAr);
  assignOptionalText(nextRecord, "regionEn", input.regionEn);
  if (input.year !== undefined) {
    if (input.year === null) {
      delete nextRecord.year;
    } else {
      nextRecord.year = input.year;
    }
  }
  if (nextStatus === "INGESTED") {
    delete nextRecord.verifiedAt;
    delete nextRecord.publishedAt;
  }

  records[index] = nextRecord;
  appendAuditLog("RECORD_UPDATED", record, nextRecord, {
    reason: input.reason,
    ...(actorId ? { actorId } : {})
  });
  return toAdminRecord(nextRecord);
}

function assignOptionalText(
  record: InternalArchiveRecord,
  key: "displayNameEn" | "regionAr" | "regionEn",
  value: string | null | undefined
) {
  if (value === undefined) {
    return;
  }

  if (value === null || value === "") {
    delete record[key];
  } else {
    record[key] = value;
  }
}

export function upsertRecordMedia(id: string, kind: MediaKind, input: MediaReferenceRequest, actorId?: string): AdminRecord | undefined {
  const index = records.findIndex((item) => item.id === id);
  const record = records[index];
  if (!record) {
    return undefined;
  }

  const slot = mediaSlot(kind);
  const now = new Date().toISOString();
  const nextRecord: InternalArchiveRecord = {
    ...record,
    mediaRefs: {
      ...record.mediaRefs,
      [slot]: input.storageKey ?? input.sourceRef
    },
    media: {
      ...record.media,
      [slot]: input.status !== "FAILED"
    },
    updatedAt: now
  };

  records[index] = nextRecord;
  appendMediaAuditLog("MEDIA_UPSERTED", record, nextRecord, "Media asset attached or replaced from admin console", actorId);
  return toAdminRecord(nextRecord);
}

export function appendRecordMedia(id: string, kind: MediaKind, input: MediaReferenceRequest, actorId?: string): AdminRecord | undefined {
  const index = records.findIndex((item) => item.id === id);
  const record = records[index];
  if (!record) {
    return undefined;
  }

  const now = new Date().toISOString();
  const titles = mediaTitlesFor(kind);
  const currentItems = record.supplementalMedia ?? [];
  const mediaId = `media_${createStableHash(`${id}:${kind}:${input.storageKey ?? input.sourceRef}:${now}`).slice(0, 18)}`;
  const nextRecord: InternalArchiveRecord = {
    ...record,
    supplementalMedia: [
      ...currentItems,
      {
        id: mediaId,
        kind,
        collection: input.collection ?? kind,
        status: "READY",
        titleAr: titles.ar,
        titleEn: titles.en,
        sortOrder: currentItems.reduce((highest, item) => Math.max(highest, item.sortOrder), 0) + 1,
        sourceRef: input.sourceRef,
        storageKey: input.storageKey ?? input.sourceRef,
        mimeType: input.mimeType ?? "application/octet-stream",
        ...(input.bytes ? { bytes: input.bytes } : {}),
        ...(input.checksumSha256 ? { checksumSha256: input.checksumSha256 } : {}),
        ...(input.posterPath ? { posterPath: input.posterPath } : {}),
        ...(input.width ? { width: input.width } : {}),
        ...(input.height ? { height: input.height } : {}),
        ...(input.durationSeconds ? { durationSeconds: input.durationSeconds } : {})
      }
    ],
    media: input.collection === "LOGO"
      ? record.media
      : { ...record.media, [mediaSlot(kind)]: input.status !== "FAILED" },
    updatedAt: now
  };

  records[index] = nextRecord;
  appendMediaAuditLog("MEDIA_ADDED", record, nextRecord, "Media asset added from archive intake", actorId);
  return toAdminRecord(nextRecord);
}

export function setRecordCoverMedia(
  id: string,
  input: RecordCoverUpdateRequest,
  actorId?: string
): AdminRecord | undefined {
  const index = records.findIndex((item) => item.id === id);
  const record = records[index];
  if (!record) {
    return undefined;
  }

  if (input.mediaId) {
    const media = buildMediaItems(record).find((item) => item.id === input.mediaId);
    if (!media || media.kind !== "PHOTO" || media.status !== "READY") {
      throw new RecordTransitionError("Listing image must be a ready photo attached to this record.");
    }
  }

  const { coverMediaId: _currentCover, ...recordWithoutCover } = record;
  const nextRecord: InternalArchiveRecord = {
    ...recordWithoutCover,
    ...(input.mediaId ? { coverMediaId: input.mediaId } : {}),
    updatedAt: new Date().toISOString()
  };
  records[index] = nextRecord;
  appendAuditLog("RECORD_COVER_UPDATED", record, nextRecord, {
    reason: input.reason,
    ...(actorId ? { actorId } : {})
  });
  return toAdminRecord(nextRecord);
}

export function removeRecordMedia(
  id: string,
  mediaId: string,
  input: MediaRemoveRequest,
  actorId?: string
): AdminRecord | undefined {
  const index = records.findIndex((item) => item.id === id);
  const record = records[index];
  if (!record) return undefined;

  const attached = buildMediaItems(record).find((item) => item.id === mediaId);
  if (!attached) return undefined;

  const mediaRefs = { ...record.mediaRefs };
  const media = { ...record.media };
  if (mediaId === `${record.id}_document`) {
    delete mediaRefs.document;
    media.document = false;
  } else if (mediaId === `${record.id}_photo`) {
    delete mediaRefs.photo;
    media.photo = false;
  } else if (mediaId === `${record.id}_video`) {
    delete mediaRefs.video;
    media.video = false;
  }

  const { coverMediaId: currentCover, ...withoutCover } = record;
  const supplementalMedia = (record.supplementalMedia ?? []).filter((item) => item.id !== mediaId);
  media.document = Boolean(mediaRefs.document) || supplementalMedia.some((item) => item.kind === "DOCUMENT" && item.collection !== "LOGO");
  media.photo = Boolean(mediaRefs.photo) || supplementalMedia.some((item) => item.kind === "PHOTO" && item.collection !== "LOGO");
  media.video = Boolean(mediaRefs.video) || supplementalMedia.some((item) => item.kind === "VIDEO" && item.collection !== "LOGO");
  const nextRecord: InternalArchiveRecord = {
    ...withoutCover,
    ...(currentCover && currentCover !== mediaId ? { coverMediaId: currentCover } : {}),
    mediaRefs,
    media,
    supplementalMedia,
    ...(record.mediaSortOrder ? { mediaSortOrder: record.mediaSortOrder.filter((itemId) => itemId !== mediaId) } : {}),
    updatedAt: new Date().toISOString()
  };
  records[index] = nextRecord;
  appendAuditLog("MEDIA_REMOVED", record, nextRecord, {
    reason: input.reason,
    ...(actorId ? { actorId } : {})
  });
  return toAdminRecord(nextRecord);
}

export function reorderRecordMedia(
  id: string,
  input: MediaReorderRequest,
  actorId?: string
): AdminRecord | undefined {
  const index = records.findIndex((item) => item.id === id);
  const record = records[index];
  if (!record) return undefined;

  const currentIds = buildMediaItems(record).map((item) => item.id);
  if (
    input.orderedMediaIds.length !== currentIds.length
    || new Set(input.orderedMediaIds).size !== input.orderedMediaIds.length
    || !input.orderedMediaIds.every((mediaId) => currentIds.includes(mediaId))
  ) {
    throw new RecordTransitionError("Media order must include every attached media item exactly once.");
  }

  const order = new Map(input.orderedMediaIds.map((mediaId, mediaIndex) => [mediaId, mediaIndex + 1]));
  const nextRecord: InternalArchiveRecord = {
    ...record,
    supplementalMedia: (record.supplementalMedia ?? []).map((item) => ({
      ...item,
      sortOrder: order.get(item.id) ?? item.sortOrder
    })),
    mediaSortOrder: [...input.orderedMediaIds],
    updatedAt: new Date().toISOString()
  };
  records[index] = nextRecord;
  appendAuditLog("MEDIA_REORDERED", record, nextRecord, {
    reason: input.reason,
    ...(actorId ? { actorId } : {})
  });
  return toAdminRecord(nextRecord);
}

export function updateRecordMediaStatus(
  id: string,
  kind: MediaKind,
  input: MediaStatusUpdateRequest
): AdminRecord | undefined {
  const index = records.findIndex((item) => item.id === id);
  const record = records[index];
  if (!record || !record.mediaRefs[mediaSlot(kind)]) {
    return undefined;
  }

  const slot = mediaSlot(kind);
  const nextRecord: InternalArchiveRecord = {
    ...record,
    media: {
      ...record.media,
      [slot]: input.status === "READY"
    },
    updatedAt: new Date().toISOString()
  };

  records[index] = nextRecord;
  appendMediaAuditLog("MEDIA_STATUS_UPDATED", record, nextRecord, input.reason);
  return toAdminRecord(nextRecord);
}

export function verifyRecord(id: string, input: RecordActionRequest): AdminRecord | undefined {
  const record = records.find((item) => item.id === id);
  if (!record) {
    return undefined;
  }

  if (record.status === "PUBLISHED") {
    throw new RecordTransitionError("Published records cannot be moved back to verified.");
  }

  return transitionRecordStatus(record, "VERIFIED", "RECORD_VERIFIED", input);
}

export function publishRecord(id: string, input: RecordActionRequest): AdminRecord | undefined {
  const record = records.find((item) => item.id === id);
  if (!record) {
    return undefined;
  }

  if (record.status !== "VERIFIED" && record.status !== "PUBLISHED") {
    throw new RecordTransitionError("Record must be verified before publishing.");
  }

  return transitionRecordStatus(record, "PUBLISHED", "RECORD_PUBLISHED", input);
}

export function withholdRecord(id: string, input: RecordActionRequest): AdminRecord | undefined {
  const record = records.find((item) => item.id === id);
  if (!record) {
    return undefined;
  }

  return transitionRecordStatus(record, "WITHHELD", "RECORD_WITHHELD", input);
}

export function listAuditLogs(): AuditLogEntry[] {
  return auditLogs;
}

export function appendAuditLogEntry(input: {
  actorId?: string | undefined;
  action: string;
  targetType: string;
  targetId?: string | undefined;
  before?: unknown;
  after?: unknown;
  reason?: string | undefined;
}) {
  const occurredAt = new Date().toISOString();
  auditLogs.unshift({
    id: `audit_${createStableHash(`${input.action}:${input.targetType}:${input.targetId ?? "none"}:${occurredAt}`).slice(0, 16)}`,
    ...(input.actorId ? { actorId: input.actorId } : {}),
    action: input.action,
    targetType: input.targetType,
    ...(input.targetId ? { targetId: input.targetId } : {}),
    ...(input.before !== undefined ? { before: input.before } : {}),
    ...(input.after !== undefined ? { after: input.after } : {}),
    ...(input.reason ? { reason: input.reason } : {}),
    occurredAt
  });
}

export function getArchiveMonitoringSummary(): AdminMonitoringSummary {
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

    if (record.media.document) {
      withDocument += 1;
    }
    if (record.media.photo) {
      withPhoto += 1;
    }
    if (record.media.video) {
      withVideo += 1;
    }
    if (record.media.document && record.media.photo && record.media.video) {
      completeSet += 1;
    }
    if (!record.media.document && !record.media.photo && !record.media.video) {
      missingAll += 1;
    }
  }

  const ingestionTotals = batches.reduce(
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
    .sort()
    .at(-1);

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
      ...(batches[0]?.receivedAt ? { latestBatchAt: batches[0].receivedAt } : {}),
      recentBatches: batches.slice(0, 6)
    },
    audit: {
      total: auditLogs.length,
      recent: auditLogs.slice(0, 10)
    },
    readiness: {
      publicArchiveOnline: byStatus.PUBLISHED > 0,
      hasAttractContent: publishedRecords.some((record) => record.media.document || record.media.photo || record.media.video),
      hasPendingReview: byStatus.INGESTED + byStatus.VERIFIED > 0,
      ...(lastPublishedAt ? { lastPublishedAt } : {})
    }
  };
}

export function ingestBatch(source: string, manifestRecords: IngestManifestRecord[]): IngestBatchReport {
  const receivedAt = new Date().toISOString();
  const batchId = `batch_${createStableHash(`${source}:${receivedAt}`).slice(0, 16)}`;
  const rows: IngestBatchReportRow[] = [];
  let created = 0;
  let updated = 0;
  let failed = 0;
  let mediaLinked = 0;
  let warningCount = 0;

  for (const manifestRecord of manifestRecords) {
    try {
      const existingIndex = records.findIndex((record) => record.externalKey === manifestRecord.externalKey);
      const existing = existingIndex >= 0 ? records[existingIndex] : undefined;
      const warnings = collectWarnings(manifestRecord);
      const now = new Date().toISOString();
      const mediaRefs = {
        ...(manifestRecord.documentRef ? { document: manifestRecord.documentRef } : {}),
        ...(manifestRecord.photoRef ? { photo: manifestRecord.photoRef } : {}),
        ...(manifestRecord.videoRef ? { video: manifestRecord.videoRef } : {})
      };

      const nextRecord: InternalArchiveRecord = {
        id: existing?.id ?? `rec_${createStableHash(manifestRecord.externalKey).slice(0, 18)}`,
        externalKey: manifestRecord.externalKey,
        entityType: manifestRecord.entityType,
        displayNameAr: manifestRecord.displayNameAr,
        ...(manifestRecord.displayNameEn ? { displayNameEn: manifestRecord.displayNameEn } : {}),
        ...(manifestRecord.regionAr ? { regionAr: manifestRecord.regionAr } : {}),
        ...(manifestRecord.regionEn ? { regionEn: manifestRecord.regionEn } : {}),
        ...(manifestRecord.year ? { year: manifestRecord.year } : {}),
        status: existing?.status ?? "INGESTED",
        nameNormalized: normalizeArabicName(manifestRecord.displayNameAr),
        media: {
          document: Boolean(mediaRefs.document),
          photo: Boolean(mediaRefs.photo),
          video: Boolean(mediaRefs.video)
        },
        mediaRefs,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        ...(existing?.verifiedAt ? { verifiedAt: existing.verifiedAt } : {}),
        ...(existing?.publishedAt ? { publishedAt: existing.publishedAt } : {})
      };

      if (existingIndex >= 0) {
        records[existingIndex] = nextRecord;
        updated += 1;
      } else {
        records.push(nextRecord);
        created += 1;
      }

      mediaLinked += Object.keys(mediaRefs).length;
      warningCount += warnings.length;
      rows.push({
        externalKey: manifestRecord.externalKey,
        status: existing ? "UPDATED" : "CREATED",
        recordId: nextRecord.id,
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

  batches.unshift(report);
  return report;
}

export function dryRunIngestBatch(source: string, manifestRecords: IngestManifestRecord[]): IngestBatchReport {
  const receivedAt = new Date().toISOString();
  const batchId = `dry_${createStableHash(`${source}:${receivedAt}`).slice(0, 16)}`;
  const rows: IngestBatchReportRow[] = [];
  const seenExternalKeys = new Set<string>();
  let created = 0;
  let updated = 0;
  let failed = 0;
  let mediaLinked = 0;
  let warningCount = 0;

  for (const manifestRecord of manifestRecords) {
    try {
      const existing = records.find((record) => record.externalKey === manifestRecord.externalKey);
      const isDuplicateInManifest = seenExternalKeys.has(manifestRecord.externalKey);
      const wouldUpdate = Boolean(existing || isDuplicateInManifest);
      const mediaRefs = mediaRefsFromManifest(manifestRecord);
      const warnings = [
        ...collectWarnings(manifestRecord),
        ...collectMigrationWarnings(manifestRecord, {
          duplicateInManifest: isDuplicateInManifest,
          possibleNameDuplicate: findPossibleNameDuplicate(manifestRecord)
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

export function listIngestBatches(): IngestBatchReport[] {
  return batches;
}

export function resetArchiveForTests() {
  records = [...seedRecords];
  batches.splice(0, batches.length);
  auditLogs.splice(0, auditLogs.length);
}

function toPublicSummary(record: InternalArchiveRecord): PublicRecordSummary {
  const coverMediaId = resolveCoverMediaId(record);
  const documentMediaId = buildMediaItems(record).find((item) =>
    item.status === "READY"
      && item.kind === "DOCUMENT"
      && item.collection === "DOCUMENT"
  )?.id;
  return {
    id: record.id,
    entityType: record.entityType,
    displayNameAr: record.displayNameAr,
    ...(record.displayNameEn ? { displayNameEn: record.displayNameEn } : {}),
    ...(record.regionAr ? { regionAr: record.regionAr } : {}),
    ...(record.regionEn ? { regionEn: record.regionEn } : {}),
    ...(record.year ? { year: record.year } : {}),
    media: record.media,
    ...(coverMediaId ? { coverMediaId } : {}),
    ...(documentMediaId ? { documentMediaId } : {})
  };
}

function toAdminRecord(record: InternalArchiveRecord): AdminRecord {
  return {
    ...toPublicSummary(record),
    externalKey: record.externalKey,
    status: record.status,
    nameNormalized: record.nameNormalized,
    mediaItems: buildMediaItems(record),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    ...(record.verifiedAt ? { verifiedAt: record.verifiedAt } : {}),
    ...(record.publishedAt ? { publishedAt: record.publishedAt } : {})
  };
}

function transitionRecordStatus(
  record: InternalArchiveRecord,
  status: RecordStatus,
  action: string,
  input: RecordActionRequest
): AdminRecord {
  const reason = input.reason.trim();
  if (!reason) {
    throw new RecordTransitionError("A reason is required for record status changes.");
  }

  const now = new Date().toISOString();
  const nextRecord: InternalArchiveRecord = {
    ...record,
    status,
    updatedAt: now,
    ...(status === "VERIFIED" || status === "PUBLISHED" ? { verifiedAt: record.verifiedAt ?? now } : {}),
    ...(status === "PUBLISHED" ? { publishedAt: record.publishedAt ?? now } : {})
  };
  const index = records.findIndex((item) => item.id === record.id);
  records[index] = nextRecord;
  appendAuditLog(action, record, nextRecord, { ...input, reason });
  return toAdminRecord(nextRecord);
}

function appendAuditLog(
  action: string,
  before: InternalArchiveRecord,
  after: InternalArchiveRecord,
  input: RecordActionRequest
) {
  const occurredAt = new Date().toISOString();
  auditLogs.unshift({
    id: `audit_${createStableHash(`${action}:${after.id}:${occurredAt}:${input.reason}`).slice(0, 16)}`,
    ...(input.actorId ? { actorId: input.actorId } : {}),
    action,
    targetType: "ARCHIVE_RECORD",
    targetId: after.id,
    before: toAuditSnapshot(before),
    after: toAuditSnapshot(after),
    reason: input.reason,
    occurredAt
  });
}

function appendMediaAuditLog(
  action: string,
  before: InternalArchiveRecord,
  after: InternalArchiveRecord,
  reason: string,
  actorId?: string
) {
  const occurredAt = new Date().toISOString();
  auditLogs.unshift({
    id: `audit_${createStableHash(`${action}:${after.id}:${occurredAt}:${reason}`).slice(0, 16)}`,
    ...(actorId ? { actorId } : {}),
    action,
    targetType: "MEDIA_ITEM",
    targetId: after.id,
    before: toAuditSnapshot(before),
    after: toAuditSnapshot(after),
    reason,
    occurredAt
  });
}

function toAuditSnapshot(record: InternalArchiveRecord) {
  return {
    id: record.id,
    externalKey: record.externalKey,
    status: record.status,
    updatedAt: record.updatedAt,
    ...(record.coverMediaId ? { coverMediaId: record.coverMediaId } : {}),
    ...(record.verifiedAt ? { verifiedAt: record.verifiedAt } : {}),
    ...(record.publishedAt ? { publishedAt: record.publishedAt } : {})
  };
}

function resolveCoverMediaId(record: InternalArchiveRecord): string | undefined {
  const items = buildMediaItems(record);
  if (record.coverMediaId && items.some((item) => item.id === record.coverMediaId && item.kind === "PHOTO" && item.status === "READY")) {
    return record.coverMediaId;
  }

  return items
    .filter((item) => item.collection !== "LOGO")
    .sort((left, right) => {
      const photoPriority = Number(right.kind === "PHOTO") - Number(left.kind === "PHOTO");
      return photoPriority || (left.sortOrder ?? 0) - (right.sortOrder ?? 0);
    })[0]?.id;
}

function createCountMap<const T extends string>(values: readonly T[]): Record<T, number> {
  return Object.fromEntries(values.map((value) => [value, 0])) as Record<T, number>;
}

function buildMediaItems(record: InternalArchiveRecord): AdminMediaItem[] {
  const explicitOrder = new Map((record.mediaSortOrder ?? []).map((mediaId, index) => [mediaId, index + 1]));
  const definitions: Array<{
    enabled: boolean;
    suffix: string;
    kind: MediaKind;
    collection: MediaCollection;
    titleAr: string;
    titleEn: string;
  }> = [
    {
      enabled: Boolean(record.mediaRefs.document),
      suffix: "document",
      kind: "DOCUMENT",
      collection: "DOCUMENT",
      titleAr: "الوثيقة الموقعة",
      titleEn: "Signed pledge document"
    },
    {
      enabled: Boolean(record.mediaRefs.photo),
      suffix: "photo",
      kind: "PHOTO",
      collection: "PHOTO",
      titleAr: "صورة مراسم التوقيع",
      titleEn: "Signing photograph"
    },
    {
      enabled: Boolean(record.mediaRefs.video),
      suffix: "video",
      kind: "VIDEO",
      collection: "VIDEO",
      titleAr: "فيديو مراسم التوقيع",
      titleEn: "Signing ceremony video"
    }
  ];

  const primaryItems: AdminMediaItem[] = definitions
    .filter((definition) => definition.enabled)
    .map((definition) => {
      const id = `${record.id}_${definition.suffix}`;
      return {
        id,
        kind: definition.kind,
        collection: definition.collection,
        status: "READY" as const,
        titleAr: definition.titleAr,
        titleEn: definition.titleEn,
        ...(explicitOrder.has(id) ? { sortOrder: explicitOrder.get(id) } : {})
      };
    });

  const supplementalItems: AdminMediaItem[] = (record.supplementalMedia ?? []).map((media) => ({
    id: media.id,
    kind: media.kind,
    status: media.status,
    titleAr: media.titleAr,
    titleEn: media.titleEn,
    collection: media.collection,
    sortOrder: explicitOrder.get(media.id) ?? media.sortOrder,
    mimeType: media.mimeType,
    sourceRef: media.sourceRef,
    storageKey: media.storageKey,
    ...(media.bytes ? { bytes: media.bytes } : {}),
    ...(media.checksumSha256 ? { checksumSha256: media.checksumSha256 } : {}),
    ...(media.posterPath ? { posterPath: media.posterPath, posterUrl: media.posterPath } : {}),
    ...(media.width ? { width: media.width } : {}),
    ...(media.height ? { height: media.height } : {}),
    ...(media.durationSeconds ? { durationSeconds: media.durationSeconds } : {})
  }));

  return [...primaryItems, ...supplementalItems].sort((left, right) => (left.sortOrder ?? 0) - (right.sortOrder ?? 0));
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
    possibleNameDuplicate?: InternalArchiveRecord | undefined;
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

function findPossibleNameDuplicate(record: IngestManifestRecord): InternalArchiveRecord | undefined {
  const normalizedName = normalizeArabicName(record.displayNameAr);
  return records.find((candidate) => {
    return candidate.entityType === record.entityType && candidate.nameNormalized === normalizedName && candidate.externalKey !== record.externalKey;
  });
}

function mediaRefsFromManifest(record: IngestManifestRecord): Partial<Record<"document" | "photo" | "video", string>> {
  return {
    ...(record.documentRef ? { document: record.documentRef } : {}),
    ...(record.photoRef ? { photo: record.photoRef } : {}),
    ...(record.videoRef ? { video: record.videoRef } : {})
  };
}

function createSeedRecord(input: {
  id: string;
  externalKey: string;
  entityType: EntityType;
  displayNameAr: string;
  displayNameEn?: string;
  regionAr?: string;
  regionEn?: string;
  year?: number;
  status: RecordStatus;
  mediaRefs: InternalArchiveRecord["mediaRefs"];
  supplementalMedia?: InternalArchiveMediaItem[];
  coverMediaId?: string;
}): InternalArchiveRecord {
  const timestamp = new Date("2026-07-07T00:00:00.000Z").toISOString();
  return {
    id: input.id,
    externalKey: input.externalKey,
    entityType: input.entityType,
    displayNameAr: input.displayNameAr,
    ...(input.displayNameEn ? { displayNameEn: input.displayNameEn } : {}),
    ...(input.regionAr ? { regionAr: input.regionAr } : {}),
    ...(input.regionEn ? { regionEn: input.regionEn } : {}),
    ...(input.year ? { year: input.year } : {}),
    status: input.status,
    nameNormalized: normalizeArabicName(input.displayNameAr),
    media: {
      document: Boolean(input.mediaRefs.document || input.supplementalMedia?.some((item) => item.kind === "DOCUMENT")),
      photo: Boolean(input.mediaRefs.photo || input.supplementalMedia?.some((item) => item.kind === "PHOTO")),
      video: Boolean(input.mediaRefs.video || input.supplementalMedia?.some((item) => item.kind === "VIDEO"))
    },
    mediaRefs: input.mediaRefs,
    ...(input.supplementalMedia ? { supplementalMedia: input.supplementalMedia } : {}),
    ...(input.coverMediaId ? { coverMediaId: input.coverMediaId } : {}),
    createdAt: timestamp,
    updatedAt: timestamp
  };
}

function createSourceArchiveRecord(source: SourceArchiveRecord): InternalArchiveRecord {
  return createSeedRecord({
    id: source.id,
    externalKey: source.externalKey,
    entityType: source.entityType,
    displayNameAr: source.displayNameAr,
    displayNameEn: source.displayNameEn,
    status: source.status,
    mediaRefs: {},
    supplementalMedia: source.mediaItems.map((item) => ({ ...item, status: "READY" })),
    coverMediaId: source.coverMediaId
  });
}

function createStableHash(input: string): string {
  return createHash("sha1").update(input).digest("hex");
}

function mediaTitlesFor(kind: MediaKind): { ar: string; en: string } {
  if (kind === "DOCUMENT") {
    return { ar: "الوثيقة الموقعة", en: "Signed pledge document" };
  }

  if (kind === "PHOTO") {
    return { ar: "صورة مراسم التوقيع", en: "Signing photograph" };
  }

  return { ar: "فيديو مراسم التوقيع", en: "Signing ceremony video" };
}

function mediaSlot(kind: MediaKind): "document" | "photo" | "video" {
  if (kind === "DOCUMENT") {
    return "document";
  }

  if (kind === "PHOTO") {
    return "photo";
  }

  return "video";
}
