import { getMessages } from "@wathiqa/i18n";
import type { Locale } from "@wathiqa/shared-types";
import { IngestClient } from "../../../../src/components/ingest-client";
import { AdminPermissionGate } from "../../../../src/components/admin-auth-gate";

export default function IngestPage({ params }: { params: { locale: Locale } }) {
  const t = getMessages(params.locale);

  return (
    <>
      <header className="admin-page-header">
        <p>{params.locale === "ar" ? "إضافة المحتوى" : "Add content"}</p>
        <h1 className="admin-title">{t.admin.ingestion}</h1>
        <span>
          {params.locale === "ar"
            ? "أضف اسماً واحداً أو عدة أسماء، ثم اربط الوثائق والصور والفيديوهات بكل سجل بوضوح. تنتقل الإضافات إلى المراجعة قبل النشر."
            : "Add one archive or several, then clearly assign documents, photos, and videos to each name. New additions move to review before publication."}
        </span>
      </header>
      <AdminPermissionGate locale={params.locale} permission="INGEST_MANIFEST">
        <IngestClient locale={params.locale} />
      </AdminPermissionGate>
    </>
  );
}
