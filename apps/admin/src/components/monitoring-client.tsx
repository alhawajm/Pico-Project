"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ENTITY_TYPES,
  RECORD_STATUSES,
  type AdminMonitoringSummary,
  type AuditLogEntry,
  type EntityType,
  type IngestBatchReport,
  type Locale,
  type RecordStatus
} from "@wathiqa/shared-types";
import { apiClient } from "../lib/api";
import { useAdminSession } from "./admin-auth-gate";

export function MonitoringClient({ locale }: { locale: Locale }) {
  const labels = useMemo(() => getLabels(locale), [locale]);
  const { can } = useAdminSession();
  const [summary, setSummary] = useState<AdminMonitoringSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRetryingCleanup, setIsRetryingCleanup] = useState(false);
  const [cleanupNotice, setCleanupNotice] = useState<string | null>(null);

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => void load({ quiet: true }), 30000);

    return () => window.clearInterval(interval);
  }, []);

  async function load(options: { quiet?: boolean } = {}) {
    if (!options.quiet) {
      setIsLoading(true);
    }
    setError(null);

    try {
      const response = await apiClient.getAdminMonitoring();
      setSummary(response.data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.loadError);
    } finally {
      if (!options.quiet) {
        setIsLoading(false);
      }
    }
  }

  async function exportAudit() {
    setError(null);
    setIsExporting(true);

    try {
      const csv = await apiClient.exportAuditCsv();
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `wathiqa-audit-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.append(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.exportError);
    } finally {
      setIsExporting(false);
    }
  }

  async function retryStorageCleanup() {
    setError(null);
    setCleanupNotice(null);
    setIsRetryingCleanup(true);
    try {
      const response = await apiClient.retryMediaStorageCleanup();
      setCleanupNotice(labels.cleanupResult(response.data.cleaned, response.data.failed));
      await load({ quiet: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.cleanupError);
    } finally {
      setIsRetryingCleanup(false);
    }
  }

  if (isLoading && !summary) {
    return <div className="admin-card">{labels.loading}</div>;
  }

  if (!summary) {
    return (
      <div className="admin-card">
        <p className="admin-error">{error ?? labels.loadError}</p>
      </div>
    );
  }

  const attentionCount = summary.records.pendingReview + summary.media.missingAll;
  const archiveIsReady = attentionCount === 0;

  return (
    <div className="monitoring-dashboard monitoring-dashboard-simple">
      <section className="admin-card monitoring-hero monitoring-hero-simple">
        <div>
          <p className="monitoring-eyebrow">{labels.generatedAt}: {formatDate(summary.generatedAt, locale)}</p>
          <h2>{archiveIsReady ? labels.allClear : labels.attentionRequired}</h2>
          <p className={`monitoring-status-copy ${archiveIsReady ? "ready" : "attention"}`}>
            {archiveIsReady ? labels.allClearCopy : labels.attentionCopy(attentionCount)}
          </p>
        </div>
        <div className="monitoring-actions">
          <button className="admin-secondary" type="button" onClick={() => void load()}>
            {labels.refresh}
          </button>
        </div>
      </section>

      {error ? <p className="admin-error">{error}</p> : null}
      {cleanupNotice ? <p className="admin-feedback success" role="status">{cleanupNotice}</p> : null}

      <section className="monitoring-priority-grid" aria-label={labels.dailySnapshot}>
        <MetricCard label={labels.publicRecords} value={summary.records.publicRecords} detail={labels.publicArchive} tone="green" />
        <MetricCard label={labels.pendingReview} value={summary.records.pendingReview} detail={labels.needsDecision} tone={summary.records.pendingReview > 0 ? "blue" : "green"} />
        <MetricCard label={labels.recordsNeedingMedia} value={summary.media.missingAll} detail={summary.media.missingAll > 0 ? labels.needsMedia : labels.noActionNeeded} tone={summary.media.missingAll > 0 ? "red" : "green"} />
      </section>

      <section className="monitoring-main-grid">
        <section className="admin-card monitoring-daily-card">
          <p className="monitoring-eyebrow">{labels.dailySnapshot}</p>
          <h2 className="admin-section-title">{labels.readiness}</h2>
          <p className="admin-muted monitoring-intro">{labels.dailySnapshotCopy}</p>
          <ReadinessRow label={labels.publicArchive} ready={summary.readiness.publicArchiveOnline} labels={labels} />
          <ReadinessRow label={labels.museumAttract} ready={summary.readiness.hasAttractContent} labels={labels} />
          <ReadinessRow label={labels.reviewQueue} ready={summary.readiness.hasPendingReview} inverse labels={labels} />
          <p className="admin-muted">{labels.lastPublished}: {formatDate(summary.readiness.lastPublishedAt, locale)}</p>
        </section>

        <section className="admin-card monitoring-media-card">
          <p className="monitoring-eyebrow">{labels.mediaOverview}</p>
          <h2 className="admin-section-title">{labels.mediaHealth}</h2>
          <p className="admin-muted monitoring-intro">{labels.mediaOverviewCopy}</p>
          <dl className="monitoring-media-list">
            <div><dt>{labels.documents}</dt><dd>{summary.media.withDocument}</dd></div>
            <div><dt>{labels.photos}</dt><dd>{summary.media.withPhoto}</dd></div>
            <div><dt>{labels.videos}</dt><dd>{summary.media.withVideo}</dd></div>
          </dl>
          <p className={`monitoring-media-note ${summary.media.missingAll > 0 ? "attention" : "ready"}`}>
            {summary.media.missingAll > 0 ? labels.needsMedia : labels.noMissingMedia}
          </p>
        </section>
      </section>

      <details className="admin-card monitoring-details">
        <summary>
          <span>
            <strong>{labels.details}</strong>
            <small>{labels.detailsCopy}</small>
          </span>
        </summary>
        <div className="monitoring-details-content">
          <section className="monitoring-detail-section">
            <h3>{labels.statusBreakdown}</h3>
            <Distribution
              total={summary.records.total}
              items={RECORD_STATUSES.map((status) => ({
                label: labels.statuses[status],
                value: summary.records.byStatus[status],
                tone: status.toLocaleLowerCase("en")
              }))}
            />
          </section>

          <section className="monitoring-detail-section">
            <h3>{labels.entityBreakdown}</h3>
            <Distribution
              total={summary.records.total}
              items={ENTITY_TYPES.map((entityType) => ({
                label: labels.entityTypes[entityType],
                value: summary.records.byEntityType[entityType],
                tone: "entity"
              }))}
            />
          </section>

          <section className="monitoring-detail-section monitoring-detail-section-wide">
            <h3>{labels.ingestion}</h3>
            <dl className="monitoring-ingestion-list">
              <div><dt>{labels.batches}</dt><dd>{summary.ingestion.batches}</dd></div>
              <div><dt>{labels.received}</dt><dd>{summary.ingestion.recordsReceived}</dd></div>
              <div><dt>{labels.created}</dt><dd>{summary.ingestion.created}</dd></div>
              <div><dt>{labels.updated}</dt><dd>{summary.ingestion.updated}</dd></div>
              <div><dt>{labels.warnings}</dt><dd>{summary.ingestion.warnings}</dd></div>
              <div><dt>{labels.failed}</dt><dd>{summary.ingestion.failed}</dd></div>
            </dl>
            <BatchList batches={summary.ingestion.recentBatches} locale={locale} labels={labels} />
          </section>

          <section className="monitoring-detail-section monitoring-detail-section-wide">
            <h3>{labels.audit}</h3>
            <AuditList entries={summary.audit.recent} locale={locale} labels={labels} />
          </section>

          {can("MANAGE_MEDIA") || can("EXPORT_AUDIT") ? (
            <section className="monitoring-detail-section monitoring-support-actions">
              <h3>{labels.supportActions}</h3>
              <div className="monitoring-actions">
                {can("MANAGE_MEDIA") ? <button className="admin-secondary" type="button" onClick={() => void retryStorageCleanup()} disabled={isRetryingCleanup}>{isRetryingCleanup ? labels.cleanupWorking : labels.retryCleanup}</button> : null}
                {can("EXPORT_AUDIT") ? <button className="admin-secondary" type="button" onClick={() => void exportAudit()} disabled={isExporting}>{isExporting ? labels.exporting : labels.exportAudit}</button> : null}
              </div>
            </section>
          ) : null}
        </div>
      </details>
    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  tone = "default"
}: {
  label: string;
  value: number;
  detail: string;
  tone?: "default" | "green" | "blue" | "red" | "gold";
}) {
  return (
    <article className={`monitoring-metric tone-${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function ReadinessRow({
  label,
  ready,
  inverse = false,
  labels
}: {
  label: string;
  ready: boolean;
  inverse?: boolean;
  labels: { ready: string; needsAction: string };
}) {
  const good = inverse ? !ready : ready;
  return (
    <div className="readiness-row">
      <span>{label}</span>
      <strong className={good ? "ready" : "attention"}>{good ? labels.ready : labels.needsAction}</strong>
    </div>
  );
}

function Distribution({
  total,
  items
}: {
  total: number;
  items: Array<{ label: string; value: number; tone: string }>;
}) {
  return (
    <div className="distribution-list">
      {items.map((item) => (
        <div key={item.label}>
          <span>
            <strong>{item.label}</strong>
            <small>{item.value}</small>
          </span>
          <i className={`tone-${item.tone}`} style={{ inlineSize: `${percent(item.value, total)}%` }} />
        </div>
      ))}
    </div>
  );
}

function BatchList({
  batches,
  locale,
  labels
}: {
  batches: IngestBatchReport[];
  locale: Locale;
  labels: ReturnType<typeof getLabels>;
}) {
  if (batches.length === 0) {
    return <p className="admin-muted">{labels.noBatches}</p>;
  }

  return (
    <div className="monitoring-table" role="table" aria-label={labels.ingestion}>
      <div className="monitoring-table-row head" role="row">
        <span>{labels.source}</span>
        <span>{labels.received}</span>
        <span>{labels.created}</span>
        <span>{labels.warnings}</span>
      </div>
      {batches.map((batch) => (
        <div className="monitoring-table-row" role="row" key={batch.batchId}>
          <span>{batch.source}</span>
          <span>{formatDate(batch.receivedAt, locale)}</span>
          <span>{batch.totals.created} / {batch.totals.updated}</span>
          <span>{batch.totals.warnings}</span>
        </div>
      ))}
    </div>
  );
}

function AuditList({
  entries,
  locale,
  labels
}: {
  entries: AuditLogEntry[];
  locale: Locale;
  labels: ReturnType<typeof getLabels>;
}) {
  if (entries.length === 0) {
    return <p className="admin-muted">{labels.noAudit}</p>;
  }

  return (
    <div className="audit-list monitoring-audit">
      {entries.map((entry) => (
        <div key={entry.id}>
          <strong>{labels.auditActions[entry.action] ?? entry.action}</strong>
          <span>{entry.reason ?? "-"}</span>
          <small>{formatDate(entry.occurredAt, locale)} · {entry.actorId ?? "system"}</small>
        </div>
      ))}
    </div>
  );
}

function percent(value: number, total: number) {
  if (total <= 0) {
    return 0;
  }

  return Math.max(3, Math.round((value / total) * 100));
}

function formatDate(value: string | undefined, locale: Locale) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat(locale === "ar" ? "ar-BH" : "en-BH", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

function getLabels(locale: Locale) {
  return locale === "ar"
      ? {
        allScreensReady: "جاهز للشاشات الثلاث",
        allClear: "الأرشيف جاهز للاستخدام",
        allClearCopy: "لا توجد سجلات أو وسائط تحتاج إجراءً منك الآن.",
        attentionRequired: "هناك عناصر تحتاج مراجعتك",
        attentionCopy: (count: number) => `لديك ${count} ${count === 1 ? "عنصر يحتاج" : "عناصر تحتاج"} إلى متابعة قبل النشر.`,
        audit: "سجل التدقيق",
        auditActions: {
          RECORD_VERIFIED: "تم التحقق",
          RECORD_PUBLISHED: "تم النشر",
          RECORD_WITHHELD: "تم الحجب"
        } as Record<string, string>,
        batches: "الدفعات",
        completeSets: "مجموعات كاملة",
        dailySnapshot: "المتابعة اليومية",
        dailySnapshotCopy: "هذه هي النقاط التي تحتاجها في بداية اليوم.",
        details: "التفاصيل والتقارير",
        detailsCopy: "التوزيعات وسجل الاستيعاب والتدقيق عند الحاجة.",
        retryCleanup: "إعادة محاولة تنظيف التخزين",
        cleanupWorking: "جارٍ تنظيف التخزين...",
        cleanupError: "تعذرت إعادة محاولة تنظيف ملفات التخزين.",
        cleanupResult: (cleaned: number, failed: number) => `تم تنظيف ${cleaned} ملف، وتعذر تنظيف ${failed}.`,
        created: "جديد",
        createdDetail: "أضيف للأرشيف",
        documents: "وثائق",
        entityBreakdown: "توزيع الكيانات",
        entityTypes: {
          INDIVIDUAL: "فرد",
          FAMILY: "عائلة",
          ORGANISATION: "جهة",
          MINISTRY: "وزارة"
        } as Record<EntityType, string>,
        failed: "فشل",
        failedDetail: "صفوف تحتاج معالجة",
        exportAudit: "تصدير التدقيق",
        exportError: "تعذر تصدير سجل التدقيق.",
        exporting: "جاري التصدير...",
        generatedAt: "آخر تحديث",
        ingestion: "حالة الاستيعاب",
        lastPublished: "آخر نشر",
        latestBatchAt: (value: string) => `آخر دفعة: ${value}`,
        loadError: "تعذر تحميل مراقبة النظام.",
        loading: "جاري تحميل مراقبة النظام...",
        mediaHealth: "سلامة الوسائط",
        mediaOverview: "ملخص الوسائط",
        mediaOverviewCopy: "نظرة سريعة على المواد المرتبطة بالسجلات في الأرشيف.",
        mediaReady: "مرتبط بالأرشيف",
        missingAll: "بلا وسائط",
        museumAttract: "محتوى العرض المتحفي",
        needsMedia: "يحتاج ربط وسائط",
        needsAction: "يتطلب متابعة",
        needsDecision: "سجلات تنتظر قرارك",
        noMissingMedia: "لا توجد سجلات بلا وسائط.",
        noActionNeeded: "لا توجد عناصر تحتاج إجراءً",
        noAudit: "لا توجد إجراءات تدقيق بعد.",
        noBatches: "لا توجد دفعات استيعاب بعد.",
        operationalView: "جاهزية الأرشيف الوطني",
        pendingReview: "قيد المراجعة",
        photos: "صور",
        publicArchive: "الأرشيف العام",
        publicRecords: "منشور",
        publishGate: "ينتظر قرار الوزارة",
        readiness: "جاهزية التشغيل",
        received: "مستلم",
        records: "السجلات",
        recordsNeedingMedia: "سجلات تحتاج وسائط",
        refresh: "تحديث",
        ready: "جاهز",
        reviewQueue: "طابور المراجعة",
        source: "المصدر",
        supportActions: "الدعم والتصدير",
        statusBreakdown: "حالات السجلات",
        statuses: {
          INGESTED: "مستوعب",
          VERIFIED: "تم التحقق",
          PUBLISHED: "منشور",
          WITHHELD: "محجوب"
        } as Record<RecordStatus, string>,
        totalRecords: "إجمالي السجلات",
        updated: "محدّث",
        updatedDetail: "تم تحديثه",
        videos: "فيديو",
        warningDetail: "تنبيهات في البيانات",
        warnings: "تنبيهات",
        withheld: "محجوب",
        withheldDetail: "غير ظاهر للعامة"
      }
    : {
        allScreensReady: "Ready for all screens",
        allClear: "The archive is ready",
        allClearCopy: "There are no records or media items requiring your attention right now.",
        attentionRequired: "A few items need your review",
        attentionCopy: (count: number) => `${count} item${count === 1 ? " needs" : "s need"} attention before publication.`,
        audit: "Audit trail",
        auditActions: {
          RECORD_VERIFIED: "Verified",
          RECORD_PUBLISHED: "Published",
          RECORD_WITHHELD: "Withheld"
        } as Record<string, string>,
        batches: "Batches",
        completeSets: "Complete sets",
        dailySnapshot: "Daily overview",
        dailySnapshotCopy: "The essential checks for the start of your day.",
        details: "Details and reports",
        detailsCopy: "Record breakdowns, import history, and audit activity when you need them.",
        retryCleanup: "Retry storage cleanup",
        cleanupWorking: "Cleaning storage...",
        cleanupError: "Unable to retry storage cleanup.",
        cleanupResult: (cleaned: number, failed: number) => `${cleaned} stored file${cleaned === 1 ? "" : "s"} cleaned; ${failed} failed.`,
        created: "Created",
        createdDetail: "Added to archive",
        documents: "Documents",
        entityBreakdown: "Entity mix",
        entityTypes: {
          INDIVIDUAL: "Individual",
          FAMILY: "Family",
          ORGANISATION: "Organisation",
          MINISTRY: "Ministry"
        } as Record<EntityType, string>,
        failed: "Failed",
        failedDetail: "Rows requiring action",
        exportAudit: "Export audit",
        exportError: "Unable to export audit trail.",
        exporting: "Exporting...",
        generatedAt: "Updated",
        ingestion: "Ingestion status",
        lastPublished: "Last published",
        latestBatchAt: (value: string) => `Latest batch: ${value}`,
        loadError: "Unable to load system monitoring.",
        loading: "Loading system monitoring...",
        mediaHealth: "Media health",
        mediaOverview: "Media overview",
        mediaOverviewCopy: "A quick view of materials linked to archive records.",
        mediaReady: "Linked in archive",
        missingAll: "No media",
        museumAttract: "Museum attract content",
        needsMedia: "Needs media linking",
        needsAction: "Needs attention",
        needsDecision: "Records awaiting your decision",
        noMissingMedia: "No records are missing media.",
        noActionNeeded: "No action needed",
        noAudit: "No audit actions yet.",
        noBatches: "No ingest batches yet.",
        operationalView: "National archive readiness",
        pendingReview: "Pending review",
        photos: "Photos",
        publicArchive: "Public archive",
        publicRecords: "Published",
        publishGate: "Awaiting publication decision",
        readiness: "Operational readiness",
        received: "Received",
        records: "Records",
        recordsNeedingMedia: "Records needing media",
        refresh: "Refresh",
        ready: "Ready",
        reviewQueue: "Review queue",
        source: "Source",
        supportActions: "Support and export",
        statusBreakdown: "Record statuses",
        statuses: {
          INGESTED: "Ingested",
          VERIFIED: "Verified",
          PUBLISHED: "Published",
          WITHHELD: "Withheld"
        } as Record<RecordStatus, string>,
        totalRecords: "Total records",
        updated: "Updated",
        updatedDetail: "Changed in archive",
        videos: "Videos",
        warningDetail: "Data warnings",
        warnings: "Warnings",
        withheld: "Withheld",
        withheldDetail: "Hidden from public"
      };
}
