import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {
  quarantinedSourceMedia,
  sourceArchiveRecords,
  type SourceArchiveGroup
} from "../apps/api/src/data/resilience-source-catalog";

void main();

async function main() {
  const workspaceRoot = path.resolve(process.cwd(), "..", "..");
  const args = process.argv.slice(2).filter((argument) => argument !== "--");
  const force = args.includes("--force");
  const positionalLegacyRoot = args[0] && !args[0].startsWith("--") ? args[0] : undefined;
  const sourceRoots: Partial<Record<SourceArchiveGroup, string>> = {
    legacy: flagValue(args, "--legacy-root") ?? positionalLegacyRoot ?? process.env.ARCHIVE_SOURCE_ROOT,
    individuals: flagValue(args, "--individuals-root") ?? process.env.ARCHIVE_INDIVIDUALS_ROOT,
    families: flagValue(args, "--families-root") ?? process.env.ARCHIVE_FAMILIES_ROOT,
    organisations: flagValue(args, "--organisations-root") ?? process.env.ARCHIVE_ORGANISATIONS_ROOT,
    logos:
      flagValue(args, "--logos-root") ??
      process.env.ARCHIVE_LOGOS_ROOT ??
      path.join(workspaceRoot, "assets", "organisation-logos")
  };

  if (!Object.values(sourceRoots).some(Boolean)) {
    throw new Error(
      "Pass at least one source root: --legacy-root, --individuals-root, --families-root, --organisations-root, or --logos-root."
    );
  }

  const mediaRoot = path.resolve(process.env.MEDIA_STORAGE_ROOT ?? path.join(workspaceRoot, "var", "media"));
  const reportPath = path.join(workspaceRoot, "artifacts", "source-review", "source-import-report.json");
  const selectedRecords = sourceArchiveRecords.filter((record) =>
    record.mediaItems.some((media) => Boolean(sourceRoots[media.sourceGroup ?? record.sourceGroup]))
  );
  const rows: Array<Record<string, unknown>> = [];
  let imported = 0;
  let skipped = 0;
  let failed = 0;

  for (const record of selectedRecords) {
    for (const media of record.mediaItems) {
      const sourceGroup = media.sourceGroup ?? record.sourceGroup;
      const sourceRoot = sourceRoots[sourceGroup];
      if (!sourceRoot) continue;
      const sourcePath = path.join(sourceRoot, ...media.sourcePath);
      const destinationPath = path.join(mediaRoot, "originals", ...media.storageKey.split("/"));

      try {
        const sourceStats = await stat(sourcePath);
        const destinationExists = await isFile(destinationPath);

        if (!destinationExists || force) {
          await renderDerivative(sourcePath, destinationPath);
          imported += 1;
        } else {
          skipped += 1;
        }

        const destinationStats = await stat(destinationPath);
        rows.push({
          externalKey: record.externalKey,
          mediaId: media.id,
          collection: media.collection,
          sourceGroup,
          sourcePath,
          storageKey: media.storageKey,
          sourceBytes: sourceStats.size,
          derivativeBytes: destinationStats.size,
          checksumSha256: await sha256(destinationPath),
          status: destinationExists && !force ? "SKIPPED" : "IMPORTED"
        });
      } catch (error) {
        failed += 1;
        rows.push({
          externalKey: record.externalKey,
          mediaId: media.id,
          sourceGroup,
          sourcePath,
          storageKey: media.storageKey,
          status: "FAILED",
          error: error instanceof Error ? error.message : "Unknown import failure"
        });
      }
    }
  }

  const quarantineRows: Array<Record<string, unknown>> = [];
  for (const item of quarantinedSourceMedia) {
    const sourceRoot = sourceRoots[item.sourceGroup];
    if (!sourceRoot) continue;

    const sourcePath = path.join(sourceRoot, ...item.sourcePath);
    const destinationPath = path.join(mediaRoot, "quarantine", `${item.externalKey}-board.jpg`);
    try {
      await renderDerivative(sourcePath, destinationPath);
      quarantineRows.push({
        externalKey: item.externalKey,
        sourceGroup: item.sourceGroup,
        sourcePath,
        quarantinePath: destinationPath,
        reason: item.reason,
        checksumSha256: await sha256(destinationPath),
        status: "QUARANTINED"
      });
    } catch (error) {
      failed += 1;
      quarantineRows.push({
        externalKey: item.externalKey,
        sourceGroup: item.sourceGroup,
        sourcePath,
        reason: item.reason,
        status: "FAILED",
        error: error instanceof Error ? error.message : "Unknown quarantine failure"
      });
    }
  }

  const report = {
    sourceRoots: Object.fromEntries(
      Object.entries(sourceRoots)
        .filter((entry): entry is [SourceArchiveGroup, string] => Boolean(entry[1]))
        .map(([group, sourceRoot]) => [group, path.resolve(sourceRoot)])
    ),
    mediaRoot,
    generatedAt: new Date().toISOString(),
    totals: {
      records: selectedRecords.length,
      media: rows.length,
      imported,
      skipped,
      failed,
      quarantined: quarantineRows.filter((row) => row.status === "QUARANTINED").length
    },
    recordWarnings: selectedRecords.flatMap((record) =>
      record.warnings.map((warning) => ({ externalKey: record.externalKey, warning }))
    ),
    rows,
    quarantine: quarantineRows
  };

  await mkdir(path.dirname(reportPath), { recursive: true });
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  process.stdout.write(`${JSON.stringify(report.totals)}\n${reportPath}\n`);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

function flagValue(args: string[], flag: string) {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
}

async function renderDerivative(sourcePath: string, destinationPath: string) {
  await mkdir(path.dirname(destinationPath), { recursive: true });
  const temporaryPath = `${destinationPath}.${process.pid}.tmp`;

  try {
    await sharp(sourcePath)
      .rotate()
      .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 88, mozjpeg: true })
      .toFile(temporaryPath);
    await rm(destinationPath, { force: true });
    await rename(temporaryPath, destinationPath);
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

async function isFile(filePath: string) {
  try {
    return (await stat(filePath)).isFile();
  } catch {
    return false;
  }
}

async function sha256(filePath: string) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) {
    hash.update(chunk as Buffer);
  }
  return hash.digest("hex");
}
