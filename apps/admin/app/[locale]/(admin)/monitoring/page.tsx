import { getMessages } from "@wathiqa/i18n";
import type { Locale } from "@wathiqa/shared-types";
import { MonitoringClient } from "../../../../src/components/monitoring-client";

export default function MonitoringPage({ params }: { params: { locale: Locale } }) {
  const t = getMessages(params.locale);

  return (
    <>
      <header className="admin-page-header">
        <p>{params.locale === "ar" ? "الصحة التشغيلية" : "Operational health"}</p>
        <h1 className="admin-title">{t.admin.monitoring}</h1>
        <span>
          {params.locale === "ar"
            ? "راقب جاهزية الأرشيف وجودة الوسائط وسجل العمليات من مؤشرات حية."
            : "Track archive readiness, media quality, and operational activity through live indicators."}
        </span>
      </header>
      <MonitoringClient locale={params.locale} />
    </>
  );
}
