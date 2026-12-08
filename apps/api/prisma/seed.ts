import { createHash } from "node:crypto";
import { PrismaClient, type EntityType, type MediaKind, type RecordStatus } from "@prisma/client";
import { normalizeArabicName } from "@wathiqa/search";
import { sourceArchiveRecords } from "../src/data/resilience-source-catalog";

const prisma = new PrismaClient();

const timestamp = new Date("2026-07-07T00:00:00.000Z");

const records: Array<{
  id: string;
  externalKey: string;
  entityType: EntityType;
  displayNameAr: string;
  displayNameEn?: string;
  regionAr?: string;
  regionEn?: string;
  year?: number;
  status: RecordStatus;
  mediaRefs: Partial<Record<"document" | "photo" | "video", string>>;
}> = [
  {
    id: "rec_mohamed_hawaj_001",
    externalKey: "seed-mohamed-hawaj-001",
    entityType: "INDIVIDUAL",
    displayNameAr: "محمد الحواج",
    displayNameEn: "Mohamed Al Hawaj",
    regionAr: "المنامة",
    regionEn: "Manama",
    year: 2026,
    status: "PUBLISHED",
    mediaRefs: {
      document: "seed/mohamed-hawaj/document.pdf",
      photo: "seed/mohamed-hawaj/photo.jpg",
      video: "seed/mohamed-hawaj/video.mp4"
    }
  },
  {
    id: "rec_al_hawaj_family",
    externalKey: "seed-al-hawaj-family",
    entityType: "FAMILY",
    displayNameAr: "عائلة الحواج",
    displayNameEn: "Al Hawaj Family",
    regionAr: "المحرق",
    regionEn: "Muharraq",
    year: 2026,
    status: "PUBLISHED",
    mediaRefs: {
      document: "seed/al-hawaj-family/document.pdf",
      photo: "seed/al-hawaj-family/photo.jpg"
    }
  },
  {
    id: "rec_unpublished_guard",
    externalKey: "seed-unpublished-guard",
    entityType: "ORGANISATION",
    displayNameAr: "سجل غير منشور",
    displayNameEn: "Unpublished Guard Record",
    regionAr: "المنامة",
    regionEn: "Manama",
    year: 2026,
    status: "VERIFIED",
    mediaRefs: {
      document: "seed/private/document.pdf",
      photo: "seed/private/photo.jpg",
      video: "seed/private/video.mp4"
    }
  }
];

async function main() {
  const includeDemoRecords = process.env.WATHIQA_INCLUDE_DEMO_DATA === "1";

  if (!includeDemoRecords) {
    const legacyRecordIds = [...records.map((record) => record.id), "rec_moi_001"];
    await prisma.mediaItem.deleteMany({ where: { recordId: { in: legacyRecordIds } } });
    await prisma.record.deleteMany({ where: { id: { in: legacyRecordIds } } });
  }

  for (const record of includeDemoRecords ? records : []) {
    await prisma.record.upsert({
      where: { id: record.id },
      create: {
        id: record.id,
        externalKey: record.externalKey,
        entityType: record.entityType,
        displayNameAr: record.displayNameAr,
        displayNameEn: record.displayNameEn,
        nameNormalized: normalizeArabicName(record.displayNameAr),
        regionAr: record.regionAr,
        regionEn: record.regionEn,
        year: record.year,
        status: record.status,
        coverMediaId: null,
        verifiedAt: record.status === "VERIFIED" || record.status === "PUBLISHED" ? timestamp : undefined,
        publishedAt: record.status === "PUBLISHED" ? timestamp : undefined,
        createdAt: timestamp,
        updatedAt: timestamp
      },
      update: {
        externalKey: record.externalKey,
        entityType: record.entityType,
        displayNameAr: record.displayNameAr,
        displayNameEn: record.displayNameEn,
        nameNormalized: normalizeArabicName(record.displayNameAr),
        regionAr: record.regionAr,
        regionEn: record.regionEn,
        year: record.year,
        status: record.status,
        coverMediaId: null,
        verifiedAt: record.status === "VERIFIED" || record.status === "PUBLISHED" ? timestamp : undefined,
        publishedAt: record.status === "PUBLISHED" ? timestamp : undefined,
        updatedAt: timestamp
      }
    });

    for (const [suffix, sourceRef] of Object.entries(record.mediaRefs)) {
      const kind = mediaKindForSuffix(suffix);
      const mediaId = `${record.id}_${suffix}`;
      await prisma.mediaItem.upsert({
        where: {
          id: mediaId
        },
        create: {
          id: mediaId,
          recordId: record.id,
          kind,
          collection: kind,
          status: "READY",
          sourceRef,
          storageKey: sourceRef,
          createdAt: timestamp,
          updatedAt: timestamp
        },
        update: {
          collection: kind,
          status: "READY",
          sourceRef,
          storageKey: sourceRef,
          updatedAt: timestamp
        }
      });
    }
  }

  for (const record of sourceArchiveRecords) {
    await prisma.record.upsert({
      where: { id: record.id },
      create: {
        id: record.id,
        externalKey: record.externalKey,
        entityType: record.entityType,
        displayNameAr: record.displayNameAr,
        displayNameEn: record.displayNameEn,
        nameNormalized: normalizeArabicName(record.displayNameAr),
        status: "PUBLISHED",
        coverMediaId: record.coverMediaId,
        verifiedAt: timestamp,
        publishedAt: timestamp,
        createdAt: timestamp,
        updatedAt: timestamp
      },
      update: {
        externalKey: record.externalKey,
        entityType: record.entityType,
        displayNameAr: record.displayNameAr,
        displayNameEn: record.displayNameEn,
        nameNormalized: normalizeArabicName(record.displayNameAr),
        status: "PUBLISHED",
        coverMediaId: record.coverMediaId,
        verifiedAt: timestamp,
        publishedAt: timestamp,
        updatedAt: timestamp
      }
    });

    await prisma.mediaItem.deleteMany({ where: { recordId: record.id } });
    await prisma.mediaItem.createMany({
      data: record.mediaItems.map((media) => ({
        id: media.id,
        recordId: record.id,
        kind: media.kind,
        collection: media.collection,
        status: "READY" as const,
        sortOrder: media.sortOrder,
        titleAr: media.titleAr,
        titleEn: media.titleEn,
        sourceRef: media.sourceRef,
        storageKey: media.storageKey,
        mimeType: media.mimeType,
        createdAt: timestamp,
        updatedAt: timestamp
      }))
    });
  }

  const adminEmail = (process.env.ADMIN_BOOTSTRAP_EMAIL ?? "admin@archive.local").trim().toLocaleLowerCase("en");
  await prisma.adminUser.upsert({
    where: { email: adminEmail },
    create: {
      id: `admin_${createHash("sha256").update(adminEmail).digest("hex").slice(0, 16)}`,
      email: adminEmail,
      passwordHash: "managed-by-admin-auth-environment",
      fullName: process.env.ADMIN_BOOTSTRAP_NAME ?? "Archive Admin",
      role: "SUPER_ADMIN",
      createdAt: timestamp,
      updatedAt: timestamp
    },
    update: {
      fullName: process.env.ADMIN_BOOTSTRAP_NAME ?? "Archive Admin",
      role: "SUPER_ADMIN",
      updatedAt: timestamp
    }
  });
}

function mediaKindForSuffix(suffix: string): MediaKind {
  if (suffix === "document") {
    return "DOCUMENT";
  }

  if (suffix === "photo") {
    return "PHOTO";
  }

  return "VIDEO";
}

await main();
await prisma.$disconnect();
