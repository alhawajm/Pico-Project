#!/usr/bin/env node

const args = new Set(process.argv.slice(2));
const allowRemoteWrite = args.has("--allow-remote-write");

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

const credentials = {
  email: process.env.ADMIN_BOOTSTRAP_EMAIL ?? "admin@archive.local",
  password: process.env.ADMIN_BOOTSTRAP_PASSWORD ?? "WathiqaAdmin#2026"
};

const runStamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
const runId = `${runStamp}-${Math.random().toString(36).slice(2, 8)}`;
const displayNameAr = `\u062a\u062c\u0631\u0628\u0629 \u0627\u0644\u0639\u0631\u0636 ${runId}`;
const displayNameEn = `Demo Rehearsal ${runId}`;
const manifest = {
  source: `demo-rehearsal-${runId}`,
  records: [
    {
      externalKey: `demo-rehearsal-${runId}`,
      entityType: "INDIVIDUAL",
      displayNameAr,
      displayNameEn,
      regionAr: "\u0627\u0644\u0645\u0646\u0627\u0645\u0629",
      regionEn: "Manama",
      year: 2026,
      documentRef: `demo/${runId}/loyalty-document.pdf`,
      photoRef: `demo/${runId}/signing-photo.jpg`,
      videoRef: `demo/${runId}/signing-ceremony.mp4`
    }
  ]
};

try {
  console.log("Wathiqa demo rehearsal");
  console.log("");

  const bases = {
    api: await resolveBaseUrl("API", candidatesFor("api"), "/v1/health"),
    web: await resolveBaseUrl("Web", candidatesFor("web"), "/ar"),
    museum: await resolveBaseUrl("Museum", candidatesFor("museum"), "/ar/console"),
    admin: await resolveBaseUrl("Admin", candidatesFor("admin"), "/ar")
  };

  if (!allowRemoteWrite && !isLocalUrl(bases.api)) {
    throw new Error(
      `Refusing to create a rehearsal record against non-local API ${bases.api}. ` +
        "Pass --allow-remote-write only with an approved MOI rehearsal dataset."
    );
  }

  const provider = await step("Read admin auth provider", async () => {
    const response = await getJson(`${bases.api}/v1/admin/auth/provider`);
    assert(response.data?.provider, "provider response is missing provider");
    return response.data;
  });

  const token = await step("Sign in as local admin", async () => {
    if (provider.provider !== "local") {
      throw new Error(`Credential login is unavailable when provider is ${provider.provider}.`);
    }
    const response = await postJson(`${bases.api}/v1/admin/auth/login`, credentials);
    assert(response.data?.token, "login response is missing token");
    return response.data.token;
  });

  const dryRun = await step("Validate manifest without writing", async () => {
    const response = await postJson(`${bases.api}/v1/admin/ingest/dry-run`, manifest, token);
    assert(response.data?.mode === "DRY_RUN", "dry-run report did not return DRY_RUN mode");
    assert(response.data?.totals?.records === 1, "dry-run did not validate one record");
    assert(response.data?.totals?.failed === 0, "dry-run returned failed rows");
    return response.data;
  });

  assert(dryRun.rows?.[0]?.status === "WOULD_CREATE", "expected rehearsal row to be new");

  const ingest = await step("Commit rehearsal record", async () => {
    const response = await postJson(`${bases.api}/v1/admin/ingest/batches`, manifest, token);
    assert(response.data?.mode === "COMMIT", "ingest report did not return COMMIT mode");
    assert(response.data?.totals?.failed === 0, "ingest returned failed rows");
    assert(response.data?.rows?.[0]?.recordId, "ingest did not return record id");
    return response.data;
  });
  const recordId = ingest.rows[0].recordId;

  await step("Confirm unpublished record is hidden from public search", async () => {
    const response = await getJson(`${bases.api}/v1/search?q=${encodeURIComponent(displayNameEn)}&type=ALL`);
    const leaked = response.data?.some((record) => record.recordId === recordId);
    assert(!leaked, "newly ingested record appeared publicly before publish");
  });

  await step("Verify record in admin workflow", async () => {
    const response = await postJson(
      `${bases.api}/v1/admin/records/${encodeURIComponent(recordId)}/verify`,
      { reason: "Demo rehearsal verification" },
      token
    );
    assert(response.data?.status === "VERIFIED", "record did not move to VERIFIED");
  });

  await step("Publish record in admin workflow", async () => {
    const response = await postJson(
      `${bases.api}/v1/admin/records/${encodeURIComponent(recordId)}/publish`,
      { reason: "Demo rehearsal publication" },
      token
    );
    assert(response.data?.status === "PUBLISHED", "record did not move to PUBLISHED");
  });

  const publicRecord = await step("Find published record publicly", async () => {
    const search = await getJson(`${bases.api}/v1/search?q=${encodeURIComponent(displayNameEn)}&type=ALL`);
    assert(search.data?.some((record) => record.recordId === recordId), "published record was not found in public search");
    const response = await getJson(`${bases.api}/v1/records/${encodeURIComponent(recordId)}`);
    assert(response.data?.status === "PUBLISHED", "public record did not return PUBLISHED");
    assert(response.data?.mediaItems?.length === 3, "public record did not expose all three media items");
    return response.data;
  });

  await step("Generate signed media URLs", async () => {
    for (const media of publicRecord.mediaItems) {
      const response = await getJson(`${bases.api}/v1/media/${encodeURIComponent(media.id)}/url`);
      assert(response.data?.url, `missing signed URL for ${media.kind}`);
    }
  });

  await step("Send record to museum session", async () => {
    await deleteJson(`${bases.api}/v1/museum/session`, token);
    const response = await postJson(`${bases.api}/v1/museum/session`, { recordId }, token);
    assert(response.data?.mode === "REVEAL", "museum session did not enter reveal mode");
    assert(response.data?.record?.id === recordId, "museum session selected a different record");
  });

  await step("Load public, admin, and museum surfaces", async () => {
    await expectHttpOk(`${bases.web}/ar/record/${encodeURIComponent(recordId)}`);
    await expectHttpOk(`${bases.admin}/ar/monitoring`);
    await expectHttpOk(`${bases.museum}/ar/display/document`);
    await expectHttpOk(`${bases.museum}/ar/display/photo`);
    await expectHttpOk(`${bases.museum}/ar/display/video`);
  });

  await step("Export audit evidence CSV", async () => {
    const response = await request(`${bases.api}/v1/admin/audit/export`, {
      headers: authHeaders(token, { accept: "text/csv" })
    });
    const csv = await response.text();
    assert(response.ok, `audit export failed with ${response.status}`);
    assert(csv.includes(recordId), "audit export does not include rehearsal record id");
    assert(csv.includes("RECORD_PUBLISHED"), "audit export does not include publish action");
  });

  await step("Return museum displays to attract mode", async () => {
    const response = await deleteJson(`${bases.api}/v1/museum/session`, token);
    assert(response.data?.mode === "ATTRACT", "museum session did not return to attract mode");
  });

  console.log("");
  console.log("Rehearsal passed.");
  console.log(`Record: ${recordId}`);
  console.log(`Name: ${displayNameEn}`);
  console.log(`Public URL: ${bases.web}/ar/record/${encodeURIComponent(recordId)}`);
  console.log(`Museum displays: ${bases.museum}/ar/display/document | /photo | /video`);
} catch (error) {
  console.error("");
  console.error("Rehearsal failed.");
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

function candidatesFor(key) {
  return unique([...envCandidates[key], ...defaults[key]].filter(Boolean).map((value) => trimTrailingSlash(value)));
}

async function resolveBaseUrl(label, candidates, path) {
  for (const baseUrl of candidates) {
    try {
      await expectHttpOk(`${baseUrl}${path}`, { timeoutMs: 2500 });
      console.log(`- ${label}: ${baseUrl}`);
      return baseUrl;
    } catch {
      // Try the next candidate.
    }
  }

  throw new Error(`${label} surface is unavailable. Tried: ${candidates.join(", ")}`);
}

async function step(label, work) {
  process.stdout.write(`- ${label}... `);
  const result = await work();
  console.log("ok");
  return result;
}

async function getJson(url, token) {
  const response = await request(url, {
    headers: token ? authHeaders(token) : { accept: "application/json" }
  });
  return readJsonResponse(response, url);
}

async function postJson(url, body, token) {
  const response = await request(url, {
    method: "POST",
    headers: token ? authHeaders(token, { "content-type": "application/json" }) : { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  return readJsonResponse(response, url);
}

async function deleteJson(url, token) {
  const response = await request(url, {
    method: "DELETE",
    headers: token ? authHeaders(token) : { accept: "application/json" }
  });
  return readJsonResponse(response, url);
}

async function readJsonResponse(response, url) {
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) {
    throw new Error(`${url} failed with ${response.status}: ${text}`);
  }
  return data;
}

async function expectHttpOk(url, options = {}) {
  const response = await request(url, { timeoutMs: options.timeoutMs });
  if (!response.ok) {
    throw new Error(`${url} failed with ${response.status}`);
  }
}

async function request(url, options = {}) {
  const timeoutMs = options.timeoutMs ?? 10000;
  return fetch(url, {
    ...options,
    signal: AbortSignal.timeout(timeoutMs)
  });
}

function authHeaders(token, extra = {}) {
  return {
    accept: "application/json",
    authorization: `Bearer ${token}`,
    ...extra
  };
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function trimTrailingSlash(value) {
  return value.replace(/\/$/, "");
}

function unique(values) {
  return [...new Set(values)];
}

function isLocalUrl(value) {
  const hostname = new URL(value).hostname.toLowerCase();
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname.endsWith(".local");
}
