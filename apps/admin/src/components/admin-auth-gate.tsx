"use client";

import type { FormEvent, ReactNode } from "react";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { AdminLoginResponse, Locale } from "@wathiqa/shared-types";
import { apiClient } from "../lib/api";
import { clearAdminSession, getAdminSession, setAdminSession } from "../lib/auth";
import type { AdminPermission } from "../lib/permissions";
import { hasAdminPermission } from "../lib/permissions";

type AdminSessionContextValue = {
  session: AdminLoginResponse;
  can: (permission: AdminPermission) => boolean;
  signOut: () => void;
};

const AdminSessionContext = createContext<AdminSessionContextValue | null>(null);

export function useAdminSession() {
  const context = useContext(AdminSessionContext);
  if (!context) {
    throw new Error("useAdminSession must be used inside AdminAuthGate.");
  }

  return context;
}

export function AdminAuthGate({ children, locale }: { children: ReactNode; locale: Locale }) {
  const labels = useMemo(() => getLabels(locale), [locale]);
  const [session, setSession] = useState<AdminLoginResponse | null>(null);
  const [email, setEmail] = useState("admin@archive.local");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const current = getAdminSession();
    setSession(current);
    setIsReady(true);

    if (current) {
      void apiClient.getAdminMe().catch(() => {
        clearAdminSession();
        setSession(null);
      });
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    const idleMs = Math.max(60, Number(process.env.NEXT_PUBLIC_ADMIN_IDLE_TIMEOUT_SECONDS ?? 30 * 60)) * 1000;
    let timer = window.setTimeout(expire, idleMs);
    function expire() {
      clearAdminSession();
      setSession(null);
    }
    function reset() {
      window.clearTimeout(timer);
      timer = window.setTimeout(expire, idleMs);
    }
    const events: Array<keyof WindowEventMap> = ["pointerdown", "keydown", "focus"];
    events.forEach((event) => window.addEventListener(event, reset, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((event) => window.removeEventListener(event, reset));
    };
  }, [session]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await apiClient.loginAdmin({ email, password });
      setAdminSession(response.data);
      setSession(response.data);
      setPassword("");
    } catch {
      setError(labels.invalid);
    } finally {
      setIsSubmitting(false);
    }
  }

  function signOut() {
    clearAdminSession();
    setSession(null);
  }

  if (!isReady) {
    return (
      <section className="admin-auth-shell">
        <div className="admin-card admin-auth-card">{labels.loading}</div>
      </section>
    );
  }

  if (!session) {
    return (
      <section className="admin-auth-shell" lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
        <form className="admin-card admin-auth-card" onSubmit={(event) => void submit(event)}>
          <img className="admin-auth-logo" src="/images/committee-documenting-national-resilience-logo.png" alt={labels.title} />
          <p className="admin-auth-eyebrow">ARCHIVE ADMIN</p>
          <h1>{labels.title}</h1>
          <p>{labels.copy}</p>

          <label>
            <span>{labels.email}</span>
            <input className="admin-input" value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="username" />
          </label>
          <label>
            <span>{labels.password}</span>
            <input className="admin-input" value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete="current-password" />
          </label>

          {error ? <p className="admin-error">{error}</p> : null}

          <button className="admin-primary" disabled={isSubmitting} type="submit">
            {isSubmitting ? labels.signingIn : labels.signIn}
          </button>
        </form>
      </section>
    );
  }

  const contextValue: AdminSessionContextValue = {
    session,
    can: (permission) => hasAdminPermission(session.principal.role, permission),
    signOut
  };

  return <AdminSessionContext.Provider value={contextValue}>{children}</AdminSessionContext.Provider>;
}

export function AdminSessionControl({ locale }: { locale: Locale }) {
  const { session, signOut } = useAdminSession();
  const name = session.principal.name || session.principal.email;
  const roleLabel = roleLabels[locale][session.principal.role];

  return (
    <div className="admin-session-control">
      <span className="admin-session-avatar" aria-hidden="true">{name.slice(0, 1).toLocaleUpperCase(locale)}</span>
      <span className="admin-session-name">
        <strong>{name}</strong>
        <small>{roleLabel}</small>
      </span>
      <button type="button" onClick={signOut}>{locale === "ar" ? "تسجيل الخروج" : "Sign out"}</button>
    </div>
  );
}

export function AdminPermissionGate({
  children,
  locale,
  permission
}: {
  children: ReactNode;
  locale: Locale;
  permission: AdminPermission;
}) {
  const { can } = useAdminSession();
  if (can(permission)) {
    return children;
  }

  return (
    <section className="admin-access-denied">
      <span aria-hidden="true">!</span>
      <div>
        <h2>{locale === "ar" ? "هذه المساحة خارج صلاحيات حسابك" : "This workspace is outside your account permissions"}</h2>
        <p>{locale === "ar" ? "يمكنك متابعة العمل من الأقسام الظاهرة في قائمة التنقل." : "Continue from the sections available in your navigation."}</p>
      </div>
    </section>
  );
}

const roleLabels = {
  ar: {
    SUPER_ADMIN: "مسؤول أعلى",
    APPROVER: "معتمد",
    ADMIN: "مسؤول",
    CURATOR: "أمين أرشيف",
    INGEST_OPERATOR: "مشغل استيعاب",
    VIEWER: "مشاهد"
  },
  en: {
    SUPER_ADMIN: "Super admin",
    APPROVER: "Approver",
    ADMIN: "Administrator",
    CURATOR: "Curator",
    INGEST_OPERATOR: "Ingest operator",
    VIEWER: "Viewer"
  }
} as const;

function getLabels(locale: Locale) {
  return locale === "ar"
    ? {
        copy: "أدخل بيانات المسؤول للوصول إلى الاستيعاب، النشر، المراقبة، وسجل التدقيق.",
        email: "البريد الإلكتروني",
        invalid: "بيانات الدخول غير صحيحة أو انتهت صلاحية الجلسة.",
        loading: "جاري فحص جلسة المسؤول...",
        password: "كلمة المرور",
        signIn: "تسجيل الدخول",
        signingIn: "جاري تسجيل الدخول...",
        signOut: "خروج",
        title: "دخول لوحة إدارة توثيق الصمود الوطني"
      }
    : {
        copy: "Enter an admin account to access ingestion, publishing, monitoring, and audit.",
        email: "Email",
        invalid: "Invalid credentials or expired session.",
        loading: "Checking admin session...",
        password: "Password",
        signIn: "Sign in",
        signingIn: "Signing in...",
        signOut: "Sign out",
        title: "Documenting National Resilience Admin Access"
      };
}
