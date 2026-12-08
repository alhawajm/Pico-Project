"use client";

import { useEffect, useMemo, useState } from "react";
import { ADMIN_ROLES, type AdminRole, type AdminUserSummary, type Locale } from "@wathiqa/shared-types";
import { apiClient } from "../lib/api";
import { useAdminSession } from "./admin-auth-gate";

type UserForm = { email: string; fullName: string; role: AdminRole; password: string };
const initialForm: UserForm = { email: "", fullName: "", role: "ADMIN", password: "" };

export function AdminUsersClient({ locale }: { locale: Locale }) {
  const labels = useMemo(() => getLabels(locale), [locale]);
  const { session } = useAdminSession();
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<"EDIT" | "CREATE">("EDIT");
  const [createForm, setCreateForm] = useState<UserForm>(initialForm);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState<AdminRole>("VIEWER");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selected = users.find((user) => user.id === selectedId) ?? users[0] ?? null;

  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!selected) return;
    setEditName(selected.fullName);
    setEditRole(selected.role);
    setNewPassword("");
    setShowPassword(false);
  }, [selected?.id, selected?.updatedAt]);

  async function load() {
    setIsLoading(true);
    clearFeedback();
    try {
      const response = await apiClient.getAdminUsers();
      setUsers(response.data);
      setSelectedId((current) => current && response.data.some((user) => user.id === current) ? current : response.data[0]?.id ?? null);
    } catch {
      setError(labels.loadError);
    } finally {
      setIsLoading(false);
    }
  }

  async function createUser() {
    if (!createForm.email.trim() || !createForm.fullName.trim() || createForm.password.length < 12) {
      setError(labels.createValidation);
      return;
    }
    setBusy("create");
    clearFeedback();
    try {
      const response = await apiClient.createAdminUser({
        email: createForm.email.trim(),
        fullName: createForm.fullName.trim(),
        role: createForm.role,
        password: createForm.password
      });
      setUsers((current) => [response.data, ...current]);
      setSelectedId(response.data.id);
      setCreateForm(initialForm);
      setMode("EDIT");
      setMessage(labels.created);
    } catch {
      setError(labels.createError);
    } finally {
      setBusy(null);
    }
  }

  async function saveUser() {
    if (!selected) return;
    const input: { fullName?: string; role?: AdminRole } = {};
    if (editName.trim() !== selected.fullName) input.fullName = editName.trim();
    if (editRole !== selected.role) input.role = editRole;
    if (!input.fullName && !input.role) return;

    setBusy("update");
    clearFeedback();
    try {
      const response = await apiClient.updateAdminUser(selected.id, input);
      replaceUser(response.data);
      setMessage(labels.updated);
    } catch {
      setError(labels.updateError);
    } finally {
      setBusy(null);
    }
  }

  async function changePassword() {
    if (!selected || newPassword.length < 12) {
      setError(labels.passwordValidation);
      return;
    }
    setBusy("password");
    clearFeedback();
    try {
      const response = await apiClient.changeAdminUserPassword(selected.id, { password: newPassword });
      replaceUser(response.data);
      setNewPassword("");
      setShowPassword(false);
      setMessage(labels.passwordChanged);
    } catch {
      setError(labels.passwordError);
    } finally {
      setBusy(null);
    }
  }

  async function deleteUser() {
    if (!selected || !window.confirm(labels.confirmDelete(selected.email))) return;
    setBusy("delete");
    clearFeedback();
    try {
      await apiClient.deleteAdminUser(selected.id);
      const next = users.filter((user) => user.id !== selected.id);
      setUsers(next);
      setSelectedId(next[0]?.id ?? null);
      setMessage(labels.deleted);
    } catch {
      setError(labels.deleteError);
    } finally {
      setBusy(null);
    }
  }

  function replaceUser(user: AdminUserSummary) {
    setUsers((current) => current.map((candidate) => candidate.id === user.id ? user : candidate));
  }

  function clearFeedback() {
    setError(null);
    setMessage(null);
  }

  const hasChanges = Boolean(selected && (editName.trim() !== selected.fullName || editRole !== selected.role));
  const isSelf = selected?.id === session.principal.userId;

  return (
    <div className="user-console">
      <section className="user-directory">
        <header>
          <div><p>{labels.directoryEyebrow}</p><h2>{labels.currentTitle}</h2></div>
          <span>{users.length}</span>
        </header>
        <div className="user-directory-actions">
          <button className="admin-primary compact" onClick={() => { setMode("CREATE"); clearFeedback(); }} type="button">{labels.createTitle}</button>
          <button className="admin-secondary" disabled={isLoading || busy !== null} onClick={() => void load()} type="button">{labels.refresh}</button>
        </div>
        <div className="user-directory-list">
          {isLoading ? <p className="admin-muted">{labels.loading}</p> : null}
          {!isLoading && !users.length ? <p className="admin-muted">{labels.empty}</p> : null}
          {users.map((user) => (
            <button className={mode === "EDIT" && selected?.id === user.id ? "active" : ""} key={user.id} onClick={() => { setSelectedId(user.id); setMode("EDIT"); clearFeedback(); }} type="button">
              <span className="user-avatar" aria-hidden="true">{user.fullName.slice(0, 1).toLocaleUpperCase(locale)}</span>
              <span><strong>{user.fullName}</strong><small>{user.email}</small></span>
              <em>{labels.roleName(user.role)}</em>
            </button>
          ))}
        </div>
      </section>

      <section className="user-detail">
        {message ? <p className="admin-feedback success" role="status">{message}</p> : null}
        {error ? <p className="admin-feedback error" role="alert">{error}</p> : null}

        {mode === "CREATE" ? (
          <>
            <header className="user-detail-head"><div><p>{labels.accountManagement}</p><h2>{labels.createTitle}</h2><span>{labels.createHint}</span></div><button onClick={() => setMode("EDIT")} type="button">{labels.cancel}</button></header>
            <div className="user-form">
              <label><span>{labels.fullName}</span><input value={createForm.fullName} onChange={(event) => setCreateForm({ ...createForm, fullName: event.target.value })} /></label>
              <label><span>{labels.email}</span><input dir="ltr" type="email" value={createForm.email} onChange={(event) => setCreateForm({ ...createForm, email: event.target.value })} /></label>
              <label><span>{labels.role}</span><select value={createForm.role} onChange={(event) => setCreateForm({ ...createForm, role: event.target.value as AdminRole })}>{ADMIN_ROLES.map((role) => <option key={role} value={role}>{labels.roleName(role)}</option>)}</select></label>
              <label><span>{labels.password}</span><input dir="ltr" type="password" autoComplete="new-password" value={createForm.password} onChange={(event) => setCreateForm({ ...createForm, password: event.target.value })} /><small>{labels.passwordHint}</small></label>
              <RoleSummary role={createForm.role} labels={labels} />
              <div className="user-form-actions"><button className="admin-primary compact" disabled={busy !== null} onClick={() => void createUser()} type="button">{busy === "create" ? labels.creating : labels.create}</button><button className="admin-secondary" onClick={() => setMode("EDIT")} type="button">{labels.cancel}</button></div>
            </div>
          </>
        ) : selected ? (
          <>
            <header className="user-detail-head">
              <div><p>{labels.accountManagement}</p><h2>{selected.fullName}</h2><span>{selected.email}</span></div>
              <span className="user-status"><i aria-hidden="true" />{labels.active}</span>
            </header>
            <dl className="user-account-meta"><div><dt>{labels.createdAt}</dt><dd>{formatDate(selected.createdAt, locale)}</dd></div><div><dt>{labels.lastLogin}</dt><dd>{selected.lastLoginAt ? formatDate(selected.lastLoginAt, locale) : labels.never}</dd></div></dl>
            <div className="user-form">
              <label><span>{labels.fullName}</span><input value={editName} onChange={(event) => setEditName(event.target.value)} /></label>
              <label><span>{labels.role}</span><select value={editRole} onChange={(event) => setEditRole(event.target.value as AdminRole)}>{ADMIN_ROLES.map((role) => <option key={role} value={role}>{labels.roleName(role)}</option>)}</select></label>
              <RoleSummary role={editRole} labels={labels} />
              <div className="user-form-actions"><button className="admin-primary compact" disabled={busy !== null || !hasChanges} onClick={() => void saveUser()} type="button">{busy === "update" ? labels.saving : labels.save}</button></div>
            </div>
            <div className="user-security-section">
              <button className="user-section-toggle" onClick={() => setShowPassword((current) => !current)} type="button"><span><strong>{labels.security}</strong><small>{labels.securityHint}</small></span><b aria-hidden="true">{showPassword ? "-" : "+"}</b></button>
              {showPassword ? <div className="user-password-form"><label><span>{labels.newPassword}</span><input dir="ltr" type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /><small>{labels.passwordHint}</small></label><button className="admin-secondary" disabled={busy !== null || newPassword.length < 12} onClick={() => void changePassword()} type="button">{busy === "password" ? labels.saving : labels.changePassword}</button></div> : null}
            </div>
            <div className="user-danger-zone"><div><strong>{labels.deleteTitle}</strong><p>{isSelf ? labels.selfDelete : labels.deleteHint}</p></div><button className="admin-danger" disabled={busy !== null || isSelf} onClick={() => void deleteUser()} type="button">{busy === "delete" ? labels.deleting : labels.delete}</button></div>
          </>
        ) : <p className="admin-muted user-detail-empty">{labels.empty}</p>}
      </section>
    </div>
  );
}

function RoleSummary({ role, labels }: { role: AdminRole; labels: Labels }) {
  return <div className="role-summary"><strong>{labels.roleName(role)}</strong><p>{labels.roleDescription(role)}</p><div>{labels.roleCapabilities(role).map((item) => <span key={item}>{item}</span>)}</div></div>;
}

type Labels = ReturnType<typeof getLabels>;
function formatDate(value: string, locale: Locale) { return new Intl.DateTimeFormat(locale === "ar" ? "ar-BH" : "en-BH", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)); }

function getLabels(locale: Locale) {
  const roleName = (role: AdminRole) => (locale === "ar" ? roleNamesAr : roleNamesEn)[role];
  const roleDescription = (role: AdminRole) => (locale === "ar" ? roleDescriptionsAr : roleDescriptionsEn)[role];
  const roleCapabilities = (role: AdminRole) => (locale === "ar" ? roleCapabilitiesAr : roleCapabilitiesEn)[role];
  return locale === "ar" ? {
    accountManagement: "إدارة الوصول", active: "حساب نشط", cancel: "إلغاء", changePassword: "تحديث كلمة المرور", confirmDelete: (email: string) => `هل تريد حذف حساب ${email}؟`, create: "إنشاء الحساب", created: "تم إنشاء حساب المسؤول.", createError: "تعذر إنشاء الحساب. تحقق من البيانات أو البريد المكرر.", createHint: "أنشئ حساباً بأقل صلاحيات يحتاجها صاحبه لأداء مهامه.", createTitle: "حساب جديد", createValidation: "أدخل الاسم والبريد وكلمة مرور لا تقل عن 12 خانة.", createdAt: "تاريخ الإنشاء", creating: "جاري الإنشاء...", currentTitle: "حسابات المسؤولين", delete: "حذف الحساب", deleted: "تم حذف الحساب.", deleteError: "تعذر حذف الحساب.", deleteHint: "يلغي الحذف وصول هذا الحساب إلى لوحة الإدارة.", deleteTitle: "إلغاء الوصول", deleting: "جاري الحذف...", directoryEyebrow: "دليل الوصول", email: "البريد الإلكتروني", empty: "لا توجد حسابات مدارة.", fullName: "الاسم الكامل", lastLogin: "آخر تسجيل دخول", loadError: "تعذر تحميل حسابات المسؤولين.", loading: "جاري تحميل الحسابات...", never: "لم يسجل الدخول", newPassword: "كلمة مرور جديدة", password: "كلمة المرور المؤقتة", passwordChanged: "تم تغيير كلمة المرور.", passwordError: "تعذر تغيير كلمة المرور.", passwordHint: "12 خانة على الأقل. استخدم عبارة قوية وفريدة.", passwordValidation: "يجب ألا تقل كلمة المرور عن 12 خانة.", refresh: "تحديث", role: "الدور والصلاحيات", roleName, roleDescription, roleCapabilities, save: "حفظ التغييرات", saving: "جاري الحفظ...", security: "كلمة المرور", securityHint: "تعيين كلمة مرور مؤقتة جديدة لهذا الحساب", selfDelete: "لا يمكنك حذف الحساب الذي تستخدمه حالياً.", updated: "تم تحديث الحساب.", updateError: "تعذر تحديث الحساب."
  } : {
    accountManagement: "Access management", active: "Active account", cancel: "Cancel", changePassword: "Update password", confirmDelete: (email: string) => `Delete the account ${email}?`, create: "Create account", created: "Admin account created.", createError: "Unable to create the account. Check the fields or duplicate email.", createHint: "Create an account with only the access its owner needs to perform their work.", createTitle: "New account", createValidation: "Enter a name, email, and password of at least 12 characters.", createdAt: "Created", creating: "Creating...", currentTitle: "Admin accounts", delete: "Delete account", deleted: "Account deleted.", deleteError: "Unable to delete the account.", deleteHint: "Deleting this account removes its access to the admin workspace.", deleteTitle: "Revoke access", deleting: "Deleting...", directoryEyebrow: "Access directory", email: "Email address", empty: "No managed accounts.", fullName: "Full name", lastLogin: "Last sign in", loadError: "Unable to load admin accounts.", loading: "Loading accounts...", never: "Never", newPassword: "New password", password: "Temporary password", passwordChanged: "Password changed.", passwordError: "Unable to change the password.", passwordHint: "At least 12 characters. Use a strong, unique phrase.", passwordValidation: "The password must be at least 12 characters.", refresh: "Refresh", role: "Role and permissions", roleName, roleDescription, roleCapabilities, save: "Save changes", saving: "Saving...", security: "Password", securityHint: "Set a new temporary password for this account", selfDelete: "You cannot delete the account you are currently using.", updated: "Account updated.", updateError: "Unable to update the account."
  };
}

const roleNamesEn: Record<AdminRole, string> = { SUPER_ADMIN: "Super admin", APPROVER: "Approver", ADMIN: "Media administrator", CURATOR: "Curator", INGEST_OPERATOR: "Archive entry operator", VIEWER: "Viewer" };
const roleNamesAr: Record<AdminRole, string> = { SUPER_ADMIN: "مسؤول أعلى", APPROVER: "معتمد", ADMIN: "مسؤول وسائط", CURATOR: "أمين أرشيف", INGEST_OPERATOR: "موظف إضافة الأرشيف", VIEWER: "مشاهد" };
const roleDescriptionsEn: Record<AdminRole, string> = { SUPER_ADMIN: "Full operational and account administration access.", APPROVER: "Reviews, verifies, publishes, withholds, and exports audit data.", ADMIN: "Adds archive records and manages documents, photos, and videos.", CURATOR: "Reviews records, manages media, publishes, and exports audit data.", INGEST_OPERATOR: "Adds archive names, imports spreadsheets, and uploads their media.", VIEWER: "Read-only access to dashboards, records, and monitoring." };
const roleDescriptionsAr: Record<AdminRole, string> = { SUPER_ADMIN: "صلاحية كاملة للتشغيل وإدارة الحسابات.", APPROVER: "يراجع ويتحقق وينشر ويحجب ويصدر سجل التدقيق.", ADMIN: "يضيف سجلات الأرشيف ويدير الوثائق والصور والفيديو.", CURATOR: "يراجع السجلات ويدير الوسائط وينشر ويصدر التدقيق.", INGEST_OPERATOR: "يضيف الأسماء ويستورد الجداول ويرفع موادها.", VIEWER: "وصول للقراءة فقط إلى المؤشرات والسجلات والمراقبة." };
const roleCapabilitiesEn: Record<AdminRole, string[]> = { SUPER_ADMIN: ["Accounts", "Add archives", "Review", "Publishing", "Audit"], APPROVER: ["Review", "Publishing", "Audit export"], ADMIN: ["Add archives", "Media"], CURATOR: ["Review", "Media", "Publishing", "Audit export"], INGEST_OPERATOR: ["Add archives", "Media"], VIEWER: ["Read only"] };
const roleCapabilitiesAr: Record<AdminRole, string[]> = { SUPER_ADMIN: ["الحسابات", "إضافة الأرشيف", "المراجعة", "النشر", "التدقيق"], APPROVER: ["المراجعة", "النشر", "تصدير التدقيق"], ADMIN: ["إضافة الأرشيف", "الوسائط"], CURATOR: ["المراجعة", "الوسائط", "النشر", "تصدير التدقيق"], INGEST_OPERATOR: ["إضافة الأرشيف", "الوسائط"], VIEWER: ["قراءة فقط"] };
