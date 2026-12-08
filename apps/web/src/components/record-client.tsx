"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { entityLabels, getMessages } from "@wathiqa/i18n";
import type { Locale, PublicMediaItem, PublicRecord, SignedMediaUrl } from "@wathiqa/shared-types";
import { apiClient } from "../lib/api";

type MediaTab = "ALL" | "PHOTO" | "VIDEO" | "BOOK" | "CERTIFICATE" | "DOCUMENT";

type LightboxItem = {
  id: string;
  title: string;
  url: string;
};

const tabOrder: MediaTab[] = ["ALL", "PHOTO", "VIDEO", "BOOK", "CERTIFICATE", "DOCUMENT"];

export function RecordClient({ locale, recordId }: { locale: Locale; recordId: string }) {
  const t = getMessages(locale);
  const labels = entityLabels[locale];
  const [record, setRecord] = useState<PublicRecord | null>(null);
  const [mediaUrls, setMediaUrls] = useState<Record<string, SignedMediaUrl>>({});
  const [activeTab, setActiveTab] = useState<MediaTab>("ALL");
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void apiClient
      .getRecord(recordId)
      .then(async (response) => {
        if (cancelled) {
          return;
        }

        setRecord(response.data);
        setError(null);

        const mediaIds = new Set(
          response.data.mediaItems
            .filter((item) => item.status === "READY")
            .map((item) => item.id)
        );
        if (response.data.coverMediaId) {
          mediaIds.add(response.data.coverMediaId);
        }
        const urlResults = await Promise.allSettled(
          [...mediaIds].map((id) => apiClient.getMediaUrl(id).then((urlResponse) => urlResponse.data))
        );
        const urls = urlResults.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));

        if (!cancelled) {
          setMediaUrls(Object.fromEntries(urls.map((item) => [item.mediaId, item])));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError(t.record.notFound);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [recordId, t.record.notFound]);

  useEffect(() => {
    if (!activePhotoId) {
      return;
    }

    let cancelled = false;
    void apiClient
      .getMediaUrl(activePhotoId)
      .then((response) => {
        if (!cancelled) {
          setMediaUrls((current) => ({ ...current, [response.data.mediaId]: response.data }));
        }
      })
      .catch(() => {
        // Keep the currently displayed URL if refreshing the temporary link fails.
      });

    return () => {
      cancelled = true;
    };
  }, [activePhotoId]);

  const visibleMedia = useMemo(() => {
    if (!record) {
      return [];
    }

    if (activeTab === "ALL") {
      return record.mediaItems;
    }

    return record.mediaItems.filter((item) => (item.collection ?? item.kind) === activeTab);
  }, [activeTab, record]);

  const lightboxItems = useMemo<LightboxItem[]>(
    () =>
      visibleMedia.flatMap((media) => {
        const url = usableMediaUrl(mediaUrls[media.id]?.url);
        if (!url || !isImageMedia(media)) {
          return [];
        }

        return [
          {
            id: media.id,
            title: locale === "ar" ? media.titleAr : media.titleEn,
            url
          }
        ];
      }),
    [locale, mediaUrls, visibleMedia]
  );

  const lightboxIds = useMemo(() => new Set(lightboxItems.map((item) => item.id)), [lightboxItems]);
  const tabCounts = useMemo<Record<MediaTab, number>>(() => {
    const counts: Record<MediaTab, number> = { ALL: 0, PHOTO: 0, VIDEO: 0, BOOK: 0, CERTIFICATE: 0, DOCUMENT: 0 };

    for (const item of record?.mediaItems ?? []) {
      counts.ALL += 1;
      counts[archiveCollection(item)] += 1;
    }

    return counts;
  }, [record]);

  useEffect(() => {
    if (activePhotoId && !lightboxIds.has(activePhotoId)) {
      setActivePhotoId(null);
    }
  }, [activePhotoId, lightboxIds]);

  if (error) {
    return (
      <div className="empty-state">
        <strong>{error}</strong>
        <Link className="empty-state-link" href={`/${locale}/search`}>
          {locale === "ar" ? "العودة إلى الأرشيف" : "Return to the archive"}
        </Link>
      </div>
    );
  }

  if (!record) {
    return (
      <div className="record-loading" role="status">
        <span className="record-loading-mark" />
        <strong>{t.common.loading}</strong>
      </div>
    );
  }

  const title = locale === "ar" ? record.displayNameAr : record.displayNameEn ?? record.displayNameAr;
  const category = labels[record.entityType];
  const logoName = record.displayNameEn ?? record.displayNameAr;
  const coverUrl = record.coverMediaId ? usableMediaUrl(mediaUrls[record.coverMediaId]?.url) : undefined;
  const breadcrumbLabel = locale === "ar" ? "الأرشيف" : "Archive";
  const alternateName = locale === "ar" ? record.displayNameEn : record.displayNameAr;
  const region = locale === "ar" ? record.regionAr : record.regionEn ?? record.regionAr;
  const mediaCount = locale === "ar"
    ? `${record.mediaItems.length} ${record.mediaItems.length === 1 ? "مادة أرشيفية" : "مواد أرشيفية"}`
    : `${record.mediaItems.length} ${record.mediaItems.length === 1 ? "archive item" : "archive items"}`;

  return (
    <>
      <header className="record-header">
        <div className="record-identity">
          <nav className="breadcrumb" aria-label={locale === "ar" ? "مسار الصفحة" : "Breadcrumb"}>
            <Link href={`/${locale}`}>{locale === "ar" ? "الرئيسية" : "Home"}</Link>
            <span className="breadcrumb-separator" aria-hidden="true" />
            <Link href={`/${locale}/search?type=${record.entityType}&view=all`}>{category}</Link>
          </nav>
          <span className="record-category">{category}</span>
          <h1>{title}</h1>
          {alternateName ? <p className="record-alternate-name" dir={locale === "ar" ? "ltr" : "rtl"}>{alternateName}</p> : null}
          <div className="record-facts">
            {region ? <span>{region}</span> : null}
            {record.year ? <span>{record.year}</span> : null}
            <span>{mediaCount}</span>
          </div>
        </div>

        <div className="record-logo-mark" aria-label={title}>
          {coverUrl && record.coverMediaId && lightboxIds.has(record.coverMediaId) ? (
            <button
              className="record-logo-button"
              type="button"
              onClick={() => setActivePhotoId(record.coverMediaId ?? null)}
              aria-label={locale === "ar" ? `\u0639\u0631\u0636 ${title} \u0628\u0627\u0644\u062d\u062c\u0645 \u0627\u0644\u0643\u0627\u0645\u0644` : `View ${title} full screen`}
            >
              <img className="record-logo-image" src={coverUrl} alt={title} />
            </button>
          ) : coverUrl ? (
            <img className="record-logo-image" src={coverUrl} alt={title} />
          ) : (
            <span>{logoName}</span>
          )}
        </div>
      </header>

      <div className="record-rule" />

      <div className="media-tabs" role="tablist" aria-label={breadcrumbLabel}>
        {tabOrder.map((tab) => (
          <button
            className={activeTab === tab ? "media-tab active" : "media-tab"}
            key={tab}
            onClick={() => setActiveTab(tab)}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            aria-controls="record-media-panel"
            disabled={tab !== "ALL" && tabCounts[tab] === 0}
          >
            <span>{tabLabel(tab, locale)}</span>
            <small>{tabCounts[tab]}</small>
          </button>
        ))}
      </div>

      {visibleMedia.length > 0 ? (
        <div className="archive-card-grid media-card-grid" id="record-media-panel" role="tabpanel">
          {visibleMedia.map((media) => (
            <RecordMediaCard
              key={media.id}
              locale={locale}
              media={media}
              record={record}
              signed={mediaUrls[media.id]}
              onOpen={lightboxIds.has(media.id) ? () => setActivePhotoId(media.id) : undefined}
            />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <strong>{locale === "ar" ? "لا توجد مواد في هذا القسم" : "No media in this section"}</strong>
          <p>{t.record.partialNotice}</p>
        </div>
      )}

      {activePhotoId ? (
        <PhotoLightbox
          activeId={activePhotoId}
          items={lightboxItems}
          locale={locale}
          onClose={() => setActivePhotoId(null)}
          onSelect={setActivePhotoId}
        />
      ) : null}
    </>
  );
}

function RecordMediaCard({
  locale,
  media,
  record,
  signed,
  onOpen
}: {
  locale: Locale;
  media: PublicMediaItem;
  record: PublicRecord;
  signed: SignedMediaUrl | undefined;
  onOpen?: (() => void) | undefined;
}) {
  const labels = entityLabels[locale];
  const title = locale === "ar" ? media.titleAr : media.titleEn;
  const recordName = locale === "ar" ? record.displayNameAr : record.displayNameEn ?? record.displayNameAr;
  const usableUrl = usableMediaUrl(signed?.url);
  const collection = archiveCollection(media);

  return (
    <article className="archive-list-card media-list-card">
      <div className="media-card-visual">
        {usableUrl ? (
          <MediaPreview collection={collection} kind={media.kind} mimeType={media.mimeType} title={title} url={usableUrl} onOpen={onOpen} locale={locale} />
        ) : (
          <MediaPlaceholder kind={media.kind} title={title} />
        )}
      </div>
      <div className="archive-card-meta">
        <span className="archive-meta-kicker">{tabLabel(collection, locale)}</span>
        <strong>{title}</strong>
        <span className="archive-meta-detail">{recordName} • {labels[record.entityType]}</span>
      </div>
    </article>
  );
}

function archiveCollection(media: PublicMediaItem): Exclude<MediaTab, "ALL"> {
  return media.collection && media.collection !== "LOGO" ? media.collection : media.kind;
}

function MediaPreview({
  collection,
  kind,
  mimeType,
  title,
  url,
  onOpen,
  locale
}: {
  collection: Exclude<MediaTab, "ALL">;
  kind: PublicMediaItem["kind"];
  mimeType?: string | undefined;
  title: string;
  url: string;
  onOpen?: (() => void) | undefined;
  locale: Locale;
}) {
  if (kind === "DOCUMENT" && mimeType === "application/pdf") {
    return <iframe className="media-preview" src={url} title={title} />;
  }

  if (kind === "PHOTO" || mimeType?.startsWith("image/")) {
    const image = <img className={`media-preview${collection === "PHOTO" ? "" : " contain"}`} src={url} alt={title} loading="lazy" decoding="async" />;

    return onOpen ? (
      <button
        className="media-lightbox-trigger"
        type="button"
        onClick={onOpen}
        aria-label={locale === "ar" ? `\u0639\u0631\u0636 ${title} \u0628\u0627\u0644\u062d\u062c\u0645 \u0627\u0644\u0643\u0627\u0645\u0644` : `View ${title} full screen`}
        title={locale === "ar" ? "\u0639\u0631\u0636 \u0627\u0644\u0635\u0648\u0631\u0629" : "View photo"}
      >
        {image}
      </button>
    ) : (
      image
    );
  }

  return <video className="media-preview" src={url} controls preload="metadata" />;
}

function PhotoLightbox({
  activeId,
  items,
  locale,
  onClose,
  onSelect
}: {
  activeId: string;
  items: LightboxItem[];
  locale: Locale;
  onClose: () => void;
  onSelect: (id: string) => void;
}) {
  const lightboxRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const activeIndex = items.findIndex((item) => item.id === activeId);
  const activeItem = items[activeIndex];

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Tab") {
        const buttons = Array.from(lightboxRef.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])") ?? []);
        const firstButton = buttons[0];
        const lastButton = buttons[buttons.length - 1];

        if (firstButton && lastButton) {
          if (event.shiftKey && document.activeElement === firstButton) {
            event.preventDefault();
            lastButton.focus();
          } else if (!event.shiftKey && document.activeElement === lastButton) {
            event.preventDefault();
            firstButton.focus();
          }
        }
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (items.length < 2 || activeIndex < 0) {
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        onSelect(items[(activeIndex - 1 + items.length) % items.length]!.id);
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        onSelect(items[(activeIndex + 1) % items.length]!.id);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeIndex, items, onClose, onSelect]);

  if (!activeItem) {
    return null;
  }

  const closeLabel = locale === "ar" ? "\u0625\u063a\u0644\u0627\u0642 \u0627\u0644\u0635\u0648\u0631\u0629" : "Close photo";
  const previousLabel = locale === "ar" ? "\u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u0633\u0627\u0628\u0642\u0629" : "Previous photo";
  const nextLabel = locale === "ar" ? "\u0627\u0644\u0635\u0648\u0631\u0629 \u0627\u0644\u062a\u0627\u0644\u064a\u0629" : "Next photo";

  function selectOffset(offset: number) {
    onSelect(items[(activeIndex + offset + items.length) % items.length]!.id);
  }

  return (
    <div
      ref={lightboxRef}
      className="photo-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={activeItem.title}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <button ref={closeButtonRef} className="photo-lightbox-close" type="button" onClick={onClose} aria-label={closeLabel} title={closeLabel}>
        &times;
      </button>

      {items.length > 1 ? (
        <button
          className="photo-lightbox-nav photo-lightbox-previous"
          type="button"
          onClick={() => selectOffset(-1)}
          aria-label={previousLabel}
          title={previousLabel}
        >
          <span className="photo-lightbox-chevron" aria-hidden="true" />
        </button>
      ) : null}

      <img className="photo-lightbox-image" src={activeItem.url} alt={activeItem.title} draggable={false} />

      {items.length > 1 ? (
        <button
          className="photo-lightbox-nav photo-lightbox-next"
          type="button"
          onClick={() => selectOffset(1)}
          aria-label={nextLabel}
          title={nextLabel}
        >
          <span className="photo-lightbox-chevron" aria-hidden="true" />
        </button>
      ) : null}

      <div className="photo-lightbox-caption" dir={locale === "ar" ? "rtl" : "ltr"} aria-live="polite">
        <strong>{activeItem.title}</strong>
        <span>{`${activeIndex + 1} / ${items.length}`}</span>
      </div>
    </div>
  );
}

function usableMediaUrl(url: string | undefined) {
  return url && !url.includes("cdn.wathiqa.local") && !url.includes("/placeholder/") ? url : undefined;
}

function isImageMedia(media: PublicMediaItem) {
  return media.kind === "PHOTO" || media.mimeType?.startsWith("image/") === true;
}

function MediaPlaceholder({ kind, title }: { kind: PublicMediaItem["kind"]; title: string }) {
  return (
    <div className={`media-placeholder media-placeholder-${kind.toLocaleLowerCase("en")}`}>
      <span>{title}</span>
    </div>
  );
}

function tabLabel(tab: MediaTab, locale: Locale) {
  const labels: Record<Locale, Record<MediaTab, string>> = {
    ar: {
      ALL: "الكل",
      PHOTO: "الصور",
      VIDEO: "الفيديوهات",
      BOOK: "الكتب",
      CERTIFICATE: "الشهادات",
      DOCUMENT: "المستندات"
    },
    en: {
      ALL: "All",
      PHOTO: "Photos",
      VIDEO: "Videos",
      BOOK: "Books",
      CERTIFICATE: "Certificates",
      DOCUMENT: "Documents"
    }
  };

  return labels[locale][tab];
}
