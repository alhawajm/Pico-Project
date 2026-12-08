import { randomUUID } from "node:crypto";
import type { MultipartFile } from "@fastify/multipart";
import type { FastifyInstance, FastifyReply } from "fastify";
import { MEDIA_KINDS, type AdminMediaItem, type AdminRecord, type BulkMediaManifestItem, type BulkMediaUploadManifest, type BulkMediaUploadReport, type BulkMediaUploadRow, type MediaCleanupRetryReport, type MediaKind } from "@wathiqa/shared-types";
import { bulkMediaUploadManifestSchema, mediaReferenceRequestSchema, mediaRemoveRequestSchema, mediaReorderRequestSchema, mediaStatusUpdateRequestSchema, recordCoverUpdateRequestSchema } from "@wathiqa/validation";
import {
  appendRecordMedia,
  appendAuditLogEntry,
  findAdminMediaAsset,
  findAdminRecord,
  findPublishedMediaAsset,
  listAuditLogs,
  listAdminRecords,
  RecordTransitionError,
  removeRecordMedia,
  reorderRecordMedia,
  setRecordCoverMedia,
  updateRecordMediaStatus
} from "../archive/archive-repository";
import { requireAdminPermission } from "../auth/admin-auth";
import { createSignedMediaUrl, verifyMediaToken } from "./media-signing";
import { deleteStoredDerivative, deleteStoredMedia, MediaValidationError, openStoredMedia, storeUploadedMedia } from "./media-storage";

export async function registerMediaRoutes(app: FastifyInstance) {
  app.get("/admin/media/:id/url", { preHandler: requireAdminPermission("ADMIN_READ") }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const media = await findAdminMediaAsset(id);
    if (!media) {
      return notFound(reply, "Media not found");
    }

    const apiBaseUrl = apiBaseUrlForRequest(request.headers);
    return {
      data: createSignedMediaUrl(media, {
        ...(apiBaseUrl ? { apiBaseUrl } : {}),
        downloadPath: `/v1/admin/media/${encodeURIComponent(id)}/download`
      })
    };
  });

  app.get("/admin/media/:id/download", async (request, reply) => {
    const { id } = request.params as { id: string };
    const query = request.query as { expires?: string; signature?: string };
    if (!query.expires || !query.signature || !verifyMediaToken(id, query.expires, query.signature)) {
      return reply.status(403).send({
        error: { code: "INVALID_MEDIA_SIGNATURE", message: "Media link is invalid or expired" }
      });
    }

    const media = await findAdminMediaAsset(id);
    if (!media) {
      return notFound(reply, "Media not found");
    }

    return deliverMedia(reply, media);
  });

  app.get("/media/:id/url", async (request, reply) => {
    const { id } = request.params as { id: string };
    const media = await findPublishedMediaAsset(id);

    if (!media) {
      return notFound(reply, "Media not found");
    }

    const apiBaseUrl = apiBaseUrlForRequest(request.headers);

    return {
      data: createSignedMediaUrl(media, apiBaseUrl ? { apiBaseUrl } : {})
    };
  });

  app.get("/media/:id/download", async (request, reply) => {
    const { id } = request.params as { id: string };
    const query = request.query as { expires?: string; signature?: string };

    if (!query.expires || !query.signature || !verifyMediaToken(id, query.expires, query.signature)) {
      return reply.status(403).send({
        error: {
          code: "INVALID_MEDIA_SIGNATURE",
          message: "Media link is invalid or expired"
        }
      });
    }

    const media = await findPublishedMediaAsset(id);
    if (!media) {
      return notFound(reply, "Media not found");
    }

    return deliverMedia(reply, media);
  });

  app.post(
    "/admin/records/:id/media/:kind/upload",
    { preHandler: requireAdminPermission("MANAGE_MEDIA") },
    async (request, reply) => {
      const { id, kind: rawKind } = request.params as { id: string; kind: string };
      const kind = parseMediaKind(rawKind);
      if (!kind) {
        return badRequest(reply, "Unsupported media kind");
      }

      const existing = await findAdminRecord(id);
      if (!existing) {
        return notFound(reply, "Record not found");
      }

      const file = await request.file();
      if (!file) {
        return badRequest(reply, "Upload must include one file field");
      }

      try {
        const stored = await storeUploadedMedia({ recordId: id, kind, file });
        const record = await appendRecordMedia(id, kind, { ...stored, status: "READY" }, request.admin?.userId);

        if (!record) {
          return notFound(reply, "Record not found");
        }

        return { data: record };
      } catch (error) {
        if (error instanceof MediaValidationError) {
          return badRequest(reply, error.message);
        }

        throw error;
      }
    }
  );

  app.post(
    "/admin/records/:id/listing-logo/upload",
    { preHandler: requireAdminPermission("MANAGE_MEDIA") },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const existing = await findAdminRecord(id);
      if (!existing) {
        return notFound(reply, "Record not found");
      }

      const file = await request.file();
      if (!file) {
        return badRequest(reply, "Upload must include one image file field");
      }

      try {
        const stored = await storeUploadedMedia({ recordId: id, kind: "PHOTO", file });
        const withLogo = await appendRecordMedia(
          id,
          "PHOTO",
          { ...stored, status: "READY", collection: "LOGO" },
          request.admin?.userId
        );
        const logo = withLogo?.mediaItems
          .filter((item) => item.collection === "LOGO" && item.status === "READY")
          .sort((left, right) => (right.sortOrder ?? 0) - (left.sortOrder ?? 0))[0];

        if (!logo) {
          return notFound(reply, "Uploaded listing image could not be linked");
        }

        const record = await setRecordCoverMedia(
          id,
          { mediaId: logo.id, reason: "Dedicated listing image uploaded and selected" },
          request.admin?.userId
        );
        return { data: record };
      } catch (error) {
        if (error instanceof MediaValidationError || error instanceof RecordTransitionError) {
          return badRequest(reply, error.message);
        }
        throw error;
      }
    }
  );

  app.patch(
    "/admin/records/:id/cover",
    { preHandler: requireAdminPermission("MANAGE_MEDIA") },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = recordCoverUpdateRequestSchema.parse(request.body);
      try {
        const record = await setRecordCoverMedia(id, parsed, request.admin?.userId);
        if (!record) {
          return notFound(reply, "Record not found");
        }
        return { data: record };
      } catch (error) {
        if (error instanceof RecordTransitionError) {
          return badRequest(reply, error.message);
        }
        throw error;
      }
    }
  );

  app.delete(
    "/admin/records/:id/media/items/:mediaId",
    { preHandler: requireAdminPermission("MANAGE_MEDIA") },
    async (request, reply) => {
      const { id, mediaId } = request.params as { id: string; mediaId: string };
      const parsed = mediaRemoveRequestSchema.parse(request.body);
      const existing = await findAdminRecord(id);
      const media = existing?.mediaItems.find((item) => item.id === mediaId);
      if (!existing || !media) return notFound(reply, "Record or media item not found");

      const record = await removeRecordMedia(id, mediaId, parsed, request.admin?.userId);
      if (!record) return notFound(reply, "Record or media item not found");

      let storageCleaned = true;
      try {
        if (media.storageKey) await deleteStoredMedia(media.storageKey);
        if (media.posterPath) await deleteStoredDerivative(media.posterPath);
      } catch {
        storageCleaned = false;
        await appendAuditLogEntry({
          actorId: request.admin?.userId,
          action: "MEDIA_STORAGE_CLEANUP_PENDING",
          targetType: "MEDIA_ITEM",
          targetId: mediaId,
          before: media,
          reason: "Media metadata was removed but storage cleanup must be retried"
        });
      }

      return { data: record, meta: { storageCleaned } };
    }
  );

  app.patch(
    "/admin/records/:id/media/order",
    { preHandler: requireAdminPermission("MANAGE_MEDIA") },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = mediaReorderRequestSchema.parse(request.body);
      try {
        const record = await reorderRecordMedia(id, parsed, request.admin?.userId);
        if (!record) return notFound(reply, "Record not found");
        return { data: record };
      } catch (error) {
        if (error instanceof RecordTransitionError) return badRequest(reply, error.message);
        throw error;
      }
    }
  );

  app.post(
    "/admin/media/storage-cleanup/retry",
    { preHandler: requireAdminPermission("MANAGE_MEDIA") },
    async (request) => {
      const logs = await listAuditLogs();
      const completedAt = new Map<string, number>();
      for (const entry of logs) {
        if (entry.action === "MEDIA_STORAGE_CLEANUP_COMPLETED" && entry.targetId) {
          completedAt.set(entry.targetId, Math.max(completedAt.get(entry.targetId) ?? 0, Date.parse(entry.occurredAt)));
        }
      }
      const pendingEntries = logs.filter((entry) => (
        entry.action === "MEDIA_STORAGE_CLEANUP_PENDING"
        && entry.targetId
        && Date.parse(entry.occurredAt) > (completedAt.get(entry.targetId) ?? 0)
      ));
      const uniquePending = [...new Map(pendingEntries.map((entry) => [entry.targetId, entry])).values()];
      const report: MediaCleanupRetryReport = { pending: uniquePending.length, cleaned: 0, failed: 0 };

      for (const entry of uniquePending) {
        const media = cleanupMediaFromAudit(entry.before);
        if (!media) {
          report.failed += 1;
          continue;
        }
        try {
          if (media.storageKey) await deleteStoredMedia(media.storageKey);
          if (media.posterPath) await deleteStoredDerivative(media.posterPath);
          report.cleaned += 1;
          await appendAuditLogEntry({
            actorId: request.admin?.userId,
            action: "MEDIA_STORAGE_CLEANUP_COMPLETED",
            targetType: "MEDIA_ITEM",
            targetId: entry.targetId,
            before: media,
            reason: "Deferred media storage cleanup completed"
          });
        } catch (error) {
          report.failed += 1;
          await appendAuditLogEntry({
            actorId: request.admin?.userId,
            action: "MEDIA_STORAGE_CLEANUP_RETRY_FAILED",
            targetType: "MEDIA_ITEM",
            targetId: entry.targetId,
            before: media,
            reason: error instanceof Error ? error.message : "Deferred media storage cleanup failed"
          });
        }
      }

      return { data: report };
    }
  );

  app.post(
    "/admin/media/bulk-upload",
    { preHandler: requireAdminPermission("MANAGE_MEDIA") },
    async (request, reply) => {
      let manifest: BulkMediaUploadManifest | undefined;
      let recordsByExternalKey = new Map<string, AdminRecord>();
      const rows: BulkMediaUploadRow[] = [];
      const processedFileNames = new Set<string>();
      const receivedAt = new Date().toISOString();

      for await (const part of request.parts()) {
        if (part.type === "field" && part.fieldname === "manifest") {
          try {
            manifest = parseBulkMediaManifest(part.value);
            const duplicate = firstDuplicateFileName(manifest.items);
            if (duplicate) {
              return badRequest(reply, `Manifest includes duplicate fileName: ${duplicate}`);
            }

            recordsByExternalKey = new Map((await listAdminRecords("ALL")).map((record) => [record.externalKey, record]));
          } catch (error) {
            return badRequest(reply, error instanceof Error ? error.message : "Invalid bulk media manifest");
          }

          continue;
        }

        if (part.type !== "file") {
          continue;
        }

        if (!manifest) {
          await drainMultipartFile(part);
          rows.push({
            fileName: part.filename || part.fieldname,
            status: "FAILED",
            warnings: [],
            errors: ["Bulk upload manifest must be sent before file parts."]
          });
          continue;
        }

        const row = await processBulkMediaFile(part, manifest, recordsByExternalKey, request.admin?.userId);
        rows.push(row);
        processedFileNames.add(row.fileName);
      }

      if (!manifest) {
        return badRequest(reply, "Bulk upload requires a manifest field.");
      }

      for (const item of manifest.items) {
        if (!processedFileNames.has(item.fileName)) {
          rows.push({
            fileName: item.fileName,
            kind: item.kind,
            ...(item.recordId ? { recordId: item.recordId } : {}),
            ...(item.externalKey ? { externalKey: item.externalKey } : {}),
            status: "FAILED",
            warnings: [],
            errors: ["File was not included in upload."]
          });
        }
      }

      const report = toBulkMediaUploadReport({
        source: manifest.source,
        receivedAt,
        rows
      });

      await appendAuditLogEntry({
        actorId: request.admin?.userId,
        action: "BULK_MEDIA_UPLOAD",
        targetType: "MEDIA_BATCH",
        targetId: report.batchId,
        after: report,
        reason: "Bulk media package processed"
      });

      return {
        data: report
      };
    }
  );

  app.post(
    "/admin/records/:id/media/:kind/reference",
    { preHandler: requireAdminPermission("MANAGE_MEDIA") },
    async (request, reply) => {
      const { id, kind: rawKind } = request.params as { id: string; kind: string };
      const kind = parseMediaKind(rawKind);
      if (!kind) {
        return badRequest(reply, "Unsupported media kind");
      }

      const parsed = mediaReferenceRequestSchema.parse(request.body);
      const record = await appendRecordMedia(id, kind, parsed, request.admin?.userId);
      if (!record) {
        return notFound(reply, "Record not found");
      }

      return { data: record };
    }
  );

  app.patch(
    "/admin/records/:id/media/:kind/status",
    { preHandler: requireAdminPermission("MANAGE_MEDIA") },
    async (request, reply) => {
      const { id, kind: rawKind } = request.params as { id: string; kind: string };
      const kind = parseMediaKind(rawKind);
      if (!kind) {
        return badRequest(reply, "Unsupported media kind");
      }

      const parsed = mediaStatusUpdateRequestSchema.parse(request.body);
      const record = await updateRecordMediaStatus(id, kind, parsed, request.admin?.userId);
      if (!record) {
        return notFound(reply, "Record or media item not found");
      }

      return { data: record };
    }
  );
}

function cleanupMediaFromAudit(value: unknown): Pick<AdminMediaItem, "storageKey" | "posterPath"> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const candidate = value as Record<string, unknown>;
  const storageKey = typeof candidate.storageKey === "string" ? candidate.storageKey : undefined;
  const posterPath = typeof candidate.posterPath === "string" ? candidate.posterPath : undefined;
  if (!storageKey && !posterPath) return undefined;
  return { ...(storageKey ? { storageKey } : {}), ...(posterPath ? { posterPath } : {}) };
}

async function deliverMedia(
  reply: FastifyReply,
  media: {
    kind: MediaKind;
    sourceRef?: string | undefined;
    storageKey?: string | undefined;
    mimeType?: string | undefined;
  }
) {
  if (media.sourceRef && isHttpUrl(media.sourceRef) && !media.storageKey) {
    return reply.redirect(media.sourceRef);
  }

  if (!media.storageKey) {
    return notFound(reply, "Stored media object not found");
  }

  try {
    const file = await openStoredMedia(media.storageKey);
    const response = reply
      .header("cache-control", "private, max-age=0, must-revalidate")
      .header("content-type", media.mimeType ?? mimeTypeForKind(media.kind));
    if (file.bytes !== undefined) response.header("content-length", file.bytes);
    return response.send(file.stream);
  } catch {
    return notFound(reply, "Stored media object not found");
  }
}

function parseBulkMediaManifest(value: unknown): BulkMediaUploadManifest {
  const raw = typeof value === "string" ? value : Buffer.isBuffer(value) ? value.toString("utf8") : String(value ?? "");
  const parsed = JSON.parse(raw) as unknown;
  return bulkMediaUploadManifestSchema.parse(parsed);
}

function firstDuplicateFileName(items: BulkMediaManifestItem[]): string | undefined {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.fileName)) {
      return item.fileName;
    }

    seen.add(item.fileName);
  }

  return undefined;
}

async function processBulkMediaFile(
  file: MultipartFile,
  manifest: BulkMediaUploadManifest,
  recordsByExternalKey: Map<string, AdminRecord>,
  actorId?: string
): Promise<BulkMediaUploadRow> {
  const fileName = file.filename.trim();
  const item = manifest.items.find((candidate) => candidate.fileName === fileName);
  if (!item) {
    await drainMultipartFile(file);
    return {
      fileName,
      status: "FAILED",
      warnings: [],
      errors: ["File is not listed in the bulk media manifest."]
    };
  }

  const record = item.recordId ? await findAdminRecord(item.recordId) : item.externalKey ? recordsByExternalKey.get(item.externalKey) : undefined;
  if (!record) {
    await drainMultipartFile(file);
    return {
      fileName,
      kind: item.kind,
      ...(item.recordId ? { recordId: item.recordId } : {}),
      ...(item.externalKey ? { externalKey: item.externalKey } : {}),
      status: "FAILED",
      warnings: [],
      errors: ["Target record was not found."]
    };
  }

  try {
    const stored = await storeUploadedMedia({ recordId: record.id, kind: item.kind, file });
    const updated = await appendRecordMedia(record.id, item.kind, { ...stored, status: "READY", collection: item.collection ?? item.kind }, actorId);
    const media = updated?.mediaItems.find((candidate) =>
      candidate.kind === item.kind && candidate.storageKey === stored.storageKey
    );

    return {
      fileName,
      kind: item.kind,
      recordId: record.id,
      externalKey: record.externalKey,
      status: "UPLOADED",
      ...(media?.id ? { mediaId: media.id } : {}),
      warnings: [],
      errors: []
    };
  } catch (error) {
    return {
      fileName,
      kind: item.kind,
      recordId: record.id,
      externalKey: record.externalKey,
      status: "FAILED",
      warnings: [],
      errors: [error instanceof Error ? error.message : "Media upload failed."]
    };
  }
}

function toBulkMediaUploadReport(input: {
  source: string;
  receivedAt: string;
  rows: BulkMediaUploadRow[];
}): BulkMediaUploadReport {
  const uploaded = input.rows.filter((row) => row.status === "UPLOADED").length;
  const failed = input.rows.filter((row) => row.status === "FAILED").length;
  const warnings = input.rows.reduce((total, row) => total + row.warnings.length, 0);

  return {
    batchId: `media_batch_${randomUUID()}`,
    source: input.source,
    receivedAt: input.receivedAt,
    totals: {
      files: input.rows.length,
      uploaded,
      failed,
      warnings
    },
    rows: input.rows
  };
}

async function drainMultipartFile(file: MultipartFile) {
  for await (const _chunk of file.file) {
    // Consume the stream so multipart processing can continue.
  }
}

function parseMediaKind(value: string): MediaKind | undefined {
  const normalized = value.toLocaleUpperCase("en");
  return MEDIA_KINDS.includes(normalized as MediaKind) ? normalized as MediaKind : undefined;
}

function notFound(reply: FastifyReply, message: string) {
  return reply.status(404).send({
    error: {
      code: "NOT_FOUND",
      message
    }
  });
}

function badRequest(reply: FastifyReply, message: string) {
  return reply.status(400).send({
    error: {
      code: "BAD_REQUEST",
      message
    }
  });
}

function mimeTypeForKind(kind: MediaKind): string {
  if (kind === "DOCUMENT") {
    return "application/pdf";
  }

  if (kind === "PHOTO") {
    return "image/jpeg";
  }

  return "video/mp4";
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function apiBaseUrlForRequest(headers: Record<string, string | string[] | undefined>): string | undefined {
  const host = Array.isArray(headers.host) ? headers.host[0] : headers.host;
  if (!host) {
    return undefined;
  }

  const forwardedProto = Array.isArray(headers["x-forwarded-proto"]) ? headers["x-forwarded-proto"][0] : headers["x-forwarded-proto"];
  const protocol = forwardedProto?.split(",")[0]?.trim() || "http";
  return `${protocol}://${host}`;
}
