import { createHash, timingSafeEqual } from "node:crypto";
import { ADMIN_ROLES, type AdminPrincipal, type AdminRole } from "@wathiqa/shared-types";
import { authenticateManagedAdminUser, hasManagedAdminCredentialAccount } from "./admin-user-store";

interface ConfiguredAdminUser {
  email: string;
  password: string;
  role: AdminRole;
  name?: string | undefined;
}

export type AdminAuthProviderKind = "local" | "trusted-header";

export interface TrustedAdminIdentityInput {
  email?: string | undefined;
  role?: string | undefined;
  name?: string | undefined;
  userId?: string | undefined;
}

export function getAdminAuthCapabilities() {
  const provider = getAdminAuthProviderKind();

  return {
    provider,
    credentialLogin: provider === "local",
    trustedHeaderLogin: provider === "trusted-header"
  };
}

export async function authenticateAdminCredentials(email: string, password: string): Promise<AdminPrincipal | undefined> {
  if (getAdminAuthProviderKind() !== "local") {
    return undefined;
  }

  const normalizedEmail = email.trim().toLocaleLowerCase("en");
  const managedUser = await authenticateManagedAdminUser(normalizedEmail, password);
  if (managedUser) {
    return createPrincipal({
      email: managedUser.email,
      role: managedUser.role,
      userId: managedUser.id,
      name: managedUser.fullName
    });
  }

  if (await hasManagedAdminCredentialAccount(normalizedEmail)) {
    return undefined;
  }

  const user = getConfiguredAdminUsers().find((candidate) => candidate.email === normalizedEmail);

  if (!user || !safeEqual(user.password, password)) {
    return undefined;
  }

  return createPrincipal({
    email: user.email,
    role: user.role,
    name: user.name
  });
}

export function authenticateTrustedAdminIdentity(
  input: TrustedAdminIdentityInput,
  sharedSecret: string | undefined
): AdminPrincipal | undefined {
  if (getAdminAuthProviderKind() !== "trusted-header") {
    return undefined;
  }

  const expectedSecret = getTrustedHeaderSecret();
  if (!sharedSecret || !safeEqual(sharedSecret, expectedSecret)) {
    return undefined;
  }

  const email = input.email?.trim().toLocaleLowerCase("en");
  const role = parseAdminRole(input.role);

  if (!email || !role) {
    return undefined;
  }

  return createPrincipal({
    email,
    role,
    userId: input.userId?.trim() || undefined,
    name: input.name?.trim() || undefined
  });
}

function createPrincipal(input: {
  email: string;
  role: AdminRole;
  userId?: string | undefined;
  name?: string | undefined;
}): AdminPrincipal {
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + getTokenTtlSeconds();

  return {
    userId: input.userId ?? createUserId(input.email),
    email: input.email,
    role: input.role,
    issuedAt: new Date(now * 1000).toISOString(),
    expiresAt: new Date(expiresAt * 1000).toISOString(),
    ...(input.name ? { name: input.name } : {})
  };
}

function getAdminAuthProviderKind(): AdminAuthProviderKind {
  const raw = (process.env.ADMIN_AUTH_PROVIDER ?? "local").trim().toLocaleLowerCase("en");
  if (raw === "trusted-header") {
    return "trusted-header";
  }

  return "local";
}

function getConfiguredAdminUsers(): ConfiguredAdminUser[] {
  const raw = process.env.ADMIN_USERS_JSON;
  if (!raw) {
    return [
      {
        email: (process.env.ADMIN_BOOTSTRAP_EMAIL ?? "admin@archive.local").trim().toLocaleLowerCase("en"),
        password: process.env.ADMIN_BOOTSTRAP_PASSWORD ?? "WathiqaAdmin#2026",
        role: parseAdminRole(process.env.ADMIN_BOOTSTRAP_ROLE) ?? "SUPER_ADMIN",
        name: process.env.ADMIN_BOOTSTRAP_NAME ?? "Archive Admin"
      }
    ];
  }

  const parsed = parseJson<unknown>(raw);
  if (!Array.isArray(parsed)) {
    throw new Error("ADMIN_USERS_JSON must be an array.");
  }

  return parsed.map((item, index) => {
    if (!isRecord(item)) {
      throw new Error(`ADMIN_USERS_JSON item ${index + 1} must be an object.`);
    }

    const role = parseAdminRole(String(item.role ?? ""));
    const email = String(item.email ?? "").trim().toLocaleLowerCase("en");
    const password = String(item.password ?? "");

    if (!email || !password || !role) {
      throw new Error(`ADMIN_USERS_JSON item ${index + 1} must include email, password, and a valid role.`);
    }

    return {
      email,
      password,
      role,
      ...(typeof item.name === "string" && item.name.trim() ? { name: item.name.trim() } : {})
    };
  });
}

function getTrustedHeaderSecret() {
  const secret = process.env.ADMIN_SSO_SHARED_SECRET;
  if (secret) {
    return secret;
  }

  throw new Error("ADMIN_SSO_SHARED_SECRET is required when ADMIN_AUTH_PROVIDER=trusted-header.");
}

function parseAdminRole(value: string | undefined): AdminRole | undefined {
  return ADMIN_ROLES.includes(value as AdminRole) ? (value as AdminRole) : undefined;
}

function createUserId(email: string) {
  return `admin_${createHash("sha256").update(email).digest("hex").slice(0, 16)}`;
}

function getTokenTtlSeconds() {
  return Number(process.env.ADMIN_TOKEN_TTL_SECONDS ?? 8 * 60 * 60);
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
}

function parseJson<T>(input: string): T | undefined {
  try {
    return JSON.parse(input) as T;
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
