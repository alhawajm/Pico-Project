"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, CircleAlert, Eye, FileImage, FileText, FolderOpen, X } from "lucide-react";
import type { Locale } from "@wathiqa/shared-types";
import {
  INTAKE_COLLECTIONS, canUseCollection, collectMediaGroups, groupIsReady,
  type IntakeCollection, type IntakeMedia, type MatchableArchive, type MediaGroup, type SkippedFile
} from "../lib/intake-media";

export function collectionLabel(collection: IntakeCollection, locale: Locale) {
  return (locale === "ar"
    ? { DOCUMENT: "الوثائق", BOOK: "صفحات الكتب", PHOTO: "الصور", VIDEO: "الفيديو" }
    : { DOCUMENT: "Documents", BOOK: "Book pages", PHOTO: "Photos", VIDEO: "Videos" })[collection];
}

export function BulkMediaPicker({ archives, groups, onChange, locale, skipped, onSkipped }: {
  archives: MatchableArchive[]; groups: MediaGroup[]; onChange: (groups: MediaGroup[]) => void; locale: Locale;
  skipped: SkippedFile[]; onSkipped: (files: SkippedFile[]) => void;
}) {
  const ar = locale === "ar";
  const [selected, setSelected] = useState(false);
  const [preview, setPreview] = useState<File | null>(null);
  const [filter, setFilter] = useState<"ALL" | "ATTENTION">("ALL");
  const unresolved = groups.filter((group) => !groupIsReady(group, archives)).length;

  function chooseFiles(files: FileList | null) {
    if (!files?.length) return;
    const result = collectMediaGroups(Array.from(files), archives, groups);
    onChange(result.groups);
    onSkipped([...skipped, ...result.skipped]);
    setSelected(true);
  }

  function update(id: string, changes: Partial<MediaGroup>) {
    onChange(groups.map((group) => group.id === id ? { ...group, ...changes } : group));
  }

  return <section className="bulk-media-picker" aria-labelledby="bulk-media-title">
    <header className="bulk-media-heading">
      <div><h2 id="bulk-media-title">{ar ? "ملفات الأرشيف" : "Archive media"}</h2>
        <p role="status">{groups.length
          ? (ar ? `${groups.reduce((n, group) => n + (group.excluded ? 0 : group.files.length), 0)} ملف · ${unresolved} مجموعة بحاجة إلى تحديد` : `${groups.reduce((n, group) => n + (group.excluded ? 0 : group.files.length), 0)} files · ${unresolved} groups need a choice`)
          : (ar ? "الوثائق · صفحات الكتب · الصور · الفيديو" : "Documents · Book pages · Photos · Videos")}</p></div>
      <div className="bulk-media-choose">
        <label className={`${groups.length ? "admin-secondary" : "admin-primary compact"} file-command`}>
          <FolderOpen size={20} aria-hidden="true" />{ar ? "اختيار مجلد الوسائط" : "Choose media folder"}
          <input aria-label={ar ? "اختيار مجلد الوسائط" : "Choose media folder"} type="file" multiple
            ref={(input) => { input?.setAttribute("webkitdirectory", ""); }}
            onChange={(event) => { chooseFiles(event.target.files); event.target.value = ""; }} />
        </label>
        <label className="bulk-files-alternative file-command">{ar ? "اختيار ملفات منفردة" : "Choose individual files"}
          <input aria-label={ar ? "اختيار ملفات منفردة" : "Choose individual files"} type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.mp4,.mov,.webm"
            onChange={(event) => { chooseFiles(event.target.files); event.target.value = ""; }} />
        </label>
      </div>
    </header>
    {selected && !groups.length ? <p className="admin-error" role="alert">{ar ? "لا توجد ملفات مناسبة في هذا الاختيار." : "No supported media found in this selection."}</p> : null}
    {groups.length ? <div className="bulk-match-filters" role="group" aria-label={ar ? "عرض الملفات" : "Show media"}>
      <button type="button" aria-pressed={filter === "ALL"} onClick={() => setFilter("ALL")}>{ar ? "الكل" : "All"}<span>{groups.length}</span></button>
      <button type="button" aria-pressed={filter === "ATTENTION"} onClick={() => setFilter("ATTENTION")}>{ar ? "بحاجة لتحديد" : "Needs attention"}<span>{unresolved}</span></button>
    </div> : null}
    {filter === "ATTENTION" && !unresolved ? <p className="bulk-matches-clear" role="status"><Check size={18} />{ar ? "تم تحديد جميع الملفات." : "All files have an assignment."}</p> : null}
    <div className="bulk-media-groups">{groups.map((group, index) => {
      const ready = groupIsReady(group, archives);
      if (filter === "ATTENTION" && ready) return null;
      const reason = (ar ? { NAME: "مطابقة بالاسم", NUMBER: "مطابقة برقم الرفع", REFERENCE: "مطابقة بالمرجع", AMBIGUOUS: "أكثر من اسم محتمل", NONE: "لم يتم العثور على اسم", MANUAL: "اختيارك" }
        : { NAME: "Matched by name", NUMBER: "Matched by number", REFERENCE: "Matched by reference", AMBIGUOUS: "Conflicting or duplicate names", NONE: "No name matched", MANUAL: "Assigned by you" })[group.matchReason];
      return <article className={`bulk-media-group${group.excluded ? " excluded" : ""}`} key={group.id}>
      <div className="bulk-folder-name">
        <div className="bulk-group-heading"><FileThumbnail file={group.files[0]!} onClick={() => setPreview(group.files[0]!)} label={ar ? "معاينة الملف" : "Preview file"} />
          <div><strong dir="auto">{group.folder || group.files[0]!.name}</strong><span>{ar ? `${group.files.length} ملف` : `${group.files.length} files`}</span></div>
        </div>
        <span className={`bulk-match-status ${ready ? "matched" : "attention"}`}>{ready ? <Check size={15} /> : <CircleAlert size={15} />}{group.excluded ? (ar ? "لن تتم إضافتها" : "Left out") : !archives.some((archive) => archive.clientId === group.archiveId) && group.matchReason === "MANUAL" ? (ar ? "الاسم غير متاح" : "Name no longer available") : reason}</span>
        <details><summary>{ar ? "عرض الملفات" : "View files"}</summary><ul>{group.files.map((file, fileIndex) =>
          <li key={`${file.name}-${fileIndex}`}><button className="bulk-preview-file" type="button" onClick={() => setPreview(file)}>{file.name}</button></li>)}</ul></details>
      </div>
      <label><span>{ar ? "الاسم" : "Name"}</span><select className="admin-input" aria-label={`${ar ? "اسم المجموعة" : "Name for group"} ${index + 1}`}
        disabled={group.excluded} value={archives.some((archive) => archive.clientId === group.archiveId) ? group.archiveId : ""}
        onChange={(event) => update(group.id, { archiveId: event.target.value, matchReason: "MANUAL" })}>
        <option value="">{ar ? "اختر الاسم" : "Choose a name"}</option>
        {archives.map((archive) => {
          const name = (ar ? archive.displayNameAr : archive.displayNameEn) || archive.displayNameAr || archive.displayNameEn;
          return <option value={archive.clientId} key={archive.clientId}>{archive.serialNumber ? `${archive.serialNumber} - ` : ""}{name}</option>;
        })}
      </select></label>
      <label><span>{ar ? "نوع الملفات" : "Media type"}</span><select className="admin-input" aria-label={`${ar ? "نوع المجموعة" : "Media type for group"} ${index + 1}`}
        disabled={group.excluded} value={group.collection} onChange={(event) => update(group.id, { collection: event.target.value as IntakeCollection | "", collectionChosen: true })}>
        <option value="">{ar ? "اختر النوع" : "Choose a type"}</option>
        {INTAKE_COLLECTIONS.filter((collection) => group.files.every((file) => canUseCollection(file, collection)))
          .map((collection) => <option key={collection} value={collection}>{collectionLabel(collection, locale)}</option>)}
      </select></label>
      <label className="bulk-exclude"><input type="checkbox" checked={group.excluded} onChange={(event) => update(group.id, { excluded: event.target.checked })} />{ar ? "عدم الإضافة" : "Leave out"}</label>
    </article>; })}</div>
    {skipped.length ? <details className="bulk-skipped"><summary>{ar ? `${skipped.length} ملف لم تتم إضافته` : `${skipped.length} files not added`}</summary>
      <ul>{skipped.map((file, index) => <li key={index}><bdi>{file.name}</bdi><span>{(ar
        ? { RAW: "ملف خام أو أصلي", UNSUPPORTED: "نوع غير مدعوم", TOO_LARGE: "أكبر من 250 ميغابايت", EMPTY: "ملف فارغ", DUPLICATE: "تم اختياره مسبقاً" }
        : { RAW: "Raw or original file", UNSUPPORTED: "Unsupported format", TOO_LARGE: "Over 250 MB", EMPTY: "Empty file", DUPLICATE: "Already selected" })[file.reason]}</span></li>)}</ul>
    </details> : null}
    {preview ? <MediaPreview file={preview} locale={locale} onClose={() => setPreview(null)} /> : null}
  </section>;
}

function FileThumbnail({ file, onClick, label }: { file: File; onClick: () => void; label: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!canUseCollection(file, "PHOTO")) return;
    const objectUrl = URL.createObjectURL(file); setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return <button type="button" className="bulk-file-thumbnail" title={label} aria-label={`${label}: ${file.name}`} onClick={onClick}>
    {url ? <img src={url} alt="" loading="lazy" /> : canUseCollection(file, "DOCUMENT") ? <FileText size={24} /> : <FileImage size={24} />}
  </button>;
}

export function ArchiveMediaReview({ archive, locale, onClose, onMovePage }: {
  archive: MatchableArchive & { media: IntakeMedia }; locale: Locale; onClose: () => void; onMovePage: (from: number, to: number) => void;
}) {
  const ar = locale === "ar";
  const [preview, setPreview] = useState<File | null>(null);
  const title = (ar ? archive.displayNameAr : archive.displayNameEn) || archive.displayNameAr;
  return <dialog className="bulk-file-preview bulk-archive-preview" aria-label={title} ref={(dialog) => { if (dialog && !dialog.open) dialog.showModal(); }}
    onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <header><strong dir="auto"><bdi>{archive.serialNumber}</bdi> · {title}</strong><button className="intake-icon-button" type="button" autoFocus aria-label={ar ? "إغلاق" : "Close"} title={ar ? "إغلاق" : "Close"} onClick={onClose}><X size={22} /></button></header>
    {INTAKE_COLLECTIONS.filter((collection) => archive.media[collection].length).map((collection) => <section className="bulk-review-collection" key={collection}>
      <h3>{collectionLabel(collection, locale)} <span>{archive.media[collection].length}</span></h3>
      <ol className="bulk-review-files">{archive.media[collection].map((file, index) => <li key={`${file.name}-${index}`}>
        <FileThumbnail file={file} onClick={() => setPreview(file)} label={ar ? "معاينة الملف" : "Preview file"} />
        <button className="bulk-preview-file" type="button" onClick={() => setPreview(file)}><Eye size={15} /><bdi>{file.name}</bdi></button>
        {collection === "BOOK" ? <div className="bulk-page-order"><span>{index + 1}</span>
          <button className="intake-icon-button" type="button" disabled={index === 0} title={ar ? "نقل الصفحة للأعلى" : "Move page earlier"} aria-label={`${ar ? "نقل الصفحة للأعلى" : "Move page earlier"}: ${file.name}`} onClick={() => onMovePage(index, index - 1)}><ArrowUp size={16} /></button>
          <button className="intake-icon-button" type="button" disabled={index === archive.media.BOOK.length - 1} title={ar ? "نقل الصفحة للأسفل" : "Move page later"} aria-label={`${ar ? "نقل الصفحة للأسفل" : "Move page later"}: ${file.name}`} onClick={() => onMovePage(index, index + 1)}><ArrowDown size={16} /></button>
        </div> : null}
      </li>)}</ol>
    </section>)}
    {preview ? <MediaPreview file={preview} locale={locale} onClose={() => setPreview(null)} /> : null}
  </dialog>;
}

function MediaPreview({ file, locale, onClose }: { file: File; locale: Locale; onClose: () => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => { const objectUrl = URL.createObjectURL(file); setUrl(objectUrl); return () => URL.revokeObjectURL(objectUrl); }, [file]);
  return <dialog className="bulk-file-preview" aria-label={file.name} ref={(dialog) => { if (dialog && !dialog.open) dialog.showModal(); }}
    onCancel={(event) => { event.preventDefault(); event.stopPropagation(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <header><strong dir="auto">{file.name}</strong><button className="intake-icon-button" type="button" autoFocus aria-label={locale === "ar" ? "إغلاق" : "Close"} title={locale === "ar" ? "إغلاق" : "Close"} onClick={onClose}><X size={22} /></button></header>
    {url ? (canUseCollection(file, "PHOTO") ? <img src={url} alt={file.name} /> : canUseCollection(file, "VIDEO")
      ? <video src={url} controls /> : <iframe src={url} title={file.name} />) : null}
  </dialog>;
}
