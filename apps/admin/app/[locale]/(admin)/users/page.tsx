import { getMessages } from "@wathiqa/i18n";
import type { Locale } from "@wathiqa/shared-types";
import { AdminUsersClient } from "../../../../src/components/admin-users-client";
import { AdminPermissionGate } from "../../../../src/components/admin-auth-gate";

export default function AdminUsersPage({ params }: { params: { locale: Locale } }) {
  const t = getMessages(params.locale);

  return (
    <>
      <header className="admin-page-header">
        <p>{params.locale === "ar" ? "الوصول والصلاحيات" : "Access and permissions"}</p>
        <h1 className="admin-title">{t.admin.users}</h1>
        <span>
          {params.locale === "ar"
            ? "أدر حسابات المشرفين وصلاحياتهم وكلمات المرور من مساحة واحدة موثقة."
            : "Manage administrator accounts, roles, and passwords from one audited workspace."}
        </span>
      </header>
      <AdminPermissionGate locale={params.locale} permission="MANAGE_ADMINS">
        <AdminUsersClient locale={params.locale} />
      </AdminPermissionGate>
    </>
  );
}
