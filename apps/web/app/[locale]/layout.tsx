import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { getMessages, localeDirection } from "@wathiqa/i18n";
import type { Locale } from "@wathiqa/shared-types";
import { Topbar } from "../../src/components/topbar";
import { isLocale } from "../../src/lib/locale";

export function generateStaticParams() {
  return [{ locale: "ar" }, { locale: "en" }];
}

export default function LocaleLayout({
  children,
  params
}: {
  children: ReactNode;
  params: { locale: string };
}) {
  if (!isLocale(params.locale)) {
    notFound();
  }

  const locale: Locale = params.locale;
  const t = getMessages(locale);

  return (
    <div className="app-shell" lang={locale} dir={localeDirection[locale]}>
      <a className="skip-link" href="#main">
        {t.common.skipToContent}
      </a>
      <Topbar locale={locale} />
      <main id="main">{children}</main>
    </div>
  );
}
