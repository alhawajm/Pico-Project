"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { getMessages, localeDirection } from "@wathiqa/i18n";
import type { Locale } from "@wathiqa/shared-types";

export function Topbar({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const t = getMessages(locale);
  const projectName = t.common.projectName;
  const alternateLocale: Locale = locale === "ar" ? "en" : "ar";
  const alternatePath = pathname.replace(/^\/(ar|en)(?=\/|$)/, `/${alternateLocale}`);
  const isSearch = pathname.includes("/search") || pathname.includes("/record/");
  const isAbout = pathname.includes("/about");

  return (
    <header className="topbar" dir={localeDirection[locale]}>
      <div className="topbar-inner">
        <Link className="topbar-link topbar-language" href={alternatePath || `/${alternateLocale}`}>
          {t.common.languageSwitch}
        </Link>

        <nav className="topbar-nav" aria-label={t.common.primaryNavigation}>
          <Link className={`topbar-link${isSearch ? " active" : ""}`} href={`/${locale}/search`} aria-current={isSearch ? "page" : undefined}>
            {t.common.search}
          </Link>
          <Link className={`topbar-link${isAbout ? " active" : ""}`} href={`/${locale}/about`} aria-current={isAbout ? "page" : undefined}>
            {t.common.about}
          </Link>
        </nav>

        <Link className="topbar-logo" href={`/${locale}`} aria-label={projectName}>
          <img src="/images/committee-documenting-national-resilience-logo.png" alt={projectName} />
        </Link>
      </div>
    </header>
  );
}
