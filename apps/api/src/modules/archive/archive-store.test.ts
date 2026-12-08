import { afterEach, describe, expect, it } from "vitest";
import {
  dryRunIngestBatch,
  findPublishedRecord,
  findAdminRecord,
  getArchiveMonitoringSummary,
  ingestBatch,
  listAuditLogs,
  listIngestBatches,
  publishRecord,
  resetArchiveForTests,
  searchPublishedRecords,
  updateRecordMetadata,
  verifyRecord,
  withholdRecord
} from "./archive-store";

describe("archive ingestion store", () => {
  afterEach(() => {
    resetArchiveForTests();
  });

  it("ingests a batch and keeps new records unpublished by default", () => {
    const report = ingestBatch("unit-test", [
      {
        externalKey: "moi-001",
        entityType: "INDIVIDUAL",
        displayNameAr: "سارة البحرينية",
        displayNameEn: "Sara Al Bahraini",
        documentRef: "batch/document.pdf"
      }
    ]);

    expect(report.totals.created).toBe(1);
    expect(report.rows[0]?.status).toBe("CREATED");
    expect(searchPublishedRecords("Sara", "ALL", 10)).toHaveLength(0);
    expect(findPublishedRecord(report.rows[0]?.recordId ?? "")).toBeUndefined();
  });

  it("upserts by stable external key without duplicates", () => {
    ingestBatch("unit-test", [
      {
        externalKey: "moi-002",
        entityType: "FAMILY",
        displayNameAr: "عائلة البحرين",
        displayNameEn: "Al Bahrain Family",
        documentRef: "batch/document.pdf"
      }
    ]);
    const second = ingestBatch("unit-test", [
      {
        externalKey: "moi-002",
        entityType: "FAMILY",
        displayNameAr: "عائلة البحرين",
        displayNameEn: "Al Bahrain Family Updated",
        documentRef: "batch/document-v2.pdf",
        photoRef: "batch/photo.jpg"
      }
    ]);

    expect(second.totals.created).toBe(0);
    expect(second.totals.updated).toBe(1);
    expect(second.rows[0]?.status).toBe("UPDATED");
    expect(listIngestBatches()).toHaveLength(2);
  });

  it("dry-runs ingestion without mutating records or batch history", () => {
    ingestBatch("unit-test", [
      {
        externalKey: "moi-dry-001",
        entityType: "INDIVIDUAL",
        displayNameAr: "سجل تحقق",
        displayNameEn: "Dry Run Record",
        documentRef: "batch/document.pdf"
      }
    ]);

    const report = dryRunIngestBatch("dry-run-test", [
      {
        externalKey: "moi-dry-001",
        entityType: "INDIVIDUAL",
        displayNameAr: "سجل تحقق",
        displayNameEn: "Dry Run Record Updated",
        documentRef: "batch/document-v2.pdf"
      },
      {
        externalKey: "moi-dry-002",
        entityType: "FAMILY",
        displayNameAr: "عائلة التحقق",
        displayNameEn: "Dry Run Family"
      },
      {
        externalKey: "moi-dry-002",
        entityType: "FAMILY",
        displayNameAr: "عائلة التحقق",
        displayNameEn: "Dry Run Family Duplicate"
      }
    ]);

    expect(report.mode).toBe("DRY_RUN");
    expect(report.totals.created).toBe(1);
    expect(report.totals.updated).toBe(2);
    expect(report.rows.map((row) => row.status)).toEqual(["WOULD_UPDATE", "WOULD_CREATE", "WOULD_UPDATE"]);
    expect(report.rows[2]?.warnings).toContain("Duplicate externalKey appears earlier in this manifest; the later row will update the same record");
    expect(listIngestBatches()).toHaveLength(1);
    expect(findAdminRecord(report.rows[1]?.recordId ?? "")).toBeUndefined();
  });

  it("reports warnings for incomplete rows without failing the whole batch", () => {
    const report = ingestBatch("unit-test", [
      {
        externalKey: "moi-003",
        entityType: "ORGANISATION",
        displayNameAr: "مؤسسة وطنية"
      }
    ]);

    expect(report.totals.warnings).toBe(2);
    expect(report.rows[0]?.warnings).toContain("No media references supplied");
    expect(report.rows[0]?.warnings).toContain("English/transliteration name is missing");
  });

  it("publishes only after verification and records the audit trail", () => {
    const report = ingestBatch("unit-test", [
      {
        externalKey: "moi-004",
        entityType: "MINISTRY",
        displayNameAr: "مكتب وطني",
        displayNameEn: "National Office",
        documentRef: "batch/office-document.pdf",
        photoRef: "batch/office-photo.jpg"
      }
    ]);
    const recordId = report.rows[0]?.recordId ?? "";

    expect(findAdminRecord(recordId)?.status).toBe("INGESTED");
    expect(() => publishRecord(recordId, { reason: "Attempt publish before review", actorId: "unit-test" })).toThrow(
      "Record must be verified before publishing."
    );
    expect(findPublishedRecord(recordId)).toBeUndefined();

    const verified = verifyRecord(recordId, { reason: "Curator reviewed signed decree", actorId: "unit-test" });
    expect(verified?.status).toBe("VERIFIED");

    const published = publishRecord(recordId, { reason: "Approved for public archive", actorId: "unit-test" });
    expect(published?.status).toBe("PUBLISHED");
    const searchResults = searchPublishedRecords("National Office", "ALL", 10);
    expect(searchResults).toHaveLength(1);
    expect(searchResults[0]?.documentMediaId).toBe(`${recordId}_document`);
    expect(findPublishedRecord(recordId)?.mediaItems[0]).toMatchObject({
      id: `${recordId}_document`,
      kind: "DOCUMENT",
      collection: "DOCUMENT"
    });
    expect(findPublishedRecord(recordId)?.mediaItems).toHaveLength(2);

    expect(listAuditLogs().map((entry) => entry.action)).toEqual(["RECORD_PUBLISHED", "RECORD_VERIFIED"]);
  });

  it("audits metadata corrections and returns verified records to review", () => {
    const report = ingestBatch("unit-test", [
      {
        externalKey: "moi-edit-001",
        entityType: "FAMILY",
        displayNameAr: "عائلة التجربة",
        displayNameEn: "Test Family",
        documentRef: "batch/document.pdf"
      }
    ]);
    const recordId = report.rows[0]?.recordId ?? "";
    verifyRecord(recordId, { reason: "Initial verification", actorId: "curator-1" });

    const updated = updateRecordMetadata(recordId, {
      displayNameAr: "عائلة التجربة الوطنية",
      displayNameEn: null,
      year: 2026,
      reason: "Corrected the supplied archive metadata"
    }, "curator-1");

    expect(updated?.displayNameAr).toBe("عائلة التجربة الوطنية");
    expect(updated?.displayNameEn).toBeUndefined();
    expect(updated?.status).toBe("INGESTED");
    expect(updated?.verifiedAt).toBeUndefined();
    expect(listAuditLogs()[0]).toMatchObject({
      action: "RECORD_UPDATED",
      actorId: "curator-1",
      reason: "Corrected the supplied archive metadata"
    });
  });

  it("requires a published record to be withheld before metadata editing", () => {
    expect(() => updateRecordMetadata("rec_mohamed_hawaj_001", {
      displayNameAr: "محمد الحواج",
      reason: "Attempted correction"
    }, "curator-1")).toThrow("Published records must be withheld before editing.");
  });

  it("withholds published records from public search", () => {
    const withheld = withholdRecord("rec_mohamed_hawaj_001", {
      reason: "Temporarily removed for record correction",
      actorId: "unit-test"
    });

    expect(withheld?.status).toBe("WITHHELD");
    expect(findPublishedRecord("rec_mohamed_hawaj_001")).toBeUndefined();
    expect(searchPublishedRecords("Mohamed Al Hawaj", "ALL", 10)).toHaveLength(0);
    expect(listAuditLogs()[0]?.action).toBe("RECORD_WITHHELD");
  });

  it("summarizes archive monitoring health", () => {
    const report = ingestBatch("monitoring-test", [
      {
        externalKey: "archive-monitoring-001",
        entityType: "INDIVIDUAL",
        displayNameAr: "سجل مراقبة",
        displayNameEn: "Monitoring Record",
        documentRef: "monitoring/document.pdf"
      }
    ]);

    verifyRecord(report.rows[0]?.recordId ?? "", {
      reason: "Monitoring summary review",
      actorId: "unit-test"
    });

    const summary = getArchiveMonitoringSummary();

    expect(summary.records.total).toBe(4);
    expect(summary.records.byStatus.PUBLISHED).toBe(2);
    expect(summary.records.byStatus.VERIFIED).toBe(2);
    expect(summary.records.pendingReview).toBe(2);
    expect(summary.media.withDocument).toBe(4);
    expect(summary.media.completeSet).toBe(2);
    expect(summary.ingestion.batches).toBe(1);
    expect(summary.ingestion.recordsReceived).toBe(1);
    expect(summary.audit.total).toBe(1);
    expect(summary.readiness.publicArchiveOnline).toBe(true);
    expect(summary.readiness.hasPendingReview).toBe(true);
  });
});
