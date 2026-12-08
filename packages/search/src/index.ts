import type { EntityType, Locale, PublicRecordSummary, SearchResult } from "@wathiqa/shared-types";

const DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const TATWEEL = /\u0640/g;
const NON_WORD_CHARACTERS = /[^\p{L}\p{N}\s]/gu;
const COMBINING_MARKS = /\p{M}/gu;
const arabicCollator = new Intl.Collator("ar", { sensitivity: "base", numeric: true, ignorePunctuation: true });
const englishCollator = new Intl.Collator("en", { sensitivity: "base", numeric: true, ignorePunctuation: true });

export interface SearchableRecord extends PublicRecordSummary {
  externalKey?: string;
}

export interface SearchDocument extends SearchResult {
  externalKey?: string;
  nameNormalized: string;
  nameKey: string;
  latinKey: string;
}

export interface ArchiveDisplayName {
  displayNameAr: string;
  displayNameEn?: string | undefined;
}

export function normalizeArabicName(input: string): string {
  return input
    .normalize("NFKC")
    .trim()
    .replace(DIACRITICS, "")
    .replace(TATWEEL, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ک/g, "ك")
    .replace(/[یېے]/g, "ي")
    .replace(/[ۀہ]/g, "ه")
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("ar");
}

export function normalizeArabicSortKey(input: string): string {
  return normalizeArabicName(input)
    .replace(NON_WORD_CHARACTERS, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeEnglishSortKey(input: string): string {
  return input
    .normalize("NFKD")
    .replace(COMBINING_MARKS, "")
    .replace(NON_WORD_CHARACTERS, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("en");
}

export function compareArchiveNames(left: ArchiveDisplayName, right: ArchiveDisplayName, locale: Locale): number {
  const leftDisplayName = locale === "ar" ? left.displayNameAr : left.displayNameEn ?? left.displayNameAr;
  const rightDisplayName = locale === "ar" ? right.displayNameAr : right.displayNameEn ?? right.displayNameAr;
  const leftKey = locale === "ar" ? normalizeArabicSortKey(leftDisplayName) : normalizeEnglishSortKey(leftDisplayName);
  const rightKey = locale === "ar" ? normalizeArabicSortKey(rightDisplayName) : normalizeEnglishSortKey(rightDisplayName);
  const collator = locale === "ar" ? arabicCollator : englishCollator;

  return collator.compare(leftKey, rightKey) || collator.compare(leftDisplayName, rightDisplayName);
}

export function compactNameKey(input: string): string {
  return normalizeArabicName(input)
    .replace(/^ال\s+/, "")
    .replace(/^ال/, "")
    .replace(/\s/g, "");
}

export function buildSearchDocument(record: SearchableRecord): SearchDocument {
  return {
    recordId: record.id,
    displayNameAr: record.displayNameAr,
    entityType: record.entityType,
    ...(record.externalKey ? { externalKey: record.externalKey } : {}),
    ...(record.displayNameEn ? { displayNameEn: record.displayNameEn } : {}),
    ...(record.regionAr ? { regionAr: record.regionAr } : {}),
    ...(record.regionEn ? { regionEn: record.regionEn } : {}),
    ...(record.year ? { year: record.year } : {}),
    media: record.media,
    ...(record.coverMediaId ? { coverMediaId: record.coverMediaId } : {}),
    ...(record.documentMediaId ? { documentMediaId: record.documentMediaId } : {}),
    nameNormalized: normalizeArabicName(record.displayNameAr),
    nameKey: compactNameKey(record.displayNameAr),
    latinKey: record.displayNameEn ? normalizeEnglishSortKey(record.displayNameEn) : ""
  };
}

export function searchRecords({
  records,
  query,
  type = "ALL",
  limit = 10,
  locale = "ar"
}: {
  records: SearchableRecord[];
  query: string;
  type?: EntityType | "ALL";
  limit?: number;
  locale?: Locale;
}): SearchResult[] {
  const trimmed = query.trim();
  const queryKey = compactNameKey(trimmed);
  const queryNormalized = normalizeArabicName(trimmed);
  const queryLatin = normalizeEnglishSortKey(trimmed);

  return records
    .filter((record) => type === "ALL" || record.entityType === type)
    .map(buildSearchDocument)
    .map((document) => ({ document, score: scoreDocument(document, queryKey, queryNormalized, queryLatin) }))
    .filter(({ score }) => !trimmed || score > 0)
    .sort((a, b) => b.score - a.score || compareArchiveNames(a.document, b.document, locale))
    .slice(0, limit)
    .map(({ document }) => ({
      recordId: document.recordId,
      ...(document.displayNameEn ? { displayNameEn: document.displayNameEn } : {}),
      displayNameAr: document.displayNameAr,
      entityType: document.entityType,
      ...(document.regionAr ? { regionAr: document.regionAr } : {}),
      ...(document.regionEn ? { regionEn: document.regionEn } : {}),
      ...(document.year ? { year: document.year } : {}),
      media: document.media,
      ...(document.coverMediaId ? { coverMediaId: document.coverMediaId } : {}),
      ...(document.documentMediaId ? { documentMediaId: document.documentMediaId } : {})
    }));
}

export const recordsIndexMapping = {
  settings: {
    analysis: {
      analyzer: {
        wathiqa_arabic_name: {
          tokenizer: "standard",
          filter: ["lowercase", "arabic_normalization", "arabic_stop", "arabic_stemmer"]
        },
        wathiqa_edge_name: {
          tokenizer: "edge_ngram_tokenizer",
          filter: ["lowercase", "arabic_normalization"]
        }
      },
      tokenizer: {
        edge_ngram_tokenizer: {
          type: "edge_ngram",
          min_gram: 2,
          max_gram: 20,
          token_chars: ["letter", "digit"]
        }
      },
      filter: {
        arabic_stop: {
          type: "stop",
          stopwords: "_arabic_"
        },
        arabic_stemmer: {
          type: "stemmer",
          language: "arabic"
        }
      }
    }
  },
  mappings: {
    properties: {
      recordId: { type: "keyword" },
      externalKey: { type: "keyword" },
      entityType: { type: "keyword" },
      displayNameAr: {
        type: "text",
        analyzer: "wathiqa_arabic_name",
        fields: {
          exact: { type: "keyword" },
          edge: { type: "text", analyzer: "wathiqa_edge_name" }
        }
      },
      displayNameEn: {
        type: "text",
        fields: {
          exact: { type: "keyword" }
        }
      },
      nameNormalized: { type: "keyword" },
      nameKey: { type: "keyword" },
      latinKey: { type: "keyword" },
      regionAr: { type: "keyword" },
      regionEn: { type: "keyword" },
      year: { type: "integer" },
      media: {
        properties: {
          document: { type: "boolean" },
          photo: { type: "boolean" },
          video: { type: "boolean" }
        }
      }
    }
  }
} as const;

function scoreDocument(document: SearchDocument, queryKey: string, queryNormalized: string, queryLatin: string): number {
  if (!queryKey && !queryLatin) {
    return 1;
  }

  if (document.nameKey === queryKey || document.latinKey === queryLatin) {
    return 100;
  }

  if (document.nameNormalized === queryNormalized) {
    return 90;
  }

  if (document.nameKey.includes(queryKey) && queryKey.length >= 2) {
    return 70;
  }

  if (queryKey.includes(document.nameKey) && document.nameKey.length >= 2) {
    return 60;
  }

  if (document.latinKey.includes(queryLatin) && queryLatin.length >= 2) {
    return 55;
  }

  return 0;
}
