import { getMessages, localeDirection } from "@wathiqa/i18n";
import type { Locale } from "@wathiqa/shared-types";
import { DisplayPanel, type MuseumScreenKind } from "../../../../src/components/display-client";
import { BookProjectorCheck } from "../../../../src/components/book-projector-check";

const screenLabels = {
  document: "screenDocument",
  photo: "screenBook",
  video: "screenVideo"
} as const;

export default function DisplayPage({ params, searchParams }: {
  params: { locale: Locale; screen: keyof typeof screenLabels };
  searchParams?: { profile?: string; check?: string };
}) {
  const t = getMessages(params.locale);
  const screen: MuseumScreenKind = params.screen in screenLabels ? params.screen : "document";
  const bookProfile = screen === "photo" && searchParams?.profile === "chariot" ? "chariot" : "standard";
  const checking = bookProfile === "chariot" && searchParams?.check === "1";

  return (
    <main className={`museum-shell display-shell display-${screen}${bookProfile === "chariot" ? " display-projector" : ""}`} data-book-profile={bookProfile} data-orientation={screen === "photo" ? "landscape" : "portrait"} lang={params.locale} dir={localeDirection[params.locale]}>
      {checking ? <BookProjectorCheck locale={params.locale} /> : <DisplayPanel locale={params.locale} screen={screen} bookProfile={bookProfile} registerDisplay />}
      {bookProfile === "standard" ? <span className="display-watermark">{t.museum.attractTitle}</span> : null}
    </main>
  );
}
