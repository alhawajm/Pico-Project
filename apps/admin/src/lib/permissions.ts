import type { AdminRole } from "@wathiqa/shared-types";

export const ADMIN_PERMISSIONS = [
  "ADMIN_READ",
  "INGEST_MANIFEST",
  "CURATE_RECORDS",
  "MANAGE_MEDIA",
  "MANAGE_ADMINS",
  "EXPORT_AUDIT"
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

const rolePermissions: Record<AdminRole, readonly AdminPermission[]> = {
  SUPER_ADMIN: ADMIN_PERMISSIONS,
  APPROVER: ["ADMIN_READ", "CURATE_RECORDS", "EXPORT_AUDIT"],
  ADMIN: ["ADMIN_READ", "INGEST_MANIFEST", "MANAGE_MEDIA"],
  CURATOR: ["ADMIN_READ", "CURATE_RECORDS", "MANAGE_MEDIA", "EXPORT_AUDIT"],
  INGEST_OPERATOR: ["ADMIN_READ", "INGEST_MANIFEST", "MANAGE_MEDIA"],
  VIEWER: ["ADMIN_READ"]
};

export function hasAdminPermission(role: AdminRole, permission: AdminPermission) {
  return rolePermissions[role].includes(permission);
}
