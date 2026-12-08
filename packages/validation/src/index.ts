import { z } from "zod";
import { ADMIN_ROLES, ENTITY_TYPES, MEDIA_COLLECTIONS, MEDIA_KINDS, MEDIA_STATUSES, MUSEUM_SCREEN_KINDS, RECORD_STATUSES } from "@wathiqa/shared-types";

export const localeSchema = z.enum(["ar", "en"]);
export const entityTypeSchema = z.enum(ENTITY_TYPES);
export const mediaKindSchema = z.enum(MEDIA_KINDS);
export const mediaCollectionSchema = z.enum(MEDIA_COLLECTIONS);
export const mediaStatusSchema = z.enum(MEDIA_STATUSES);
export const recordStatusSchema = z.enum(RECORD_STATUSES);
export const adminRoleSchema = z.enum(ADMIN_ROLES);
export const museumScreenKindSchema = z.enum(MUSEUM_SCREEN_KINDS);

export const museumDisplayHeartbeatSchema = z.object({
  instanceId: z.string().trim().min(8).max(160),
  screen: museumScreenKindSchema,
  locale: localeSchema,
  route: z.string().trim().startsWith("/").max(240)
});

export const museumBookPageSchema = z.object({
  bookPageIndex: z.number().int().nonnegative()
});

export const searchQuerySchema = z.object({
  q: z.string().trim().max(160).default(""),
  type: z.union([entityTypeSchema, z.literal("ALL")]).default("ALL"),
  locale: localeSchema.default("ar"),
  all: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50)
});

export const ingestManifestRecordSchema = z.object({
  externalKey: z.string().min(1),
  entityType: entityTypeSchema,
  displayNameAr: z.string().min(1),
  displayNameEn: z.string().optional(),
  regionAr: z.string().optional(),
  regionEn: z.string().optional(),
  year: z.coerce.number().int().min(1900).max(2200).optional(),
  documentRef: z.string().optional(),
  photoRef: z.string().optional(),
  videoRef: z.string().optional()
});

export const ingestBatchRequestSchema = z.object({
  source: z.string().min(1).default("manual-json"),
  records: z.array(ingestManifestRecordSchema).min(1).max(1000)
});

export const adminRecordsQuerySchema = z.object({
  status: z.union([recordStatusSchema, z.literal("ALL")]).default("ALL")
});

export const recordActionRequestSchema = z.object({
  reason: z.string().trim().min(1),
  actorId: z.string().trim().min(1).optional()
});

export const adminRecordUpdateRequestSchema = z
  .object({
    entityType: entityTypeSchema.optional(),
    displayNameAr: z.string().trim().min(1).max(200).optional(),
    displayNameEn: z.string().trim().max(200).nullable().optional(),
    regionAr: z.string().trim().max(160).nullable().optional(),
    regionEn: z.string().trim().max(160).nullable().optional(),
    year: z.number().int().min(1900).max(2200).nullable().optional(),
    reason: z.string().trim().min(3).max(500)
  })
  .refine(
    (input) =>
      input.entityType !== undefined ||
      input.displayNameAr !== undefined ||
      input.displayNameEn !== undefined ||
      input.regionAr !== undefined ||
      input.regionEn !== undefined ||
      input.year !== undefined,
    { message: "At least one record field is required." }
  );

export const mediaReferenceRequestSchema = z.object({
  sourceRef: z.string().trim().min(1),
  status: mediaStatusSchema.default("READY"),
  collection: mediaCollectionSchema.optional(),
  storageKey: z.string().trim().min(1).optional(),
  cdnPath: z.string().trim().min(1).optional(),
  posterPath: z.string().trim().min(1).optional(),
  mimeType: z.string().trim().min(1).optional(),
  bytes: z.coerce.number().int().positive().optional(),
  checksumSha256: z.string().trim().min(16).optional(),
  width: z.coerce.number().int().positive().optional(),
  height: z.coerce.number().int().positive().optional(),
  durationSeconds: z.coerce.number().int().nonnegative().optional()
});

export const mediaRemoveRequestSchema = z.object({
  reason: z.string().trim().min(3).max(500)
});

export const mediaReorderRequestSchema = z.object({
  orderedMediaIds: z.array(z.string().trim().min(1)).min(1).max(500),
  reason: z.string().trim().min(3).max(500)
});

export const recordCoverUpdateRequestSchema = z.object({
  mediaId: z.string().trim().min(1).nullable(),
  reason: z.string().trim().min(3).max(500)
});

export const mediaStatusUpdateRequestSchema = z.object({
  status: mediaStatusSchema,
  reason: z.string().trim().min(1)
});

export const bulkMediaManifestItemSchema = z
  .object({
    fileName: z.string().trim().min(1),
    kind: mediaKindSchema,
    collection: z.enum(["DOCUMENT", "BOOK", "PHOTO", "VIDEO"]).optional(),
    recordId: z.string().trim().min(1).optional(),
    externalKey: z.string().trim().min(1).optional()
  })
  .refine((input) => input.recordId !== undefined || input.externalKey !== undefined, {
    message: "recordId or externalKey is required."
  })
  .refine((input) => !input.collection || (input.collection === "BOOK" ? input.kind === "PHOTO" : input.collection === input.kind), {
    message: "Media collection must match the file kind."
  });

export const bulkMediaUploadManifestSchema = z.object({
  source: z.string().trim().min(1).default("manual-bulk-media"),
  items: z.array(bulkMediaManifestItemSchema).min(1).max(250)
});

export const adminLoginRequestSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1)
});

export const adminUserCreateRequestSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(12),
  fullName: z.string().trim().min(1).max(120),
  role: adminRoleSchema
});

export const adminUserUpdateRequestSchema = z
  .object({
    fullName: z.string().trim().min(1).max(120).optional(),
    role: adminRoleSchema.optional()
  })
  .refine((input) => input.fullName !== undefined || input.role !== undefined, {
    message: "At least one field is required."
  });

export const adminUserPasswordRequestSchema = z.object({
  password: z.string().min(12)
});

export type SearchQueryInput = z.infer<typeof searchQuerySchema>;
export type IngestManifestRecordInput = z.infer<typeof ingestManifestRecordSchema>;
export type IngestBatchRequestInput = z.infer<typeof ingestBatchRequestSchema>;
export type AdminRecordsQueryInput = z.infer<typeof adminRecordsQuerySchema>;
export type RecordActionRequestInput = z.infer<typeof recordActionRequestSchema>;
export type AdminRecordUpdateRequestInput = z.infer<typeof adminRecordUpdateRequestSchema>;
export type MediaReferenceRequestInput = z.infer<typeof mediaReferenceRequestSchema>;
export type RecordCoverUpdateRequestInput = z.infer<typeof recordCoverUpdateRequestSchema>;
export type MediaStatusUpdateRequestInput = z.infer<typeof mediaStatusUpdateRequestSchema>;
export type BulkMediaUploadManifestInput = z.infer<typeof bulkMediaUploadManifestSchema>;
export type AdminLoginRequestInput = z.infer<typeof adminLoginRequestSchema>;
export type AdminUserCreateRequestInput = z.infer<typeof adminUserCreateRequestSchema>;
export type AdminUserUpdateRequestInput = z.infer<typeof adminUserUpdateRequestSchema>;
export type AdminUserPasswordRequestInput = z.infer<typeof adminUserPasswordRequestSchema>;
export type MuseumDisplayHeartbeatInput = z.infer<typeof museumDisplayHeartbeatSchema>;
export type MuseumBookPageInput = z.infer<typeof museumBookPageSchema>;
