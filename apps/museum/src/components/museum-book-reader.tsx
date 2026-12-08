"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import type { PageFlip } from "page-flip";
import type { Locale, PublicMediaItem } from "@wathiqa/shared-types";
import { apiClient } from "../lib/api";
import { bookKeyStep, bookLeaves, bookPageSize, bookPointer, leafForScan, type BookDisplayProfile } from "../lib/book-layout";

interface MuseumBookReaderProps {
  locale: Locale;
  pages: PublicMediaItem[];
  pageIndex: number;
  recordName: string;
  variant: "display" | "console";
  profile?: BookDisplayProfile;
  onPageChange: (pageIndex: number) => Promise<void>;
}
type Source = { url: string; expiresAt: number };
type Turn = { target: number; previous: number; local: boolean };

export function MuseumBookReader(props: MuseumBookReaderProps) {
  const pages = useMemo(() => [...props.pages].sort((a, b) => (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER)), [props.pages]);
  const key = `${props.locale}:${props.profile ?? "standard"}:${pages.map((page) => `${page.id}:${page.sortOrder}`).join("|")}`;
  return <BookReader key={key} {...props} pages={pages} />;
}

function BookReader({ locale, pages: initialPages, pageIndex, recordName, variant, onPageChange, profile = "standard" }: MuseumBookReaderProps) {
  // Session polling supplies fresh objects. Only a different book key should rebuild the engine.
  const [pages] = useState(initialPages);
  const rtl = locale === "ar";
  const maximumIndex = Math.max(0, pages.length - 1);
  const controlledIndex = Math.min(Math.max(0, pageIndex), maximumIndex);
  const [visibleIndex, setVisibleIndex] = useState(controlledIndex);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [turnState, setTurnState] = useState("read");
  const [error, setError] = useState(false);
  const [retryRevision, setRetryRevision] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<PageFlip | null>(null);
  const sources = useRef(new Map<number, Source>());
  const pendingSources = useRef(new Map<number, Promise<Source | undefined>>());
  const images = useRef(new Map<number, HTMLImageElement[]>());
  const alive = useRef(false);
  const intent = useRef<Turn | null>(null);
  const retryTarget = useRef<{ index: number; local: boolean } | null>(null);
  const visible = useRef(controlledIndex);
  const pendingWrite = useRef(false);
  const pendingLoad = useRef(false);
  const reducedMotion = useRef(false);
  const onChange = useRef(onPageChange);
  onChange.current = onPageChange;
  const onFlip = useRef<(leaf: number) => void>(() => {});
  const pointer = useRef<{ id: number; x: number; y: number; target: number; folding: boolean } | null>(null);
  const leaves = useMemo(() => bookLeaves(pages.length, rtl), [pages.length, rtl]);
  const busy = !ready || loading || saving || turnState !== "read";
  const copy = rtl ? {
    book: "الكتاب", page: "الصفحة", previous: "الصفحة السابقة", next: "الصفحة التالية",
    unavailable: "لا تتوفر صفحات كتاب لهذا السجل", failed: "تعذر عرض الصفحة. أعد المحاولة.", retry: "إعادة المحاولة"
  } : {
    book: "Archive book", page: "Page", previous: "Previous page", next: "Next page",
    unavailable: "No book pages are available for this record", failed: "This page could not be shown. Please try again.", retry: "Try again"
  };

  const loadSource = useCallback(async (index: number): Promise<Source | undefined> => {
    if (!pages[index]) return undefined;
    const cached = sources.current.get(index);
    if (cached && cached.expiresAt > Date.now() + 30_000) return cached;
    const pending = pendingSources.current.get(index);
    if (pending) return pending;
    const request = apiClient.getMediaUrl(pages[index]!.id).then(async (response) => {
      await preloadBookPage(response.data.url);
      const source = { url: response.data.url, expiresAt: new Date(response.data.expiresAt).getTime() };
      if (!alive.current) return undefined;
      sources.current.set(index, source);
      for (const image of images.current.get(index) ?? []) image.src = source.url;
      return source;
    }).catch(() => undefined).finally(() => pendingSources.current.delete(index));
    pendingSources.current.set(index, request);
    return request;
  }, [pages]);

  onFlip.current = (leafIndex) => {
    if (!alive.current) return;
    const index = leaves[leafIndex]?.mediaIndex ?? 0;
    visible.current = index;
    setVisibleIndex(index);
    const turn = intent.current;
    if (!turn?.local || index === turn.previous) return;
    intent.current = null;
    pendingWrite.current = true;
    setSaving(true);
    void onChange.current(index).catch(() => {
      if (!alive.current) return;
      engine.current?.turnToPage(leafForScan(turn.previous));
      visible.current = turn.previous;
      setVisibleIndex(turn.previous);
      retryTarget.current = { index, local: true };
      setError(true);
    }).finally(() => {
      if (!alive.current) return;
      pendingWrite.current = false;
      setSaving(false);
    });
  };

  useEffect(() => {
    alive.current = true;
    let cancelled = false;
    let flip: PageFlip | null = null;
    let resize: ResizeObserver | undefined;
    const mount = host.current;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => {
      reducedMotion.current = motionQuery.matches;
      if (flip) flip.getSettings().flippingTime = motionQuery.matches ? 1 : 850;
    };
    updateMotion();
    motionQuery.addEventListener("change", updateMotion);
    if (!mount || !pages.length) return () => { alive.current = false; motionQuery.removeEventListener("change", updateMotion); };

    async function initialize() {
      setError(false);
      setReady(false);
      const { PageFlip: Engine } = await import("page-flip");
      const source = await loadSource(visible.current);
      if (cancelled) return;
      if (!source) { setError(true); return; }
      const root = document.createElement("div");
      root.className = "museum-book-engine";
      root.dir = "ltr";
      const elements = leaves.map((leaf) => {
        const element = document.createElement("div");
        element.className = "museum-book-leaf";
        element.dataset.density = leaf.hard ? "hard" : "soft";
        element.dataset.scanIndex = String(leaf.mediaIndex);
        const surface = document.createElement("div");
        surface.className = `museum-book-leaf-surface half-${leaf.half}`;
        const image = document.createElement("img");
        image.className = "museum-book-page-image";
        image.alt = `${recordName}, ${copy.page} ${leaf.mediaIndex + 1}`;
        image.draggable = false;
        const cached = sources.current.get(leaf.mediaIndex);
        if (cached) image.src = cached.url;
        const pageImages = images.current.get(leaf.mediaIndex) ?? [];
        images.current.set(leaf.mediaIndex, [...pageImages, image]);
        surface.appendChild(image);
        element.appendChild(surface);
        return element;
      });
      mount!.appendChild(root);
      if (pages.length === 1) {
        root.classList.add("single-scan");
        root.appendChild(elements[0]!);
        setReady(true);
        return;
      }
      flip = new Engine(root, {
        ...bookPageSize(profile), size: "stretch", minWidth: 1, minHeight: 1,
        maxWidth: 2400, maxHeight: 3360, autoSize: false, usePortrait: false,
        showCover: true, drawShadow: !reducedMotion.current, maxShadowOpacity: 0.32,
        flippingTime: reducedMotion.current ? 1 : 850, useMouseEvents: false,
        showPageCorners: false, mobileScrollSupport: false, startPage: leafForScan(visible.current)
      });
      engine.current = flip;
      flip.on("flip", (event) => { if (!cancelled) onFlip.current(event.data); });
      flip.on("changeState", (event) => {
        if (cancelled) return;
        setTurnState(event.data);
        if (event.data === "read") intent.current = null;
      });
      flip.loadFromHTML(elements);
      resize = new ResizeObserver(() => {
        if (!cancelled && flip?.getState() === "read") flip.update();
      });
      resize.observe(mount!);
      setReady(true);
    }
    void initialize().catch(() => { if (!cancelled) setError(true); });
    return () => {
      cancelled = true;
      alive.current = false;
      resize?.disconnect();
      motionQuery.removeEventListener("change", updateMotion);
      flip?.destroy();
      engine.current = null;
      images.current.clear();
      mount.replaceChildren();
    };
  }, [leaves, loadSource, pages, profile, retryRevision]);

  useEffect(() => {
    if (!ready) return;
    void loadSource(visibleIndex - 1);
    void loadSource(visibleIndex + 1);
  }, [ready, visibleIndex, loadSource]);

  const goToPage = useCallback(async (index: number, local = true) => {
    const flip = engine.current;
    if (!alive.current || !flip || pendingWrite.current || pendingLoad.current || flip.getState() !== "read"
      || index === visible.current || index < 0 || index > maximumIndex) return;
    pendingLoad.current = true;
    setLoading(true);
    setError(false);
    const source = await loadSource(index);
    pendingLoad.current = false;
    if (!alive.current) return;
    setLoading(false);
    if (!source) { retryTarget.current = { index, local }; setError(true); return; }
    intent.current = { target: index, previous: visible.current, local };
    if (reducedMotion.current) { flip.turnToPage(leafForScan(index)); intent.current = null; }
    else flip.flip(leafForScan(index), "bottom");
  }, [loadSource, maximumIndex]);

  useEffect(() => {
    if (ready && !busy && !error && controlledIndex !== visible.current) void goToPage(controlledIndex, false);
  }, [controlledIndex, ready, busy, error, goToPage]);

  const handleArrow = useCallback((key: string) => {
    const step = bookKeyStep(key, rtl);
    if (step !== null) { void goToPage(visible.current + step); return true; }
    return false;
  }, [goToPage, rtl]);

  useEffect(() => {
    if (variant !== "display") return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || (event.target as HTMLElement)?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (handleArrow(event.key)) event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleArrow, variant]);

  function point(event: { clientX: number; clientY: number }) {
    const bounds = engine.current!.getUI().getDistElement().getBoundingClientRect();
    return bookPointer(event.clientX, event.clientY, bounds, rtl);
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (busy || !event.isPrimary || event.button !== 0 || !engine.current) return;
    const pos = point(event);
    const bounds = engine.current.getBoundsRect();
    const target = visible.current + (pos.x > bounds.left + bounds.width / 2 ? 1 : -1);
    if (target < 0 || target > maximumIndex) return;
    pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY, target, folding: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = pointer.current;
    const flip = engine.current;
    if (!start || start.id !== event.pointerId || !flip) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (!start.folding && Math.abs(dy) > Math.abs(dx) + 12) { pointer.current = null; return; }
    if (!start.folding && Math.abs(dx) > 8 && sources.current.has(start.target) && !reducedMotion.current) {
      start.folding = true;
      intent.current = { previous: visible.current, target: start.target, local: true };
      flip.startUserTouch(point({ clientX: start.x, clientY: start.y }));
    }
    if (start.folding) { event.preventDefault(); flip.userMove(point(event), true); }
  }

  function pointerEnd(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const start = pointer.current;
    pointer.current = null;
    const flip = engine.current;
    if (!start || start.id !== event.pointerId || !flip) return;
    if (start.folding) {
      if (cancelled) {
        intent.current = null;
        flip.getFlipController().fold(point({ clientX: start.x, clientY: start.y }));
      }
      flip.userStop(point(event));
    } else if (!cancelled) {
      const dx = event.clientX - start.x, dy = event.clientY - start.y;
      if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.25) void goToPage(visible.current + ((rtl ? dx > 0 : dx < 0) ? 1 : -1));
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (handleArrow(event.key)) { event.preventDefault(); event.stopPropagation(); }
  }

  if (!pages.length) return <div className={`museum-book-empty museum-book-empty-${variant}`}><strong>{copy.book}</strong><p>{copy.unavailable}</p></div>;

  const Previous = rtl ? ArrowRight : ArrowLeft;
  const Next = rtl ? ArrowLeft : ArrowRight;
  return <div className={`museum-book-reader museum-book-reader-${variant}`} data-book-profile={profile} data-page-index={visibleIndex} data-turn-state={turnState} aria-busy={loading || saving}>
    <div className="museum-book-viewport" role="group" tabIndex={0} aria-label={`${copy.book}: ${recordName}`}
      onKeyDown={keyDown} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd}
      onPointerCancel={(event) => pointerEnd(event, true)}>
      <div className="museum-book-mount" ref={host} data-rtl={rtl} />
      {!ready && !error ? <span className="museum-book-loading" aria-label={copy.page} /> : null}
    </div>
    <footer className="museum-book-footer">
      <button className="museum-book-nav museum-book-nav-previous" type="button" title={copy.previous} aria-label={copy.previous} disabled={visibleIndex === 0 || busy} onClick={() => void goToPage(visible.current - 1)}><Previous aria-hidden="true" /></button>
      <div className="museum-book-caption" aria-live="polite"><strong>{recordName}</strong><span>{copy.page} <b>{visibleIndex + 1}</b> / {pages.length}</span></div>
      <button className="museum-book-nav museum-book-nav-next" type="button" title={copy.next} aria-label={copy.next} disabled={visibleIndex === maximumIndex || busy} onClick={() => void goToPage(visible.current + 1)}><Next aria-hidden="true" /></button>
    </footer>
    {error ? <div className="museum-book-error" role="alert"><span>{copy.failed}</span><button type="button" onClick={() => {
      if (!ready) setRetryRevision((n) => n + 1);
      else if (retryTarget.current) void goToPage(retryTarget.current.index, retryTarget.current.local);
    }}><RotateCcw size={18} aria-hidden="true" />{copy.retry}</button></div> : null}
  </div>;
}

export function getBookPages(mediaItems: PublicMediaItem[]) {
  return mediaItems.filter((item) => item.collection === "BOOK" && item.status === "READY");
}

function preloadBookPage(url: string) {
  return new Promise<void>((resolve, reject) => {
    const image = new window.Image();
    const timeout = window.setTimeout(() => finish(false), 8_000);
    function finish(success: boolean) {
      window.clearTimeout(timeout);
      image.onload = null;
      image.onerror = null;
      if (success) resolve(); else reject(new Error("Book scan unavailable"));
    }
    image.onload = () => finish(image.naturalWidth > 0);
    image.onerror = () => finish(false);
    image.src = url;
    if (image.complete) finish(image.naturalWidth > 0);
  });
}
