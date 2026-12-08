import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { copyFile, mkdir, rename, rm, stat } from "node:fs/promises";
import { once } from "node:events";
import path from "node:path";
import { Readable } from "node:stream";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type { MultipartFile } from "@fastify/multipart";
import type { MediaKind } from "@wathiqa/shared-types";
import sharp from "sharp";

export interface StoredMediaObject {
  sourceRef: string;
  storageKey: string;
  mimeType: string;
  bytes: number;
  checksumSha256: string;
  posterPath?: string | undefined;
  width?: number | undefined;
  height?: number | undefined;
}

export interface OpenedMediaObject {
  stream: Readable;
  bytes?: number | undefined;
}

export class MediaValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MediaValidationError";
  }
}

const allowedMimeTypes: Record<MediaKind, readonly string[]> = {
  DOCUMENT: ["application/pdf"],
  PHOTO: ["image/jpeg", "image/png", "image/webp"],
  VIDEO: ["video/mp4", "video/webm", "video/quicktime"],
};

const defaultMaxBytes: Record<MediaKind, number> = {
  DOCUMENT: 25 * 1024 * 1024,
  PHOTO: 15 * 1024 * 1024,
  VIDEO: 250 * 1024 * 1024,
};

let s3Client: S3Client | undefined;

export async function storeUploadedMedia({
  recordId,
  kind,
  file,
}: {
  recordId: string;
  kind: MediaKind;
  file: MultipartFile;
}): Promise<StoredMediaObject> {
  validateMimeType(kind, file.mimetype);

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const extension = extensionFor(kind, file.filename, file.mimetype);
  const baseName = `${timestamp}-${safePathSegment(file.filename || kind)}`;
  const storageKey = `records/${safePathSegment(recordId)}/${kind.toLocaleLowerCase("en")}/${baseName}${extension}`;
  const tempPath = path.join(mediaStorageRoot(), "tmp", `${createHash("sha1").update(`${storageKey}:${Math.random()}`).digest("hex")}.upload`);
  const maxBytes = maxBytesForKind(kind);
  const hash = createHash("sha256");
  let bytes = 0;
  let firstBytes = Buffer.alloc(0);

  await mkdir(path.dirname(tempPath), { recursive: true });
  const writer = createWriteStream(tempPath, { flags: "wx" });

  try {
    for await (const chunk of file.file) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += buffer.length;
      if (bytes > maxBytes) {
        throw new MediaValidationError(`File exceeds the ${formatBytes(maxBytes)} limit for ${kind.toLocaleLowerCase("en")} media.`);
      }
      hash.update(buffer);
      if (firstBytes.length < 512) {
        firstBytes = Buffer.concat([firstBytes, buffer]).subarray(0, 512);
      }
      if (!writer.write(buffer)) await once(writer, "drain");
    }

    await endWriter(writer);
    validateMagicBytes(kind, firstBytes);
    await scanMediaFile(tempPath);

    const checksumSha256 = hash.digest("hex");
    const derivative = await createDerivative({ recordId, kind, sourcePath: tempPath, baseName });
    try {
      await persistObject("ORIGINALS", storageKey, tempPath, file.mimetype, checksumSha256, true);
      if (derivative) {
        await persistObject("DERIVATIVES", derivative.storageKey, derivative.path, derivative.mimeType, undefined, true);
      }
    } catch (error) {
      await deleteStoredMedia(storageKey).catch(() => undefined);
      if (derivative) await deleteStoredDerivative(derivative.storageKey).catch(() => undefined);
      throw error;
    }

    return {
      sourceRef: storageKey,
      storageKey,
      mimeType: file.mimetype,
      bytes,
      checksumSha256,
      ...(derivative ? { posterPath: derivative.storageKey } : {}),
      ...(derivative?.width ? { width: derivative.width } : {}),
      ...(derivative?.height ? { height: derivative.height } : {}),
    };
  } catch (error) {
    writer.destroy();
    await rm(tempPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

export async function openStoredMedia(storageKey: string): Promise<OpenedMediaObject> {
  if (usesS3Storage()) {
    const response = await getS3Client().send(new GetObjectCommand({
      Bucket: originalsBucket(),
      Key: normalizeStorageKey(storageKey),
    }));
    const body = response.Body;
    if (!body || !(body instanceof Readable)) {
      throw new MediaValidationError("Stored media object did not return a readable stream.");
    }
    return {
      stream: body,
      ...(response.ContentLength !== undefined ? { bytes: response.ContentLength } : {}),
    };
  }

  const mediaPath = localPathForStorageKey(storageKey, "originals");
  const mediaStat = await stat(mediaPath);
  if (!mediaStat.isFile()) throw new MediaValidationError("Media object is not a file.");
  return { stream: createReadStream(mediaPath), bytes: mediaStat.size };
}

export async function deleteStoredMedia(storageKey: string): Promise<void> {
  if (usesS3Storage()) {
    await getS3Client().send(new DeleteObjectCommand({
      Bucket: originalsBucket(),
      Key: normalizeStorageKey(storageKey),
    }));
    return;
  }
  await rm(localPathForStorageKey(storageKey, "originals"), { force: true });
}

export async function deleteStoredDerivative(storageKey: string): Promise<void> {
  if (usesS3Storage()) {
    await getS3Client().send(new DeleteObjectCommand({
      Bucket: derivativesBucket(),
      Key: normalizeStorageKey(storageKey),
    }));
    return;
  }
  await rm(localPathForStorageKey(storageKey, "derivatives"), { force: true });
}

export function localPathForStorageKey(storageKey: string, area: "originals" | "derivatives" = "originals"): string {
  const root = path.resolve(mediaStorageRoot(), area);
  const candidate = path.resolve(root, normalizeStorageKey(storageKey));
  const rootWithSeparator = `${root}${path.sep}`;
  if (candidate !== root && !candidate.startsWith(rootWithSeparator)) {
    throw new MediaValidationError("Invalid storage key.");
  }
  return candidate;
}

export function usesS3Storage(): boolean {
  return Boolean(process.env.S3_BUCKET_ORIGINALS);
}

async function persistObject(
  area: "ORIGINALS" | "DERIVATIVES",
  storageKey: string,
  sourcePath: string,
  mimeType: string,
  checksumSha256?: string,
  removeSource = false,
) {
  if (usesS3Storage()) {
    await getS3Client().send(new PutObjectCommand({
      Bucket: area === "ORIGINALS" ? originalsBucket() : derivativesBucket(),
      Key: normalizeStorageKey(storageKey),
      Body: createReadStream(sourcePath),
      ContentType: mimeType,
      ...(checksumSha256 ? { Metadata: { "checksum-sha256": checksumSha256 } } : {}),
    }));
    if (removeSource) await rm(sourcePath, { force: true });
    return;
  }

  const destination = localPathForStorageKey(storageKey, area === "ORIGINALS" ? "originals" : "derivatives");
  await mkdir(path.dirname(destination), { recursive: true });
  if (removeSource) await rename(sourcePath, destination);
  else await copyFile(sourcePath, destination);
}

async function createDerivative(input: {
  recordId: string;
  kind: MediaKind;
  sourcePath: string;
  baseName: string;
}): Promise<{ storageKey: string; path: string; mimeType: string; width?: number; height?: number } | undefined> {
  if (process.env.MEDIA_DERIVATIVES_ENABLED === "false") return undefined;

  if (input.kind === "PHOTO") {
    const storageKey = `records/${safePathSegment(input.recordId)}/photo/${input.baseName}-preview.webp`;
    const outputPath = path.join(mediaStorageRoot(), "tmp", `${createHash("sha1").update(storageKey).digest("hex")}.webp`);
    const info = await sharp(input.sourcePath)
      .rotate()
      .resize({ width: 960, height: 960, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 84 })
      .toFile(outputPath);
    return { storageKey, path: outputPath, mimeType: "image/webp", width: info.width, height: info.height };
  }

  if (input.kind === "VIDEO" && process.env.MEDIA_VIDEO_POSTERS_ENABLED === "true") {
    const storageKey = `records/${safePathSegment(input.recordId)}/video/${input.baseName}-poster.jpg`;
    const outputPath = path.join(mediaStorageRoot(), "tmp", `${createHash("sha1").update(storageKey).digest("hex")}.jpg`);
    try {
      await runCommand(process.env.FFMPEG_PATH ?? "ffmpeg", [
        "-hide_banner", "-loglevel", "error", "-ss", "1", "-i", input.sourcePath,
        "-frames:v", "1", "-vf", "scale='min(1280,iw)':-2", "-q:v", "3", "-y", outputPath,
      ], derivativeTimeoutMs());
      return { storageKey, path: outputPath, mimeType: "image/jpeg" };
    } catch (error) {
      await rm(outputPath, { force: true }).catch(() => undefined);
      if (process.env.MEDIA_DERIVATIVES_REQUIRED === "true") {
        throw new MediaValidationError(`Video poster generation failed: ${error instanceof Error ? error.message : "unknown error"}`);
      }
    }
  }
  return undefined;
}

async function scanMediaFile(filePath: string) {
  const mode = process.env.MEDIA_MALWARE_SCAN_MODE ?? (process.env.NODE_ENV === "production" ? "required" : "disabled");
  if (mode === "disabled" || mode === "external") return;
  const command = process.env.CLAMAV_COMMAND ?? "clamscan";
  try {
    await runCommand(command, ["--no-summary", filePath], malwareScanTimeoutMs());
  } catch (error) {
    if (mode === "optional" && isMissingCommand(error)) return;
    throw new MediaValidationError(`Upload security scan failed: ${error instanceof Error ? error.message : "unknown error"}`);
  }
}

async function runCommand(command: string, args: string[], timeoutMs: number): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    let stderr = "";
    let stdout = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`${command} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    child.stdout.on("data", (chunk) => { stdout += String(chunk); });
    child.stderr.on("data", (chunk) => { stderr += String(chunk); });
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error((stderr || stdout || `${command} exited with code ${code}`).trim()));
    });
  });
}

function getS3Client(): S3Client {
  s3Client ??= new S3Client({
    region: process.env.S3_REGION ?? "me-south-1",
    ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT } : {}),
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true" || Boolean(process.env.S3_ENDPOINT),
  });
  return s3Client;
}

function originalsBucket(): string {
  const bucket = process.env.S3_BUCKET_ORIGINALS;
  if (!bucket) throw new MediaValidationError("S3_BUCKET_ORIGINALS is not configured.");
  return bucket;
}

function derivativesBucket(): string {
  return process.env.S3_BUCKET_DERIVATIVES ?? originalsBucket();
}

function normalizeStorageKey(storageKey: string): string {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized || normalized.split("/").some((part) => part === "..")) {
    throw new MediaValidationError("Invalid storage key.");
  }
  return normalized;
}

function mediaStorageRoot(): string {
  const configured = process.env.MEDIA_STORAGE_ROOT;
  if (configured && configured !== "var/media") return path.resolve(configured);
  const cwd = process.cwd();
  const workspaceRoot = path.basename(cwd).toLocaleLowerCase("en") === "api"
    && path.basename(path.dirname(cwd)).toLocaleLowerCase("en") === "apps"
    ? path.resolve(cwd, "..", "..")
    : cwd;
  return path.join(workspaceRoot, "var", "media");
}

function maxBytesForKind(kind: MediaKind): number {
  const override = process.env[`MEDIA_MAX_${kind}_BYTES`];
  const parsed = override ? Number(override) : undefined;
  return Number.isFinite(parsed) && parsed && parsed > 0 ? parsed : defaultMaxBytes[kind];
}

function malwareScanTimeoutMs(): number {
  const parsed = Number(process.env.MEDIA_MALWARE_SCAN_TIMEOUT_MS ?? 120_000);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 120_000;
}

function derivativeTimeoutMs(): number {
  const parsed = Number(process.env.MEDIA_DERIVATIVE_TIMEOUT_MS ?? 120_000);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 120_000;
}

function validateMimeType(kind: MediaKind, mimeType: string) {
  if (!allowedMimeTypes[kind].includes(mimeType)) {
    throw new MediaValidationError(`Unsupported ${kind.toLocaleLowerCase("en")} media type: ${mimeType || "unknown"}.`);
  }
}

function validateMagicBytes(kind: MediaKind, bytes: Buffer) {
  if (kind === "DOCUMENT" && bytes.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw new MediaValidationError("Document uploads must be valid PDF files.");
  }
  if (kind === "PHOTO" && !isJpeg(bytes) && !isPng(bytes) && !isWebp(bytes)) {
    throw new MediaValidationError("Photo uploads must be JPEG, PNG, or WebP files.");
  }
  if (kind === "VIDEO" && !isMp4Like(bytes) && !isWebm(bytes)) {
    throw new MediaValidationError("Video uploads must be MP4, MOV, or WebM files.");
  }
}

function isJpeg(bytes: Buffer): boolean {
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function isPng(bytes: Buffer): boolean {
  return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
}

function isWebp(bytes: Buffer): boolean {
  return bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP";
}

function isMp4Like(bytes: Buffer): boolean {
  return bytes.subarray(4, 8).toString("ascii") === "ftyp";
}

function isWebm(bytes: Buffer): boolean {
  return bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
}

function extensionFor(kind: MediaKind, filename: string | undefined, mimeType: string): string {
  const ext = filename ? path.extname(filename).toLocaleLowerCase("en") : "";
  if (isAllowedExtension(kind, ext)) return ext;
  if (mimeType === "application/pdf") return ".pdf";
  if (mimeType === "image/png") return ".png";
  if (mimeType === "image/webp") return ".webp";
  if (mimeType === "video/webm") return ".webm";
  if (mimeType === "video/quicktime") return ".mov";
  return kind === "VIDEO" ? ".mp4" : ".jpg";
}

function isAllowedExtension(kind: MediaKind, extension: string): boolean {
  if (kind === "DOCUMENT") return extension === ".pdf";
  if (kind === "PHOTO") return [".jpg", ".jpeg", ".png", ".webp"].includes(extension);
  return [".mp4", ".mov", ".webm"].includes(extension);
}

function safePathSegment(input: string): string {
  return input.trim().replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "media";
}

function formatBytes(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${Math.round(bytes / 1024 / 1024)}MB` : `${Math.round(bytes / 1024)}KB`;
}

function isMissingCommand(error: unknown): boolean {
  return error instanceof Error && "code" in error && (error as NodeJS.ErrnoException).code === "ENOENT";
}

async function endWriter(writer: ReturnType<typeof createWriteStream>) {
  await new Promise<void>((resolve, reject) => {
    writer.once("error", reject);
    writer.end(resolve);
  });
}
