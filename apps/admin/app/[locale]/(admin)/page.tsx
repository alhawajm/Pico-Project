import { getMessages } from "@wathiqa/i18n";
import type { Locale } from "@wathiqa/shared-types";
import { AdminDashboardClient } from "../../../src/components/admin-dashboard-client";

export default function AdminDashboard({ params }: { params: { locale: Locale } }) {
  const t = getMessages(params.locale);

  return (
    <>
      <header className="admin-page-header">
        <p>{params.locale === "ar" ? "نظرة تشغيلية" : "Operational overview"}</p>
        <h1 className="admin-title">{t.admin.dashboard}</h1>
        <span>{t.admin.publishGate}</span>
      </header>
      <AdminDashboardClient locale={params.locale} />
    </>
  );
}
