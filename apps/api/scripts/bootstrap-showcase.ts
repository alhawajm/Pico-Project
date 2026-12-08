import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const projectId = "9444e790-e4d0-4bb8-be4b-cea3536159d3";
if (process.env.SHOWCASE_ENABLED !== "1" || process.env.RAILWAY_PROJECT_ID !== projectId) {
  throw new Error("The showcase bootstrap is restricted to the dedicated showcase project.");
}
if (!process.env.MEDIA_STORAGE_ROOT || !process.env.DATABASE_URL) throw new Error("Showcase storage is not configured.");
const prisma = new PrismaClient();
try {
  if (await prisma.record.count() === 0) {
    const manifest = JSON.parse(await readFile(path.resolve("../../showcase-media/manifest.json"), "utf8")) as Array<{ key: string; bytes: number }>;
    for (const item of manifest) {
      if (item.key.includes("..") || path.isAbsolute(item.key)) throw new Error("Invalid showcase media path.");
      const file = await stat(path.join(process.env.MEDIA_STORAGE_ROOT, "originals", item.key));
      if (!file.isFile() || file.size !== item.bytes) throw new Error(`Showcase media is incomplete: ${item.key}`);
    }
    execFileSync("corepack", ["pnpm", "db:seed"], { stdio: "inherit" });
    console.log("Initialised the isolated showcase archive.");
  } else {
    console.log("Existing showcase data retained; bootstrap skipped.");
  }
} finally {
  await prisma.$disconnect();
}
