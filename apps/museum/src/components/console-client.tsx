"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { entityLabels, getMessages } from "@wathiqa/i18n";
import type { Locale, MuseumSessionState, SearchResult } from "@wathiqa/shared-types";
import { apiClient } from "../lib/api";
import { getBookPages, MuseumBookReader } from "./museum-book-reader";

export function ConsoleClient({ locale }: { locale: Locale }) {
  const t = getMessages(locale);
  const labels = entityLabels[locale];
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [status, setStatus] = useState(t.museum.attractSubtitle);
  const [activeSession, setActiveSession] = useState<MuseumSessionState | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;

    async function refreshSession() {
      try {
        const response = await apiClient.getMuseumSession();
        if (!cancelled) setActiveSession(response.data);
      } catch {
        // Search remains usable while a later refresh restores the live session indicator.
      }
    }

    void refreshSession();
    const interval = window.setInterval(() => void refreshSession(), 2_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      setStatus(t.museum.attractSubtitle);
      return;
    }

    const handle = window.setTimeout(() => {
      startTransition(() => {
        void apiClient
          .search(query, "ALL", { locale, limit: 6 })
          .then((response) => {
            setResults(response.data);
            setStatus(response.data.length > 0 ? t.search.resultsLabel : t.common.noResults);
          })
          .catch(() => {
            setResults([]);
            setStatus(t.common.connectionUnavailable);
          });
      });
    }, 260);

    return () => window.clearTimeout(handle);
  }, [query, t.common.connectionUnavailable, t.common.noResults, t.museum.attractSubtitle, t.search.resultsLabel]);

  async function selectRecord(record: SearchResult) {
    setStatus(t.museum.sendingToScreens);
    try {
      const response = await fetch("/api/museum/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ recordId: record.recordId })
      });
      if (!response.ok) throw new Error("Museum control failed");
      const payload = await response.json() as { data: MuseumSessionState };
      setActiveSession(payload.data);
      setResults([]);
      setStatus(t.museum.sentToScreens);
    } catch {
      setStatus(t.common.connectionUnavailable);
    }
  }

  async function clearSession() {
    try {
      const response = await fetch("/api/museum/session", { method: "DELETE" });
      if (!response.ok) throw new Error("Museum control failed");
      setQuery("");
      setResults([]);
      setActiveSession(null);
      setStatus(t.museum.attractSubtitle);
    } catch {
      setStatus(t.common.connectionUnavailable);
    }
  }

  const bookPages = useMemo(
    () => getBookPages(activeSession?.record?.mediaItems ?? []),
    [activeSession?.record?.mediaItems]
  );
  const activeRecordName = activeSession?.record
    ? locale === "ar"
      ? activeSession.record.displayNameAr
      : activeSession.record.displayNameEn ?? activeSession.record.displayNameAr
    : "";
  const showBookControl = results.length === 0
    && activeSession?.mode === "REVEAL"
    && Boolean(activeSession.record);
  const changeBookPage = useCallback(async (bookPageIndex: number) => {
    const response = await fetch("/api/museum/session", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ bookPageIndex })
    });
    if (!response.ok) throw new Error("Museum book control failed");
    const payload = await response.json() as { data: MuseumSessionState };
    setActiveSession(payload.data);
  }, []);

  return (
    <div className="console-form">
      <div className="console-search-control">
        <span className="console-search-icon" aria-hidden="true" />
        <input
          className="console-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.museum.consolePlaceholder}
          autoFocus
          autoComplete="off"
          aria-label={t.museum.consoleTitle}
        />
      </div>
      <p className="console-status" aria-live="polite">
        {isPending ? t.common.loading : status}
      </p>
      {results.length > 0 ? (
        <div className="console-results">
          {results.map((record) => {
            const name = locale === "ar" ? record.displayNameAr : record.displayNameEn ?? record.displayNameAr;
            const region = locale === "ar" ? record.regionAr : record.regionEn;

            return (
              <button key={record.recordId} onClick={() => void selectRecord(record)} type="button">
                <strong>{name}</strong>
                <span>
                  {[labels[record.entityType], region, record.year].filter(Boolean).join(` ${t.common.separator} `)}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
      {showBookControl && activeSession?.record ? (
        <section className="console-book-control" aria-label={t.museum.screenBook}>
          <div className="console-book-heading">
            <div className="console-book-heading-copy">
              <span>{t.museum.screenBook}</span>
              <strong>{activeRecordName}</strong>
            </div>
            <button
              className="console-clear console-clear-inline"
              onClick={() => void clearSession()}
              type="button"
            >
              <span className="console-loop-icon" aria-hidden="true" />
              <span>{t.museum.returnToAttract}</span>
            </button>
          </div>
          <MuseumBookReader
            locale={locale}
            pages={bookPages}
            pageIndex={activeSession.bookPageIndex ?? 0}
            recordName={activeRecordName}
            variant="console"
            onPageChange={changeBookPage}
          />
          <p className="console-book-hint">{t.museum.bookSwipeHint}</p>
        </section>
      ) : null}
      {!showBookControl ? (
        <button className="console-clear" onClick={() => void clearSession()} type="button">
          <span className="console-loop-icon" aria-hidden="true" />
          <span>{t.museum.returnToAttract}</span>
        </button>
      ) : null}
    </div>
  );
}
