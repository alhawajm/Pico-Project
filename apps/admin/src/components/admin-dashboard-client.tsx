"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { AdminMonitoringSummary, Locale } from "@wathiqa/shared-types";
import { apiClient, museumBaseUrl, publicWebBaseUrl } from "../lib/api";
import { useAdminSession } from "./admin-auth-gate";

export function AdminDashboardClient({ locale }: { locale: Locale }) {
  const labels = useMemo(() => getLabels(locale), [locale]);
  const { can } = useAdminSession();
  const [summary, setSummary] = useState<AdminMonitoringSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiClient
      .getAdminMonitoring()
      .then((response) => {
        setSummary(response.data);
        setError(null);
      })
      .catch(() => setError(labels.loadError));
  }, [labels.loadError]);

  if (error) {
    return <p className="admin-error">{error}</p>;
  }

  if (!summary) {
    return <div className="admin-card">{labels.loading}</div>;
  }

  return (
    <div className="admin-dashboard">
      <section className="admin-channel-strip">
        <div>
          <span className={summary.readiness.publicArchiveOnline ? "online" : "attention"} aria-hidden="true" />
          <p>{labels.channelEyebrow}</p>
          <strong>{labels.channelTitle}</strong>
          <small>{labels.channelDetail(summary.records.publicRecords)}</small>
        </div>
        <nav aria-label={labels.channels}>
          <a href={`${publicWebBaseUrl}/${locale}`} target="_blank" rel="noreferrer">{labels.publicSite}</a>
          <a href={`${museumBaseUrl}/${locale}`} target="_blank" rel="noreferrer">{labels.museumSite}</a>
          <Link href={`/${locale}/records`}>{labels.reviewQueue}</Link>
        </nav>
      </section>

      <section className="metric-grid">
        <Metric label={labels.totalRecords} value={summary.records.total} />
        <Metric label={labels.pendingReview} value={summary.records.pendingReview} />
        <Metric label={labels.publicRecords} value={summary.records.publicRecords} />
        <Metric label={labels.ingestBatches} value={summary.ingestion.batches} />
      </section>

      <section className="admin-pipeline-grid" aria-label={labels.pipeline}>
        <PipelineCard
          href={can("INGEST_MANIFEST") ? `/${locale}/ingest` : `/${locale}/records`}
          title={labels.ingestStep}
          value={summary.ingestion.recordsReceived}
          detail={labels.ingestDetail(summary.ingestion.created, summary.ingestion.updated)}
          meta={labels.warnings(summary.ingestion.warnings, summary.ingestion.failed)}
        />
        <PipelineCard
          href={`/${locale}/records`}
          title={labels.reviewStep}
          value={summary.records.pendingReview}
          detail={labels.reviewDetail(summary.records.byStatus.INGESTED, summary.records.byStatus.VERIFIED)}
          meta={labels.mediaDetail(summary.media.withDocument, summary.media.withPhoto, summary.media.withVideo)}
        />
        <PipelineCard
          href={`/${locale}/records`}
          title={labels.publishStep}
          value={summary.records.publicRecords}
          detail={labels.publishDetail(summary.records.withheldRecords)}
          meta={labels.lastPublished(summary.readiness.lastPublishedAt)}
        />
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <article className="admin-card admin-metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
      <i aria-hidden="true" />
    </article>
  );
}

function PipelineCard({
  title,
  value,
  detail,
  meta,
  href
}: {
  title: string;
  value: number;
  detail: string;
  meta: string;
  href: string;
}) {
  return (
    <Link className="admin-card admin-pipeline-card" href={href}>
      <span>{title}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
      <em>{meta}</em>
    </Link>
  );
}

function getLabels(locale: Locale) {
  return locale === "ar"
    ? {
        channels: "قنوات النشر",
        channelEyebrow: "الحالة التشغيلية",
        channelTitle: "الموقع العام وتجربة المتحف متصلان بالأرشيف",
        channelDetail: (count: number) => `${count} سجل منشور متاح للقنوات`,
        publicSite: "فتح الموقع العام",
        museumSite: "فتح تجربة المتحف",
        reviewQueue: "فتح قائمة المراجعة",
        ingestBatches: "دفعات الاستيعاب",
        ingestDetail: (created: number, updated: number) => `${created} جديد / ${updated} محدث`,
        ingestStep: "1. الاستيعاب",
        lastPublished: (value?: string) => value ? `آخر نشر: ${formatDate(value, locale)}` : "لا يوجد نشر بعد",
        loadError: "تعذر تحميل مؤشرات لوحة التحكم.",
        loading: "جار تحميل مؤشرات لوحة التحكم...",
        mediaDetail: (documents: number, photos: number, videos: number) => `${documents} وثيقة / ${photos} صورة / ${videos} فيديو`,
        pendingReview: "بانتظار المراجعة",
        pipeline: "مسار العمل",
        publicRecords: "منشور",
        publishDetail: (withheld: number) => `${withheld} محجوب`,
        publishStep: "3. الاعتماد والنشر",
        reviewDetail: (ingested: number, verified: number) => `${ingested} قيد التدقيق / ${verified} جاهز للنشر`,
        reviewStep: "2. مراجعة السجلات والوسائط",
        totalRecords: "السجلات",
        warnings: (warnings: number, failed: number) => `${warnings} تحذير / ${failed} فشل`
      }
    : {
        channels: "Publishing channels",
        channelEyebrow: "Operational status",
        channelTitle: "Public and museum experiences are connected to the archive",
        channelDetail: (count: number) => `${count} published records available to channels`,
        publicSite: "Open public site",
        museumSite: "Open museum experience",
        reviewQueue: "Open review queue",
        ingestBatches: "Ingest batches",
        ingestDetail: (created: number, updated: number) => `${created} created / ${updated} updated`,
        ingestStep: "1. Ingestion",
        lastPublished: (value?: string) => value ? `Last published: ${formatDate(value, locale)}` : "No published timestamp yet",
        loadError: "Unable to load dashboard analytics.",
        loading: "Loading dashboard analytics...",
        mediaDetail: (documents: number, photos: number, videos: number) => `${documents} documents / ${photos} photos / ${videos} videos`,
        pendingReview: "Pending review",
        pipeline: "Workflow pipeline",
        publicRecords: "Published",
        publishDetail: (withheld: number) => `${withheld} withheld`,
        publishStep: "3. Approve and publish",
        reviewDetail: (ingested: number, verified: number) => `${ingested} ingest review / ${verified} ready to publish`,
        reviewStep: "2. Review fields and media",
        totalRecords: "Records",
        warnings: (warnings: number, failed: number) => `${warnings} warnings / ${failed} failed`
      };
}

function formatDate(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}
