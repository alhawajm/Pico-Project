"use client";

import { useEffect, useState } from "react";
import { MUSEUM_SCREEN_KINDS, type Locale, type MuseumDisplayHealth, type MuseumDisplayStatus } from "@wathiqa/shared-types";

const emptyDisplays: MuseumDisplayStatus[] = MUSEUM_SCREEN_KINDS.map((screen) => ({ screen, online: false }));

const labels = {
  ar: {
    preview: "معاينة المتحف",
    allConnected: "الشاشات متصلة",
    checking: "جاري فحص الشاشات",
    degraded: "بعض الشاشات غير متصلة",
    displayCount: (online: number) => `${online} من 3 شاشات تعمل`,
    online: "متصلة",
    offline: "غير متصلة",
    names: { document: "الشاشة الأولى - الوثيقة", photo: "الشاشة الثانية - الكتاب", video: "الشاشة الثالثة - الفيديو" }
  },
  en: {
    preview: "Museum preview",
    allConnected: "Displays connected",
    checking: "Checking displays",
    degraded: "Display attention required",
    displayCount: (online: number) => `${online} of 3 displays online`,
    online: "Online",
    offline: "Offline",
    names: { document: "Screen 1 - Document", photo: "Screen 2 - Book", video: "Screen 3 - Video" }
  }
} as const;

export function DisplayStatusClient({ locale, variant, showcase = false }: { locale: Locale; variant: "summary" | "footer"; showcase?: boolean }) {
  const resolvedLocale = locale === "ar" ? "ar" : "en";
  const copy = labels[resolvedLocale];
  const [health, setHealth] = useState<MuseumDisplayHealth | null>(null);
  const [reachable, setReachable] = useState(true);

  useEffect(() => {
    if (showcase) return;
    let cancelled = false;

    async function refresh() {
      try {
        const response = await fetch("/api/museum/displays", { cache: "no-store" });
        if (!response.ok) throw new Error("Display status unavailable");
        const payload = await response.json() as { data: MuseumDisplayHealth };
        if (!cancelled) {
          setHealth(payload.data);
          setReachable(true);
        }
      } catch {
        if (!cancelled) setReachable(false);
      }
    }

    void refresh();
    const interval = window.setInterval(() => void refresh(), 5_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [showcase]);

  const displays = health?.displays ?? emptyDisplays;
  const onlineCount = reachable && health ? displays.filter((display) => display.online).length : 0;
  const isReady = onlineCount === MUSEUM_SCREEN_KINDS.length;

  if (variant === "summary") {
    if (showcase) return <div className="museum-header-status"><strong>{copy.preview}</strong></div>;
    const heading = !health && reachable ? copy.checking : isReady ? copy.allConnected : copy.degraded;
    return (
      <div className={`museum-header-status ${isReady ? "is-online" : "is-degraded"}`} aria-live="polite">
        <span className="museum-live-dot" aria-hidden="true" />
        <strong>{heading}</strong>
        <span>{copy.displayCount(onlineCount)}</span>
      </div>
    );
  }

  return (
    <footer className="console-display-status" aria-label={showcase ? copy.preview : copy.displayCount(onlineCount)} aria-live="polite">
      {MUSEUM_SCREEN_KINDS.map((screen, index) => {
        const display = displays.find((item) => item.screen === screen) ?? { screen, online: false };
        return (
          <span className={showcase ? undefined : display.online ? "is-online" : "is-offline"} key={screen}>
            <b>0{index + 1}</b>
            {!showcase ? <i aria-hidden="true" /> : null}
            <span className="console-display-copy">
              <strong>{copy.names[screen]}</strong>
              {!showcase ? <small>{display.online ? copy.online : copy.offline}</small> : null}
            </span>
          </span>
        );
      })}
    </footer>
  );
}
