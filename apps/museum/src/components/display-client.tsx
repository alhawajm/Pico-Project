"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getMessages } from "@wathiqa/i18n";
import type {
  Locale,
  MediaKind,
  MuseumScreenKind,
  MuseumSessionState,
  PublicMediaItem,
  SearchResult,
  SignedMediaUrl
} from "@wathiqa/shared-types";
import { apiClient } from "../lib/api";
import { getBookPages, MuseumBookReader } from "./museum-book-reader";
import type { BookDisplayProfile } from "../lib/book-layout";

export type { MuseumScreenKind } from "@wathiqa/shared-types";

const screenToMediaKind: Record<MuseumScreenKind, MediaKind> = {
  document: "DOCUMENT",
  photo: "PHOTO",
  video: "VIDEO"
};

const screenOffsets: Record<MuseumScreenKind, number> = {
  document: 0,
  photo: 1,
  video: 2
};

const screenNumbers: Record<MuseumScreenKind, string> = {
  document: "01",
  photo: "02",
  video: "03"
};

interface IdleSlide {
  key: string;
  mediaId: string;
  record?: SearchResult;
  sourceUrl: string;
}

interface IdleSlideTransition {
  current: IdleSlide;
  previous?: IdleSlide;
  revision: number;
}

export function DisplayPanel({
  locale,
  screen,
  registerDisplay = false,
  bookProfile = "standard"
}: {
  locale: Locale;
  screen: MuseumScreenKind;
  registerDisplay?: boolean;
  bookProfile?: BookDisplayProfile;
}) {
  const t = getMessages(locale);
  const [session, setSession] = useState<MuseumSessionState>({ mode: "ATTRACT" });
  const [idleRecords, setIdleRecords] = useState<SearchResult[]>([]);
  const [idleIndex, setIdleIndex] = useState(0);
  const [idleSlides, setIdleSlides] = useState<IdleSlideTransition | null>(null);
  const [signedMedia, setSignedMedia] = useState<SignedMediaUrl | null>(null);
  const isAttract = session.mode === "ATTRACT" || !session.record;

  useEffect(() => {
    if (!registerDisplay) return;

    let stopped = false;
    const storageKey = `dnr-museum-display-${screen}`;
    let instanceId = "";

    try {
      instanceId = window.localStorage.getItem(storageKey) ?? "";
      if (!instanceId) {
        instanceId = window.crypto?.randomUUID?.() ?? `${screen}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        window.localStorage.setItem(storageKey, instanceId);
      }
    } catch {
      instanceId = `${screen}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }

    async function heartbeat() {
      if (stopped) return;

      try {
        await fetch("/api/museum/displays/heartbeat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            instanceId,
            screen,
            locale,
            route: window.location.pathname
          }),
          cache: "no-store"
        });
      } catch {
        // A later heartbeat restores the display automatically after a brief network interruption.
      }
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") void heartbeat();
    };
    const onFocus = () => void heartbeat();

    void heartbeat();
    const interval = window.setInterval(() => void heartbeat(), 5_000);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);

    return () => {
      stopped = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, [locale, registerDisplay, screen]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await apiClient.getMuseumSession();
        if (!cancelled) {
          setSession((current) => isSameSession(current, response.data) ? current : response.data);
        }
      } catch {
        if (!cancelled) {
          setSession({ mode: "ATTRACT" });
        }
      }
    }

    void load();
    const interval = window.setInterval(() => void load(), 2000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!isAttract) {
      return;
    }

    let cancelled = false;

    async function loadIdleRecords() {
      try {
        const response = await apiClient.search("", "ALL", { locale, all: true });
        if (!cancelled) {
          setIdleRecords(uniqueDocumentRecords(response.data, locale));
        }
      } catch {
        if (!cancelled) {
          setIdleRecords([]);
        }
      }
    }

    void loadIdleRecords();
    const interval = window.setInterval(() => void loadIdleRecords(), 60000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [isAttract, locale]);

  useEffect(() => {
    if (!isAttract) {
      return;
    }

    setIdleIndex(0);
    const interval = window.setInterval(() => {
      setIdleIndex((current) => current + 1);
    }, 7000);

    return () => window.clearInterval(interval);
  }, [isAttract]);

  const label = {
    document: t.museum.screenDocument,
    photo: t.museum.screenBook,
    video: t.museum.screenVideo
  }[screen];

  const bookPages = useMemo(
    () => getBookPages(session.record?.mediaItems ?? []),
    [session.record?.mediaItems]
  );

  const media = useMemo<PublicMediaItem | undefined>(() => {
    const kind = screenToMediaKind[screen];
    return session.record?.mediaItems.find((item) => item.kind === kind && item.collection !== "BOOK");
  }, [screen, session.record?.mediaItems]);
  const mediaId = screen === "photo" && bookPages.length > 0 ? undefined : media?.id;

  useEffect(() => {
    let cancelled = false;
    setSignedMedia(null);

    if (!mediaId) {
      return () => {
        cancelled = true;
      };
    }
    const requestedMediaId = mediaId;

    async function loadSignedMedia() {
      try {
        const response = await apiClient.getMediaUrl(requestedMediaId);
        if (!cancelled) {
          setSignedMedia(response.data);
        }
      } catch {
        if (!cancelled) {
          setSignedMedia(null);
        }
      }
    }

    void loadSignedMedia();

    return () => {
      cancelled = true;
    };
  }, [mediaId]);

  const idleRecord = useMemo(() => {
    const offset = screenOffsets[screen];
    if (idleRecords.length <= offset) {
      return undefined;
    }

    return idleRecords[(idleIndex * 3 + offset) % idleRecords.length];
  }, [idleIndex, idleRecords, screen]);

  useEffect(() => {
    if (!idleSlides?.previous) {
      return;
    }

    const revision = idleSlides.revision;
    const timeout = window.setTimeout(() => {
      setIdleSlides((current) => {
        if (!current || current.revision !== revision || !current.previous) {
          return current;
        }

        return { current: current.current, revision: current.revision };
      });
    }, 900);

    return () => window.clearTimeout(timeout);
  }, [idleSlides?.previous, idleSlides?.revision]);

  useEffect(() => {
    let cancelled = false;

    if (!isAttract) {
      return () => {
        cancelled = true;
      };
    }

    async function loadIdleMedia() {
      const mediaId = idleRecord?.documentMediaId;
      if (!idleRecord || !mediaId) {
        return;
      }

      try {
        const response = await apiClient.getMediaUrl(mediaId);
        const isReady = await preloadImage(response.data.url);
        if (cancelled || !isReady) {
          return;
        }

        const slide: IdleSlide = {
          key: `${idleRecord.recordId}:${mediaId}`,
          mediaId,
          record: idleRecord,
          sourceUrl: response.data.url
        };

        setIdleSlides((current) => {
          if (!current) {
            return { current: slide, revision: 1 };
          }
          if (current.current.key === slide.key) {
            return current.current.sourceUrl === slide.sourceUrl
              ? current
              : { ...current, current: slide };
          }

          return {
            current: slide,
            previous: current.current,
            revision: current.revision + 1
          };
        });
      } catch {
        // Keep the current document visible if the next archive scan is unavailable.
      }
    }

    void loadIdleMedia();

    return () => {
      cancelled = true;
    };
  }, [idleRecord, isAttract, screen]);

  const isReveal = session.mode === "REVEAL" && Boolean(session.record);
  const recordName = session.record ? nameForRecord(session.record, locale) : undefined;
  const changeBookPage = useCallback(async (bookPageIndex: number) => {
    const response = await fetch("/api/museum/session", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ bookPageIndex })
    });
    if (!response.ok) throw new Error("Museum book control failed");
    const payload = await response.json() as { data: MuseumSessionState };
    setSession(payload.data);
  }, []);
  const modeLabel = locale === "ar"
    ? isReveal ? "عرض مباشر" : "العرض التلقائي"
    : isReveal ? "Live reveal" : "Attract loop";

  return (
    <article className={`screen screen-${screen} ${isReveal ? "screen-reveal" : "screen-attract"}`} aria-label={label}>
      <div className="screen-line" />
      <div className="screen-label">
        <span className="screen-identity">
          <b>{screenNumbers[screen]}</b>
          <span>{label}</span>
        </span>
        <span className="screen-mode"><i aria-hidden="true" />{modeLabel}</span>
      </div>
      <div className="screen-content">
        {isAttract ? (
          <AttractContent
            locale={locale}
            record={idleSlides?.current.record ?? idleRecord}
            {...(idleSlides?.current ? {
              slideKey: idleSlides.current.key,
              sourceUrl: idleSlides.current.sourceUrl
            } : {})}
            {...(idleSlides?.previous ? {
              previousSlideKey: idleSlides.previous.key,
              previousSourceUrl: idleSlides.previous.sourceUrl
            } : {})}
          />
        ) : screen === "photo" ? (
          <MuseumBookReader
            locale={locale}
            pages={bookPages}
            pageIndex={session.bookPageIndex ?? 0}
            recordName={recordName ?? ""}
            variant="display"
            profile={bookProfile}
            onPageChange={changeBookPage}
          />
        ) : media ? (
          <RevealContent locale={locale} media={media} recordName={recordName ?? ""} signedMedia={signedMedia} screen={screen} />
        ) : (
          <NationalPanel locale={locale} recordName={recordName ?? ""} screen={screen} />
        )}
      </div>
    </article>
  );
}

function isSameSession(current: MuseumSessionState, next: MuseumSessionState) {
  return current.mode === next.mode
    && current.revision === next.revision
    && current.updatedAt === next.updatedAt
    && current.record?.id === next.record?.id;
}

function uniqueDocumentRecords(records: SearchResult[], locale: Locale) {
  const seenNames = new Set<string>();

  return records.filter((record) => {
    if (!record.documentMediaId) {
      return false;
    }

    const name = locale === "ar" ? record.displayNameAr : record.displayNameEn ?? record.displayNameAr;
    const nameKey = name.normalize("NFKC").trim().toLocaleLowerCase(locale);
    if (seenNames.has(nameKey)) {
      return false;
    }

    seenNames.add(nameKey);
    return true;
  });
}

function AttractContent({
  locale,
  record,
  sourceUrl,
  previousSourceUrl,
  slideKey,
  previousSlideKey
}: {
  locale: Locale;
  record: SearchResult | undefined;
  sourceUrl?: string;
  previousSourceUrl?: string;
  slideKey?: string;
  previousSlideKey?: string;
}) {
  const t = getMessages(locale);
  const name = record ? nameForRecord(record, locale) : t.common.projectName;
  const region = record ? (locale === "ar" ? record.regionAr : record.regionEn ?? record.regionAr) : undefined;

  return (
    <div className="screen-stage">
      <MediaArtwork
        kind="DOCUMENT"
        mode="attract"
        recordName={name}
        {...(sourceUrl ? { sourceUrl } : {})}
        {...(previousSourceUrl ? { previousSourceUrl } : {})}
        {...(slideKey ? { sourceKey: slideKey } : {})}
        {...(previousSlideKey ? { previousSourceKey: previousSlideKey } : {})}
      />
      <div className={`screen-caption${previousSourceUrl ? " is-slide-entering" : ""}`} key={slideKey}>
        <h1 className={`screen-title ${titleLengthClass(name)}`}>{name}</h1>
        {record ? (
          <p className="screen-meta">
            {[region, record.year].filter(Boolean).join(` ${t.common.separator} `)}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function RevealContent({
  locale,
  media,
  recordName,
  signedMedia,
  screen
}: {
  locale: Locale;
  media: PublicMediaItem;
  recordName: string;
  signedMedia: SignedMediaUrl | null;
  screen: MuseumScreenKind;
}) {
  const sourceProps = signedMedia?.url ? { sourceUrl: signedMedia.url } : {};

  return (
    <div className="screen-stage">
      <MediaArtwork
        kind={media.kind}
        mode="reveal"
        recordName={recordName}
        {...(media.mimeType ? { mimeType: media.mimeType } : {})}
        {...sourceProps}
      />
      <div className="screen-caption">
        <h1 className={`screen-title ${titleLengthClass(recordName)}`}>{recordName}</h1>
        <p className="screen-copy">{locale === "ar" ? media.titleAr : media.titleEn}</p>
      </div>
    </div>
  );
}

function NationalPanel({ locale, recordName, screen }: { locale: Locale; recordName: string; screen: MuseumScreenKind }) {
  const t = getMessages(locale);
  return (
    <div className="screen-stage">
      <MediaArtwork kind={screenToMediaKind[screen]} mode="missing" recordName={recordName} />
      <div className="screen-caption">
        <h1 className={`screen-title ${titleLengthClass(recordName)}`}>{recordName}</h1>
        <p className="screen-copy">{t.museum.nationalPanel}</p>
      </div>
    </div>
  );
}

function MediaArtwork({
  kind,
  mode,
  recordName,
  sourceUrl,
  previousSourceUrl,
  sourceKey,
  previousSourceKey,
  mimeType
}: {
  kind: MediaKind;
  mode: "attract" | "reveal" | "missing";
  recordName: string;
  sourceUrl?: string;
  previousSourceUrl?: string;
  sourceKey?: string;
  previousSourceKey?: string;
  mimeType?: string;
}) {
  const usableSource = sourceUrl && !sourceUrl.includes("cdn.wathiqa.local") && !sourceUrl.includes("/placeholder/");

  if (mode === "attract" && usableSource) {
    return (
      <div className="media-art archive-slide-art attract">
        {previousSourceUrl ? (
          <img
            aria-hidden="true"
            className="archive-slide-layer archive-slide-previous"
            key={previousSourceKey ?? previousSourceUrl}
            src={previousSourceUrl}
            alt=""
          />
        ) : null}
        <img
          className={`archive-slide-layer archive-slide-current${previousSourceUrl ? " is-entering" : ""}`}
          key={sourceKey ?? sourceUrl}
          src={sourceUrl}
          alt={recordName}
        />
        <span className="archive-slide-sheen" aria-hidden="true" />
      </div>
    );
  }

  if (kind === "DOCUMENT") {
    const isImageDocument = mimeType?.startsWith("image/") === true;

    return (
      <div className={`media-art document-art ${mode}`}>
        {usableSource && isImageDocument ? <img src={sourceUrl} alt={recordName} /> : null}
        {usableSource && !isImageDocument ? <iframe src={sourceUrl} title={recordName} /> : null}
        {!usableSource ? (
          <div className="document-sheet" aria-hidden="true">
            <span className="document-heading" />
            <span className="document-line long" />
            <span className="document-line" />
            <span className="document-line short" />
            <span className="document-seal" />
          </div>
        ) : null}
      </div>
    );
  }

  if (kind === "PHOTO") {
    return (
      <div className={`media-art photo-art ${mode}`}>
        <img src={usableSource ? sourceUrl : "/images/bahrain-homepage.png"} alt={recordName} />
      </div>
    );
  }

  return (
    <div className={`media-art video-art ${mode}`}>
      {usableSource ? <video src={sourceUrl} autoPlay muted loop playsInline aria-label={recordName} /> : null}
      {!usableSource ? (
        <div className="video-fallback" aria-hidden="true">
          <div className="video-play" />
          <span className="video-timeline" />
        </div>
      ) : null}
    </div>
  );
}

function nameForRecord(record: SearchResult | NonNullable<MuseumSessionState["record"]>, locale: Locale) {
  return locale === "ar" ? record.displayNameAr : record.displayNameEn ?? record.displayNameAr;
}

function titleLengthClass(value: string) {
  const length = Array.from(value.trim()).length;

  if (length > 34) {
    return "screen-title-extra-long";
  }

  if (length > 20) {
    return "screen-title-long";
  }

  return "screen-title-regular";
}

function preloadImage(sourceUrl: string) {
  return new Promise<boolean>((resolve) => {
    const image = new window.Image();
    let settled = false;
    let timeout = 0;

    function finish(result: boolean) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      image.onload = null;
      image.onerror = null;
      resolve(result);
    }

    image.onload = () => {
      if (typeof image.decode !== "function") {
        finish(true);
        return;
      }

      void image.decode().then(() => finish(true)).catch(() => finish(true));
    };
    image.onerror = () => finish(false);
    timeout = window.setTimeout(() => finish(false), 5_000);
    image.src = sourceUrl;

    if (image.complete && image.naturalWidth > 0) {
      finish(true);
    }
  });
}
