import { notFound } from "next/navigation";
import type { Locale } from "@wathiqa/shared-types";
import { RecordClient } from "../../../../src/components/record-client";
import { isLocale } from "../../../../src/lib/locale";

export default function RecordPage({ params }: { params: { locale: string; id: string } }) {
  if (!isLocale(params.locale)) {
    notFound();
  }

  const locale: Locale = params.locale;

  return (
    <section className="resilience-page">
      <div className="resilience-page-inner">
        <RecordClient locale={locale} recordId={params.id} />
      </div>
    </section>
  );
}
