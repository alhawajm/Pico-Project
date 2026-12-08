import Link from "next/link";
import { getMessages, localeDirection } from "@wathiqa/i18n";
import type { Locale } from "@wathiqa/shared-types";
import { DisplayPanel, type MuseumScreenKind } from "../../src/components/display-client";
import { DisplayStatusClient } from "../../src/components/display-status-client";

const screens: MuseumScreenKind[] = ["document", "photo", "video"];

export default function MuseumHome({ params }: { params: { locale: Locale } }) {
  const t = getMessages(params.locale);
  const alternateLocale = params.locale === "ar" ? "en" : "ar";
  const labels = params.locale === "ar"
    ? { language: "English" }
    : { language: "العربية" };

  return (
    <main className="museum-shell museum-overview" lang={params.locale} dir={localeDirection[params.locale]}>
      <header className="museum-header">
        <Link className="museum-brand" href={`/${params.locale}`} aria-label={t.museum.attractTitle}>
          <img src="/images/committee-documenting-national-resilience-logo.png" alt={t.museum.attractTitle} />
          <span>{t.museum.attractTitle}</span>
        </Link>
        <DisplayStatusClient locale={params.locale} variant="summary" showcase={process.env.SHOWCASE_ENABLED === "1"} />
        <nav className="museum-header-actions" aria-label={t.common.primaryNavigation}>
          <Link className="museum-language-link" href={`/${alternateLocale}`}>{labels.language}</Link>
          <Link className="museum-console-link" href={`/${params.locale}/console`}>
            <span className="museum-console-icon" aria-hidden="true" />
            <span>{t.museum.consoleTitle}</span>
          </Link>
        </nav>
      </header>

      <section className="museum-grid" aria-label={t.museum.attractTitle}>
        {screens.map((screen) => (
          <DisplayPanel key={screen} locale={params.locale} screen={screen} />
        ))}
      </section>

      <footer className="museum-command-bar">
        <span className="museum-command-mode"><i aria-hidden="true" />{t.museum.idlePanel}</span>
        <span>{t.museum.screenDocument}</span>
        <span>{t.museum.screenBook}</span>
        <span>{t.museum.screenVideo}</span>
        <Link href={`/${params.locale}/console`}>{t.museum.consoleTitle}<i aria-hidden="true" /></Link>
      </footer>
    </main>
  );
}
