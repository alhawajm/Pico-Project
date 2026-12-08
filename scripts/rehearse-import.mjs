#!/usr/bin/env node

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const entityTypes = ["INDIVIDUAL", "FAMILY", "ORGANISATION", "MINISTRY"];

function readArg(name) {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

const manifestPath = readArg("--manifest");
const sourceOverride = readArg("--source");
const formatOverride = readArg("--format");
const apiBaseUrl = (readArg("--api-base-url") ?? process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000").replace(/\/$/, "");
const outputDir = readArg("--output-dir") ?? "docs/evidence";
const mediaRoot = readArg("--media-root");
const commit = args.includes("--commit");
const allowRemoteWrite = args.includes("--allow-remote-write");

if (!manifestPath || args.includes("--help") || args.includes("-h")) {
  console.log(`Wathiqa import rehearsal

Usage:
  pnpm import:rehearse -- --manifest <path> [--format csv|json] [--source name]
  pnpm import:rehearse -- --manifest <path> --commit [--allow-remote-write]

Options:
  --manifest             CSV or JSON manifest path.
  --format               Override format inference.
  --source               Override batch source sent to the API.
  --api-base-url          API base URL. Defaults to API_BASE_URL or localhost.
  --media-root            Optional local root used to check referenced media files.
  --output-dir            Evidence output directory. Defaults to docs/evidence.
  --commit               Commit the batch after dry-run validation.
  --allow-remote-write    Required for --commit against non-local API URLs.`);
  process.exit(manifestPath ? 0 : 1);
}

try {
  const absoluteManifestPath = resolve(manifestPath);
  const raw = readFileSync(absoluteManifestPath, "utf8");
  const format = parseFormat(formatOverride ?? extname(absoluteManifestPath).slice(1));
  const parsed = parseManifest(raw, format, sourceOverride ?? basenameWithoutExtension(absoluteManifestPath));
  const source = sourceOverride ?? parsed.source;
  const checksumSha256 = createHash("sha256").update(raw).digest("hex");
  const mediaSummary = summarizeMedia(parsed.records, mediaRoot ? resolve(mediaRoot) : undefined);
  const startedAt = new Date().toISOString();

  if (commit && !allowRemoteWrite && !isLocalUrl(apiBaseUrl)) {
    throw new Error(`Refusing --commit against non-local API ${apiBaseUrl}. Pass --allow-remote-write only with approved MOI authorization.`);
  }

  console.log("Wathiqa import rehearsal");
  console.log(`- Manifest: ${absoluteManifestPath}`);
  console.log(`- Format: ${format.toUpperCase()}`);
  console.log(`- Source: ${source}`);
  console.log(`- Records: ${parsed.records.length}`);
  console.log(`- API: ${apiBaseUrl}`);
  console.log(`- Mode: ${commit ? "DRY_RUN_THEN_COMMIT" : "DRY_RUN_ONLY"}`);

  await expectApiHealth(apiBaseUrl);
  const token = await getAdminToken(apiBaseUrl);
  const dryRun = await postJson(`${apiBaseUrl}/v1/admin/ingest/dry-run`, { source, records: parsed.records }, token);
  const dryRunReport = dryRun.data;
  assert(dryRunReport?.mode === "DRY_RUN", "API did not return a dry-run report.");

  console.log(`- Dry-run: ${dryRunReport.totals.records} record(s), ${dryRunReport.totals.failed} failed, ${dryRunReport.totals.warnings} warning(s)`);

  let commitReport;
  if (commit) {
    assert(dryRunReport.totals.failed === 0, "Commit blocked because dry-run has failed rows.");
    commitReport = (await postJson(`${apiBaseUrl}/v1/admin/ingest/batches`, { source, records: parsed.records }, token)).data;
    assert(commitReport?.mode === "COMMIT", "API did not return a commit report.");
    console.log(`- Commit: ${commitReport.totals.created} created, ${commitReport.totals.updated} updated, ${commitReport.totals.failed} failed`);
  }

  const evidence = {
    generatedAt: new Date().toISOString(),
    startedAt,
    apiBaseUrl,
    manifest: {
      path: absoluteManifestPath,
      format,
      source,
      bytes: Buffer.byteLength(raw),
      checksumSha256,
      records: parsed.records.length
    },
    mediaSummary,
    mode: commit ? "DRY_RUN_THEN_COMMIT" : "DRY_RUN_ONLY",
    dryRunReport,
    ...(commitReport ? { commitReport } : {})
  };
  const output = writeEvidence(evidence);

  console.log("");
  console.log("Import rehearsal complete.");
  console.log(`Markdown: ${output.markdown}`);
  console.log(`JSON: ${output.json}`);
} catch (error) {
  console.error("");
  console.error("Import rehearsal failed.");
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

function parseManifest(raw, format, fallbackSource) {
  if (!raw.trim()) {
    throw new Error("Manifest is empty.");
  }

  if (format === "json") {
    const parsed = JSON.parse(raw);
    const records = Array.isArray(parsed) ? parsed : isRecord(parsed) && Array.isArray(parsed.records) ? parsed.records : undefined;
    if (!records) {
      throw new Error("JSON manifest must be an array or an object with a records array.");
    }

    return {
      source: isRecord(parsed) && typeof parsed.source === "string" && parsed.source.trim() ? parsed.source.trim() : fallbackSource,
      records: records.map((record, index) => normalizeManifestRecord(record, index))
    };
  }

  const rows = parseCsv(raw);
  const [header, ...body] = rows;
  if (!header || body.length === 0) {
    throw new Error("CSV manifest must include a header and at least one row.");
  }

  const records = body.map((values, index) => {
    const row = Object.fromEntries(header.map((key, valueIndex) => [key, values[valueIndex] ?? ""]));
    return normalizeManifestRecord(row, index);
  });
  const firstRow = Object.fromEntries(header.map((key, index) => [key, body[0]?.[index] ?? ""]));
  const source = String(firstRow.source ?? "").trim() || fallbackSource;

  return {
    source,
    records
  };
}

function parseCsv(raw) {
  const rows = [];
  let current = "";
  let row = [];
  let inQuotes = false;

  for (let index = 0; index < raw.length; index += 1) {
    const char = raw[index];
    const next = raw[index + 1];

    if (char === "\"" && next === "\"") {
      current += "\"";
      index += 1;
    } else if (char === "\"") {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      row.push(current.trim());
      current = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") {
        index += 1;
      }
      row.push(current.trim());
      if (row.some((value) => value.length > 0)) {
        rows.push(row);
      }
      row = [];
      current = "";
    } else {
      current += char;
    }
  }

  row.push(current.trim());
  if (row.some((value) => value.length > 0)) {
    rows.push(row);
  }

  return rows;
}

function normalizeManifestRecord(record, index) {
  if (!isRecord(record)) {
    throw new Error(`Row ${index + 1} is not an object.`);
  }

  const externalKey = stringValue(record.externalKey);
  const entityType = stringValue(record.entityType);
  const displayNameAr = stringValue(record.displayNameAr);

  if (!externalKey) {
    throw new Error(`Row ${index + 1} is missing externalKey.`);
  }
  if (!entityTypes.includes(entityType)) {
    throw new Error(`Row ${index + 1} has invalid entityType "${entityType}".`);
  }
  if (!displayNameAr) {
    throw new Error(`Row ${index + 1} is missing displayNameAr.`);
  }

  return {
    externalKey,
    entityType,
    displayNameAr,
    ...optionalString(record, "displayNameEn"),
    ...optionalString(record, "regionAr"),
    ...optionalString(record, "regionEn"),
    ...optionalYear(record),
    ...optionalString(record, "documentRef"),
    ...optionalString(record, "photoRef"),
    ...optionalString(record, "videoRef")
  };
}

function summarizeMedia(records, root) {
  const refs = [];
  for (const record of records) {
    for (const key of ["documentRef", "photoRef", "videoRef"]) {
      if (record[key]) {
        refs.push({ externalKey: record.externalKey, kind: key.replace("Ref", ""), ref: record[key] });
      }
    }
  }

  const missingFiles = [];
  if (root) {
    for (const item of refs) {
      if (isHttpUrl(item.ref)) {
        continue;
      }
      const mediaPath = resolve(root, item.ref);
      if (!mediaPath.startsWith(root) || !existsSync(mediaPath)) {
        missingFiles.push(item);
      }
    }
  }

  return {
    totalRefs: refs.length,
    documentRefs: refs.filter((item) => item.kind === "document").length,
    photoRefs: refs.filter((item) => item.kind === "photo").length,
    videoRefs: refs.filter((item) => item.kind === "video").length,
    missingAllMedia: records.filter((record) => !record.documentRef && !record.photoRef && !record.videoRef).length,
    ...(root ? { mediaRoot: root, missingFiles } : {})
  };
}

async function expectApiHealth(baseUrl) {
  const health = await getJson(`${baseUrl}/v1/health`);
  assert(health.data?.ok === true, "API health check did not return ok=true.");
}

async function getAdminToken(baseUrl) {
  if (process.env.ADMIN_BEARER_TOKEN) {
    return process.env.ADMIN_BEARER_TOKEN;
  }

  const email = process.env.ADMIN_BOOTSTRAP_EMAIL ?? "admin@archive.local";
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD ?? "WathiqaAdmin#2026";
  const login = await postJson(`${baseUrl}/v1/admin/auth/login`, { email, password });
  assert(login.data?.token, "Admin login did not return a token. Set ADMIN_BEARER_TOKEN for SSO/protected environments.");
  return login.data.token;
}

async function getJson(url) {
  const response = await request(url, { headers: { accept: "application/json" } });
  return parseJsonResponse(response, url);
}

async function postJson(url, body, token) {
  const response = await request(url, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(body)
  });
  return parseJsonResponse(response, url);
}

async function parseJsonResponse(response, url) {
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) {
    throw new Error(`${url} failed with ${response.status}: ${text}`);
  }
  return data;
}

async function request(url, options = {}) {
  return fetch(url, {
    ...options,
    signal: AbortSignal.timeout(options.timeoutMs ?? 30000)
  });
}

function writeEvidence(evidence) {
  const stamp = evidence.generatedAt.replace(/[:.]/g, "-");
  const directory = resolve(outputDir);
  mkdirSync(directory, { recursive: true });
  const jsonPath = join(directory, `import-rehearsal-${stamp}.json`);
  const markdownPath = join(directory, `import-rehearsal-${stamp}.md`);
  writeFileSync(jsonPath, JSON.stringify(evidence, null, 2), "utf8");
  writeFileSync(markdownPath, importEvidenceMarkdown(evidence), "utf8");
  return {
    json: jsonPath,
    markdown: markdownPath
  };
}

function importEvidenceMarkdown(evidence) {
  const report = evidence.commitReport ?? evidence.dryRunReport;
  const rows = evidence.dryRunReport.rows ?? [];
  const warningRows = rows.filter((row) => row.warnings.length > 0 || row.errors.length > 0);

  return `# Import Rehearsal Evidence

Generated at: ${evidence.generatedAt}

Mode: ${evidence.mode}

## Manifest

| Field | Value |
| --- | --- |
| Path | ${escapeMarkdown(evidence.manifest.path)} |
| Format | ${evidence.manifest.format.toUpperCase()} |
| Source | ${escapeMarkdown(evidence.manifest.source)} |
| Records | ${evidence.manifest.records} |
| Bytes | ${evidence.manifest.bytes} |
| SHA-256 | \`${evidence.manifest.checksumSha256}\` |

## Media References

| Metric | Count |
| --- | ---: |
| Total media references | ${evidence.mediaSummary.totalRefs} |
| Document references | ${evidence.mediaSummary.documentRefs} |
| Photo references | ${evidence.mediaSummary.photoRefs} |
| Video references | ${evidence.mediaSummary.videoRefs} |
| Rows missing all media | ${evidence.mediaSummary.missingAllMedia} |
| Missing local files | ${evidence.mediaSummary.missingFiles?.length ?? "not checked"} |

## API Report

| Metric | Count |
| --- | ---: |
| Records | ${report.totals.records} |
| ${evidence.commitReport ? "Created" : "Would create"} | ${report.totals.created} |
| ${evidence.commitReport ? "Updated" : "Would update"} | ${report.totals.updated} |
| Failed | ${report.totals.failed} |
| Media linked | ${report.totals.mediaLinked} |
| Warnings | ${report.totals.warnings} |

## Rows With Warnings Or Errors

${warningRows.length === 0 ? "No warning or error rows." : warningRows.map((row) => `- \`${row.externalKey}\` ${row.status}: ${[...row.warnings, ...row.errors].map(escapeMarkdown).join("; ")}`).join("\n")}
`;
}

function parseFormat(value) {
  const normalized = String(value ?? "").toLocaleLowerCase("en");
  if (normalized === "csv" || normalized === "json") {
    return normalized;
  }
  throw new Error("Manifest format must be csv or json. Use --format if the extension is unusual.");
}

function optionalString(record, key) {
  const value = stringValue(record[key]);
  return value ? { [key]: value } : {};
}

function optionalYear(record) {
  const value = stringValue(record.year);
  if (!value) {
    return {};
  }
  const year = Number(value);
  if (!Number.isInteger(year)) {
    throw new Error(`Invalid year "${value}".`);
  }
  return { year };
}

function stringValue(value) {
  return String(value ?? "").trim();
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function basenameWithoutExtension(path) {
  return path.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "");
}

function isLocalUrl(value) {
  const hostname = new URL(value).hostname.toLocaleLowerCase("en");
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname.endsWith(".local");
}

function isHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function escapeMarkdown(value) {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}
