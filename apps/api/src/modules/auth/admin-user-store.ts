import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import type { AdminUser as DbAdminUser } from "@prisma/client";
import { ADMIN_ROLES, type AdminRole, type AdminUserCreateRequest, type AdminUserSummary, type AdminUserUpdateRequest } from "@wathiqa/shared-types";
import { getPrismaClient, isDatabaseConfigured } from "../database/prisma";

export interface ManagedAdminIdentity {
  id: string;
  email: string;
  fullName: string;
  role: AdminRole;
}

interface MemoryAdminUser extends AdminUserSummary {
  passwordHash: string;
}

export class AdminUserConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminUserConflictError";
  }
}

export class AdminUserNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminUserNotFoundError";
  }
}

let memoryUsers: MemoryAdminUser[] | undefined;

export async function authenticateManagedAdminUser(email: string, password: string): Promise<ManagedAdminIdentity | undefined> {
  const normalizedEmail = normalizeEmail(email);

  if (shouldUseDatabase()) {
    const prisma = getPrismaClient();
    const user = await prisma.adminUser.findUnique({
      where: {
        email: normalizedEmail
      }
    });

    if (!user || user.deletedAt || !verifyPassword(password, user.passwordHash)) {
      return undefined;
    }

    const updated = await prisma.adminUser.update({
      where: {
        id: user.id
      },
      data: {
        lastLoginAt: new Date()
      }
    });

    return toManagedIdentity(updated);
  }

  const user = getMemoryUsers().find((candidate) => candidate.email === normalizedEmail && !candidate.deletedAt);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return undefined;
  }

  user.lastLoginAt = new Date().toISOString();
  user.updatedAt = new Date().toISOString();
  return toManagedIdentity(user);
}

export async function hasManagedAdminCredentialAccount(email: string): Promise<boolean> {
  const normalizedEmail = normalizeEmail(email);

  if (shouldUseDatabase()) {
    const user = await getPrismaClient().adminUser.findUnique({
      where: {
        email: normalizedEmail
      }
    });

    return Boolean(user && !user.deletedAt && isManagedPasswordHash(user.passwordHash));
  }

  return getMemoryUsers().some(
    (candidate) => candidate.email === normalizedEmail && !candidate.deletedAt && isManagedPasswordHash(candidate.passwordHash)
  );
}

export async function listManagedAdminUsers(): Promise<AdminUserSummary[]> {
  if (shouldUseDatabase()) {
    const users = await getPrismaClient().adminUser.findMany({
      where: {
        deletedAt: null
      },
      orderBy: {
        createdAt: "desc"
      }
    });

    return users.map(toSummary);
  }

  return getMemoryUsers()
    .filter((user) => !user.deletedAt)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .map(toSummary);
}

export async function createManagedAdminUser(input: AdminUserCreateRequest): Promise<AdminUserSummary> {
  const email = normalizeEmail(input.email);
  const now = new Date().toISOString();

  if (shouldUseDatabase()) {
    const prisma = getPrismaClient();
    const existing = await prisma.adminUser.findUnique({
      where: {
        email
      }
    });

    if (existing) {
      throw new AdminUserConflictError("An admin account with this email already exists.");
    }

    const user = await prisma.adminUser.create({
      data: {
        id: `admin_${randomUUID()}`,
        email,
        passwordHash: hashPassword(input.password),
        fullName: input.fullName.trim(),
        role: input.role
      }
    });

    return toSummary(user);
  }

  const users = getMemoryUsers();
  if (users.some((user) => user.email === email)) {
    throw new AdminUserConflictError("An admin account with this email already exists.");
  }

  const user: MemoryAdminUser = {
    id: `admin_${randomUUID()}`,
    email,
    passwordHash: hashPassword(input.password),
    fullName: input.fullName.trim(),
    role: input.role,
    createdAt: now,
    updatedAt: now
  };
  users.push(user);
  return toSummary(user);
}

export async function updateManagedAdminUser(id: string, input: AdminUserUpdateRequest): Promise<AdminUserSummary> {
  if (shouldUseDatabase()) {
    return getPrismaClient().$transaction(async (prisma) => {
      const existing = await prisma.adminUser.findFirst({ where: { id, deletedAt: null } });
      if (!existing) throw new AdminUserNotFoundError("Admin account was not found.");
      if (existing.role === "SUPER_ADMIN" && input.role && input.role !== "SUPER_ADMIN") {
        const superAdmins = await prisma.adminUser.count({ where: { role: "SUPER_ADMIN", deletedAt: null } });
        if (superAdmins <= 1) throw new AdminUserConflictError("At least one active super admin account must remain.");
      }
      const user = await prisma.adminUser.update({
        where: { id },
        data: {
          ...(input.fullName !== undefined ? { fullName: input.fullName.trim() } : {}),
          ...(input.role !== undefined ? { role: input.role } : {})
        }
      });
      return toSummary(user);
    });
  }

  const user = getActiveMemoryUser(id);
  if (user.role === "SUPER_ADMIN" && input.role && input.role !== "SUPER_ADMIN" && activeMemorySuperAdmins() <= 1) {
    throw new AdminUserConflictError("At least one active super admin account must remain.");
  }
  user.fullName = input.fullName !== undefined ? input.fullName.trim() : user.fullName;
  user.role = input.role ?? user.role;
  user.updatedAt = new Date().toISOString();
  return toSummary(user);
}

export async function changeManagedAdminUserPassword(id: string, password: string): Promise<AdminUserSummary> {
  if (shouldUseDatabase()) {
    const prisma = getPrismaClient();
    const existing = await prisma.adminUser.findFirst({
      where: {
        id,
        deletedAt: null
      }
    });

    if (!existing) {
      throw new AdminUserNotFoundError("Admin account was not found.");
    }

    const user = await prisma.adminUser.update({
      where: {
        id
      },
      data: {
        passwordHash: hashPassword(password)
      }
    });

    return toSummary(user);
  }

  const user = getActiveMemoryUser(id);
  user.passwordHash = hashPassword(password);
  user.updatedAt = new Date().toISOString();
  return toSummary(user);
}

export async function deleteManagedAdminUser(id: string): Promise<AdminUserSummary> {
  if (shouldUseDatabase()) {
    return getPrismaClient().$transaction(async (prisma) => {
      const existing = await prisma.adminUser.findFirst({ where: { id, deletedAt: null } });
      if (!existing) throw new AdminUserNotFoundError("Admin account was not found.");
      if (existing.role === "SUPER_ADMIN") {
        const superAdmins = await prisma.adminUser.count({ where: { role: "SUPER_ADMIN", deletedAt: null } });
        if (superAdmins <= 1) throw new AdminUserConflictError("At least one active super admin account must remain.");
      }
      const user = await prisma.adminUser.update({ where: { id }, data: { deletedAt: new Date() } });
      return toSummary(user);
    });
  }

  const user = getActiveMemoryUser(id);
  if (user.role === "SUPER_ADMIN" && activeMemorySuperAdmins() <= 1) {
    throw new AdminUserConflictError("At least one active super admin account must remain.");
  }
  user.deletedAt = new Date().toISOString();
  user.updatedAt = user.deletedAt;
  return toSummary(user);
}

export function resetManagedAdminUsersForTests() {
  memoryUsers = undefined;
}

function getActiveMemoryUser(id: string): MemoryAdminUser {
  const user = getMemoryUsers().find((candidate) => candidate.id === id && !candidate.deletedAt);
  if (!user) {
    throw new AdminUserNotFoundError("Admin account was not found.");
  }

  return user;
}

function activeMemorySuperAdmins() {
  return getMemoryUsers().filter((user) => user.role === "SUPER_ADMIN" && !user.deletedAt).length;
}

function getMemoryUsers(): MemoryAdminUser[] {
  memoryUsers ??= process.env.ADMIN_USERS_JSON ? [] : [createBootstrapMemoryUser()];
  return memoryUsers;
}

function createBootstrapMemoryUser(): MemoryAdminUser {
  const now = new Date().toISOString();
  const email = normalizeEmail(process.env.ADMIN_BOOTSTRAP_EMAIL ?? "admin@archive.local");
  const role = parseAdminRole(process.env.ADMIN_BOOTSTRAP_ROLE) ?? "SUPER_ADMIN";

  return {
    id: `admin_bootstrap_${email.replace(/[^a-z0-9]+/g, "_")}`,
    email,
    passwordHash: hashPassword(process.env.ADMIN_BOOTSTRAP_PASSWORD ?? "WathiqaAdmin#2026"),
    fullName: (process.env.ADMIN_BOOTSTRAP_NAME ?? "Archive Admin").trim(),
    role,
    createdAt: now,
    updatedAt: now
  };
}

function shouldUseDatabase(): boolean {
  if (!isDatabaseConfigured()) {
    return false;
  }

  if (process.env.WATHIQA_ARCHIVE_STORE === "memory") {
    return false;
  }

  if ((process.env.NODE_ENV === "test" || process.env.VITEST) && process.env.WATHIQA_TEST_DATABASE !== "1") {
    return false;
  }

  return true;
}

function normalizeEmail(email: string) {
  return email.trim().toLocaleLowerCase("en");
}

function parseAdminRole(value: string | undefined): AdminRole | undefined {
  return ADMIN_ROLES.includes(value as AdminRole) ? (value as AdminRole) : undefined;
}

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("base64url");
  const key = scryptSync(password, salt, 64, {
    N: 16_384,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024
  });

  return `scrypt$16384$8$1$${salt}$${key.toString("base64url")}`;
}

function verifyPassword(password: string, passwordHash: string): boolean {
  if (!isManagedPasswordHash(passwordHash)) {
    return false;
  }

  const [scheme, nRaw, rRaw, pRaw, salt, expectedRaw] = passwordHash.split("$");
  if (scheme !== "scrypt" || !nRaw || !rRaw || !pRaw || !salt || !expectedRaw) {
    return false;
  }

  const expected = Buffer.from(expectedRaw, "base64url");
  const actual = scryptSync(password, salt, expected.length, {
    N: Number(nRaw),
    r: Number(rRaw),
    p: Number(pRaw),
    maxmem: 64 * 1024 * 1024
  });

  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function isManagedPasswordHash(passwordHash: string): boolean {
  return passwordHash.startsWith("scrypt$");
}

function toManagedIdentity(user: DbAdminUser | MemoryAdminUser): ManagedAdminIdentity {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: coerceAdminRole(user.role)
  };
}

function toSummary(user: DbAdminUser | MemoryAdminUser): AdminUserSummary {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: coerceAdminRole(user.role),
    createdAt: toIsoString(user.createdAt),
    updatedAt: toIsoString(user.updatedAt),
    ...(user.lastLoginAt ? { lastLoginAt: toIsoString(user.lastLoginAt) } : {}),
    ...(user.deletedAt ? { deletedAt: toIsoString(user.deletedAt) } : {})
  };
}

function toIsoString(value: Date | string) {
  return value instanceof Date ? value.toISOString() : value;
}

function coerceAdminRole(value: string): AdminRole {
  return parseAdminRole(value) ?? "VIEWER";
}
