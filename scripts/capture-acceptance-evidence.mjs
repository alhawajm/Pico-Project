#!/usr/bin/env node

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);

function readArg(name) {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

const outputDir = readArg("--output-dir") ?? "docs/evidence";
const explicitRecordId = readArg("--record-id");
const timestamp = new Date().toISOString();
const stamp = timestamp.replace(/[:.]/g, "-");

const defaults = {
  api: ["http://localhost:4000"],
  web: ["http://localhost:3000"],
  museum: ["http://localhost:3001"],
  admin: ["http://localhost:3002"]
};

const envCandidates = {
  api: [process.env.API_BASE_URL, process.env.NEXT_PUBLIC_API_BASE_URL],
  web: [process.env.WEB_BASE_URL],
  museum: [process.env.MUSEUM_BASE_URL],
  admin: [process.env.ADMIN_BASE_URL]
};

const adminCredentials = {
  email: process.env.ADMIN_BOOTSTRAP_EMAIL ?? "admin@archive.local",
  password: process.env.ADMIN_BOOTSTRAP_PASSWORD ?? "WathiqaAdmin#2026"
};

const evidence = {
  generatedAt: timestamp,
  status: "PASS",
  urls: {},
  checks: [],
  selectedRecord: undefined,
  admin: undefined
};

try {
  console.log("Capturing acceptance evidence");

  const bases = {
    api: await resolveBaseUrl("API", candidatesFor("api"), "/v1/health"),
    web: await resolveBaseUrl("Web", candidatesFor("web"), "/ar"),
    museum: await resolveBaseUrl("Museum", candidatesFor("museum"), "/ar/console"),
    admin: await resolveBaseUrl("Admin", candidatesFor("admin"), "/ar")
  };
  evidence.urls = bases;

  const health = await captureJsonCheck("API health", `${bases.api}/v1/health`);
  const deepHealth = await captureJsonCheck("API deep health", `${bases.api}/v1/health/deep`);
  assert(health.data?.ok === true, "API health did not return ok=true");
  assert(deepHealth.data?.ok === true, "API deep health did not return ok=true");

  const provider = await captureJsonCheck("Admin auth provider", `${bases.api}/v1/admin/auth/provider`);
  const token = await getAdminToken(bases.api, provider.data?.provider);

  if (token) {
    const monitoring = await captureJsonCheck("Admin monitoring", `${bases.api}/v1/admin/monitoring`, token);
    evidence.admin = {
      provider: provider.data?.provider,
      monitoring: {
        records: monitoring.data?.records,
        media: monitoring.data?.media,
        ingestion: {
          batches: monitoring.data?.ingestion?.batches,
          recordsReceived: monitoring.data?.ingestion?.recordsReceived,
          failed: monitoring.data?.ingestion?.failed,
          warnings: monitoring.data?.ingestion?.warnings
        },
        audit: monitoring.data?.audit
      }
    };
    await captureTextCheck("Audit CSV export", `${bases.api}/v1/admin/audit/export`, token, "text/csv");
  } else {
    evidence.admin = {
      provider: provider.data?.provider,
      note: "Admin token was not available; secured monitoring/audit checks were skipped."
    };
    addCheck("Admin secured checks", "SKIPPED", "Admin token not available for this auth provider.");
  }

  const record = await selectPublishedRecord(bases.api, explicitRecordId);
  evidence.selectedRecord = {
    id: record.id,
    displayNameAr: record.displayNameAr,
    displayNameEn: record.displayNameEn,
    entityType: record.entityType,
    mediaItems: record.mediaItems.map((item) => ({
      id: item.id,
      kind: item.kind,
      status: item.status
    }))
  };

  await captureJsonCheck("Public search", `${bases.api}/v1/search?q=${encodeURIComponent(record.displayNameEn ?? record.displayNameAr)}&type=ALL`);
  await captureJsonCheck("Public record API", `${bases.api}/v1/records/${encodeURIComponent(record.id)}`);

  for (const media of record.mediaItems) {
    await captureJsonCheck(`Signed media URL ${media.kind}`, `${bases.api}/v1/media/${encodeURIComponent(media.id)}/url`);
  }

  await capturePageCheck("Public Arabic home", `${bases.web}/ar`);
  await capturePageCheck("Public English home", `${bases.web}/en`);
  await capturePageCheck("Public record page", `${bases.web}/ar/record/${encodeURIComponent(record.id)}`);
  await capturePageCheck("Admin monitoring page", `${bases.admin}/ar/monitoring`);
  await capturePageCheck("Museum console", `${bases.museum}/ar/console`);
  await capturePageCheck("Museum document display", `${bases.museum}/ar/display/document`);
  await capturePageCheck("Museum photo display", `${bases.museum}/ar/display/photo`);
  await capturePageCheck("Museum video display", `${bases.museum}/ar/display/video`);

  const output = writeEvidenceFiles();
  console.log("");
  console.log("Acceptance evidence captured.");
  console.log(`Markdown: ${output.markdown}`);
  console.log(`JSON: ${output.json}`);
} catch (error) {
  evidence.status = "FAIL";
  addCheck("Capture failure", "FAIL", error instanceof Error ? error.message : String(error));
  const output = writeEvidenceFiles();
  console.error("");
  console.error("Acceptance evidence capture failed.");
  console.error(error instanceof Error ? error.message : error);
  console.error(`Partial Markdown: ${output.markdown}`);
  console.error(`Partial JSON: ${output.json}`);
  process.exit(1);
}

async function selectPublishedRecord(apiBaseUrl, recordId) {
  if (recordId) {
    const response = await getJson(`${apiBaseUrl}/v1/records/${encodeURIComponent(recordId)}`);
    assert(response.data?.status === "PUBLISHED", `record ${recordId} is not published`);
    return response.data;
  }

  const session = await getJson(`${apiBaseUrl}/v1/museum/session`);
  if (session.data?.mode === "REVEAL" && session.data?.record?.id) {
    return session.data.record;
  }

  const search = await getJson(`${apiBaseUrl}/v1/search?q=&type=ALL&limit=1`);
  const first = search.data?.[0];
  assert(first?.recordId, "no published record is available for acceptance evidence");
  const response = await getJson(`${apiBaseUrl}/v1/records/${encodeURIComponent(first.recordId)}`);
  return response.data;
}

async function getAdminToken(apiBaseUrl, provider) {
  if (process.env.ADMIN_BEARER_TOKEN) {
    return process.env.ADMIN_BEARER_TOKEN;
  }

  if (provider !== "local") {
    return undefined;
  }

  try {
    const response = await postJson(`${apiBaseUrl}/v1/admin/auth/login`, adminCredentials);
    assert(response.data?.token, "admin login response did not include token");
    addCheck("Admin login", "PASS", adminCredentials.email);
    return response.data.token;
  } catch (error) {
    addCheck("Admin login", "SKIPPED", error instanceof Error ? error.message : String(error));
    return undefined;
  }
}

async function captureJsonCheck(label, url, token) {
  const data = await getJson(url, token);
  addCheck(label, "PASS", url);
  return data;
}

async function captureTextCheck(label, url, token, expectedContentType) {
  const response = await request(url, {
    headers: authHeaders(token, { accept: expectedContentType })
  });
  const text = await response.text();
  assert(response.ok, `${label} failed with ${response.status}`);
  assert(text.length > 0, `${label} returned empty content`);
  addCheck(label, "PASS", `${url} (${text.length} bytes)`);
  return text;
}

async function capturePageCheck(label, url) {
  const response = await request(url);
  const text = await response.text();
  assert(response.ok, `${label} failed with ${response.status}`);
  assert(text.length > 0, `${label} returned empty HTML`);
  addCheck(label, "PASS", `${url} (${text.length} bytes)`);
}

async function getJson(url, token) {
  const response = await request(url, {
    headers: token ? authHeaders(token) : { accept: "application/json" }
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) {
    throw new Error(`${url} failed with ${response.status}: ${text}`);
  }
  return data;
}

async function postJson(url, body) {
  const response = await request(url, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) {
    throw new Error(`${url} failed with ${response.status}: ${text}`);
  }
  return data;
}

async function resolveBaseUrl(label, candidates, path) {
  for (const baseUrl of candidates) {
    try {
      await capturePageCheck(`${label} discovery`, `${baseUrl}${path}`);
      console.log(`- ${label}: ${baseUrl}`);
      return baseUrl;
    } catch {
      // Keep trying likely local/dev ports.
    }
  }

  throw new Error(`${label} surface is unavailable. Tried: ${candidates.join(", ")}`);
}

async function request(url, options = {}) {
  return fetch(url, {
    ...options,
    signal: AbortSignal.timeout(options.timeoutMs ?? 10000)
  });
}

function authHeaders(token, extra = {}) {
  return {
    accept: "application/json",
    authorization: `Bearer ${token}`,
    ...extra
  };
}

function candidatesFor(key) {
  return unique([...envCandidates[key], ...defaults[key]].filter(Boolean).map((value) => value.replace(/\/$/, "")));
}

function addCheck(name, status, detail) {
  evidence.checks.push({
    name,
    status,
    detail,
    checkedAt: new Date().toISOString()
  });
}

function writeEvidenceFiles() {
  const absoluteOutputDir = join(root, outputDir);
  mkdirSync(absoluteOutputDir, { recursive: true });
  const jsonPath = join(absoluteOutputDir, `acceptance-evidence-${stamp}.json`);
  const markdownPath = join(absoluteOutputDir, `acceptance-evidence-${stamp}.md`);
  writeFileSync(jsonPath, JSON.stringify(evidence, null, 2), "utf8");
  writeFileSync(markdownPath, toMarkdown(), "utf8");
  return {
    json: jsonPath,
    markdown: markdownPath
  };
}

function toMarkdown() {
  const record = evidence.selectedRecord;
  const admin = evidence.admin;

  return `# Acceptance Evidence

Generated at: ${evidence.generatedAt}

Status: ${evidence.status}

## URLs

| Surface | URL |
| --- | --- |
| API | ${evidence.urls.api ?? "-"} |
| Public web | ${evidence.urls.web ?? "-"} |
| Museum | ${evidence.urls.museum ?? "-"} |
| Admin | ${evidence.urls.admin ?? "-"} |

## Selected Record

| Field | Value |
| --- | --- |
| ID | ${record?.id ?? "-"} |
| Arabic name | ${record?.displayNameAr ?? "-"} |
| English name | ${record?.displayNameEn ?? "-"} |
| Entity type | ${record?.entityType ?? "-"} |
| Media items | ${record?.mediaItems?.map((item) => `${item.kind}:${item.status}`).join(", ") ?? "-"} |

## Admin Snapshot

| Field | Value |
| --- | --- |
| Auth provider | ${admin?.provider ?? "-"} |
| Total records | ${admin?.monitoring?.records?.total ?? "-"} |
| Published records | ${admin?.monitoring?.records?.publicRecords ?? "-"} |
| Pending review | ${admin?.monitoring?.records?.pendingReview ?? "-"} |
| Complete media sets | ${admin?.monitoring?.media?.completeSet ?? "-"} |
| Ingest batches | ${admin?.monitoring?.ingestion?.batches ?? "-"} |
| Audit entries | ${admin?.monitoring?.audit?.total ?? "-"} |

## Checks

| Check | Status | Detail |
| --- | --- | --- |
${evidence.checks.map((check) => `| ${escapeMarkdown(check.name)} | ${check.status} | ${escapeMarkdown(check.detail)} |`).join("\n")}
`;
}

function escapeMarkdown(value) {
  return String(value ?? "-").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function unique(values) {
  return [...new Set(values)];
}
