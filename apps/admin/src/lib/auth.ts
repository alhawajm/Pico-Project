import type { AdminLoginResponse } from "@wathiqa/shared-types";

const storageKey = "wathiqa.admin.session";

export function getAdminSession(): AdminLoginResponse | null {
  if (typeof window === "undefined") {
    return null;
  }

  const raw = window.sessionStorage.getItem(storageKey);
  if (!raw) {
    return null;
  }

  try {
    const session = JSON.parse(raw) as AdminLoginResponse;
    if (!session.token || !session.expiresAt || new Date(session.expiresAt).getTime() <= Date.now()) {
      clearAdminSession();
      return null;
    }

    return session;
  } catch {
    clearAdminSession();
    return null;
  }
}

export function setAdminSession(session: AdminLoginResponse) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.removeItem(storageKey);
  window.sessionStorage.setItem(storageKey, JSON.stringify(session));
  window.dispatchEvent(new Event("wathiqa-admin-session"));
}

export function clearAdminSession() {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.removeItem(storageKey);
  window.sessionStorage.removeItem(storageKey);
  window.dispatchEvent(new Event("wathiqa-admin-session"));
}

export function getAdminToken() {
  return getAdminSession()?.token;
}
