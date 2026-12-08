import Link from "next/link";
import { notFound } from "next/navigation";
import { entityCategoryLabels, getMessages } from "@wathiqa/i18n";
import { ENTITY_TYPES, type EntityType, type Locale } from "@wathiqa/shared-types";
import { isLocale } from "../../src/lib/locale";

const entityIcons: Record<EntityType, string> = {
  INDIVIDUAL: "/images/category-individual.png",
  FAMILY: "/images/category-family.png",
  ORGANISATION: "/images/category-organisation.png",
  MINISTRY: "/images/category-ministry.png"
};

export default function HomePage({ params }: { params: { locale: string } }) {
  if (!isLocale(params.locale)) {
    notFound();
  }

  const locale: Locale = params.locale;
  const t = getMessages(locale);
  const labels = entityCategoryLabels[locale];
  const projectName = t.common.projectName;

  return (
    <section className="resilience-home">
      <h1 className="visually-hidden">{projectName}</h1>

      <div
        className="home-hero"
        role="img"
        aria-label={locale === "ar" ? "حضرة صاحب الجلالة الملك حمد بن عيسى آل خليفة" : "His Majesty King Hamad bin Isa Al Khalifa"}
      />

      <div className="home-categories" aria-label={t.home.categoryTitle}>
        {ENTITY_TYPES.map((type) => {
          const accessibleLabel = locale === "ar" ? `استعرض أرشيف ${labels[type]}` : `Browse ${labels[type]}`;

          return (
          <Link key={type} className="home-category-card" href={`/${locale}/search?type=${type}`} aria-label={accessibleLabel}>
            <img className="home-category-icon" src={entityIcons[type]} alt="" aria-hidden="true" />
            <span className="home-category-label">{labels[type]}</span>
          </Link>
          );
        })}
      </div>
    </section>
  );
}
