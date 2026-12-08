import Link from "next/link";
import type { ReactNode } from "react";
import { getMessages, localeDirection } from "@wathiqa/i18n";
import type { Locale } from "@wathiqa/shared-types";
import { AdminAuthGate, AdminSessionControl } from "../../../src/components/admin-auth-gate";
import { AdminLanguageLink, AdminNavigation } from "../../../src/components/admin-navigation";

export default function AdminLayout({
  children,
  params
}: {
  children: ReactNode;
  params: { locale: Locale };
}) {
  const t = getMessages(params.locale);
  const navigationItems = [
    { href: `/${params.locale}`, label: t.admin.dashboard, shortLabel: "01" },
    { href: `/${params.locale}/records`, label: t.admin.records, shortLabel: "02" },
    { href: `/${params.locale}/ingest`, label: t.admin.ingestion, shortLabel: "03", permission: "INGEST_MANIFEST" as const },
    { href: `/${params.locale}/users`, label: t.admin.users, shortLabel: "04", permission: "MANAGE_ADMINS" as const },
    { href: `/${params.locale}/monitoring`, label: t.admin.monitoring, shortLabel: "05" }
  ];
  const operationsLabel = params.locale === "ar" ? "عمليات الأرشيف" : "Archive operations";
  const navigationLabel = params.locale === "ar" ? "التنقل الإداري" : "Admin navigation";

  return (
    <main className="admin-layout" lang={params.locale} dir={localeDirection[params.locale]}>
      <AdminAuthGate locale={params.locale}>
        <aside className="admin-sidebar">
          <Link className="admin-brand" href={`/${params.locale}`}>
            <img src="/images/committee-documenting-national-resilience-logo.png" alt={t.common.projectName} />
            <span>
              <strong>{t.common.projectName}</strong>
              <small>{operationsLabel}</small>
            </span>
          </Link>
          <p className="admin-nav-label">{navigationLabel}</p>
          <AdminNavigation items={navigationItems} label={navigationLabel} />
          <div className="admin-sidebar-footer">
            <AdminLanguageLink locale={params.locale} />
          </div>
        </aside>
        <div className="admin-workspace">
          <header className="admin-topbar">
            <AdminSessionControl locale={params.locale} />
          </header>
          <section className="admin-main">{children}</section>
        </div>
      </AdminAuthGate>
    </main>
  );
}
