import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../app";
import { appendAuditLogEntry } from "../archive/archive-repository";
import { resetArchiveForTests } from "../archive/archive-store";
import { resetManagedAdminUsersForTests } from "../auth/admin-user-store";

const originalMediaStorageRoot = process.env.MEDIA_STORAGE_ROOT;
const originalUsersJson = process.env.ADMIN_USERS_JSON;
const originalAuthSecret = process.env.ADMIN_AUTH_SECRET;
const originalDerivativesEnabled = process.env.MEDIA_DERIVATIVES_ENABLED;
const originalMalwareScanMode = process.env.MEDIA_MALWARE_SCAN_MODE;
const originalClamavCommand = process.env.CLAMAV_COMMAND;
let mediaStorageRoot: string | undefined;

describe("media routes", () => {
  beforeEach(async () => {
    resetArchiveForTests();
    mediaStorageRoot = await mkdtemp(path.join(tmpdir(), "wathiqa-media-"));
    process.env.MEDIA_STORAGE_ROOT = mediaStorageRoot;
    process.env.ADMIN_AUTH_SECRET = "media-route-test-secret";
    process.env.MEDIA_DERIVATIVES_ENABLED = "false";
    process.env.ADMIN_USERS_JSON = JSON.stringify([
      {
        email: "media@moi.local",
        password: "media-pass",
        role: "CURATOR",
        name: "Media Curator"
      }
    ]);
    resetManagedAdminUsersForTests();
  });

  afterEach(async () => {
    resetArchiveForTests();
    resetManagedAdminUsersForTests();
    await rm(mediaStorageRoot ?? "", { recursive: true, force: true });

    restoreEnv("MEDIA_STORAGE_ROOT", originalMediaStorageRoot);
    restoreEnv("ADMIN_USERS_JSON", originalUsersJson);
    restoreEnv("ADMIN_AUTH_SECRET", originalAuthSecret);
    restoreEnv("MEDIA_DERIVATIVES_ENABLED", originalDerivativesEnabled);
    restoreEnv("MEDIA_MALWARE_SCAN_MODE", originalMalwareScanMode);
    restoreEnv("CLAMAV_COMMAND", originalClamavCommand);
  });

  it("uploads published record media and serves it through a signed download URL", async () => {
    const app = await buildApp();

    try {
      const token = await login(app);
      const boundary = "----wathiqa-test-boundary";
      const pdf = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n");
      const upload = await app.inject({
        method: "POST",
        url: "/v1/admin/records/rec_mohamed_hawaj_001/media/DOCUMENT/upload",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": `multipart/form-data; boundary=${boundary}`
        },
        payload: multipartBody(boundary, {
          name: "file",
          filename: "loyalty-document.pdf",
          contentType: "application/pdf",
          body: pdf
        })
      });

      expect(upload.statusCode).toBe(200);
      const uploadedRecord = upload.json() as { data: { mediaItems: Array<{ id: string; storageKey?: string }> } };
      const uploadedMedia = uploadedRecord.data.mediaItems.find((item) => item.storageKey?.includes("loyalty-document"));
      expect(uploadedMedia).toBeDefined();

      const signed = await app.inject({
        method: "GET",
        url: `/v1/media/${encodeURIComponent(uploadedMedia?.id ?? "")}/url`
      });
      const signedUrl = new URL((signed.json() as { data: { url: string } }).data.url);
      const download = await app.inject({
        method: "GET",
        url: `${signedUrl.pathname}${signedUrl.search}`
      });

      expect(signed.statusCode).toBe(200);
      expect(signedUrl.pathname).toBe(`/v1/media/${encodeURIComponent(uploadedMedia?.id ?? "")}/download`);
      expect(download.statusCode).toBe(200);
      expect(download.headers["content-type"]).toContain("application/pdf");
      expect(download.body).toContain("%PDF-1.4");
    } finally {
      await app.close();
    }
  });

  it("protects admin previews while allowing review of unpublished media", async () => {
    const app = await buildApp();

    try {
      const denied = await app.inject({
        method: "GET",
        url: "/v1/admin/media/rec_unpublished_guard_document/url"
      });
      expect(denied.statusCode).toBe(401);

      const token = await login(app);
      const preview = await app.inject({
        method: "GET",
        url: "/v1/admin/media/rec_unpublished_guard_document/url",
        headers: { authorization: `Bearer ${token}` }
      });

      expect(preview.statusCode).toBe(200);
      expect((preview.json() as { data: { mediaId: string; url: string } }).data.mediaId).toBe("rec_unpublished_guard_document");
    } finally {
      await app.close();
    }
  });

  it("accepts document, photo, and video uploads for archive records", async () => {
    const app = await buildApp();

    try {
      const token = await login(app);
      const uploads = [
        {
          kind: "DOCUMENT",
          filename: "loyalty-document.pdf",
          contentType: "application/pdf",
          body: Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n")
        },
        {
          kind: "PHOTO",
          filename: "signing-photo.jpg",
          contentType: "image/jpeg",
          body: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01])
        },
        {
          kind: "VIDEO",
          filename: "signing-video.mp4",
          contentType: "video/mp4",
          body: Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18]), Buffer.from("ftypisom0000", "ascii")])
        }
      ] as const;

      for (const upload of uploads) {
        const boundary = `----wathiqa-${upload.kind.toLocaleLowerCase("en")}-boundary`;
        const response = await app.inject({
          method: "POST",
          url: `/v1/admin/records/rec_mohamed_hawaj_001/media/${upload.kind}/upload`,
          headers: {
            authorization: `Bearer ${token}`,
            "content-type": `multipart/form-data; boundary=${boundary}`
          },
          payload: multipartBody(boundary, {
            name: "file",
            filename: upload.filename,
            contentType: upload.contentType,
            body: upload.body
          })
        });
        const record = response.json() as { data: { mediaItems: Array<{ kind: string; status: string }> } };
        const media = record.data.mediaItems.find((item) => item.kind === upload.kind);

        expect(response.statusCode).toBe(200);
        expect(media?.status).toBe("READY");
      }
    } finally {
      await app.close();
    }
  });

  it("bulk uploads document, photo, and video media from one package", async () => {
    const app = await buildApp();

    try {
      const token = await login(app);
      const boundary = "----wathiqa-bulk-media-boundary";
      const manifest = {
        source: "bulk-media-test",
        items: [
          {
            externalKey: "seed-mohamed-hawaj-001",
            kind: "DOCUMENT",
            fileName: "bulk-document.pdf"
          },
          {
            externalKey: "seed-mohamed-hawaj-001",
            kind: "PHOTO",
            fileName: "bulk-photo.jpg"
          },
          {
            externalKey: "seed-mohamed-hawaj-001",
            kind: "PHOTO",
            fileName: "bulk-photo-2.jpg"
          },
          {
            externalKey: "seed-mohamed-hawaj-001",
            kind: "VIDEO",
            fileName: "bulk-video.mp4"
          }
        ]
      };
      const response = await app.inject({
        method: "POST",
        url: "/v1/admin/media/bulk-upload",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": `multipart/form-data; boundary=${boundary}`
        },
        payload: multipartPackageBody(boundary, {
          manifest,
          files: [
            {
              name: "files",
              filename: "bulk-document.pdf",
              contentType: "application/pdf",
              body: Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n")
            },
            {
              name: "files",
              filename: "bulk-photo.jpg",
              contentType: "image/jpeg",
              body: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01])
            },
            {
              name: "files",
              filename: "bulk-photo-2.jpg",
              contentType: "image/jpeg",
              body: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x02])
            },
            {
              name: "files",
              filename: "bulk-video.mp4",
              contentType: "video/mp4",
              body: Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18]), Buffer.from("ftypisom0000", "ascii")])
            }
          ]
        })
      });
      const report = response.json() as {
        data: {
          totals: { files: number; uploaded: number; failed: number };
          rows: Array<{ status: string; kind?: string; fileName: string }>;
        };
      };

      expect(response.statusCode).toBe(200);
      expect(report.data.totals).toMatchObject({
        files: 4,
        uploaded: 4,
        failed: 0
      });
      expect(report.data.rows.map((row) => `${row.kind}:${row.status}`).sort()).toEqual([
        "DOCUMENT:UPLOADED",
        "PHOTO:UPLOADED",
        "PHOTO:UPLOADED",
        "VIDEO:UPLOADED"
      ]);

      const recordResponse = await app.inject({
        method: "GET",
        url: "/v1/admin/records/rec_mohamed_hawaj_001",
        headers: { authorization: `Bearer ${token}` }
      });
      const record = recordResponse.json() as { data: { mediaItems: Array<{ kind: string }> } };
      expect(recordResponse.statusCode).toBe(200);
      expect(record.data.mediaItems.filter((item) => item.kind === "PHOTO")).toHaveLength(3);
    } finally {
      await app.close();
    }
  });

  it("preserves bulk book page order and exposes the book to the public site and museum", async () => {
    const app = await buildApp();
    try {
      const token = await login(app);
      const boundary = "----ordered-book-intake";
      const names = ["front-cover.jpg", "page-2.jpg", "back-cover.jpg"];
      const response = await app.inject({
        method: "POST", url: "/v1/admin/media/bulk-upload",
        headers: { authorization: `Bearer ${token}`, "content-type": `multipart/form-data; boundary=${boundary}` },
        payload: multipartPackageBody(boundary, {
          manifest: { source: "book-intake", items: names.map((fileName) => ({ fileName, kind: "PHOTO", collection: "BOOK", externalKey: "seed-mohamed-hawaj-001" })) },
          files: names.map((filename) => ({ name: "files", filename, contentType: "image/jpeg", body: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]) }))
        })
      });
      expect(response.statusCode).toBe(200);
      const report = response.json().data;
      expect(report.totals).toMatchObject({ files: 3, uploaded: 3, failed: 0 });
      const ids = report.rows.map((row: { mediaId: string }) => row.mediaId);
      const publicResponse = await app.inject({ method: "GET", url: "/v1/records/rec_mohamed_hawaj_001" });
      expect(publicResponse.statusCode).toBe(200);
      const pages = publicResponse.json().data.mediaItems.filter((item: { collection: string }) => item.collection === "BOOK");
      expect(pages.map((item: { id: string }) => item.id)).toEqual(ids);
      expect(pages[0].sortOrder).toBeLessThan(pages[1].sortOrder);
      expect(pages[1].sortOrder).toBeLessThan(pages[2].sortOrder);
      const reveal = await app.inject({ method: "POST", url: "/v1/museum/session", headers: { authorization: `Bearer ${token}` }, payload: { recordId: "rec_mohamed_hawaj_001" } });
      expect(reveal.statusCode).toBe(200);
      expect(reveal.json().data.record.mediaItems.filter((item: { collection: string }) => item.collection === "BOOK").map((item: { id: string }) => item.id)).toEqual(ids);
      const turn = await app.inject({ method: "PATCH", url: "/v1/museum/session", headers: { authorization: `Bearer ${token}` }, payload: { bookPageIndex: 2 } });
      expect(turn.statusCode).toBe(200);
      expect(turn.json().data.bookPageIndex).toBe(2);
    } finally { await app.close(); }
  });

  it("rejects incompatible book collections before accepting any files", async () => {
    const app = await buildApp();
    try {
      const token = await login(app);
      const boundary = "----invalid-book-intake";
      const response = await app.inject({ method: "POST", url: "/v1/admin/media/bulk-upload",
        headers: { authorization: `Bearer ${token}`, "content-type": `multipart/form-data; boundary=${boundary}` },
        payload: multipartPackageBody(boundary, { manifest: { source: "invalid-book", items: [{ fileName: "video.mp4", kind: "VIDEO", collection: "BOOK", externalKey: "seed-mohamed-hawaj-001" }] }, files: [] })
      });
      expect(response.statusCode).toBe(400);
    } finally { await app.close(); }
  });

  it("rejects uploads with the wrong media type", async () => {
    const app = await buildApp();

    try {
      const token = await login(app);
      const boundary = "----wathiqa-invalid-boundary";
      const upload = await app.inject({
        method: "POST",
        url: "/v1/admin/records/rec_mohamed_hawaj_001/media/DOCUMENT/upload",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": `multipart/form-data; boundary=${boundary}`
        },
        payload: multipartBody(boundary, {
          name: "file",
          filename: "notes.txt",
          contentType: "text/plain",
          body: Buffer.from("not a pdf")
        })
      });

      expect(upload.statusCode).toBe(400);
    } finally {
      await app.close();
    }
  });

  it("creates a web-ready preview derivative for an uploaded archive photo", async () => {
    process.env.MEDIA_DERIVATIVES_ENABLED = "true";
    const app = await buildApp();

    try {
      const token = await login(app);
      const boundary = "----wathiqa-derivative-boundary";
      const photo = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#ce1126" } }).png().toBuffer();
      const upload = await app.inject({
        method: "POST",
        url: "/v1/admin/records/rec_unpublished_guard/media/PHOTO/upload",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": `multipart/form-data; boundary=${boundary}`
        },
        payload: multipartBody(boundary, {
          name: "file",
          filename: "signing-preview.png",
          contentType: "image/png",
          body: photo
        })
      });
      const record = upload.json() as { data: { mediaItems: Array<{ storageKey?: string; posterPath?: string; width?: number; height?: number }> } };
      const item = record.data.mediaItems.find((candidate) => candidate.storageKey?.includes("signing-preview"));

      expect(upload.statusCode).toBe(200);
      expect(item?.posterPath).toMatch(/\.webp$/);
      expect(item?.width).toBe(40);
      expect(item?.height).toBe(30);
      await expect(access(path.join(mediaStorageRoot ?? "", "derivatives", item?.posterPath ?? "missing"))).resolves.toBeUndefined();
    } finally {
      process.env.MEDIA_DERIVATIVES_ENABLED = "false";
      await app.close();
    }
  });

  it("fails closed when required malware scanning is unavailable", async () => {
    process.env.MEDIA_MALWARE_SCAN_MODE = "required";
    process.env.CLAMAV_COMMAND = "wathiqa-command-that-does-not-exist";
    const app = await buildApp();

    try {
      const token = await login(app);
      const boundary = "----wathiqa-malware-boundary";
      const upload = await app.inject({
        method: "POST",
        url: "/v1/admin/records/rec_unpublished_guard/media/DOCUMENT/upload",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": `multipart/form-data; boundary=${boundary}`
        },
        payload: multipartBody(boundary, {
          name: "file",
          filename: "scan-required.pdf",
          contentType: "application/pdf",
          body: Buffer.from("%PDF-1.4\n%%EOF\n")
        })
      });

      expect(upload.statusCode).toBe(400);
      expect(upload.body).toContain("Upload security scan failed");
    } finally {
      delete process.env.MEDIA_MALWARE_SCAN_MODE;
      delete process.env.CLAMAV_COMMAND;
      await app.close();
    }
  });

  it("uploads an audited listing image without adding it to the public archive gallery", async () => {
    const app = await buildApp();

    try {
      const token = await login(app);
      const boundary = "----wathiqa-listing-logo-boundary";
      const upload = await app.inject({
        method: "POST",
        url: "/v1/admin/records/rec_mohamed_hawaj_001/listing-logo/upload",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": `multipart/form-data; boundary=${boundary}`
        },
        payload: multipartBody(boundary, {
          name: "file",
          filename: "company-logo.png",
          contentType: "image/png",
          body: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d])
        })
      });
      const adminRecord = upload.json() as {
        data: {
          coverMediaId?: string;
          mediaItems: Array<{ id: string; kind: string; collection?: string }>;
        };
      };
      const logo = adminRecord.data.mediaItems.find((item) => item.collection === "LOGO");

      expect(upload.statusCode).toBe(200);
      expect(logo).toMatchObject({ kind: "PHOTO", collection: "LOGO" });
      expect(adminRecord.data.coverMediaId).toBe(logo?.id);

      const publicRecordResponse = await app.inject({
        method: "GET",
        url: "/v1/records/rec_mohamed_hawaj_001"
      });
      const publicRecord = publicRecordResponse.json() as {
        data: { coverMediaId?: string; mediaItems: Array<{ id: string; collection?: string }> };
      };
      expect(publicRecordResponse.statusCode).toBe(200);
      expect(publicRecord.data.coverMediaId).toBe(logo?.id);
      expect(publicRecord.data.mediaItems.some((item) => item.collection === "LOGO")).toBe(false);

      const auditResponse = await app.inject({
        method: "GET",
        url: "/v1/admin/audit",
        headers: { authorization: `Bearer ${token}` }
      });
      const audit = auditResponse.json() as { data: Array<{ action: string; actorId?: string }> };
      expect(audit.data).toEqual(expect.arrayContaining([
        expect.objectContaining({ action: "RECORD_COVER_UPDATED" }),
        expect.objectContaining({ action: "MEDIA_ADDED" })
      ]));

      const automatic = await app.inject({
        method: "PATCH",
        url: "/v1/admin/records/rec_mohamed_hawaj_001/cover",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json"
        },
        payload: {
          mediaId: null,
          reason: "Return to automatic archive photo fallback"
        }
      });
      const automaticRecord = automatic.json() as { data: { coverMediaId?: string } };
      expect(automatic.statusCode).toBe(200);
      expect(automaticRecord.data.coverMediaId).not.toBe(logo?.id);
    } finally {
      await app.close();
    }
  });

  it("removes one uploaded item, revokes delivery, and records the operator reason", async () => {
    const app = await buildApp();

    try {
      const token = await login(app);
      const boundary = "----wathiqa-removal-boundary";
      const upload = await app.inject({
        method: "POST",
        url: "/v1/admin/records/rec_unpublished_guard/media/DOCUMENT/upload",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": `multipart/form-data; boundary=${boundary}`
        },
        payload: multipartBody(boundary, {
          name: "file",
          filename: "temporary-document.pdf",
          contentType: "application/pdf",
          body: Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n")
        })
      });
      const uploaded = upload.json() as { data: { mediaItems: Array<{ id: string; storageKey?: string }> } };
      const item = uploaded.data.mediaItems.find((candidate) => candidate.storageKey?.includes("temporary-document"));
      expect(upload.statusCode).toBe(200);
      expect(item).toBeDefined();

      const removed = await app.inject({
        method: "DELETE",
        url: `/v1/admin/records/rec_unpublished_guard/media/items/${encodeURIComponent(item?.id ?? "")}`,
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        payload: { reason: "Duplicate scan uploaded during intake" }
      });
      const removedBody = removed.json() as { data: { mediaItems: Array<{ id: string }> }; meta: { storageCleaned: boolean } };
      expect(removed.statusCode).toBe(200);
      expect(removedBody.meta.storageCleaned).toBe(true);
      expect(removedBody.data.mediaItems.some((candidate) => candidate.id === item?.id)).toBe(false);

      const preview = await app.inject({
        method: "GET",
        url: `/v1/admin/media/${encodeURIComponent(item?.id ?? "")}/url`,
        headers: { authorization: `Bearer ${token}` }
      });
      expect(preview.statusCode).toBe(404);

      const auditResponse = await app.inject({
        method: "GET",
        url: "/v1/admin/audit",
        headers: { authorization: `Bearer ${token}` }
      });
      const audit = auditResponse.json() as { data: Array<{ action: string; reason?: string; targetId: string }> };
      expect(audit.data).toEqual(expect.arrayContaining([
        expect.objectContaining({
          action: "MEDIA_REMOVED",
          reason: "Duplicate scan uploaded during intake",
          targetId: "rec_unpublished_guard"
        })
      ]));
    } finally {
      await app.close();
    }
  });

  it("reorders every attached media item and records the presentation change", async () => {
    const app = await buildApp();

    try {
      const token = await login(app);
      const recordResponse = await app.inject({
        method: "GET",
        url: "/v1/admin/records/rec_unpublished_guard",
        headers: { authorization: `Bearer ${token}` }
      });
      const record = recordResponse.json() as { data: { mediaItems: Array<{ id: string }> } };
      const originalOrder = record.data.mediaItems.map((item) => item.id);
      const orderedMediaIds = [...originalOrder].reverse();

      const reordered = await app.inject({
        method: "PATCH",
        url: "/v1/admin/records/rec_unpublished_guard/media/order",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        payload: { orderedMediaIds, reason: "Place the ceremony video before supporting photographs" }
      });
      const reorderedRecord = reordered.json() as { data: { mediaItems: Array<{ id: string }> } };
      expect(reordered.statusCode).toBe(200);
      expect(reorderedRecord.data.mediaItems.map((item) => item.id)).toEqual(orderedMediaIds);

      const invalid = await app.inject({
        method: "PATCH",
        url: "/v1/admin/records/rec_unpublished_guard/media/order",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        payload: { orderedMediaIds: orderedMediaIds.slice(1), reason: "Incomplete ordering should fail" }
      });
      expect(invalid.statusCode).toBe(400);

      const auditResponse = await app.inject({
        method: "GET",
        url: "/v1/admin/audit",
        headers: { authorization: `Bearer ${token}` }
      });
      expect(auditResponse.body).toContain("MEDIA_REORDERED");
      expect(auditResponse.body).toContain("Place the ceremony video before supporting photographs");
    } finally {
      await app.close();
    }
  });

  it("retries deferred object cleanup and closes the operational audit item", async () => {
    await appendAuditLogEntry({
      action: "MEDIA_STORAGE_CLEANUP_PENDING",
      targetType: "MEDIA_ITEM",
      targetId: "media_deferred_cleanup_test",
      before: { storageKey: "records/deferred/missing-original.pdf" },
      reason: "Simulated deferred cleanup"
    });
    const app = await buildApp();
    try {
      const token = await login(app);
      const response = await app.inject({
        method: "POST",
        url: "/v1/admin/media/storage-cleanup/retry",
        headers: { authorization: `Bearer ${token}` },
        payload: {}
      });
      expect(response.statusCode).toBe(200);
      expect((response.json() as { data: { pending: number; cleaned: number; failed: number } }).data).toEqual({ pending: 1, cleaned: 1, failed: 0 });

      const auditResponse = await app.inject({
        method: "GET",
        url: "/v1/admin/audit",
        headers: { authorization: `Bearer ${token}` }
      });
      expect(auditResponse.body).toContain("MEDIA_STORAGE_CLEANUP_COMPLETED");
    } finally {
      await app.close();
    }
  });
});

async function login(app: Awaited<ReturnType<typeof buildApp>>) {
  const loginResponse = await app.inject({
    method: "POST",
    url: "/v1/admin/auth/login",
    payload: {
      email: "media@moi.local",
      password: "media-pass"
    }
  });

  return (loginResponse.json() as { data: { token: string } }).data.token;
}

function multipartBody(
  boundary: string,
  part: { name: string; filename: string; contentType: string; body: Buffer }
) {
  return Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${part.name}"; filename="${part.filename}"\r\nContent-Type: ${part.contentType}\r\n\r\n`
    ),
    part.body,
    Buffer.from(`\r\n--${boundary}--\r\n`)
  ]);
}

function multipartPackageBody(
  boundary: string,
  input: {
    manifest: unknown;
    files: Array<{ name: string; filename: string; contentType: string; body: Buffer }>;
  }
) {
  const chunks: Buffer[] = [
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="manifest"\r\n\r\n${JSON.stringify(input.manifest)}\r\n`)
  ];

  for (const file of input.files) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${file.name}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`
      ),
      file.body,
      Buffer.from("\r\n")
    );
  }

  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return Buffer.concat(chunks);
}

function restoreEnv(key: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = value;
  }
}
