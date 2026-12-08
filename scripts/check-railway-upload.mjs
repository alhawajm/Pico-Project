import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";

const settings = JSON.parse(await readFile(new URL("../var/railway-showcase/private-settings.json", import.meta.url), "utf8"));
assert.equal(settings.project, "9444e790-e4d0-4bb8-be4b-cea3536159d3");
const cli = process.env.RAILWAY_CLI ?? path.join(process.env.LOCALAPPDATA, "npm-cache/_npx/79fa66f96c8fdacf/node_modules/@railway/cli/bin/railway.exe");
function remote(code) {
  const encoded = Buffer.from(code).toString("base64");
  return execFileSync(cli, ["ssh", "--project", settings.project, "--environment", settings.environment,
    "--service", settings.services.api,
    `corepack pnpm --filter @wathiqa/api exec node -e 'eval(Buffer.from("${encoded}","base64").toString())'`
  ], { encoding: "utf8", timeout: 120_000 });
}
assert.ok(remote("console.log('Remote check ready')").includes("Remote check ready"));
const source = `railway-smoke-${Date.now()}`;
let recordId;
let token;
async function request(route, init = {}) {
  const response = await fetch(`${settings.urls.admin}/v1${route}`, {
    ...init, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
    signal: AbortSignal.timeout(120_000)
  });
  const result = await response.json();
  assert.ok(response.ok, `${route}: ${response.status} ${result.error?.message ?? ""}`);
  return result.data;
}
try {
  token = (await request("/admin/auth/login", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: settings.adminEmail, password: settings.adminPassword }) })).token;
  const batch = await request("/admin/ingest/batches", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source, records: [{ externalKey: source, entityType: "FAMILY", displayNameAr: "Showcase upload check", displayNameEn: "Showcase upload check" }] }) });
  recordId = batch.rows[0].recordId;
  assert.ok(recordId);
  const form = new FormData();
  form.append("manifest", JSON.stringify({ source, items: [{ fileName: "book-page.png", recordId, kind: "PHOTO", collection: "BOOK" }] }));
  form.append("files", new Blob([await readFile(new URL("../apps/web/public/images/category-family.png", import.meta.url))], { type: "image/png" }), "book-page.png");
  const uploaded = await request("/admin/media/bulk-upload", { method: "POST", body: form });
  assert.equal(uploaded.totals.uploaded, 1, JSON.stringify(uploaded.rows));
  const record = await request(`/admin/records/${recordId}`);
  const media = record.mediaItems.find((item) => item.collection === "BOOK");
  assert.ok(media);
  const signed = await request(`/admin/media/${media.id}/url`);
  assert.ok((await fetch(signed.url)).ok);
  console.log("PASS Real bulk upload, required malware scan, book assignment and private preview");
  await request(`/admin/records/${recordId}/media/items/${media.id}`, { method: "DELETE", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason: "Remove temporary showcase verification file" }) });
} finally {
  // This unique test-only key and project guard prevent touching archive or other-project data.
  console.log(remote(`
    if (process.env.RAILWAY_PROJECT_ID !== ${JSON.stringify(settings.project)}) throw Error("Wrong project");
    const { PrismaClient } = require("@prisma/client");
    const db = new PrismaClient();
    (async () => {
      const record = await db.record.findUnique({ where: { externalKey: ${JSON.stringify(source)} } });
      if (record) await db.record.delete({ where: { id: record.id } });
      await db.ingestBatch.deleteMany({ where: { source: ${JSON.stringify(source)} } });
      console.log("Temporary test record and batch removed; audit retained.");
    })().finally(() => db.$disconnect());
  `).trim());
}
