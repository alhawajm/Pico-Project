export const LOCALES = ["ar", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export type Direction = "rtl" | "ltr";

export const ENTITY_TYPES = [
  "INDIVIDUAL",
  "FAMILY",
  "ORGANISATION",
  "MINISTRY"
] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

export const MEDIA_KINDS = ["DOCUMENT", "PHOTO", "VIDEO"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const MUSEUM_SCREEN_KINDS = ["document", "photo", "video"] as const;
export type MuseumScreenKind = (typeof MUSEUM_SCREEN_KINDS)[number];

export const MEDIA_COLLECTIONS = ["DOCUMENT", "PHOTO", "VIDEO", "BOOK", "CERTIFICATE", "LOGO"] as const;
export type MediaCollection = (typeof MEDIA_COLLECTIONS)[number];

export const MEDIA_STATUSES = ["PROCESSING", "READY", "FAILED"] as const;
export type MediaStatus = (typeof MEDIA_STATUSES)[number];

export const RECORD_STATUSES = ["INGESTED", "VERIFIED", "PUBLISHED", "WITHHELD"] as const;
export type RecordStatus = (typeof RECORD_STATUSES)[number];

export const ADMIN_ROLES = ["SUPER_ADMIN", "APPROVER", "ADMIN", "CURATOR", "INGEST_OPERATOR", "VIEWER"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export interface MediaAvailability {
  document: boolean;
  photo: boolean;
  video: boolean;
}

export interface PublicRecordSummary {
  id: string;
  entityType: EntityType;
  displayNameAr: string;
  displayNameEn?: string;
  regionAr?: string;
  regionEn?: string;
  year?: number;
  media: MediaAvailability;
  coverMediaId?: string | undefined;
  documentMediaId?: string | undefined;
}

export interface PublicRecord extends PublicRecordSummary {
  status: "PUBLISHED";
  mediaItems: PublicMediaItem[];
}

export interface AdminRecord extends PublicRecordSummary {
  externalKey: string;
  status: RecordStatus;
  nameNormalized: string;
  mediaItems: AdminMediaItem[];
  createdAt: string;
  updatedAt: string;
  verifiedAt?: string | undefined;
  publishedAt?: string | undefined;
}

export interface AdminRecordListResponse {
  data: AdminRecord[];
  meta: {
    total: number;
  };
}

export interface AuditLogEntry {
  id: string;
  actorId?: string | undefined;
  action: string;
  targetType: string;
  targetId?: string | undefined;
  before?: unknown;
  after?: unknown;
  reason?: string | undefined;
  occurredAt: string;
}

export interface RecordActionRequest {
  reason: string;
  actorId?: string | undefined;
}

export interface AdminRecordUpdateRequest {
  entityType?: EntityType | undefined;
  displayNameAr?: string | undefined;
  displayNameEn?: string | null | undefined;
  regionAr?: string | null | undefined;
  regionEn?: string | null | undefined;
  year?: number | null | undefined;
  reason: string;
}

export interface AdminPrincipal {
  userId: string;
  email: string;
  role: AdminRole;
  issuedAt: string;
  expiresAt: string;
  name?: string | undefined;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  fullName: string;
  role: AdminRole;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string | undefined;
  deletedAt?: string | undefined;
}

export interface AdminUserCreateRequest {
  email: string;
  password: string;
  fullName: string;
  role: AdminRole;
}

export interface AdminUserUpdateRequest {
  fullName?: string | undefined;
  role?: AdminRole | undefined;
}

export interface AdminUserPasswordRequest {
  password: string;
}

export interface AdminLoginRequest {
  email: string;
  password: string;
}

export interface AdminLoginResponse {
  token: string;
  principal: AdminPrincipal;
  expiresAt: string;
}

export interface AdminMonitoringSummary {
  generatedAt: string;
  records: {
    total: number;
    byStatus: Record<RecordStatus, number>;
    byEntityType: Record<EntityType, number>;
    pendingReview: number;
    publicRecords: number;
    withheldRecords: number;
  };
  media: {
    withDocument: number;
    withPhoto: number;
    withVideo: number;
    completeSet: number;
    missingAll: number;
  };
  ingestion: {
    batches: number;
    recordsReceived: number;
    created: number;
    updated: number;
    failed: number;
    warnings: number;
    latestBatchAt?: string | undefined;
    recentBatches: IngestBatchReport[];
  };
  audit: {
    total: number;
    recent: AuditLogEntry[];
  };
  readiness: {
    publicArchiveOnline: boolean;
    hasAttractContent: boolean;
    hasPendingReview: boolean;
    lastPublishedAt?: string | undefined;
  };
}

export interface PublicMediaItem {
  id: string;
  kind: MediaKind;
  status: MediaStatus;
  titleAr: string;
  titleEn: string;
  collection?: MediaCollection | undefined;
  sortOrder?: number | undefined;
  mimeType?: string | undefined;
  posterUrl?: string;
  signedUrl?: string;
}

export interface AdminMediaItem extends PublicMediaItem {
  sourceRef?: string | undefined;
  storageKey?: string | undefined;
  cdnPath?: string | undefined;
  mimeType?: string | undefined;
  bytes?: number | undefined;
  checksumSha256?: string | undefined;
  posterPath?: string | undefined;
  width?: number | undefined;
  height?: number | undefined;
  durationSeconds?: number | undefined;
  updatedAt?: string | undefined;
}

export interface SignedMediaUrl {
  mediaId: string;
  url: string;
  expiresAt: string;
}

export interface MediaReferenceRequest {
  sourceRef: string;
  status?: MediaStatus | undefined;
  collection?: MediaCollection | undefined;
  storageKey?: string | undefined;
  cdnPath?: string | undefined;
  posterPath?: string | undefined;
  mimeType?: string | undefined;
  bytes?: number | undefined;
  checksumSha256?: string | undefined;
  width?: number | undefined;
  height?: number | undefined;
  durationSeconds?: number | undefined;
}

export interface MediaRemoveRequest {
  reason: string;
}

export interface MediaReorderRequest {
  orderedMediaIds: string[];
  reason: string;
}

export interface MediaCleanupRetryReport {
  pending: number;
  cleaned: number;
  failed: number;
}

export interface RecordCoverUpdateRequest {
  mediaId: string | null;
  reason: string;
}

export interface MediaStatusUpdateRequest {
  status: MediaStatus;
  reason: string;
}

export interface BulkMediaManifestItem {
  fileName: string;
  kind: MediaKind;
  collection?: MediaCollection | undefined;
  recordId?: string | undefined;
  externalKey?: string | undefined;
}

export interface BulkMediaUploadManifest {
  source: string;
  items: BulkMediaManifestItem[];
}

export type BulkMediaUploadRowStatus = "UPLOADED" | "FAILED";

export interface BulkMediaUploadRow {
  fileName: string;
  kind?: MediaKind | undefined;
  recordId?: string | undefined;
  externalKey?: string | undefined;
  status: BulkMediaUploadRowStatus;
  mediaId?: string | undefined;
  warnings: string[];
  errors: string[];
}

export interface BulkMediaUploadReport {
  batchId: string;
  source: string;
  receivedAt: string;
  totals: {
    files: number;
    uploaded: number;
    failed: number;
    warnings: number;
  };
  rows: BulkMediaUploadRow[];
}

export interface SearchResult {
  recordId: string;
  displayNameAr: string;
  displayNameEn?: string;
  entityType: EntityType;
  regionAr?: string;
  regionEn?: string;
  year?: number;
  media: MediaAvailability;
  coverMediaId?: string | undefined;
  documentMediaId?: string | undefined;
}

export interface SearchResponse {
  data: SearchResult[];
  meta: {
    nextCursor?: string;
    suggestions: string[];
  };
}

export interface IngestManifestRecord {
  externalKey: string;
  entityType: EntityType;
  displayNameAr: string;
  displayNameEn?: string | undefined;
  regionAr?: string | undefined;
  regionEn?: string | undefined;
  year?: number | undefined;
  documentRef?: string | undefined;
  photoRef?: string | undefined;
  videoRef?: string | undefined;
}

export type IngestBatchMode = "COMMIT" | "DRY_RUN";

export type IngestBatchRowStatus = "CREATED" | "UPDATED" | "FAILED" | "WOULD_CREATE" | "WOULD_UPDATE";

export interface IngestBatchReportRow {
  externalKey: string;
  status: IngestBatchRowStatus;
  recordId?: string;
  warnings: string[];
  errors: string[];
}

export interface IngestBatchReport {
  batchId: string;
  mode: IngestBatchMode;
  source: string;
  receivedAt: string;
  totals: {
    records: number;
    created: number;
    updated: number;
    failed: number;
    mediaLinked: number;
    warnings: number;
  };
  rows: IngestBatchReportRow[];
}

export interface MuseumSessionSelection {
  recordId: string;
  selectedAt: string;
  screenMapping: {
    document: "SCREEN_1";
    photo: "SCREEN_2";
    video: "SCREEN_3";
  };
}

export interface MuseumSessionState {
  mode: "ATTRACT" | "REVEAL";
  selectedAt?: string;
  updatedAt?: string;
  revision?: number;
  bookPageIndex?: number;
  record?: PublicRecord;
}

export interface MuseumDisplayHeartbeat {
  instanceId: string;
  screen: MuseumScreenKind;
  locale: Locale;
  route: string;
}

export interface MuseumDisplayStatus {
  screen: MuseumScreenKind;
  online: boolean;
  instanceId?: string | undefined;
  locale?: Locale | undefined;
  route?: string | undefined;
  lastSeenAt?: string | undefined;
}

export interface MuseumDisplayHealth {
  generatedAt: string;
  offlineAfterSeconds: number;
  displays: MuseumDisplayStatus[];
}
