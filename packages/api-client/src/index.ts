import type {
  AdminLoginRequest,
  AdminLoginResponse,
  AdminMonitoringSummary,
  AdminPrincipal,
  AdminRecord,
  AdminRecordUpdateRequest,
  AdminRecordListResponse,
  AdminUserCreateRequest,
  AdminUserPasswordRequest,
  AdminUserSummary,
  AdminUserUpdateRequest,
  AuditLogEntry,
  BulkMediaUploadManifest,
  BulkMediaUploadReport,
  IngestBatchReport,
  IngestManifestRecord,
  Locale,
  MediaKind,
  MediaCleanupRetryReport,
  MediaRemoveRequest,
  MediaReorderRequest,
  MediaReferenceRequest,
  MediaStatusUpdateRequest,
  MuseumSessionState,
  PublicRecord,
  RecordCoverUpdateRequest,
  RecordActionRequest,
  RecordStatus,
  SearchResponse,
  SignedMediaUrl
} from "@wathiqa/shared-types";

export interface WathiqaClientOptions {
  baseUrl: string;
  fetcher?: typeof fetch;
  getAuthToken?: () => string | null | undefined;
  museumControlToken?: string | undefined;
}

export class WathiqaApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
  }
}

export function createWathiqaClient(options: WathiqaClientOptions) {
  const fetcher = options.fetcher ?? fetch;
  const baseUrl = options.baseUrl.replace(/\/$/, "");

  function jsonHeaders(extra: Record<string, string> = {}) {
    const token = options.getAuthToken?.();

    return {
      accept: "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra
    };
  }

  async function getJson<T>(path: string): Promise<T> {
    const response = await fetcher(`${baseUrl}${path}`, {
      headers: jsonHeaders(),
      cache: "no-store"
    });

    if (!response.ok) {
      throw new WathiqaApiError(`Request failed: ${path}`, response.status);
    }

    return (await response.json()) as T;
  }

  async function uploadMultipart<T>(
    path: string,
    body: FormData,
    failureMessage: string,
    onProgress?: (percent: number) => void
  ): Promise<T> {
    if (onProgress && typeof XMLHttpRequest !== "undefined" && !options.fetcher) {
      return new Promise<T>((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open("POST", `${baseUrl}${path}`);
        for (const [name, value] of Object.entries(jsonHeaders())) request.setRequestHeader(name, value);
        request.upload.onprogress = (event) => {
          if (event.lengthComputable) onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
        };
        request.onerror = () => reject(new WathiqaApiError(failureMessage, request.status || 0));
        request.onload = () => {
          if (request.status < 200 || request.status >= 300) {
            reject(new WathiqaApiError(failureMessage, request.status));
            return;
          }
          try {
            onProgress(100);
            resolve(JSON.parse(request.responseText) as T);
          } catch {
            reject(new WathiqaApiError(`${failureMessage}: invalid response`, request.status));
          }
        };
        request.send(body);
      });
    }

    const response = await fetcher(`${baseUrl}${path}`, { method: "POST", headers: jsonHeaders(), body });
    if (!response.ok) throw new WathiqaApiError(failureMessage, response.status);
    onProgress?.(100);
    return (await response.json()) as T;
  }

  return {
    async loginAdmin(input: AdminLoginRequest) {
      const response = await fetcher(`${baseUrl}/v1/admin/auth/login`, {
        method: "POST",
        headers: jsonHeaders({ "content-type": "application/json" }),
        body: JSON.stringify(input)
      });

      if (!response.ok) {
        throw new WathiqaApiError("Failed to sign in", response.status);
      }

      return (await response.json()) as { data: AdminLoginResponse };
    },
    getAdminMe() {
      return getJson<{ data: AdminPrincipal }>("/v1/admin/auth/me");
    },
    getAdminUsers() {
      return getJson<{ data: AdminUserSummary[] }>("/v1/admin/users");
    },
    async createAdminUser(input: AdminUserCreateRequest) {
      const response = await fetcher(`${baseUrl}/v1/admin/users`, {
        method: "POST",
        headers: jsonHeaders({ "content-type": "application/json" }),
        body: JSON.stringify(input)
      });

      if (!response.ok) {
        throw new WathiqaApiError("Failed to create admin account", response.status);
      }

      return (await response.json()) as { data: AdminUserSummary };
    },
    async updateAdminUser(id: string, input: AdminUserUpdateRequest) {
      const response = await fetcher(`${baseUrl}/v1/admin/users/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: jsonHeaders({ "content-type": "application/json" }),
        body: JSON.stringify(input)
      });

      if (!response.ok) {
        throw new WathiqaApiError("Failed to update admin account", response.status);
      }

      return (await response.json()) as { data: AdminUserSummary };
    },
    async changeAdminUserPassword(id: string, input: AdminUserPasswordRequest) {
      const response = await fetcher(`${baseUrl}/v1/admin/users/${encodeURIComponent(id)}/password`, {
        method: "POST",
        headers: jsonHeaders({ "content-type": "application/json" }),
        body: JSON.stringify(input)
      });

      if (!response.ok) {
        throw new WathiqaApiError("Failed to change admin password", response.status);
      }

      return (await response.json()) as { data: AdminUserSummary };
    },
    async deleteAdminUser(id: string) {
      const response = await fetcher(`${baseUrl}/v1/admin/users/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: jsonHeaders()
      });

      if (!response.ok) {
        throw new WathiqaApiError("Failed to delete admin account", response.status);
      }

      return (await response.json()) as { data: AdminUserSummary };
    },
    search(query: string, type = "ALL", options: { locale?: Locale; limit?: number; all?: boolean } = {}) {
      const params = new URLSearchParams({
        q: query,
        type,
        ...(options.locale ? { locale: options.locale } : {}),
        ...(options.limit ? { limit: String(options.limit) } : {}),
        ...(options.all ? { all: "true" } : {})
      });
      return getJson<SearchResponse>(`/v1/search?${params.toString()}`);
    },
    getRecord(id: string) {
      return getJson<{ data: PublicRecord }>(`/v1/records/${encodeURIComponent(id)}`);
    },
    getMediaUrl(id: string) {
      return getJson<{ data: SignedMediaUrl }>(`/v1/media/${encodeURIComponent(id)}/url`);
    },
    getMuseumSession() {
      return getJson<{ data: MuseumSessionState }>("/v1/museum/session");
    },
    async selectMuseumRecord(recordId: string) {
      const response = await fetcher(`${baseUrl}/v1/museum/session`, {
        method: "POST",
        headers: jsonHeaders({
          "content-type": "application/json",
          ...(options.museumControlToken ? { "x-wathiqa-museum-token": options.museumControlToken } : {})
        }),
        body: JSON.stringify({ recordId })
      });

      if (!response.ok) {
        throw new WathiqaApiError("Failed to select museum record", response.status);
      }

      return (await response.json()) as { data: MuseumSessionState };
    },
    async clearMuseumSession() {
      const response = await fetcher(`${baseUrl}/v1/museum/session`, {
        method: "DELETE",
        headers: jsonHeaders(options.museumControlToken
          ? { "x-wathiqa-museum-token": options.museumControlToken }
          : {})
      });

      if (!response.ok) {
        throw new WathiqaApiError("Failed to clear museum session", response.status);
      }

      return (await response.json()) as { data: MuseumSessionState };
    },
    async setMuseumBookPage(bookPageIndex: number) {
      const response = await fetcher(`${baseUrl}/v1/museum/session`, {
        method: "PATCH",
        headers: jsonHeaders({
          "content-type": "application/json",
          ...(options.museumControlToken ? { "x-wathiqa-museum-token": options.museumControlToken } : {})
        }),
        body: JSON.stringify({ bookPageIndex })
      });

      if (!response.ok) {
        throw new WathiqaApiError("Failed to change museum book page", response.status);
      }

      return (await response.json()) as { data: MuseumSessionState };
    },
    async ingestBatch(input: { source: string; records: IngestManifestRecord[] }) {
      const response = await fetcher(`${baseUrl}/v1/admin/ingest/batches`, {
        method: "POST",
        headers: jsonHeaders({ "content-type": "application/json" }),
        body: JSON.stringify(input)
      });

      if (!response.ok) {
        throw new WathiqaApiError("Failed to ingest batch", response.status);
      }

      return (await response.json()) as { data: IngestBatchReport };
    },
    async dryRunIngestBatch(input: { source: string; records: IngestManifestRecord[] }) {
      const response = await fetcher(`${baseUrl}/v1/admin/ingest/dry-run`, {
        method: "POST",
        headers: jsonHeaders({ "content-type": "application/json" }),
        body: JSON.stringify(input)
      });

      if (!response.ok) {
        throw new WathiqaApiError("Failed to dry-run ingest batch", response.status);
      }

      return (await response.json()) as { data: IngestBatchReport };
    },
    getIngestBatches() {
      return getJson<{ data: IngestBatchReport[] }>("/v1/admin/ingest/batches");
    },
    getAdminRecords(status: RecordStatus | "ALL" = "ALL") {
      const params = new URLSearchParams({ status });
      return getJson<AdminRecordListResponse>(`/v1/admin/records?${params.toString()}`);
    },
    getAdminRecord(id: string) {
      return getJson<{ data: AdminRecord }>(`/v1/admin/records/${encodeURIComponent(id)}`);
    },
    async updateAdminRecord(id: string, input: AdminRecordUpdateRequest) {
      const response = await fetcher(`${baseUrl}/v1/admin/records/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: jsonHeaders({ "content-type": "application/json" }),
        body: JSON.stringify(input)
      });

      if (!response.ok) {
        throw new WathiqaApiError("Record update failed", response.status);
      }

      return (await response.json()) as { data: AdminRecord };
    },
    getAdminMediaUrl(id: string) {
      return getJson<{ data: SignedMediaUrl }>(`/v1/admin/media/${encodeURIComponent(id)}/url`);
    },
    async uploadRecordMedia(id: string, kind: MediaKind, file: File | Blob, filename?: string, onProgress?: (percent: number) => void) {
      const body = new FormData();
      body.append("file", file, filename);
      return uploadMultipart<{ data: AdminRecord }>(
        `/v1/admin/records/${encodeURIComponent(id)}/media/${kind}/upload`, body, "Media upload failed", onProgress
      );
    },
    async uploadRecordListingLogo(id: string, file: File | Blob, filename?: string, onProgress?: (percent: number) => void) {
      const body = new FormData();
      body.append("file", file, filename);
      return uploadMultipart<{ data: AdminRecord }>(
        `/v1/admin/records/${encodeURIComponent(id)}/listing-logo/upload`, body, "Listing image upload failed", onProgress
      );
    },
    async updateRecordCover(id: string, input: RecordCoverUpdateRequest) {
      const response = await fetcher(`${baseUrl}/v1/admin/records/${encodeURIComponent(id)}/cover`, {
        method: "PATCH",
        headers: jsonHeaders({ "content-type": "application/json" }),
        body: JSON.stringify(input)
      });

      if (!response.ok) {
        throw new WathiqaApiError("Listing image update failed", response.status);
      }

      return (await response.json()) as { data: AdminRecord };
    },
    async referenceRecordMedia(id: string, kind: MediaKind, input: MediaReferenceRequest) {
      const response = await fetcher(`${baseUrl}/v1/admin/records/${encodeURIComponent(id)}/media/${kind}/reference`, {
        method: "POST",
        headers: jsonHeaders({ "content-type": "application/json" }),
        body: JSON.stringify(input)
      });

      if (!response.ok) {
        throw new WathiqaApiError("Media reference update failed", response.status);
      }

      return (await response.json()) as { data: AdminRecord };
    },
    async updateRecordMediaStatus(id: string, kind: MediaKind, input: MediaStatusUpdateRequest) {
      const response = await fetcher(`${baseUrl}/v1/admin/records/${encodeURIComponent(id)}/media/${kind}/status`, {
        method: "PATCH",
        headers: jsonHeaders({ "content-type": "application/json" }),
        body: JSON.stringify(input)
      });

      if (!response.ok) {
        throw new WathiqaApiError("Media status update failed", response.status);
      }

      return (await response.json()) as { data: AdminRecord };
    },
    async removeRecordMedia(id: string, mediaId: string, input: MediaRemoveRequest) {
      const response = await fetcher(`${baseUrl}/v1/admin/records/${encodeURIComponent(id)}/media/items/${encodeURIComponent(mediaId)}`, {
        method: "DELETE",
        headers: jsonHeaders({ "content-type": "application/json" }),
        body: JSON.stringify(input)
      });
      if (!response.ok) throw new WathiqaApiError("Media removal failed", response.status);
      return (await response.json()) as { data: AdminRecord; meta: { storageCleaned: boolean } };
    },
    async reorderRecordMedia(id: string, input: MediaReorderRequest) {
      const response = await fetcher(`${baseUrl}/v1/admin/records/${encodeURIComponent(id)}/media/order`, {
        method: "PATCH",
        headers: jsonHeaders({ "content-type": "application/json" }),
        body: JSON.stringify(input)
      });
      if (!response.ok) throw new WathiqaApiError("Media ordering failed", response.status);
      return (await response.json()) as { data: AdminRecord };
    },
    async retryMediaStorageCleanup() {
      const response = await fetcher(`${baseUrl}/v1/admin/media/storage-cleanup/retry`, {
        method: "POST",
        headers: jsonHeaders({ "content-type": "application/json" }),
        body: "{}"
      });
      if (!response.ok) throw new WathiqaApiError("Media cleanup retry failed", response.status);
      return (await response.json()) as { data: MediaCleanupRetryReport };
    },
    async bulkUploadMedia(manifest: BulkMediaUploadManifest, files: File[], onProgress?: (percent: number) => void) {
      const body = new FormData();
      body.append("manifest", JSON.stringify(manifest));

      for (const file of files) {
        body.append("files", file, file.name);
      }

      return uploadMultipart<{ data: BulkMediaUploadReport }>(
        "/v1/admin/media/bulk-upload", body, "Bulk media upload failed", onProgress
      );
    },
    async verifyRecord(id: string, input: RecordActionRequest) {
      return postRecordAction(`${baseUrl}/v1/admin/records/${encodeURIComponent(id)}/verify`, input);
    },
    async publishRecord(id: string, input: RecordActionRequest) {
      return postRecordAction(`${baseUrl}/v1/admin/records/${encodeURIComponent(id)}/publish`, input);
    },
    async withholdRecord(id: string, input: RecordActionRequest) {
      return postRecordAction(`${baseUrl}/v1/admin/records/${encodeURIComponent(id)}/withhold`, input);
    },
    getAuditLog() {
      return getJson<{ data: AuditLogEntry[] }>("/v1/admin/audit");
    },
    async exportAuditCsv() {
      const response = await fetcher(`${baseUrl}/v1/admin/audit/export`, {
        headers: jsonHeaders({ accept: "text/csv" }),
        cache: "no-store"
      });

      if (!response.ok) {
        throw new WathiqaApiError("Failed to export audit trail", response.status);
      }

      return response.text();
    },
    getAdminMonitoring() {
      return getJson<{ data: AdminMonitoringSummary }>("/v1/admin/monitoring");
    }
  };

  async function postRecordAction(url: string, input: RecordActionRequest) {
    const response = await fetcher(url, {
      method: "POST",
      headers: jsonHeaders({ "content-type": "application/json" }),
      body: JSON.stringify(input)
    });

    if (!response.ok) {
      throw new WathiqaApiError("Record action failed", response.status);
    }

    return (await response.json()) as { data: AdminRecord };
  }
}
