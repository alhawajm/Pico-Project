import Link from "next/link";
import { getMessages, localeDirection } from "@wathiqa/i18n";
import type { Locale } from "@wathiqa/shared-types";
import { ConsoleClient } from "../../../src/components/console-client";
import { DisplayStatusClient } from "../../../src/components/display-status-client";

export default function ConsolePage({ params }: { params: { locale: Locale } }) {
  const t = getMessages(params.locale);
  const alternateLocale = params.locale === "ar" ? "en" : "ar";
  const labels = params.locale === "ar"
    ? { back: "شاشات العرض", language: "English" }
    : { back: "Display overview", language: "العربية" };

  return (
    <main className="museum-shell museum-console-shell" lang={params.locale} dir={localeDirection[params.locale]}>
      <header className="museum-header console-header">
        <Link className="museum-brand" href={`/${params.locale}`} aria-label={t.museum.attractTitle}>
          <img src="/images/committee-documenting-national-resilience-logo.png" alt={t.museum.attractTitle} />
        </Link>
        <DisplayStatusClient locale={params.locale} variant="summary" showcase={process.env.SHOWCASE_ENABLED === "1"} />
        <nav className="museum-header-actions" aria-label={t.common.primaryNavigation}>
          <Link className="museum-language-link" href={`/${alternateLocale}/console`}>{labels.language}</Link>
          <Link className="museum-console-link" href={`/${params.locale}`}>
            <span className="museum-grid-icon" aria-hidden="true" />
            <span>{labels.back}</span>
          </Link>
        </nav>
      </header>

      <div className="museum-console-layout">
        <section className="console-introduction">
          <p className="console-kicker">{t.museum.attractTitle}</p>
          <h1>{t.museum.consoleTitle}</h1>
          <p>{t.museum.attractSubtitle}</p>
        </section>

        <section className="console-panel standalone-console-panel">
          <ConsoleClient locale={params.locale} />
        </section>
      </div>

      <DisplayStatusClient locale={params.locale} variant="footer" showcase={process.env.SHOWCASE_ENABLED === "1"} />
    </main>
  );
}
