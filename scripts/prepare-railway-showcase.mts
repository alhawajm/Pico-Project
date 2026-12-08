import { cp, mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sourceArchiveRecords } from "../apps/api/src/data/resilience-source-catalog";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stage = path.join(root, "var/railway-showcase/bundle");
await mkdir(stage, { recursive: true });
const excluded = new Set(["node_modules", ".next", ".git", "var", "logs", "artifacts", "test-results", "playwright-report"]);
for (const entry of ["apps", "packages", "patches", "infra", "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "tsconfig.base.json"]) {
  await cp(path.join(root, entry), path.join(stage, entry), {
    recursive: true,
    filter: (source) => !excluded.has(path.basename(source)) && !path.basename(source).startsWith(".env")
      && !/\.(log|tsbuildinfo)$/.test(source)
  });
}
let bytes = 0;
const manifest: Array<{ key: string; bytes: number }> = [];
for (const record of sourceArchiveRecords) {
  for (const item of record.mediaItems) {
    const key = item.storageKey;
    if (key.includes("..") || path.isAbsolute(key)) throw new Error("Invalid reviewed media path.");
    const source = path.join(root, "var/media/originals", key);
    const size = (await stat(source)).size;
    const destination = path.join(stage, "showcase-media/originals", key);
    await mkdir(path.dirname(destination), { recursive: true });
    await cp(source, destination);
    bytes += size;
    manifest.push({ key, bytes: size });
  }
}
await writeFile(path.join(stage, "showcase-media/manifest.json"), JSON.stringify(manifest, null, 2));
const app = process.argv[2] ?? "api";
if (!["api", "web", "museum", "admin"].includes(app)) throw new Error("Unknown showcase app.");
await writeFile(path.join(stage, ".railwayignore"), [
  "node_modules", "**/node_modules", "**/.next", "**/.env*", ".git", "showcase-media/originals/**",
  ...["web", "museum", "admin"].filter((name) => name !== app).map((name) => `apps/${name}/public/**`)
].join("\n") + "\n");
for (const legacyConfig of ["railway.json", "infra/railway/railway.json", "infra/railway/railway.postgres.json"]) {
  await rm(path.join(stage, legacyConfig), { force: true });
}
const databaseStage = path.join(root, "var/railway-showcase/postgres/infra/railway");
await mkdir(databaseStage, { recursive: true });
for (const entry of ["Dockerfile.postgres", "until-sunday.sh"]) {
  await cp(path.join(root, "infra/railway", entry), path.join(databaseStage, entry));
}
await cp(path.join(root, "infra/railway/Dockerfile.postgres"), path.join(root, "var/railway-showcase/postgres/Dockerfile"));
console.log(JSON.stringify({ stage, records: sourceArchiveRecords.length, files: manifest.length, megabytes: Math.round(bytes / 1024 / 1024) }));
