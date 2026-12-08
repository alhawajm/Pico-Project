#!/usr/bin/env node

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const args = process.argv.slice(2);

function readArg(name) {
  const index = args.indexOf(name);
  if (index === -1) {
    return undefined;
  }
  return args[index + 1];
}

const profile = readArg("--profile") ?? "production";
const envFile = readArg("--env-file");
const reportOnly = args.includes("--report-only");
const help = args.includes("--help") || args.includes("-h");

if (help) {
  console.log(`Wathiqa environment checker

Usage:
  node scripts/check-production-env.mjs [--profile production|local] [--env-file .env] [--report-only]

Production mode exits non-zero when required runtime settings are missing or unsafe.
Report-only mode prints the same checks without failing the process.`);
  process.exit(0);
}

if (!["production", "local"].includes(profile)) {
  console.error(`Unknown profile "${profile}". Use "production" or "local".`);
  process.exit(1);
}

function parseEnvFile(path) {
  const env = {};
  const raw = readFileSync(path, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const normalized = trimmed.startsWith("export ") ? trimmed.slice("export ".length).trim() : trimmed;
    const equalsIndex = normalized.indexOf("=");
    if (equalsIndex === -1) {
      continue;
    }
    const key = normalized.slice(0, equalsIndex).trim();
    let value = normalized.slice(equalsIndex + 1).trim();
    if (
      (value.startsWith("\"") && value.endsWith("\"")) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

const fileEnv = envFile ? parseEnvFile(resolve(envFile)) : {};
const env = { ...fileEnv, ...process.env };

const results = [];

function valueOf(key) {
  const value = env[key];
  return typeof value === "string" ? value.trim() : "";
}

function add(level, key, message) {
  results.push({ level, key, message });
}

function ok(key, message) {
  add("OK", key, message);
}

function warn(key, message) {
  add("WARN", key, message);
}

function error(key, message) {
  if (profile === "local") {
    warn(key, message);
  } else {
    add("ERROR", key, message);
  }
}

function requireValue(key, message = "is required") {
  if (!valueOf(key)) {
    error(key, message);
    return false;
  }
  return true;
}

function isUrl(value) {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

function isLocalUrl(value) {
  if (!isUrl(value)) {
    return false;
  }
  const hostname = new URL(value).hostname.toLowerCase();
  return ["localhost", "127.0.0.1", "::1"].includes(hostname) || hostname.endsWith(".local");
}

function checkUrl(key, options = {}) {
  const value = valueOf(key);
  if (!requireValue(key)) {
    return;
  }
  if (!isUrl(value)) {
    error(key, "must be a valid URL");
    return;
  }
  if (profile === "production" && isLocalUrl(value) && !options.allowLocal) {
    error(key, "must not point at localhost in production");
    return;
  }
  ok(key, "valid URL");
}

function checkSecret(key, minLength = 32) {
  const value = valueOf(key);
  if (!requireValue(key)) {
    return;
  }
  const unsafe = ["change-me", "changeme", "secret", "password", "admin", "wathiqa"];
  if (unsafe.includes(value.toLowerCase())) {
    error(key, "must be replaced with a strong secret");
    return;
  }
  if (value.length < minLength) {
    error(key, `must be at least ${minLength} characters`);
    return;
  }
  ok(key, "secret length looks production-safe");
}

function checkNumber(key, { min, max }) {
  const value = valueOf(key);
  if (!requireValue(key)) {
    return;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    error(key, "must be numeric");
    return;
  }
  if (parsed < min || parsed > max) {
    error(key, `must be between ${min} and ${max}`);
    return;
  }
  ok(key, `numeric value ${parsed}`);
}

function checkAdminUsers() {
  const usersJson = valueOf("ADMIN_USERS_JSON");
  if (!usersJson) {
    error("ADMIN_USERS_JSON", "must be set until MOI SSO replaces local admin users");
    return;
  }
  let users;
  try {
    users = JSON.parse(usersJson);
  } catch {
    error("ADMIN_USERS_JSON", "must be valid JSON");
    return;
  }
  if (!Array.isArray(users) || users.length === 0) {
    error("ADMIN_USERS_JSON", "must be a non-empty array");
    return;
  }
  const roles = new Set(["SUPER_ADMIN", "APPROVER", "ADMIN", "CURATOR", "INGEST_OPERATOR", "VIEWER"]);
  const invalidUser = users.find((user) => {
    return (
      !user ||
      typeof user.email !== "string" ||
      typeof user.password !== "string" ||
      user.password.length < 12 ||
      !roles.has(user.role)
    );
  });
  if (invalidUser) {
    error("ADMIN_USERS_JSON", "each user needs email, 12+ character password, and a valid role");
    return;
  }
  ok("ADMIN_USERS_JSON", `${users.length} admin user(s) configured`);
}

function checkAdminAuthProvider() {
  const provider = valueOf("ADMIN_AUTH_PROVIDER") || "local";
  if (!["local", "trusted-header"].includes(provider)) {
    error("ADMIN_AUTH_PROVIDER", "must be local or trusted-header");
    return provider;
  }

  ok("ADMIN_AUTH_PROVIDER", provider);
  return provider;
}

function checkDatabaseUrl() {
  const value = valueOf("DATABASE_URL");
  if (!requireValue("DATABASE_URL")) {
    return;
  }
  if (!value.startsWith("postgresql://") && !value.startsWith("postgres://")) {
    error("DATABASE_URL", "must be a PostgreSQL connection string");
    return;
  }
  if (profile === "production" && /@(localhost|127\.0\.0\.1|\[::1\])[:/]/i.test(value)) {
    error("DATABASE_URL", "must not point at localhost in production");
    return;
  }
  ok("DATABASE_URL", "PostgreSQL connection string");
}

function checkCorsOrigins() {
  const value = valueOf("CORS_ALLOWED_ORIGINS");
  if (!requireValue("CORS_ALLOWED_ORIGINS")) {
    return;
  }

  const origins = value.split(",").map((origin) => origin.trim()).filter(Boolean);
  if (origins.some((origin) => origin === "*" || !isUrl(origin))) {
    error("CORS_ALLOWED_ORIGINS", "must contain valid comma-separated origins and must not use a wildcard");
    return;
  }
  if (profile === "production" && origins.some(isLocalUrl)) {
    error("CORS_ALLOWED_ORIGINS", "must not include localhost origins in production");
    return;
  }

  ok("CORS_ALLOWED_ORIGINS", `${origins.length} approved browser origin(s)`);
}

function checkProductionOnly() {
  if (valueOf("NODE_ENV") !== "production") {
    error("NODE_ENV", "must be production");
  } else {
    ok("NODE_ENV", "production");
  }

  checkUrl("API_BASE_URL");
  checkUrl("NEXT_PUBLIC_API_BASE_URL");
  checkCorsOrigins();
  checkDatabaseUrl();
  checkSecret("ADMIN_AUTH_SECRET");
  const adminAuthProvider = checkAdminAuthProvider();
  if (adminAuthProvider === "trusted-header") {
    checkSecret("ADMIN_SSO_SHARED_SECRET");
  } else {
    checkAdminUsers();
  }
  checkSecret("MEDIA_URL_SIGNING_SECRET");
  checkSecret("MUSEUM_CONTROL_TOKEN");
  checkNumber("SIGNED_URL_TTL", { min: 60, max: 86400 });
  checkNumber("MEDIA_UPLOAD_MAX_BYTES", { min: 1048576, max: 10737418240 });

  if (valueOf("CDN_BASE_URL")) {
    checkUrl("CDN_BASE_URL");
  } else {
    warn("CDN_BASE_URL", "not set; signed API downloads will be used instead of CDN URLs");
    checkUrl("API_PUBLIC_BASE_URL");
  }

  if (valueOf("WATHIQA_ARCHIVE_STORE") === "memory") {
    error("WATHIQA_ARCHIVE_STORE", "must not be memory in production");
  } else {
    ok("WATHIQA_ARCHIVE_STORE", "database repository is enabled when DATABASE_URL is set");
  }

  if (!valueOf("MEDIA_STORAGE_ROOT") && !valueOf("S3_BUCKET_ORIGINALS")) {
    error("MEDIA_STORAGE_ROOT", "set MEDIA_STORAGE_ROOT or the agreed object-storage bucket variables");
  } else if (valueOf("S3_BUCKET_ORIGINALS")) {
    requireValue("S3_BUCKET_DERIVATIVES", "is required when S3 original storage is enabled");
    requireValue("S3_REGION", "is required when S3 storage is enabled");
    ok("S3_BUCKET_ORIGINALS", "object storage enabled");
  } else if (valueOf("MEDIA_STORAGE_ROOT")) {
    ok("MEDIA_STORAGE_ROOT", "set");
  }

  const scanMode = valueOf("MEDIA_MALWARE_SCAN_MODE").toLowerCase();
  if (!["required", "external"].includes(scanMode)) {
    error("MEDIA_MALWARE_SCAN_MODE", "must be required or external in production");
  } else {
    ok("MEDIA_MALWARE_SCAN_MODE", scanMode);
  }

  if (scanMode === "required") requireValue("CLAMAV_COMMAND", "is required when local malware scanning is enabled");

  if (valueOf("CDN_BASE_URL") && valueOf("CLOUDFRONT_KEY_PAIR_ID")) {
    requireValue("CLOUDFRONT_PRIVATE_KEY", "is required with CLOUDFRONT_KEY_PAIR_ID");
  } else if (valueOf("CDN_BASE_URL") && valueOf("CLOUDFRONT_PRIVATE_KEY")) {
    requireValue("CLOUDFRONT_KEY_PAIR_ID", "is required with CLOUDFRONT_PRIVATE_KEY");
  }

  if (!valueOf("SENTRY_DSN")) {
    warn("SENTRY_DSN", "not set; production error monitoring is recommended");
  } else {
    ok("SENTRY_DSN", "set");
  }
}

function checkLocal() {
  if (requireValue("NODE_ENV", "recommended for local clarity")) {
    ok("NODE_ENV", "set");
  }
  checkUrl("API_BASE_URL", { allowLocal: true });
  checkUrl("NEXT_PUBLIC_API_BASE_URL", { allowLocal: true });
  if (valueOf("CORS_ALLOWED_ORIGINS")) checkCorsOrigins();
  checkDatabaseUrl();
  const adminAuthProvider = checkAdminAuthProvider();
  if (adminAuthProvider === "trusted-header") {
    requireValue("ADMIN_SSO_SHARED_SECRET", "required for local trusted-header auth testing");
  }
  if (requireValue("MEDIA_STORAGE_ROOT", "recommended for local uploads")) {
    ok("MEDIA_STORAGE_ROOT", "set");
  }
  if (requireValue("ADMIN_BOOTSTRAP_EMAIL", "recommended for local login")) {
    ok("ADMIN_BOOTSTRAP_EMAIL", "set");
  }
  if (requireValue("ADMIN_BOOTSTRAP_PASSWORD", "recommended for local login")) {
    ok("ADMIN_BOOTSTRAP_PASSWORD", "set");
  }
  if (valueOf("MUSEUM_CONTROL_TOKEN")) ok("MUSEUM_CONTROL_TOKEN", "set for protected local display control");
}

if (profile === "production") {
  checkProductionOnly();
} else {
  checkLocal();
}

const order = { ERROR: 0, WARN: 1, OK: 2 };
results.sort((a, b) => order[a.level] - order[b.level] || a.key.localeCompare(b.key));

for (const item of results) {
  console.log(`[${item.level}] ${item.key}: ${item.message}`);
}

const errors = results.filter((item) => item.level === "ERROR").length;
const warnings = results.filter((item) => item.level === "WARN").length;

console.log("");
console.log(`Checked ${results.length} setting(s): ${errors} error(s), ${warnings} warning(s).`);

if (errors > 0 && !reportOnly) {
  process.exit(1);
}
