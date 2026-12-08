import type { MediaKind } from "@wathiqa/shared-types";
import { latinDigits, uploadNumberKey } from "./intake-numbers";

export const INTAKE_COLLECTIONS = ["DOCUMENT", "BOOK", "PHOTO", "VIDEO"] as const;
export type IntakeCollection = typeof INTAKE_COLLECTIONS[number];
export type IntakeMedia = Record<IntakeCollection, File[]>;
export type MatchableArchive = { clientId: string; externalKey: string; serialNumber?: string; displayNameAr: string; displayNameEn: string };
export type MatchReason = "NAME" | "NUMBER" | "REFERENCE" | "AMBIGUOUS" | "NONE" | "MANUAL";
export type MediaGroup = {
  id: string;
  folder: string;
  files: File[];
  archiveId: string;
  collection: IntakeCollection | "";
  excluded: boolean;
  matchReason: MatchReason;
  candidateIds: string[];
  collectionChosen?: boolean;
};
export type SkippedFile = { name: string; reason: "RAW" | "UNSUPPORTED" | "TOO_LARGE" | "EMPTY" | "DUPLICATE" };
export const MAX_FILE_BYTES = 250 * 1024 * 1024;

export function emptyIntakeMedia(): IntakeMedia { return { DOCUMENT: [], BOOK: [], PHOTO: [], VIDEO: [] }; }
export function mediaKind(collection: IntakeCollection): MediaKind { return collection === "BOOK" ? "PHOTO" : collection; }

// Keep word boundaries: partial names are not evidence of ownership.
export function matchKey(value: string): string {
  return latinDigits(value.normalize("NFKC")).toLowerCase().replace(/[\u0640\u064b-\u065f\u0670\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/[ىی]/g, "ي").replace(/ک/g, "ك")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

const collectionFolders: Record<string, IntakeCollection> = {
  document: "DOCUMENT", documents: "DOCUMENT", board: "DOCUMENT", boards: "DOCUMENT",
  "وثيقة": "DOCUMENT", "وثائق": "DOCUMENT", "الوثائق": "DOCUMENT",
  book: "BOOK", books: "BOOK", "كتاب": "BOOK", "كتب": "BOOK", "الكتب": "BOOK",
  photo: "PHOTO", photos: "PHOTO", picture: "PHOTO", pictures: "PHOTO",
  "صور": "PHOTO", "الصور": "PHOTO", video: "VIDEO", videos: "VIDEO", "فيديو": "VIDEO", "الفيديو": "VIDEO"
};
const collectionKeys = Object.fromEntries(Object.entries(collectionFolders).map(([key, value]) => [matchKey(key), value]));
const fileCollectionKeys: Record<string, IntakeCollection> = {
  ...collectionKeys, pledge: "DOCUMENT", decree: "DOCUMENT", "وثيقة ولاء": "DOCUMENT",
  "front cover": "BOOK", "back cover": "BOOK", "rear cover": "BOOK",
  "الغلاف الامامي": "BOOK", "الغلاف الخلفي": "BOOK", page: "BOOK", pages: "BOOK", صفحة: "BOOK", صفحات: "BOOK"
};
const imageExtensions = new Set(["jpg", "jpeg", "png", "webp"]);
const videoExtensions = new Set(["mp4", "mov", "webm"]);
const rawExtensions = new Set(["raw", "nef", "cr2", "cr3", "arw", "dng", "raf", "orf", "rw2", "psd", "tif", "tiff"]);

export function fileExtension(name: string): string { return name.split(".").pop()?.toLowerCase() ?? ""; }
export function isRawPath(path: string): boolean {
  return rawExtensions.has(fileExtension(path)) || path.split(/[\\/]/).some((part) =>
    /(^|[\s_.-])(raw|originals?|unedited)([\s_.-]|$)/i.test(part)
    || ["خام", "الخام", "الأصلية", "الاصلية", "غير معدلة"].includes(matchKey(part)));
}

export function fileProblem(file: File): SkippedFile["reason"] | undefined {
  const path = file.webkitRelativePath || file.name;
  if (isRawPath(path)) return "RAW";
  if (path.split(/[\\/]/).some((part) => part.startsWith(".") || part === "__MACOSX")
    || ![...imageExtensions, ...videoExtensions, "pdf"].includes(fileExtension(file.name))) return "UNSUPPORTED";
  if (file.size > MAX_FILE_BYTES) return "TOO_LARGE";
  if (file.size === 0) return "EMPTY";
  return undefined;
}

export function canUseCollection(file: File, collection: IntakeCollection): boolean {
  const extension = fileExtension(file.name);
  if (collection === "VIDEO") return videoExtensions.has(extension);
  if (collection === "DOCUMENT") return extension === "pdf" || imageExtensions.has(extension);
  return imageExtensions.has(extension);
}

export function fileIdentity(file: File): string { return `${file.webkitRelativePath || file.name}\u0000${file.size}\u0000${file.lastModified}`; }

function containsWords(value: string, words: string): boolean { return Boolean(words && ` ${value} `.includes(` ${words} `)); }

export function matchArchive(file: File, archives: MatchableArchive[]) {
  const folders = (file.webkitRelativePath || file.name).split(/[\\/]/).slice(0, -1).map(matchKey);
  const stem = matchKey(file.name.replace(/\.[^.]+$/, ""));
  const segments = [...folders, stem];
  const references = segments.map((part) => archives.filter((archive) => containsWords(part, matchKey(archive.externalKey))));
  const names = segments.map((part) => {
    const found = archives.flatMap((archive) => [archive.displayNameAr, archive.displayNameEn]
      .map(matchKey).filter((name) => containsWords(part, name)).map((name) => ({ archive, name })));
    return found.filter(({ name }) => !found.some((other) => other.name !== name && containsWords(other.name, name)))
      .map(({ archive }) => archive);
  });
  // A file's bare page number is not an upload number. Numbers in media folders are page numbers too.
  const ownerFolders = folders.filter((_, index) => !folders.slice(0, index).some((part) => collectionKeys[part]));
  const folderHasIdentity = [...references.slice(0, folders.length), ...names.slice(0, folders.length)].some((matches) => matches.length);
  const numberSegments = [...ownerFolders, ...(!folderHasIdentity && !folders.some((part) => collectionKeys[part]) ? [stem] : [])];
  const numbers = numberSegments.map((part) => archives.filter((archive) => {
    const serial = uploadNumberKey(archive.serialNumber ?? "");
    if (!serial) return false;
    if (ownerFolders.includes(part) && uploadNumberKey(part) === serial) return true;
    const explicit = part.match(/^(?:no|number|serial|رقم)\s+([\p{L}\p{N}]+)(?:\s|$)/u);
    if (explicit && uploadNumberKey(explicit[1]!) === serial) return true;
    const leading = part.match(/^(\d+)\s+(.+)$/u);
    if (part === stem && leading && /^(?:(?:front|back|rear) cover|pages?|صفحة|صفحات|الغلاف)(?:\s|$)/u.test(leading[2]!)) return false;
    return Boolean(leading && uploadNumberKey(leading[1]!) === serial);
  }));
  const evidence = [...references, ...numbers, ...names].filter((matches) => matches.length);
  const candidates = new Set(evidence.flatMap((matches) => matches.map((archive) => archive.clientId)));
  const intersection = evidence.length ? archives.filter((archive) =>
    evidence.every((matches) => matches.some((candidate) => candidate.clientId === archive.clientId))) : [];
  // A number may disambiguate identical names, but must not override a different owner's name.
  const archiveId = intersection.length === 1 ? intersection[0]!.clientId : "";
  const matchReason: MatchReason = archiveId ? references.some((matches) => matches.length) ? "REFERENCE" : numbers.some((matches) => matches.length) ? "NUMBER" : "NAME"
    : candidates.size ? "AMBIGUOUS" : "NONE";
  return { archiveId, matchReason, candidateIds: [...candidates] };
}

function inferCollection(file: File, archives: MatchableArchive[]): IntakeCollection | "" {
  const extension = fileExtension(file.name);
  const folders = (file.webkitRelativePath || file.name).split(/[\\/]/).slice(0, -1).map(matchKey);
  const declared = [...folders].reverse().map((key) => collectionKeys[key]).find(Boolean);
  if (declared) return canUseCollection(file, declared) ? declared : "";
  if (extension === "pdf") return "DOCUMENT";
  if (videoExtensions.has(extension)) return "VIDEO";
  let stem = ` ${matchKey(file.name.replace(/\.[^.]+$/, ""))} `;
  // Ignore collection words inside people's or organisations' names.
  const identities = archives.flatMap((archive) => [archive.displayNameAr, archive.displayNameEn, archive.externalKey])
    .map(matchKey).filter(Boolean).sort((a, b) => b.length - a.length);
  for (const identity of identities) stem = stem.replaceAll(` ${identity} `, " ");
  const types = new Set(Object.entries(fileCollectionKeys).filter(([key]) => containsWords(stem.trim(), key)).map(([, value]) => value));
  return types.size === 1 ? [...types][0]! : "";
}

export function collectMediaGroups(files: File[], archives: MatchableArchive[], previous: MediaGroup[] = []) {
  const groups = previous.map((group) => ({ ...group, files: [...group.files] }));
  const skipped: SkippedFile[] = [];
  const seen = new Set(previous.flatMap((group) => group.files.map((file) => `${file.webkitRelativePath || file.name}\u0000${fileIdentity(file)}`)));
  for (const file of files) {
    const path = file.webkitRelativePath || file.name;
    const identity = `${path}\u0000${fileIdentity(file)}`;
    const problem = fileProblem(file) ?? (seen.has(identity) ? "DUPLICATE" : undefined);
    if (problem) { skipped.push({ name: path, reason: problem }); continue; }
    seen.add(identity);
    const folders = path.split(/[\\/]/).slice(0, -1);
    const match = matchArchive(file, archives);
    const extension = fileExtension(file.name);
    const inferred = extension === "pdf" ? "DOCUMENT" : videoExtensions.has(extension) ? "VIDEO" : "";
    const collection = inferCollection(file, archives);
    const folder = folders.join("/");
    const format = imageExtensions.has(extension) ? "image" : inferred;
    const owner = match.archiveId || path;
    const id = `${folder}\u0000${owner}\u0000${collection}\u0000${format}`;
    const existing = groups.find((group) => group.id === id);
    if (existing) existing.files.push(file);
    else groups.push({ id, folder, files: [file], ...match, collection, excluded: false });
  }
  return { groups, skipped };
}

export function rematchMediaGroups(groups: MediaGroup[], archives: MatchableArchive[]): MediaGroup[] {
  return groups.flatMap((group) => group.matchReason === "MANUAL" || group.excluded ? [group]
    : collectMediaGroups(group.files, archives).groups.map((matched, index, matches) => ({
      ...matched, id: matches.length === 1 ? group.id : `${group.id}\u0000${index}`,
      ...(group.collectionChosen ? { collection: group.collection, collectionChosen: true } : {})
    })));
}

export function groupIsReady(group: MediaGroup, archives: MatchableArchive[]): boolean {
  return group.excluded || Boolean(group.collection && archives.some((archive) => archive.clientId === group.archiveId)
    && group.files.every((file) => canUseCollection(file, group.collection as IntakeCollection)));
}

const pageCollator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
export function compareBookFiles(left: File, right: File): number {
  function rank(file: File) {
    const name = matchKey(file.name);
    if (/back[ -]?cover|rear[ -]?cover|الغلاف الخلفي/.test(name)) return 2;
    if (/front[ -]?cover|الغلاف الأمامي|الغلاف الامامي/.test(name)) return 0;
    return 1;
  }
  return rank(left) - rank(right) || pageCollator.compare(left.name, right.name);
}

export function attachMediaGroups<T extends MatchableArchive & { media: IntakeMedia }>(archives: T[], groups: MediaGroup[]): T[] {
  if (groups.some((group) => !groupIsReady(group, archives))) throw new Error("Unassigned media");
  return archives.map((archive) => {
    const media = { ...archive.media };
    for (const collection of INTAKE_COLLECTIONS) {
      const added = groups.filter((group) => !group.excluded && group.archiveId === archive.clientId && group.collection === collection)
        .flatMap((group) => group.files);
      if (!added.length) continue;
      const seen = new Set(media[collection].map(fileIdentity));
      const unique = added.filter((file) => { const id = fileIdentity(file); if (seen.has(id)) return false; seen.add(id); return true; });
      if (collection === "BOOK") unique.sort(compareBookFiles);
      media[collection] = [...media[collection], ...unique];
    }
    return { ...archive, media };
  });
}

// Small sequential requests stay below the API's multipart limit, even for large archive batches.
export function uploadChunks<T extends { file: File }>(entries: T[]): T[][] {
  const chunks: T[][] = [];
  let current: T[] = [];
  let bytes = 0;
  for (const entry of entries) {
    if (current.length && (current.length >= 25 || bytes + entry.file.size > 100 * 1024 * 1024)) {
      chunks.push(current); current = []; bytes = 0;
    }
    current.push(entry); bytes += entry.file.size;
  }
  if (current.length) chunks.push(current);
  return chunks;
}
