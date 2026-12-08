import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { sourceArchiveRecords } from "../apps/api/src/data/resilience-source-catalog";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const sourceRoot = args.find((arg) => !arg.startsWith("--"));
assert.ok(sourceRoot, "Pass the folder containing Book and Edit.");
const record = sourceArchiveRecords.find((item) => item.externalKey === "source-2264")!;
assert.ok(record);
const reportPath = path.join(root, "var/railway-showcase/derasat-import.json");
const prepared: Array<{ media: (typeof record.mediaItems)[number]; file: string; checksum: string; width: number; height: number }> = [];

for (const media of record.mediaItems) {
  const source = media.collection === "LOGO"
    ? path.join(root, "assets/organisation-logos/2264.jpg")
    : path.join(sourceRoot, ...media.sourcePath);
  const destination = path.join(root, "var/media/originals", media.storageKey);
  await mkdir(path.dirname(destination), { recursive: true });
  if (!args.includes("--use-prepared")) {
    if (media.collection === "LOGO") {
      await copyFile(source, destination);
    } else {
      await sharp(source).rotate()
        .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 88, mozjpeg: true }).toFile(destination);
    }
  }
  const metadata = await sharp(destination).metadata();
  assert.ok(metadata.width && metadata.height);
  prepared.push({ media, file: destination, width: metadata.width, height: metadata.height,
    checksum: createHash("sha256").update(await readFile(destination)).digest("hex") });
}
console.log(`Prepared ${prepared.length} files: official logo, edited board, seven ordered book images.`);

if (args.includes("--upload-draft")) {
  const settings = JSON.parse(await readFile(path.join(root, "var/railway-showcase/private-settings.json"), "utf8"));
  assert.equal(settings.project, "9444e790-e4d0-4bb8-be4b-cea3536159d3");
  assert.equal(settings.urls.admin, "https://admin-production-3e8e.up.railway.app");
  let token: string | undefined;
  async function request(route: string, init: RequestInit = {}) {
    const response = await fetch(`${settings.urls.admin}/v1${route}`, {
      ...init, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
      signal: AbortSignal.timeout(180_000)
    });
    const result = await response.json();
    assert.ok(response.ok, `${route}: HTTP ${response.status} ${result.error?.message ?? ""}`);
    return result.data;
  }
  const json = (body: unknown) => ({ headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  token = (await request("/admin/auth/login", { method: "POST", ...json({ email: settings.adminEmail, password: settings.adminPassword }) })).token;
  const records = await request("/admin/records");
  let existing = records.find((item: { externalKey: string }) => item.externalKey === record.externalKey);
  const unrelatedBefore = records.filter((item: { externalKey: string }) => item.externalKey !== record.externalKey);
  if (!existing) {
    const batch = await request("/admin/ingest/batches", { method: "POST", ...json({
      source: "reviewed-derasat-2026-10-01",
      records: [{ externalKey: record.externalKey, entityType: record.entityType,
        displayNameAr: record.displayNameAr, displayNameEn: record.displayNameEn }]
    }) });
    assert.equal(batch.rows[0].status, "CREATED", JSON.stringify(batch.rows));
    existing = await request(`/admin/records/${batch.rows[0].recordId}`);
  }
  assert.equal(existing.status, "INGESTED", "Refusing to modify a verified or published record.");
  const recordId = existing.id;
  const mapping: Array<{ id: string; kind: string; collection: string; titleAr: string; titleEn: string; sortOrder: number; width: number; height: number }> = [];
  for (const item of prepared) {
    existing = await request(`/admin/records/${recordId}`);
    let uploaded = existing.mediaItems.find((candidate: { checksumSha256: string }) => candidate.checksumSha256 === item.checksum);
    if (!uploaded) {
      const form = new FormData();
      const fileName = `derasat-${path.basename(item.file)}`;
      const isLogo = item.media.collection === "LOGO";
      if (!isLogo) {
        form.append("manifest", JSON.stringify({ source: "reviewed-derasat-2026-10-01", items: [{
          fileName, recordId, kind: "PHOTO", collection: item.media.collection === "BOOK" ? "BOOK" : "PHOTO"
        }] }));
      }
      form.append("files", new Blob([await readFile(item.file)], { type: "image/jpeg" }), fileName);
      const result = await request(isLogo ? `/admin/records/${recordId}/listing-logo/upload` : "/admin/media/bulk-upload", { method: "POST", body: form });
      if (!isLogo) assert.equal(result.totals.uploaded, 1, JSON.stringify(result.rows));
      existing = await request(`/admin/records/${recordId}`);
      uploaded = existing.mediaItems.find((candidate: { checksumSha256: string }) => candidate.checksumSha256 === item.checksum);
      assert.ok(uploaded, "Uploaded file checksum missing from record.");
    }
    mapping.push({ id: uploaded.id, kind: item.media.kind, collection: item.media.collection,
      titleAr: item.media.titleAr, titleEn: item.media.titleEn, sortOrder: item.media.sortOrder,
      width: item.width, height: item.height });
    console.log(`Linked ${item.media.collection}: ${path.basename(item.file)}`);
  }

  // The legacy document upload accepts PDF only. Scan the JPEG through the image
  // upload first, then classify this reviewed board without bypassing the scanner.
  const remoteCode = `
    if (process.env.RAILWAY_PROJECT_ID !== ${JSON.stringify(settings.project)}) throw Error("Wrong project");
    const { PrismaClient } = require("@prisma/client");
    const db = new PrismaClient();
    (async () => {
      await db.$transaction(async (tx) => {
        const record = await tx.record.findUnique({ where: { id: ${JSON.stringify(recordId)} }, include: { mediaItems: true } });
        if (record?.externalKey !== "source-2264" || record.status !== "INGESTED") throw Error("Unexpected record");
        for (const item of ${JSON.stringify(mapping)}) {
          const { id, ...data } = item;
          if (!record.mediaItems.some(media => media.id === id)) throw Error("Media belongs to a different record");
          await tx.mediaItem.update({ where: { id }, data });
        }
        console.log("Reviewed Derasat metadata applied; record remains private.");
      });
    })().finally(() => db.$disconnect());
  `;
  const cli = process.env.RAILWAY_CLI ?? path.join(process.env.LOCALAPPDATA!, "npm-cache/_npx/79fa66f96c8fdacf/node_modules/@railway/cli/bin/railway.exe");
  const encoded = Buffer.from(remoteCode).toString("base64");
  console.log(execFileSync(cli, ["ssh", "--project", settings.project, "--environment", settings.environment,
    "--service", settings.services.api,
    `corepack pnpm --filter @wathiqa/api exec node -e 'eval(Buffer.from("${encoded}","base64").toString())'`
  ], { encoding: "utf8", timeout: 120_000 }).trim());

  const after = await request(`/admin/records/${recordId}`);
  assert.equal(after.mediaItems.length, 9);
  assert.equal(after.mediaItems.filter((item: { collection: string }) => item.collection === "BOOK").length, 7);
  assert.equal(after.mediaItems.filter((item: { collection: string }) => item.collection === "DOCUMENT").length, 1);
  assert.equal(after.status, "INGESTED");
  function fingerprints(items: typeof records) {
    return items.map((item: { id: string; mediaItems: Array<{ id: string }> }) => ({
      id: item.id,
      hash: createHash("sha256").update(JSON.stringify({ ...item,
        mediaItems: [...item.mediaItems].sort((a, b) => a.id.localeCompare(b.id))
      })).digest("hex")
    })).sort((a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id));
  }
  assert.deepEqual(fingerprints((await request("/admin/records")).filter((item: { externalKey: string }) => item.externalKey !== record.externalKey)), fingerprints(unrelatedBefore));
  for (const item of prepared) {
    const media = after.mediaItems.find((candidate: { checksumSha256: string }) => candidate.checksumSha256 === item.checksum);
    const signed = await request(`/admin/media/${media.id}/url`);
    const response = await fetch(signed.url, { signal: AbortSignal.timeout(60_000) });
    assert.ok(response.ok, "Private media download failed.");
    assert.equal(createHash("sha256").update(Buffer.from(await response.arrayBuffer())).digest("hex"), item.checksum);
    assert.equal((await fetch(`${settings.urls.web}/v1/media/${media.id}/url`)).status, 404);
  }
  assert.equal((await fetch(`${settings.urls.web}/v1/records/${recordId}`)).status, 404);
  await mkdir(path.dirname(reportPath), { recursive: true });
  await writeFile(reportPath, JSON.stringify({ recordId, externalKey: record.externalKey, importedAt: new Date().toISOString(),
    status: after.status, privacyReview: "CPR handling requires confirmation before publication",
    media: prepared.map((item, index) => ({ localId: item.media.id, remoteId: mapping[index]!.id,
      collection: item.media.collection, checksum: item.checksum, storageKey: item.media.storageKey })) }, null, 2));
  console.log(`Derasat saved as private admin draft: ${recordId}. Existing records unchanged.`);
}
