import Link from "next/link";
import { notFound } from "next/navigation";
import { ENTITY_TYPES, type EntityType, type Locale } from "@wathiqa/shared-types";
import { entityCategoryLabels, getMessages } from "@wathiqa/i18n";
import { SearchClient } from "../../../src/components/search-client";
import { isLocale } from "../../../src/lib/locale";

type SearchFilter = EntityType | "ALL";

const categoryNames: Record<Locale, Record<SearchFilter, string>> = {
  ar: {
    ALL: "الأرشيف",
    ...entityCategoryLabels.ar
  },
  en: {
    ALL: "Archive",
    ...entityCategoryLabels.en
  }
};

export default function SearchPage({
  params,
  searchParams
}: {
  params: { locale: string };
  searchParams: { q?: string; type?: EntityType; view?: string };
}) {
  if (!isLocale(params.locale)) {
    notFound();
  }

  const locale: Locale = params.locale;
  const selectedType = searchParams.type && ENTITY_TYPES.includes(searchParams.type) ? searchParams.type : "ALL";
  const projectName = getMessages(locale).common.projectName;

  return (
    <section className="resilience-page">
      <div className="resilience-page-inner">
        <header className="listing-header">
          <h1 className="resilience-page-title">{projectName}</h1>
          <nav className="breadcrumb" aria-label={locale === "ar" ? "مسار الصفحة" : "Breadcrumb"}>
            <Link href={`/${locale}`}>{locale === "ar" ? "الرئيسية" : "Home"}</Link>
            <span className="breadcrumb-separator" aria-hidden="true" />
            <span>{categoryNames[locale][selectedType]}</span>
          </nav>
        </header>

        <SearchClient
          locale={locale}
          initialQuery={searchParams.q ?? ""}
          initialType={selectedType}
          initialBrowseAll={searchParams.view === "all"}
        />
      </div>
    </section>
  );
}
