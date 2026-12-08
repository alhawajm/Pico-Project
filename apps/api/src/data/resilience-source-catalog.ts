import type { EntityType, MediaCollection, MediaKind } from "@wathiqa/shared-types";

export type SourceArchiveGroup = "legacy" | "individuals" | "families" | "organisations" | "logos";

export interface SourceArchiveMediaItem {
  id: string;
  kind: MediaKind;
  collection: MediaCollection;
  titleAr: string;
  titleEn: string;
  sortOrder: number;
  sourceRef: string;
  storageKey: string;
  mimeType: "image/jpeg";
  sourcePath: readonly string[];
  sourceGroup?: SourceArchiveGroup;
}

export interface SourceArchiveRecord {
  id: string;
  externalKey: string;
  entityType: EntityType;
  displayNameAr: string;
  displayNameEn: string;
  status: "PUBLISHED";
  coverMediaId: string;
  mediaItems: SourceArchiveMediaItem[];
  sourceGroup: SourceArchiveGroup;
  sourceFolder: string;
  warnings: string[];
}

interface ReviewedMediaDefinition {
  kind: MediaKind;
  collection: MediaCollection;
  sourcePath: readonly string[];
  assetSequence?: number;
}

interface ReviewedSourceRecordDefinition {
  key: string;
  sourceGroup: Exclude<SourceArchiveGroup, "legacy">;
  entityType: EntityType;
  displayNameAr: string;
  displayNameEn: string;
  media: ReviewedMediaDefinition[];
  warnings?: string[];
}

interface SourceRecordDefinition {
  key: string;
  folder: string;
  entityType: EntityType;
  displayNameAr: string;
  displayNameEn: string;
  boardFile: string;
  bookPrefix: string;
  bookPages: number;
  publishBoard?: boolean;
  warnings?: string[];
}

const definitions: SourceRecordDefinition[] = [
  {
    key: "1669",
    folder: "1669 - Yousef Ahmed Bashir - Individual Family",
    entityType: "FAMILY",
    displayNameAr: "عائلة يوسف أحمد بشير",
    displayNameEn: "Yousef Ahmed Bashir Family",
    boardFile: "MRC02558-2.jpg",
    bookPrefix: "1669",
    bookPages: 8
  },
  {
    key: "1897",
    folder: "1897 -The Discovery Real Estate Development Company - Individual Family",
    entityType: "ORGANISATION",
    displayNameAr: "شركة ديسكفري للتطوير العقاري",
    displayNameEn: "The Discovery Real Estate Development Company",
    boardFile: "MRC02045.jpg",
    bookPrefix: "1987",
    bookPages: 7,
    warnings: ["Book filenames use 1987 while the source folder and archive key use 1897."]
  },
  {
    key: "1961",
    folder: "1961 - The Al-Ahmad - Individual Family",
    entityType: "FAMILY",
    displayNameAr: "عائلة الأحمد",
    displayNameEn: "Al-Ahmad Family",
    boardFile: "MRC03091.jpg",
    bookPrefix: "1961",
    bookPages: 6
  },
  {
    key: "1962",
    folder: "1962 - The Abdo Nasser Hamran - Individual Family",
    entityType: "FAMILY",
    displayNameAr: "عائلة المرحوم عبده ناصر حمران",
    displayNameEn: "The Late Abdo Nasser Hamran Family",
    boardFile: "MRC02010.jpg",
    bookPrefix: "1962",
    bookPages: 4,
    publishBoard: false,
    warnings: ["Board image is quarantined because it duplicates the 1963 Al Shamil board and displays the Al Shamil family name."]
  },
  {
    key: "1963",
    folder: "1963 - Al Shamil - Individual Family",
    entityType: "FAMILY",
    displayNameAr: "عائلة الشمل",
    displayNameEn: "Al Shamil Family",
    boardFile: "MRC02010.jpg",
    bookPrefix: "1963",
    bookPages: 6
  },
  {
    key: "1964",
    folder: "1964 - The Al-Mansouri - Individual Family",
    entityType: "FAMILY",
    displayNameAr: "عائلة المنصوري",
    displayNameEn: "Al-Mansouri Family",
    boardFile: "MRC02121.jpg",
    bookPrefix: "1964",
    bookPages: 19
  },
  {
    key: "1968",
    folder: "1968 - One World Kindergarden - Company",
    entityType: "ORGANISATION",
    displayNameAr: "روضة العالم الواحد",
    displayNameEn: "One World Kindergarten",
    boardFile: "MRC02166.jpg",
    bookPrefix: "1968",
    bookPages: 6,
    warnings: ["The source folder spells Kindergarten as Kindergarden; the published name follows the branding visible in the supplied scan."]
  },
  {
    key: "1970",
    folder: "1970 - Al Shaya Group - Company",
    entityType: "ORGANISATION",
    displayNameAr: "مجموعة الشايع",
    displayNameEn: "Al Shaya Group",
    boardFile: "MRC01988.jpg",
    bookPrefix: "1970",
    bookPages: 8
  },
  {
    key: "1999",
    folder: "1999 - The Al-Fahid - Individual Family",
    entityType: "FAMILY",
    displayNameAr: "عائلة الفهيد",
    displayNameEn: "Al-Fahid Family",
    boardFile: "MRC01969-2.jpg",
    bookPrefix: "1999",
    bookPages: 8
  }
];

const reviewedDefinitions: ReviewedSourceRecordDefinition[] = [
  {
    key: "1716",
    sourceGroup: "individuals",
    entityType: "INDIVIDUAL",
    displayNameAr: "محمد نواز حاجي محمد حسين بدر",
    displayNameEn: "Mohammad Nawaz Haji Mohammad Hussain Badar",
    media: numberedBook("1716", 9, (page) => `1716- ${page}.jpg`)
  },
  {
    key: "1825",
    sourceGroup: "individuals",
    entityType: "INDIVIDUAL",
    displayNameAr: "صالح محمد حسين ناصر (بو سامي)",
    displayNameEn: "Saleh Mohammed Hussain Nasser (Abu Sami)",
    media: numberedDocument("1825", 9, (page) => `1825 - ${page}.jpg`)
  },
  {
    key: "1901",
    sourceGroup: "individuals",
    entityType: "INDIVIDUAL",
    displayNameAr: "فاطمة محمد علي البندري",
    displayNameEn: "Fatima Mohammed Ali Al Bandari",
    media: numberedBook("1901", 3, (page) => `1901- ${page}.jpg`)
  },
  {
    key: "1956",
    sourceGroup: "individuals",
    entityType: "INDIVIDUAL",
    displayNameAr: "كمال عبيد العون",
    displayNameEn: "Kamal Obaid Al Awn",
    media: [editedDocument("1956", "Board", "Edit", "MRC02002.jpg"), ...numberedBook("1956", 8, (page) => `1956- ${page}.jpg`)]
  },
  {
    key: "1959",
    sourceGroup: "individuals",
    entityType: "INDIVIDUAL",
    displayNameAr: "جمعة سعود العنزي",
    displayNameEn: "Juma Saud Al Enezi",
    media: numberedBook("1959", 9, (page) => `1959- ${page}.jpg`)
  },
  {
    key: "1975",
    sourceGroup: "individuals",
    entityType: "INDIVIDUAL",
    displayNameAr: "حسن محمد محمود جناحي",
    displayNameEn: "Hassan Mohammed Mahmood Janahi",
    media: numberedBook("1975", 6, (page) => `1975- ${page}.jpg`)
  },
  {
    key: "1601",
    sourceGroup: "families",
    entityType: "FAMILY",
    displayNameAr: "عائلة عدنان حسن محمود",
    displayNameEn: "Adnan Hassan Mahmood Family",
    media: numberedBook("1601", 6, (page) => `1601 - ${page}.jpg`)
  },
  {
    key: "1602",
    sourceGroup: "families",
    entityType: "FAMILY",
    displayNameAr: "عائلة المرحوم علي حسن المديفع",
    displayNameEn: "The Late Ali Hassan Al Mudaifa Family",
    media: [editedDocument("1602", "Board", "Edit Board", "MRC02692.jpg")]
  },
  {
    key: "1604",
    sourceGroup: "families",
    entityType: "FAMILY",
    displayNameAr: "عائلة كاظم محمد زمان",
    displayNameEn: "Kazim Mohammed Zaman Family",
    media: [editedDocument("1604", "Board", "Edit", "MRC02483.jpg"), ...numberedBook("1604", 7, (page) => `1604- ${page}.jpg`)]
  },
  {
    key: "1606",
    sourceGroup: "families",
    entityType: "FAMILY",
    displayNameAr: "عائلة الرويعي وأنسابهم",
    displayNameEn: "Al Ruwaie Family and Relatives",
    media: numberedBook("1606", 5, (page) => `1606 - ${page}.jpg`)
  },
  {
    key: "1607",
    sourceGroup: "families",
    entityType: "FAMILY",
    displayNameAr: "عائلة حاجي حرسي",
    displayNameEn: "Haji Hersi Family",
    media: numberedBook("1607", 9, (page) => `1607 - ${page}.jpg`)
  },
  {
    key: "1609",
    sourceGroup: "families",
    entityType: "FAMILY",
    displayNameAr: "عائلة سطم العابدين",
    displayNameEn: "Sattam Al Abdeen Family",
    media: numberedBook("1609", 12, (page) => `1609- ${page}.jpg`)
  },
  {
    key: "1613",
    sourceGroup: "families",
    entityType: "FAMILY",
    displayNameAr: "عائلة الفريجات والبشارات",
    displayNameEn: "Al Freijat and Al Basharat Families",
    media: numberedBook("1613", 6, (page) => `1613- ${page}.jpg`)
  },
  {
    key: "1614",
    sourceGroup: "families",
    entityType: "FAMILY",
    displayNameAr: "عائلة زايد",
    displayNameEn: "Zayed Family",
    media: [editedDocument("1614", "Board", "Edit Photo", "MRC02443.jpg"), ...numberedBook("1614", 3, (page) => `1614- ${page}.jpg`)]
  },
  {
    key: "1615",
    sourceGroup: "families",
    entityType: "FAMILY",
    displayNameAr: "عائلة بوشيت",
    displayNameEn: "Boushait Family",
    media: numberedBook("1615", 6, (page) => `1615- ${page}.jpg`)
  },
  {
    key: "1617",
    sourceGroup: "families",
    entityType: "FAMILY",
    displayNameAr: "عائلة البستكي",
    displayNameEn: "Al Bastaki Family",
    media: [editedDocument("1617", "Board", "Edit", "MRC02213.jpg"), ...numberedBook("1617", 10, (page) => `1617- ${page}.jpg`)]
  },
  {
    key: "1603",
    sourceGroup: "organisations",
    entityType: "ORGANISATION",
    displayNameAr: "شركة عقارات كارلتون",
    displayNameEn: "Carlton Real Estate Company",
    media: numberedBook("1603", 7, (page) => `1603 - ${page}.jpg`)
  },
  {
    key: "1605",
    sourceGroup: "organisations",
    entityType: "ORGANISATION",
    displayNameAr: "مونيرتي، ليفل زد، وسكيبلينو",
    displayNameEn: "Monerti, Level Z and Skiplino",
    media: [editedDocument("1605", "Board", "Edit Photo", "MRC02458.jpg"), ...numberedBook("1605", 5, (page) => `1605 - ${page}.jpg`)]
  },
  {
    key: "1608",
    sourceGroup: "organisations",
    entityType: "ORGANISATION",
    displayNameAr: "فريق الملكي لكرة القدم",
    displayNameEn: "Al Malaki Football Team",
    media: numberedBook("1608", 11, (page) => `1608- ${page}.jpg`)
  },
  {
    key: "1610",
    sourceGroup: "organisations",
    entityType: "ORGANISATION",
    displayNameAr: "إليدور بيوتي لاونج",
    displayNameEn: "Elledor Beauty Lounge",
    media: numberedBook("1610", 9, (page) => `1610- ${page}.jpg`)
  },
  {
    key: "1612",
    sourceGroup: "organisations",
    entityType: "ORGANISATION",
    displayNameAr: "روضة هابي هارتس",
    displayNameEn: "Happy Hearts Kindergarten",
    media: [editedDocument("1612", "Document", "Edit", "MRC02236.jpg")]
  },
  {
    key: "1616",
    sourceGroup: "organisations",
    entityType: "ORGANISATION",
    displayNameAr: "بونغو سانسكريتي",
    displayNameEn: "Bongo Sanskriti",
    media: numberedBook("1616", 6, (page) => `1616- ${page}.jpg`)
  },
  {
    key: "1623",
    sourceGroup: "organisations",
    entityType: "ORGANISATION",
    displayNameAr: "مستشفى سيرين للطب النفسي",
    displayNameEn: "Serene Psychiatry Hospital",
    media: [editedDocument("1623", "Board", "Edit Photo", "MRC02413.jpg"), ...numberedBook("1623", 11, (page) => `1623- ${page}.jpg`)]
  },
  {
    key: "1624",
    sourceGroup: "organisations",
    entityType: "ORGANISATION",
    displayNameAr: "شركة طموح للإدارة الرياضية",
    displayNameEn: "Tumooh Sports Management",
    media: [editedDocument("1624", "Board", "Edit Photo", "MRC02712.jpg"), ...numberedBook("1624", 9, (page) => `1624- ${page}.jpg`)]
  },
  {
    key: "1625",
    sourceGroup: "organisations",
    entityType: "ORGANISATION",
    displayNameAr: "الاتحاد البحريني لألعاب القوى",
    displayNameEn: "Bahrain Athletics Association",
    media: [editedDocument("1625", "Board", "Edit", "MRC02248.jpg"), ...numberedBook("1625", 19, (page) => `1625- ${page}.jpg`)]
  },
  {
    key: "1637",
    sourceGroup: "organisations",
    entityType: "ORGANISATION",
    displayNameAr: "حملة الثواودة للحج والعمرة",
    displayNameEn: "Al Thawawda Hajj and Umrah Campaign",
    media: numberedBook("1637", 10, (page) => `1637- ${page}.jpg`)
  },
  {
    key: "2264",
    sourceGroup: "organisations",
    entityType: "ORGANISATION",
    displayNameAr: "دراسات",
    displayNameEn: "Derasat",
    media: [
      { kind: "DOCUMENT", collection: "DOCUMENT", sourcePath: ["Edit", "1SBN5604.jpg"] },
      ...bookPageOrder(7).map((page) => ({
        kind: "PHOTO" as const,
        collection: "BOOK" as const,
        sourcePath: ["Book", `2264-${page}.jpg`],
        assetSequence: page
      }))
    ]
  }
];

export const sourceArchiveRecords: SourceArchiveRecord[] = [
  ...definitions.map(buildRecord),
  ...reviewedDefinitions.map(buildReviewedRecord)
];

export const quarantinedSourceMedia = definitions
  .filter((definition) => definition.publishBoard === false)
  .map((definition) => ({
    externalKey: `source-${definition.key}`,
    sourceGroup: "legacy" as const,
    reason: definition.warnings?.[0] ?? "Source media requires review.",
    sourcePath: [definition.folder, "Board", definition.boardFile] as const
  }));

function buildRecord(definition: SourceRecordDefinition): SourceArchiveRecord {
  const id = `rec_source_${definition.key}`;
  const mediaItems: SourceArchiveMediaItem[] = [];
  const logo = definition.entityType === "ORGANISATION" ? buildOrganisationLogoMedia(id, definition.key) : undefined;

  if (logo) mediaItems.push(logo);

  if (definition.publishBoard !== false) {
    mediaItems.push({
      id: `${id}_document_board`,
      kind: "DOCUMENT",
      collection: "DOCUMENT",
      titleAr: "لوحة وثيقة العهد والولاء",
      titleEn: "Signed loyalty pledge board",
      sortOrder: 0,
      sourceRef: `source-batch-2026/${definition.key}/board/${definition.boardFile}`,
      storageKey: `archive/source-batch-2026/${definition.key}/document-board.jpg`,
      mimeType: "image/jpeg",
      sourcePath: [definition.folder, "Board", definition.boardFile]
    });
  }

  for (const [index, sourcePage] of bookPageOrder(definition.bookPages).entries()) {
    const displayPage = index + 1;
    const paddedSourcePage = String(sourcePage).padStart(3, "0");
    const sourceFile = `${definition.bookPrefix}- ${sourcePage}.jpg`;
    mediaItems.push({
      id: `${id}_book_${paddedSourcePage}`,
      kind: "PHOTO",
      collection: "BOOK",
      titleAr: `صفحة ${displayPage} من سجل وثيقة العهد والولاء`,
      titleEn: `Loyalty archive book page ${displayPage}`,
      sortOrder: 100 + displayPage,
      sourceRef: `source-batch-2026/${definition.key}/book/${sourceFile}`,
      storageKey: `archive/source-batch-2026/${definition.key}/book-${paddedSourcePage}.jpg`,
      mimeType: "image/jpeg",
      sourcePath: [definition.folder, "Book", sourceFile]
    });
  }

  return {
    id,
    externalKey: `source-${definition.key}`,
    entityType: definition.entityType,
    displayNameAr: definition.displayNameAr,
    displayNameEn: definition.displayNameEn,
    status: "PUBLISHED",
    coverMediaId: logo?.id ?? mediaItems[0]!.id,
    mediaItems,
    sourceGroup: "legacy",
    sourceFolder: definition.folder,
    warnings: definition.warnings ?? []
  };
}

function editedDocument(key: string, ...pathParts: string[]): ReviewedMediaDefinition {
  return {
    kind: "DOCUMENT",
    collection: "DOCUMENT",
    sourcePath: [key, ...pathParts]
  };
}

function numberedDocument(key: string, pages: number, fileName: (page: number) => string): ReviewedMediaDefinition[] {
  return Array.from({ length: pages }, (_, index) => ({
    kind: "DOCUMENT" as const,
    collection: "DOCUMENT" as const,
    sourcePath: [key, "Document", fileName(index + 1)]
  }));
}

function numberedBook(key: string, pages: number, fileName: (page: number) => string): ReviewedMediaDefinition[] {
  return bookPageOrder(pages).map((sourcePage) => ({
    kind: "PHOTO" as const,
    collection: "BOOK" as const,
    sourcePath: [key, "Book", fileName(sourcePage)],
    assetSequence: sourcePage
  }));
}

function bookPageOrder(pages: number): number[] {
  if (pages < 3) {
    return Array.from({ length: pages }, (_, index) => index + 1);
  }

  return [1, ...Array.from({ length: pages - 2 }, (_, index) => index + 3), 2];
}

function buildReviewedRecord(definition: ReviewedSourceRecordDefinition): SourceArchiveRecord {
  const id = `rec_source_${definition.key}`;
  let documentIndex = 0;
  let bookIndex = 0;

  const mediaItems: SourceArchiveMediaItem[] = definition.media.map((media) => {
    const sequence = media.collection === "DOCUMENT" ? ++documentIndex : ++bookIndex;
    const paddedAssetSequence = String(media.assetSequence ?? sequence).padStart(3, "0");
    const collectionSlug = media.collection.toLowerCase();
    const sourceFile = media.sourcePath.at(-1)!;

    return {
      id: `${id}_${collectionSlug}_${paddedAssetSequence}`,
      kind: media.kind,
      collection: media.collection,
      titleAr: media.collection === "DOCUMENT" ? `وثيقة الأرشيف ${sequence}` : `صفحة ${sequence} من سجل وثيقة العهد والولاء`,
      titleEn: media.collection === "DOCUMENT" ? `Archive document ${sequence}` : `Loyalty archive book page ${sequence}`,
      sortOrder: media.collection === "DOCUMENT" ? sequence - 1 : 100 + sequence,
      sourceRef: `source-batch-2026/${definition.key}/${collectionSlug}/${sourceFile}`,
      storageKey: `archive/source-batch-2026/${definition.key}/${collectionSlug}-${paddedAssetSequence}.jpg`,
      mimeType: "image/jpeg" as const,
      sourcePath: media.sourcePath
    };
  });
  const logo = definition.entityType === "ORGANISATION" ? buildOrganisationLogoMedia(id, definition.key) : undefined;

  if (logo) mediaItems.unshift(logo);

  return {
    id,
    externalKey: `source-${definition.key}`,
    entityType: definition.entityType,
    displayNameAr: definition.displayNameAr,
    displayNameEn: definition.displayNameEn,
    status: "PUBLISHED",
    coverMediaId: logo?.id ?? mediaItems[0]!.id,
    mediaItems,
    sourceGroup: definition.sourceGroup,
    sourceFolder: definition.key,
    warnings: definition.warnings ?? []
  };
}

function buildOrganisationLogoMedia(recordId: string, key: string): SourceArchiveMediaItem {
  return {
    id: `${recordId}_logo`,
    kind: "PHOTO",
    collection: "LOGO",
    titleAr: "شعار الجهة",
    titleEn: "Organisation logo",
    sortOrder: -100,
    sourceRef: `organisation-logos/${key}.jpg`,
    storageKey: `archive/organisation-logos/${key}.jpg`,
    mimeType: "image/jpeg",
    sourcePath: [`${key}.jpg`],
    sourceGroup: "logos"
  };
}
