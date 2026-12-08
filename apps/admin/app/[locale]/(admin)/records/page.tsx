import { getMessages } from "@wathiqa/i18n";
import type { Locale } from "@wathiqa/shared-types";
import { RecordsClient } from "../../../../src/components/records-client";

export default function RecordsPage({ params }: { params: { locale: Locale } }) {
  const t = getMessages(params.locale);

  return (
    <>
      <header className="admin-page-header">
        <p>{params.locale === "ar" ? "المراجعة والنشر" : "Review and publishing"}</p>
        <h1 className="admin-title">{t.admin.records}</h1>
        <span>
          {params.locale === "ar"
            ? "راجع الحقول والوسائط، تحقق من السجلات الجديدة، ثم اعتمدها للنشر."
            : "Review fields and media, verify new records, then approve them for publication."}
        </span>
      </header>
      <RecordsClient locale={params.locale} />
    </>
  );
}
