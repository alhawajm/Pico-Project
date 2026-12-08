import type { Direction, EntityType, Locale } from "@wathiqa/shared-types";
import { ar } from "./messages/ar";
import { en } from "./messages/en";

export type Messages = {
  [Section in keyof typeof ar]: {
    [Key in keyof (typeof ar)[Section]]: string;
  };
};

export const messages: Record<Locale, Messages> = {
  ar,
  en
};

export const localeDirection: Record<Locale, Direction> = {
  ar: "rtl",
  en: "ltr"
};

export const localeLabel: Record<Locale, string> = {
  ar: "العربية",
  en: "English"
};

export const entityLabels: Record<Locale, Record<EntityType, string>> = {
  ar: {
    INDIVIDUAL: "فرد",
    FAMILY: "عائلة",
    ORGANISATION: "مؤسسة",
    MINISTRY: "وزارة"
  },
  en: {
    INDIVIDUAL: "Individual",
    FAMILY: "Family",
    ORGANISATION: "Organisation",
    MINISTRY: "Ministry"
  }
};

export const entityCategoryLabels: Record<Locale, Record<EntityType, string>> = {
  ar: {
    INDIVIDUAL: "الأفراد",
    FAMILY: "العائلات",
    ORGANISATION: "المؤسسات",
    MINISTRY: "الوزارات"
  },
  en: {
    INDIVIDUAL: "Individuals",
    FAMILY: "Families",
    ORGANISATION: "Organizations",
    MINISTRY: "Ministries"
  }
};

export function getMessages(locale: Locale): Messages {
  return messages[locale] ?? messages.ar;
}
