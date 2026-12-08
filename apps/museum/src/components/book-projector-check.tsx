"use client";

import Link from "next/link";
import { useEffect, useState, type PointerEvent } from "react";
import { ArrowLeft, ArrowRight, Crosshair, Maximize, RotateCcw } from "lucide-react";
import type { Locale } from "@wathiqa/shared-types";

export function BookProjectorCheck({ locale }: { locale: Locale }) {
  const ar = locale === "ar";
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [counts, setCounts] = useState({ touch: 0, mouse: 0, pen: 0, keyboard: 0 });
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [key, setKey] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    const resize = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    resize();
    const keyboard = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || (event.target as HTMLElement)?.closest("button, a")) return;
      setKey(event.key);
      setCounts((current) => ({ ...current, keyboard: current.keyboard + 1 }));
      if (["ArrowLeft", "ArrowRight", "PageUp", "PageDown", " "].includes(event.key)) event.preventDefault();
    };
    window.addEventListener("resize", resize);
    window.addEventListener("keydown", keyboard);
    return () => { window.removeEventListener("resize", resize); window.removeEventListener("keydown", keyboard); };
  }, []);

  function point(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    setPosition({ x: (event.clientX - box.left) / box.width * 100, y: (event.clientY - box.top) / box.height * 100 });
  }

  const Next = ar ? ArrowLeft : ArrowRight;
  return <section className="projector-check" aria-labelledby="projector-check-title">
    <header><div><h1 id="projector-check-title">{ar ? "فحص شاشة الكتاب" : "Book display check"}</h1>
      <p><bdi>1280 × 800 · 16:10</bdi><span>{ar ? "مقاس المحتوى" : "Artwork size"}</span></p></div>
      <div className="projector-check-actions">
        <button type="button" title={ar ? "ملء الشاشة" : "Full screen"} aria-label={ar ? "ملء الشاشة" : "Full screen"} onClick={() => {
          setError(false);
          if (!document.documentElement.requestFullscreen) { setError(true); return; }
          void document.documentElement.requestFullscreen().catch(() => setError(true));
        }}><Maximize size={22} /></button>
        <button type="button" title={ar ? "إعادة الفحص" : "Reset check"} aria-label={ar ? "إعادة الفحص" : "Reset check"} onClick={() => { setCounts({ touch: 0, mouse: 0, pen: 0, keyboard: 0 }); setPosition(null); setKey(""); }}><RotateCcw size={22} /></button>
        <Link href={`/${locale}/display/photo?profile=chariot`}>{ar ? "فتح الكتاب" : "Open book"}<Next size={20} /></Link>
      </div>
    </header>
    <div className="projector-check-surface" role="group" tabIndex={0} aria-label={ar ? "منطقة فحص الإدخال" : "Input test surface"}
      onPointerMove={point} onPointerDown={(event) => {
        event.currentTarget.focus(); point(event);
        const type = event.pointerType;
        if (type === "mouse" || type === "touch" || type === "pen") setCounts((current) => ({ ...current, [type]: current[type] + 1 }));
      }}>
      <span className="projector-check-left">{ar ? "يسار" : "Left"}</span><span className="projector-check-right">{ar ? "يمين" : "Right"}</span>
      <span className="projector-check-spine" aria-hidden="true" />
      {position ? <Crosshair className="projector-input-point" size={32} style={{ left: `${position.x}%`, top: `${position.y}%` }} aria-hidden="true" /> : null}
    </div>
    <dl className="projector-check-readings" aria-live="polite">
      <div><dt>{ar ? "لمس" : "Touch"}</dt><dd data-input-count="touch">{counts.touch}</dd></div>
      <div><dt>{ar ? "فأرة" : "Mouse"}</dt><dd data-input-count="mouse">{counts.mouse}</dd></div>
      <div><dt>{ar ? "قلم" : "Pen"}</dt><dd data-input-count="pen">{counts.pen}</dd></div>
      <div><dt>{ar ? "لوحة المفاتيح" : "Keyboard"}</dt><dd data-input-count="keyboard">{counts.keyboard}<small dir="ltr">{key}</small></dd></div>
      <div><dt>{ar ? "نافذة المتصفح" : "Browser viewport"}</dt><dd><bdi>{size.width} × {size.height}</bdi></dd></div>
    </dl>
    {error ? <p className="projector-check-error" role="alert">{ar ? "تعذر تفعيل ملء الشاشة من المتصفح." : "The browser could not enter full screen."}</p> : null}
  </section>;
}
