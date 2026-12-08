"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Download, Eye } from "lucide-react";
import {
  ENTITY_TYPES,
  type BulkMediaManifestItem,
  type BulkMediaUploadReport,
  type EntityType,
  type IngestBatchReport,
  type IngestManifestRecord,
  type Locale
} from "@wathiqa/shared-types";
import { apiClient } from "../lib/api";
import { ArchiveMediaReview, BulkMediaPicker, collectionLabel } from "./bulk-media-picker";
import { numberDrafts, uploadNumberKey, validUploadNumber } from "../lib/intake-numbers";
import {
  INTAKE_COLLECTIONS, attachMediaGroups, canUseCollection, compareBookFiles, emptyIntakeMedia,
  fileIdentity, fileProblem, groupIsReady, mediaKind, rematchMediaGroups, uploadChunks,
  type IntakeCollection, type IntakeMedia, type MediaGroup, type SkippedFile
} from "../lib/intake-media";

type IntakeMode = "SINGLE" | "MULTIPLE";
type IntakeStage = "CHECKING" | "CREATING" | "UPLOADING" | null;

type ArchiveDraft = {
  clientId: string;
  externalKey: string;
  serialNumber: string;
  entityType: EntityType;
  displayNameAr: string;
  displayNameEn: string;
  regionAr: string;
  regionEn: string;
  year: string;
  media: IntakeMedia;
};

type IntakeResult = {
  ingest: IngestBatchReport;
  media?: BulkMediaUploadReport;
  namesByKey: Record<string, string>;
};

type PendingCommit = {
  source: string;
  records: IngestManifestRecord[];
  drafts: ArchiveDraft[];
};

export function IngestClient({ locale }: { locale: Locale }) {
  const labels = useMemo(() => getLabels(locale), [locale]);
  const [mode, setMode] = useState<IntakeMode>("SINGLE");
  const [singleDraft, setSingleDraft] = useState<ArchiveDraft>(() => createDraft());
  const [bulkDrafts, setBulkDrafts] = useState<ArchiveDraft[]>([]);
  const [usedUploadNumbers, setUsedUploadNumbers] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [stage, setStage] = useState<IntakeStage>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [validation, setValidation] = useState<Record<string, string[]>>({});
  const [result, setResult] = useState<IntakeResult | null>(null);
  const [pendingCommit, setPendingCommit] = useState<PendingCommit | null>(null);
  const [history, setHistory] = useState<IngestBatchReport[]>([]);
  const [bulkStep, setBulkStep] = useState<1 | 2 | 3>(1);
  const [mediaGroups, setMediaGroups] = useState<MediaGroup[]>([]);
  const [skippedFiles, setSkippedFiles] = useState<SkippedFile[]>([]);
  const [readingSpreadsheet, setReadingSpreadsheet] = useState(false);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [bookOrders, setBookOrders] = useState<Record<string, string[]>>({});

  useEffect(() => {
    void apiClient.getIngestBatches().then((response) => setHistory(response.data)).catch(() => setHistory([]));
  }, []);

  useEffect(() => {
    if (!editingId) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !stage) setEditingId(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [editingId, stage]);

  const editingDraft = bulkDrafts.find((draft) => draft.clientId === editingId);
  const unresolvedGroups = mediaGroups.filter((group) => !groupIsReady(group, bulkDrafts)).length;
  const reviewDrafts = useMemo(() => {
    if (unresolvedGroups) return bulkDrafts;
    return attachMediaGroups(bulkDrafts, mediaGroups).map((draft) => {
      const order = bookOrders[draft.clientId];
      if (!order) return draft;
      const position = (file: File) => { const index = order.indexOf(fileIdentity(file)); return index < 0 ? order.length : index; };
      return { ...draft, media: { ...draft.media, BOOK: [...draft.media.BOOK].sort((a, b) => position(a) - position(b)) } };
    });
  }, [bulkDrafts, mediaGroups, unresolvedGroups, bookOrders]);
  const activeDrafts = mode === "SINGLE" ? [singleDraft] : reviewDrafts;
  const previewDraft = reviewDrafts.find((draft) => draft.clientId === previewId);
  const totalMedia = activeDrafts.reduce((total, draft) => total + mediaCount(draft), 0);
  const busy = stage !== null || readingSpreadsheet;
  const committed = result?.ingest.mode === "COMMIT";

  function invalidateReview() {
    setReviewConfirmed(false);
    setResult(null);
    setPendingCommit(null);
  }

  function changeGroups(groups: MediaGroup[]) {
    setMediaGroups(groups);
    setBookOrders({});
    invalidateReview();
  }

  function continueBulk() {
    setError(null);
    invalidateReview();
    if (bulkStep === 1) {
      const errors = validateDrafts(bulkDrafts, labels, true);
      setValidation(errors);
      if (Object.keys(errors).length) { setEditingId(Object.keys(errors)[0] ?? null); return; }
      if (!bulkDrafts.length) return;
      setMediaGroups(rematchMediaGroups(mediaGroups, bulkDrafts));
      setBulkStep(2);
    } else if (bulkStep === 2 && !unresolvedGroups) {
      setBulkStep(3);
    }
  }

  function switchMode(nextMode: IntakeMode) {
    invalidateReview();
    setMode(nextMode);
    setError(null);
    setImportError(null);
    setValidation({});
    setResult(null);
    setPendingCommit(null);
  }

  function updateSingle(next: ArchiveDraft) {
    setSingleDraft(next);
    setValidation((current) => omitKey(current, next.clientId));
    setResult(null);
    setPendingCommit(null);
  }

  function updateBulk(next: ArchiveDraft) {
    invalidateReview();
    setUsedUploadNumbers((current) => [...new Set([...current, next.serialNumber])]);
    setBulkDrafts((current) => current.map((draft) => draft.clientId === next.clientId ? next : draft));
    setValidation((current) => omitKey(current, next.clientId));
    setResult(null);
    setPendingCommit(null);
  }

  function addBulkDraft() {
    const draft = createDraft();
    const numbered = numberDrafts(bulkDrafts, [draft], usedUploadNumbers);
    setBulkDrafts(numbered);
    setUsedUploadNumbers((current) => [...new Set([...current, ...numbered.map((row) => row.serialNumber)])]);
    invalidateReview();
    setEditingId(draft.clientId);
    setResult(null);
    setPendingCommit(null);
  }

  function removeBulkDraft(clientId: string) {
    invalidateReview();
    setBulkDrafts((current) => current.filter((draft) => draft.clientId !== clientId));
    setValidation((current) => omitKey(current, clientId));
    setResult(null);
    setPendingCommit(null);
  }

  async function importSpreadsheet(file: File | undefined) {
    if (!file) return;
    invalidateReview();
    setImportError(null);
    setResult(null);
    setPendingCommit(null);
    setReadingSpreadsheet(true);
    try {
      const rows = file.name.toLocaleLowerCase("en").endsWith(".xlsx")
        ? await readExcelRows(file)
        : parseCsvRows(await file.text());
      const imported = spreadsheetRowsToDrafts(rows, labels);
      const numbered = numberDrafts(bulkDrafts, imported, usedUploadNumbers);
      setBulkDrafts(numbered);
      setUsedUploadNumbers((current) => [...new Set([...current, ...numbered.map((row) => row.serialNumber)])]);
    } catch (caught) {
      setImportError(caught instanceof Error ? caught.message : labels.importFailed);
    } finally {
      setReadingSpreadsheet(false);
    }
  }

  async function submitArchives() {
    if (busy || committed || (mode === "MULTIPLE" && (!reviewConfirmed || bulkStep !== 3 || unresolvedGroups))) return;
    const drafts = activeDrafts;
    const errors = validateDrafts(drafts, labels, mode === "MULTIPLE");
    setValidation(errors);
    setError(null);
    setResult(null);
    setPendingCommit(null);

    if (drafts.length === 0) {
      setError(labels.noArchives);
      return;
    }
    if (Object.keys(errors).length > 0) {
      setError(labels.fixHighlighted);
      if (mode === "MULTIPLE") { setBulkStep(1); setReviewConfirmed(false); setEditingId(Object.keys(errors)[0] ?? null); }
      return;
    }

    try {
      const source = `admin-form-${new Date().toISOString()}`;
      const records = drafts.map(toManifestRecord);
      setStage("CHECKING");
      const dryRun = await apiClient.dryRunIngestBatch({ source, records });
      if (dryRun.data.totals.failed > 0) {
        setResult({ ingest: dryRun.data, namesByKey: namesFor(drafts) });
        throw new Error(labels.validationFailed);
      }

      if (dryRun.data.totals.warnings > 0) {
        setPendingCommit({ source, records, drafts });
        setResult({ ingest: dryRun.data, namesByKey: namesFor(drafts) });
        return;
      }
      await commitArchives({ source, records, drafts });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.saveFailed);
    } finally {
      setStage(null);
      setUploadProgress(null);
    }
  }

  async function confirmWarnings() {
    if (!pendingCommit || busy || (mode === "MULTIPLE" && !reviewConfirmed)) return;
    setError(null);
    try {
      await commitArchives(pendingCommit);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.saveFailed);
    } finally {
      setStage(null);
      setUploadProgress(null);
    }
  }

  async function commitArchives(pending: PendingCommit) {
    setStage("CREATING");
    const committed = await apiClient.ingestBatch({ source: pending.source, records: pending.records });
    const prepared = prepareMediaPackage(pending.drafts, committed.data);
    let mediaReport: BulkMediaUploadReport | undefined;
    if (prepared.files.length > 0) {
      setStage("UPLOADING");
      setUploadProgress(0);
      mediaReport = { batchId: committed.data.batchId, source: pending.source, receivedAt: new Date().toISOString(), totals: { files: prepared.files.length, uploaded: 0, failed: 0, warnings: 0 }, rows: [] };
      const chunks = uploadChunks(prepared.files.map((file, index) => ({ file, item: prepared.items[index]! })));
      const totalBytes = prepared.files.reduce((sum, file) => sum + file.size, 0);
      let sentBytes = 0;
      for (const chunk of chunks) {
        const chunkBytes = chunk.reduce((sum, entry) => sum + entry.file.size, 0);
        try {
          const uploaded = (await apiClient.bulkUploadMedia(
            { source: pending.source, items: chunk.map((entry) => entry.item) },
            chunk.map((entry) => entry.file),
            (progress) => setUploadProgress(Math.round((sentBytes + chunkBytes * progress / 100) / totalBytes * 100)),
          )).data;
          mediaReport.rows.push(...uploaded.rows);
        } catch {
          mediaReport.rows.push(...chunk.map(({ item }) => ({ ...item, status: "FAILED" as const, warnings: [], errors: [labels.uploadInterrupted] })));
        }
        sentBytes += chunkBytes;
      }
      mediaReport.totals.uploaded = mediaReport.rows.filter((row) => row.status === "UPLOADED").length;
      mediaReport.totals.failed = mediaReport.rows.filter((row) => row.status === "FAILED").length;
      mediaReport.totals.warnings = mediaReport.rows.reduce((sum, row) => sum + row.warnings.length, 0);
      mediaReport.rows = mediaReport.rows.map((row) => ({ ...row, fileName: prepared.namesByFile[row.fileName] ?? row.fileName }));
    }
    setPendingCommit(null);
    setResult({ ingest: committed.data, ...(mediaReport ? { media: mediaReport } : {}), namesByKey: namesFor(pending.drafts) });
    setHistory((current) => [committed.data, ...current.filter((item) => item.batchId !== committed.data.batchId)]);
  }

  function resetAfterSuccess() {
    if (mode === "SINGLE") setSingleDraft(createDraft());
    else setBulkDrafts([]);
    setBulkStep(1);
    setMediaGroups([]);
    setSkippedFiles([]);
    setReviewConfirmed(false);
    setBookOrders({});
    setPreviewId(null);
    setUsedUploadNumbers([]);
    setValidation({});
    setResult(null);
    setPendingCommit(null);
    setError(null);
  }

  return (
    <div className="archive-intake">
      <fieldset className="intake-controls" disabled={busy || committed}>
      <section className="intake-choice" aria-label={labels.modeLabel}>
        <button className={mode === "SINGLE" ? "active" : ""} onClick={() => switchMode("SINGLE")} type="button">
          <span className="intake-choice-number" aria-hidden="true">1</span>
          <span><strong>{labels.oneArchive}</strong><small>{labels.oneArchiveHint}</small></span>
        </button>
        <button className={mode === "MULTIPLE" ? "active" : ""} onClick={() => switchMode("MULTIPLE")} type="button">
          <span className="intake-choice-number" aria-hidden="true">+</span>
          <span><strong>{labels.manyArchives}</strong><small>{labels.manyArchivesHint}</small></span>
        </button>
      </section>

      {mode === "SINGLE" ? (
        <section className="admin-card intake-editor-card">
          <div className="intake-section-heading">
            <span>01</span>
            <div><h2>{labels.archiveDetails}</h2><p>{labels.archiveDetailsHint}</p></div>
          </div>
          <DraftEditor draft={singleDraft} errors={validation[singleDraft.clientId] ?? []} labels={labels} locale={locale} onChange={updateSingle} />
        </section>
      ) : (
        <div className="bulk-intake-workspace">
          <ol className="intake-steps" aria-label={locale === "ar" ? "خطوات الإضافة" : "Adding archives"}>
            {[labels.namesStep, labels.mediaStep, labels.reviewStep].map((label, index) => <li key={label} aria-current={bulkStep === index + 1 ? "step" : undefined} className={bulkStep === index + 1 ? "current" : ""}><span>{index + 1}</span>{label}</li>)}
          </ol>
          {bulkStep === 1 ? <>
          <section className="admin-card spreadsheet-import">
            <div className="spreadsheet-copy">
              <span className="spreadsheet-badge">XLSX</span>
              <div><h2>{labels.spreadsheetTitle}</h2><p>{labels.spreadsheetHint}</p></div>
            </div>
            <div className="spreadsheet-actions">
              <button className="admin-secondary" onClick={() => downloadTemplate(locale)} type="button">{labels.downloadTemplate}</button>
              <label className={`${bulkDrafts.length ? "admin-secondary" : "admin-primary compact"} file-command`}>
                {labels.chooseSpreadsheet}
                <input aria-label={labels.chooseSpreadsheet} type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" onChange={(event) => { void importSpreadsheet(event.target.files?.[0]); event.target.value = ""; }} />
              </label>
            </div>
            {importError ? <p className="admin-error intake-wide-message">{importError}</p> : null}
          </section>
          </> : null}

          {bulkStep === 2 ? <BulkMediaPicker archives={bulkDrafts} groups={mediaGroups} onChange={changeGroups} skipped={skippedFiles} onSkipped={setSkippedFiles} locale={locale} /> : (
          <section className="admin-card bulk-draft-list">
            <div className="bulk-list-head">
              <div><h2>{bulkStep === 3 ? labels.reviewStep : labels.archiveList}</h2><span>{bulkStep === 3 ? labels.reviewSummary(bulkDrafts.length, totalMedia) : labels.archiveListHint}</span></div>
              {bulkDrafts.length && bulkStep === 1 ? <div className="bulk-list-actions"><button className="intake-icon-button" aria-label={labels.downloadNames} title={labels.downloadNames} onClick={() => downloadTemplate(locale, bulkDrafts)} type="button"><Download size={20} /></button><button className="admin-secondary" onClick={addBulkDraft} type="button">{labels.addArchive}</button></div> : null}
            </div>
            {bulkDrafts.length > 0 ? (
              <div className="bulk-draft-rows">
                {(bulkStep === 3 ? reviewDrafts : bulkDrafts).map((draft) => (
                  <article className={validation[draft.clientId] ? "bulk-draft-row has-error" : "bulk-draft-row"} key={draft.clientId}>
                    <span className="bulk-draft-index" title={labels.uploadNumber} dir="ltr">{draft.serialNumber}</span>
                    <div className="bulk-draft-name"><strong dir="auto">{(locale === "ar" ? draft.displayNameAr : draft.displayNameEn) || draft.displayNameAr || labels.unnamedArchive}</strong><span dir="auto">{(locale === "ar" ? draft.displayNameEn : draft.displayNameAr) || labels.entityLabel(draft.entityType)}</span></div>
                    <span className="entity-chip">{labels.entityLabel(draft.entityType)}</span>
                    <div className="bulk-media-counts">{INTAKE_COLLECTIONS.filter((collection) => draft.media[collection].length > 0).map((collection) => <span key={collection}>{collectionLabel(collection, locale)} <b>{draft.media[collection].length}</b></span>)}{mediaCount(draft) === 0 ? <span>{labels.noFiles}</span> : null}</div>
                    <div className="bulk-row-actions">{bulkStep === 3 ? <button className="intake-preview-command" disabled={!mediaCount(draft)} onClick={() => setPreviewId(draft.clientId)} type="button"><Eye size={18} />{labels.previewFiles}</button> : <><button onClick={() => setEditingId(draft.clientId)} type="button">{labels.edit}</button><button className="danger-text" onClick={() => removeBulkDraft(draft.clientId)} type="button">{labels.remove}</button></>}</div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="bulk-empty-state"><h3>{labels.noDraftsTitle}</h3><button className="admin-secondary" onClick={addBulkDraft} type="button">{labels.addFirstArchive}</button></div>
            )}
          </section>)}
          {bulkStep < 3 && (bulkDrafts.length > 0 || bulkStep === 2) ? <footer className="bulk-step-actions">
            {bulkStep === 2 ? <button className="admin-secondary" type="button" onClick={() => setBulkStep(1)}>{labels.back}</button> : <span />}
            {unresolvedGroups && bulkStep === 2 ? <p role="status">{labels.unassigned(unresolvedGroups)}</p> : null}
            {bulkStep === 1 || mediaGroups.length > 0 ? <button className="admin-primary compact" type="button" disabled={bulkStep === 2 && unresolvedGroups > 0} onClick={continueBulk}>{bulkStep === 1 ? labels.continueToMedia : labels.continueToReview}</button>
              : <button className="admin-secondary" type="button" onClick={continueBulk}>{labels.withoutMedia}</button>}
          </footer> : null}
        </div>
      )}
      </fieldset>

      {error ? <p className="admin-error" role="alert">{error}</p> : null}
      {readingSpreadsheet ? <p role="status">{labels.readingNames}</p> : null}
      {mode === "MULTIPLE" && bulkStep === 3 && (skippedFiles.length > 0 || mediaGroups.some((group) => group.excluded)) ? <p className="bulk-review-omissions">{labels.leftOut(mediaGroups.filter((group) => group.excluded).reduce((total, group) => total + group.files.length, 0), skippedFiles.length)}</p> : null}
      {stage && pendingCommit ? <p role="status">{labels.stage(stage)}{uploadProgress !== null ? ` ${uploadProgress}%` : ""}</p> : null}

      {activeDrafts.length > 0 && (mode === "SINGLE" || bulkStep === 3) && !committed && !pendingCommit ? (
        <section className="intake-review-bar">
          <div className="intake-review-summary"><span>{labels.readyForReview}</span><strong>{labels.reviewSummary(activeDrafts.length, totalMedia)}</strong></div>
          {mode === "MULTIPLE" ? <label className="intake-confirmation"><input type="checkbox" checked={reviewConfirmed} disabled={busy} onChange={(event) => setReviewConfirmed(event.target.checked)} /><span>{labels.confirmReview}</span></label> : null}
          <div className="intake-review-actions">
            {mode === "MULTIPLE" ? <button className="admin-secondary" disabled={busy} type="button" onClick={() => { invalidateReview(); setBulkStep(2); }}>{labels.back}</button> : null}
            {stage === "UPLOADING" && uploadProgress !== null ? <div className="admin-upload-progress intake-upload-progress" role="progressbar" aria-label={locale === "ar" ? "تقدم رفع الملفات" : "File upload progress"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={uploadProgress}><span style={{ width: `${uploadProgress}%` }} /><b>{uploadProgress}%</b></div> : null}
            <button className="admin-primary" disabled={busy || (mode === "MULTIPLE" && !reviewConfirmed)} onClick={() => void submitArchives()} type="button">{stage ? labels.stage(stage) : labels.checkAndAdd}</button>
          </div>
        </section>
      ) : null}

      {result ? <fieldset className="intake-controls" disabled={busy}><IntakeReport result={result} labels={labels} locale={locale} {...(pendingCommit ? { onConfirm: confirmWarnings } : {})} onReset={() => {
        if (result.ingest.mode === "DRY_RUN") { setPendingCommit(null); setResult(null); setError(null); }
        else resetAfterSuccess();
      }} /></fieldset> : null}

      {history.length > 0 && !busy ? (
        <details className="intake-history admin-card">
          <summary>{labels.recentAdds}</summary>
          <div className="intake-history-list">{history.slice(0, 5).map((batch) => <div key={batch.batchId}><span>{formatDate(batch.receivedAt, locale)}</span><strong>{labels.historySummary(batch)}</strong></div>)}</div>
        </details>
      ) : null}

      {editingDraft ? (
        <div className="intake-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !stage) setEditingId(null); }}>
          <section aria-labelledby="bulk-editor-title" aria-modal="true" className="intake-dialog" role="dialog">
            <header className="intake-dialog-head"><div><span>{labels.editArchiveEyebrow}</span><h2 id="bulk-editor-title">{editingDraft.displayNameAr || editingDraft.displayNameEn || labels.newArchive}</h2></div><button aria-label={labels.close} disabled={stage !== null} onClick={() => setEditingId(null)} type="button">×</button></header>
            <div className="intake-dialog-scroll"><DraftEditor draft={editingDraft} errors={validation[editingDraft.clientId] ?? []} labels={labels} locale={locale} onChange={updateBulk} numbered /></div>
            <footer className="intake-dialog-footer"><button className="admin-primary compact" onClick={() => setEditingId(null)} type="button">{labels.done}</button></footer>
          </section>
        </div>
      ) : null}
      {previewDraft ? <ArchiveMediaReview archive={previewDraft} locale={locale} onClose={() => setPreviewId(null)} onMovePage={(from, to) => {
        const pages = [...previewDraft.media.BOOK];
        const [page] = pages.splice(from, 1);
        if (!page) return;
        pages.splice(to, 0, page);
        setBookOrders((current) => ({ ...current, [previewDraft.clientId]: pages.map(fileIdentity) }));
        invalidateReview();
      }} /> : null}
    </div>
  );
}

function DraftEditor({ draft, errors, labels, locale, onChange, numbered = false }: { draft: ArchiveDraft; errors: string[]; labels: ReturnType<typeof getLabels>; locale: Locale; onChange: (draft: ArchiveDraft) => void; numbered?: boolean }) {
  const [fileError, setFileError] = useState<string | null>(null);
  function update<K extends keyof ArchiveDraft>(key: K, value: ArchiveDraft[K]) { onChange({ ...draft, [key]: value }); }
  function addFiles(kind: IntakeCollection, files: FileList | null) {
    if (!files) return;
    const selected = Array.from(files);
    const rejected = selected.filter((file) => fileProblem(file) || !canUseCollection(file, kind));
    setFileError(rejected.length ? labels.invalidFiles(rejected.map((file) => file.name).join(", ")) : null);
    const seen = new Set(draft.media[kind].map(fileIdentity));
    const accepted = selected.filter((file) => {
      if (rejected.includes(file) || seen.has(fileIdentity(file))) return false;
      seen.add(fileIdentity(file)); return true;
    });
    if (kind === "BOOK") accepted.sort(compareBookFiles);
    onChange({ ...draft, media: { ...draft.media, [kind]: [...draft.media[kind], ...accepted] } });
  }
  function removeFile(kind: IntakeCollection, index: number) {
    onChange({ ...draft, media: { ...draft.media, [kind]: draft.media[kind].filter((_, fileIndex) => fileIndex !== index) } });
  }
  function movePage(index: number, direction: number) {
    const pages = [...draft.media.BOOK];
    const [page] = pages.splice(index, 1);
    if (!page) return;
    pages.splice(index + direction, 0, page);
    onChange({ ...draft, media: { ...draft.media, BOOK: pages } });
  }

  return (
    <div className="draft-editor">
      {errors.length > 0 ? <div className="draft-errors" role="alert">{errors.map((item) => <span key={item}>{item}</span>)}</div> : null}
      <fieldset className="entity-selector">
        <legend>{labels.entityType}</legend>
        <div>{ENTITY_TYPES.map((type) => <label className={draft.entityType === type ? "active" : ""} key={type}><input checked={draft.entityType === type} name={`entity-${draft.clientId}`} onChange={() => update("entityType", type)} type="radio" /><strong>{labels.entityLabel(type)}</strong><span>{labels.entityHint(type)}</span></label>)}</div>
      </fieldset>
      <div className="draft-fields">
        {numbered ? <label><span>{labels.uploadNumber}</span><input className="admin-input" dir="ltr" maxLength={32} value={draft.serialNumber} onChange={(event) => update("serialNumber", event.target.value)} /></label> : null}
        <label className="required-field"><span>{labels.nameAr}</span><input className="admin-input" dir="rtl" value={draft.displayNameAr} onChange={(event) => update("displayNameAr", event.target.value)} placeholder={labels.nameArPlaceholder} /></label>
        <label><span>{labels.nameEn}</span><input className="admin-input" dir="ltr" value={draft.displayNameEn} onChange={(event) => update("displayNameEn", event.target.value)} placeholder={labels.nameEnPlaceholder} /></label>
        <label><span>{labels.regionAr}</span><input className="admin-input" dir="rtl" value={draft.regionAr} onChange={(event) => update("regionAr", event.target.value)} /></label>
        <label><span>{labels.regionEn}</span><input className="admin-input" dir="ltr" value={draft.regionEn} onChange={(event) => update("regionEn", event.target.value)} /></label>
        <label className="year-field"><span>{labels.year}</span><input className="admin-input" inputMode="numeric" max="2100" min="1900" value={draft.year} onChange={(event) => update("year", event.target.value.replace(/\D/g, "").slice(0, 4))} /></label>
      </div>
      <div className="media-assignment">
        <div className="intake-section-heading compact-heading"><span>02</span><div><h3>{labels.addMedia}</h3><p>{labels.addMediaHint}</p></div></div>
        {fileError ? <p className="admin-error" role="alert">{fileError}</p> : null}
        <div className="media-assignment-grid">{INTAKE_COLLECTIONS.map((kind) => (
          <section className="media-dropzone" key={kind}>
            <header><div><h4>{collectionLabel(kind, locale)}</h4><p>{labels.mediaHint(kind)}</p></div></header>
            <label className="media-file-command"><span>{labels.chooseFiles}</span><input aria-label={`${labels.chooseFiles}: ${collectionLabel(kind, locale)}`} accept={mediaAccept(kind)} multiple onChange={(event) => { addFiles(kind, event.target.files); event.target.value = ""; }} type="file" /></label>
            {draft.media[kind].length > 0 ? <div className={`assigned-file-list${kind === "BOOK" ? " book-file-list" : ""}`}>{draft.media[kind].map((file, index) => <div key={`${file.name}-${file.size}-${index}`}><span title={file.name}>{kind === "BOOK" ? `${index + 1}. ` : ""}{file.name}</span><small>{formatBytes(file.size)}</small>{kind === "BOOK" ? <><button title={labels.earlier} aria-label={`${labels.earlier}: ${file.name}`} disabled={index === 0} onClick={() => movePage(index, -1)} type="button">↑</button><button title={labels.later} aria-label={`${labels.later}: ${file.name}`} disabled={index === draft.media.BOOK.length - 1} onClick={() => movePage(index, 1)} type="button">↓</button></> : null}<button aria-label={`${labels.remove} ${file.name}`} onClick={() => removeFile(kind, index)} type="button">×</button></div>)}</div> : <p className="no-assigned-files">{labels.noFiles}</p>}
          </section>
        ))}</div>
      </div>
      <div className="draft-readiness"><span>{labels.recordDestination}</span><strong>{labels.recordDestinationHint}</strong><small>{locale === "ar" ? "لن يظهر للعامة قبل التحقق والاعتماد." : "It will not appear publicly until it is verified and approved."}</small></div>
    </div>
  );
}

function IntakeReport({ result, labels, locale, onConfirm, onReset }: { result: IntakeResult; labels: ReturnType<typeof getLabels>; locale: Locale; onConfirm?: () => void; onReset: () => void }) {
  const failed = result.ingest.totals.failed + (result.media?.totals.failed ?? 0);
  const warnings = result.ingest.totals.warnings;
  const success = result.ingest.mode === "COMMIT" && failed === 0;
  return (
    <section className={success ? "admin-card intake-result success" : "admin-card intake-result warning"}>
      <div className="intake-result-head"><span aria-hidden="true">{success ? "✓" : "!"}</span><div><p>{success ? labels.addedSuccessfully : labels.needsAttention}</p><h2>{success ? labels.addedSummary(result.ingest.totals.records, result.media?.totals.uploaded ?? 0) : labels.reviewProblems}</h2></div></div>
      <div className="intake-result-metrics"><Metric label={labels.archives} value={result.ingest.totals.records} /><Metric label={labels.created} value={result.ingest.totals.created} /><Metric label={labels.updated} value={result.ingest.totals.updated} /><Metric label={labels.warnings} value={warnings} /><Metric label={labels.failed} value={failed} /></div>
      {failed > 0 || warnings > 0 ? <div className="friendly-report-list">{result.ingest.rows.filter((row) => row.errors.length > 0 || row.warnings.length > 0).map((row) => <p key={row.externalKey}><strong>{result.namesByKey[row.externalKey] ?? labels.unknownArchive}</strong><span>{[...row.errors, ...row.warnings].join("; ")}</span></p>)}{result.media?.rows.filter((row) => row.errors.length > 0).map((row, index) => <p key={`${row.fileName}-${index}`}><strong>{row.fileName}</strong><span>{row.errors.join("; ")}</span></p>)}</div> : null}
      <div className="intake-result-actions">{onConfirm ? <button className="admin-primary compact" onClick={() => void onConfirm()} type="button">{labels.confirmWarnings}</button> : null}{result.ingest.mode === "COMMIT" ? <Link className="admin-primary compact" href={`/${locale}/records`}>{labels.openReviewQueue}</Link> : null}<button className="admin-secondary" onClick={onReset} type="button">{result.ingest.mode === "DRY_RUN" ? labels.back : labels.addMore}</button></div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: number }) { return <div><span>{label}</span><strong>{value}</strong></div>; }

function createDraft(seed: Partial<ArchiveDraft> = {}): ArchiveDraft {
  const clientId = makeId();
  return { clientId, serialNumber: seed.serialNumber ?? "", externalKey: seed.externalKey || `DNR-${clientId.toUpperCase()}`, entityType: seed.entityType ?? "INDIVIDUAL", displayNameAr: seed.displayNameAr ?? "", displayNameEn: seed.displayNameEn ?? "", regionAr: seed.regionAr ?? "", regionEn: seed.regionEn ?? "", year: seed.year ?? "", media: seed.media ?? emptyIntakeMedia() };
}
function makeId() { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`; }
function mediaCount(draft: ArchiveDraft) { return INTAKE_COLLECTIONS.reduce((total, kind) => total + draft.media[kind].length, 0); }

function validateDrafts(drafts: ArchiveDraft[], labels: ReturnType<typeof getLabels>, numbered = false) {
  const errors: Record<string, string[]> = {};
  const seenKeys = new Set<string>();
  const seenNumbers = new Set<string>();
  for (const draft of drafts) {
    const rowErrors: string[] = [];
    if (!draft.displayNameAr.trim()) rowErrors.push(labels.nameArRequired);
    if (draft.year && (Number(draft.year) < 1900 || Number(draft.year) > 2100)) rowErrors.push(labels.yearInvalid);
    if (seenKeys.has(draft.externalKey)) rowErrors.push(labels.duplicateArchive);
    if (numbered && !validUploadNumber(draft.serialNumber)) rowErrors.push(labels.invalidNumber);
    if (numbered && seenNumbers.has(uploadNumberKey(draft.serialNumber))) rowErrors.push(labels.duplicateNumber);
    seenNumbers.add(uploadNumberKey(draft.serialNumber));
    seenKeys.add(draft.externalKey);
    if (rowErrors.length > 0) errors[draft.clientId] = rowErrors;
  }
  return errors;
}

function toManifestRecord(draft: ArchiveDraft): IngestManifestRecord {
  return { externalKey: draft.externalKey, entityType: draft.entityType, displayNameAr: draft.displayNameAr.trim(), ...(draft.displayNameEn.trim() ? { displayNameEn: draft.displayNameEn.trim() } : {}), ...(draft.regionAr.trim() ? { regionAr: draft.regionAr.trim() } : {}), ...(draft.regionEn.trim() ? { regionEn: draft.regionEn.trim() } : {}), ...(draft.year ? { year: Number(draft.year) } : {}) };
}

function prepareMediaPackage(drafts: ArchiveDraft[], report: IngestBatchReport) {
  const recordIds = new Map(report.rows.filter((row) => row.status === "CREATED" || row.status === "UPDATED").map((row) => [row.externalKey, row.recordId]));
  const files: File[] = [];
  const items: BulkMediaManifestItem[] = [];
  const namesByFile: Record<string, string> = {};
  for (const draft of drafts) {
    const recordId = recordIds.get(draft.externalKey);
    if (!recordId) continue;
    for (const collection of INTAKE_COLLECTIONS) {
      draft.media[collection].forEach((file, index) => {
        const safeOriginal = file.name.replace(/[^a-zA-Z0-9._-]+/g, "-");
        const uniqueName = `${draft.clientId}-${collection.toLocaleLowerCase("en")}-${index + 1}-${safeOriginal}`;
        files.push(new File([file], uniqueName, { type: file.type, lastModified: file.lastModified }));
        namesByFile[uniqueName] = file.name;
        items.push({ fileName: uniqueName, kind: mediaKind(collection), collection, recordId });
      });
    }
  }
  return { files, items, namesByFile };
}

function namesFor(drafts: ArchiveDraft[]) { return Object.fromEntries(drafts.map((draft) => [draft.externalKey, draft.displayNameAr || draft.displayNameEn])); }
async function readExcelRows(file: File): Promise<unknown[][]> { const { readSheet } = await import("read-excel-file/browser"); return await readSheet(file) as unknown[][]; }
function parseCsvRows(raw: string): string[][] { return raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map(splitCsvLine); }

function spreadsheetRowsToDrafts(rows: unknown[][], labels: ReturnType<typeof getLabels>): ArchiveDraft[] {
  const [header, ...body] = rows;
  if (!header || body.length === 0) throw new Error(labels.emptySpreadsheet);
  const keys = header.map((cell) => spreadsheetKey(cell));
  const drafts = body.filter((row) => row.some((cell) => String(cell ?? "").trim())).map((row, index) => {
    const values = Object.fromEntries(keys.map((key, cellIndex) => [key, row[cellIndex]]));
    const entityType = parseEntityType(values.entityType);
    const displayNameAr = String(values.displayNameAr ?? "").trim();
    if (!displayNameAr || !entityType) throw new Error(labels.spreadsheetRowError(index + 2));
    const externalKey = String(values.externalKey ?? "").trim();
    return createDraft({ ...(externalKey ? { externalKey } : {}), serialNumber: String(values.serialNumber ?? "").trim(), entityType, displayNameAr, displayNameEn: String(values.displayNameEn ?? "").trim(), regionAr: String(values.regionAr ?? "").trim(), regionEn: String(values.regionEn ?? "").trim(), year: String(values.year ?? "").trim() });
  });
  if (drafts.length === 0) throw new Error(labels.emptySpreadsheet);
  return drafts;
}

function spreadsheetKey(value: unknown) {
  const normalized = String(value ?? "").normalize("NFKC").trim().toLocaleLowerCase("en").replace(/[\s_-]+/g, "");
  const aliases: Record<string, string> = {
    externalkey: "externalKey", archiveid: "externalKey", archivereference: "externalKey", reference: "externalKey", المعرف: "externalKey", رقمالمرجع: "externalKey",
    serialnumber: "serialNumber", uploadnumber: "serialNumber", number: "serialNumber", serial: "serialNumber", الرقمالتسلسلي: "serialNumber", رقمتسلسلي: "serialNumber", رقمالرفع: "serialNumber",
    displaynamear: "displayNameAr", arabicname: "displayNameAr", namear: "displayNameAr", الاسمالعربي: "displayNameAr", الاسملبالعربية: "displayNameAr", الاسملعربي: "displayNameAr",
    displaynameen: "displayNameEn", englishname: "displayNameEn", nameen: "displayNameEn", الاسمالإنجليزي: "displayNameEn", الاسملبالإنجليزية: "displayNameEn",
    entitytype: "entityType", type: "entityType", category: "entityType", النوع: "entityType", الفئة: "entityType",
    regionar: "regionAr", governoratear: "regionAr", governoratearabic: "regionAr", المحافظةبالعربية: "regionAr", regionen: "regionEn", governorateen: "regionEn", governorateenglish: "regionEn", المحافظةبالإنجليزية: "regionEn", year: "year", السنة: "year"
  };
  return aliases[normalized] ?? normalized;
}

function parseEntityType(value: unknown): EntityType | undefined {
  const normalized = String(value ?? "").normalize("NFKC").trim().toLocaleLowerCase("en");
  const map: Record<string, EntityType> = { individual: "INDIVIDUAL", person: "INDIVIDUAL", فرد: "INDIVIDUAL", فردي: "INDIVIDUAL", family: "FAMILY", عائلة: "FAMILY", عائله: "FAMILY", organisation: "ORGANISATION", organization: "ORGANISATION", company: "ORGANISATION", مؤسسة: "ORGANISATION", مؤسسه: "ORGANISATION", شركة: "ORGANISATION", منظمة: "ORGANISATION", ministry: "MINISTRY", وزارة: "MINISTRY" };
  const upper = normalized.toLocaleUpperCase("en") as EntityType;
  return map[normalized] ?? (ENTITY_TYPES.includes(upper) ? upper : undefined);
}

function splitCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]; const next = line[index + 1];
    if (char === '"' && next === '"') { current += '"'; index += 1; }
    else if (char === '"') inQuotes = !inQuotes;
    else if (char === "," && !inQuotes) { values.push(current.trim()); current = ""; }
    else current += char;
  }
  values.push(current.trim());
  return values;
}

function downloadTemplate(locale: Locale, drafts?: ArchiveDraft[]) {
  const header = locale === "ar" ? ["رقم الرفع", "الاسم العربي", "الاسم الإنجليزي", "النوع", "المحافظة بالعربية", "المحافظة بالإنجليزية", "السنة"] : ["Upload number", "Arabic Name", "English Name", "Type", "Governorate Arabic", "Governorate English", "Year"];
  const example = ["001", "عائلة المثال", "Example Family", locale === "ar" ? "عائلة" : "Family", "العاصمة", "Capital", "2026"];
  const rows = drafts?.map((draft) => [draft.serialNumber, draft.displayNameAr, draft.displayNameEn, getLabels(locale).entityLabel(draft.entityType), draft.regionAr, draft.regionEn, draft.year]) ?? [example];
  const csv = `\uFEFF${[header, ...rows].map((row) => row.map(csvValue).join(",")).join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = drafts ? "archive-upload-numbers.csv" : "national-archive-template.csv"; link.click(); URL.revokeObjectURL(url);
}

function csvValue(value: string) { return `"${(/^[=+@\-\t\r\n]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`; }
function mediaAccept(kind: IntakeCollection) { if (kind === "DOCUMENT") return ".pdf,.jpg,.jpeg,.png,.webp"; if (kind === "PHOTO" || kind === "BOOK") return ".jpg,.jpeg,.png,.webp"; return ".mp4,.mov,.webm"; }
function formatBytes(bytes: number) { if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`; return `${(bytes / (1024 * 1024)).toFixed(1)} MB`; }
function formatDate(value: string, locale: Locale) { return new Intl.DateTimeFormat(locale === "ar" ? "ar-BH" : "en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value)); }
function omitKey<T>(record: Record<string, T>, key: string) { const { [key]: _removed, ...rest } = record; return rest; }

function getLabels(locale: Locale) {
  const ar = locale === "ar";
  const entityAr: Record<EntityType, string> = { INDIVIDUAL: "فرد", FAMILY: "عائلة", ORGANISATION: "مؤسسة", MINISTRY: "وزارة" };
  const entityEn: Record<EntityType, string> = { INDIVIDUAL: "Individual", FAMILY: "Family", ORGANISATION: "Organisation", MINISTRY: "Ministry" };
  const entityHintsAr: Record<EntityType, string> = { INDIVIDUAL: "شخص واحد", FAMILY: "عائلة أو أسرة", ORGANISATION: "شركة أو جهة", MINISTRY: "وزارة حكومية" };
  const entityHintsEn: Record<EntityType, string> = { INDIVIDUAL: "One person", FAMILY: "Family or household", ORGANISATION: "Company or entity", MINISTRY: "Government ministry" };
  return {
    uploadNumber: ar ? "رقم الرفع لهذه الدفعة" : "Upload number (this batch)",
    downloadNames: ar ? "تنزيل قائمة الأسماء والأرقام" : "Download names and numbers",
    invalidNumber: ar ? "أدخل رقم رفع صالحاً دون مسافات." : "Enter an upload number without spaces or special characters.",
    duplicateNumber: ar ? "رقم الرفع مستخدم لاسم آخر في هذه الدفعة." : "This upload number belongs to another name in this batch.",
    previewFiles: ar ? "مراجعة الملفات" : "Review files",
    confirmReview: ar ? "راجعت الأسماء والملفات وتأكدت من صحة ربطها." : "I have checked the names, files and their assignments.",
    leftOut: (excluded: number, skipped: number) => ar ? `${excluded} ملف مستبعد باختيارك · ${skipped} ملف تم تخطيه` : `${excluded} files left out by you · ${skipped} files skipped`,
    namesStep: ar ? "الأسماء" : "Names", mediaStep: ar ? "الملفات" : "Media", reviewStep: ar ? "المراجعة النهائية" : "Final review",
    readingNames: ar ? "جاري قراءة الأسماء..." : "Reading names...",
    back: ar ? "رجوع" : "Back", continueToMedia: ar ? "متابعة إلى الملفات" : "Continue to media", continueToReview: ar ? "مراجعة الإضافة" : "Review this batch",
    withoutMedia: ar ? "المتابعة دون إضافة ملفات" : "Continue without adding media", unassigned: (count: number) => ar ? `حدد الاسم والنوع لـ ${count} مجموعة أو اختر عدم إضافتها.` : `Choose a name and type for ${count} groups, or leave them out.`,
    invalidFiles: (names: string) => ar ? `لم تتم إضافة هذه الملفات: ${names}. اختر ملفات معدلة بصيغة مدعومة وحجم أقل من 250 ميغابايت.` : `These files were not added: ${names}. Use edited files in a supported format, up to 250 MB each.`,
    earlier: ar ? "نقل الصفحة للأعلى" : "Move page earlier", later: ar ? "نقل الصفحة للأسفل" : "Move page later",
    uploadInterrupted: ar ? "تعذر تأكيد رفع هذا الملف. افتح السجل في قائمة المراجعة وتحقق من ملفاته قبل إعادة رفعه." : "Upload could not be confirmed. Open the archive in the review queue and check its files before uploading it again.",
    modeLabel: ar ? "طريقة إضافة الأرشيف" : "Archive entry method",
    oneArchive: ar ? "إضافة أرشيف واحد" : "Add one archive", oneArchiveHint: ar ? "اسم واحد مع وثائقه وصوره وفيديوهاته" : "One name with its documents, photos, and videos",
    manyArchives: ar ? "إضافة عدة أرشيفات" : "Add several archives", manyArchivesHint: ar ? "إدخال يدوي أو استيراد ملف Excel" : "Enter them manually or import an Excel file",
    archiveDetails: ar ? "لمن أو لأي جهة يعود هذا الأرشيف؟" : "Who or what is this archive for?", archiveDetailsHint: ar ? "أدخل الاسم واختر الفئة. يمكنك إضافة التفاصيل المتوفرة فقط." : "Enter the name and choose its category. Add only the details you have.",
    entityType: ar ? "الفئة" : "Category", entityLabel: (type: EntityType) => (ar ? entityAr : entityEn)[type], entityHint: (type: EntityType) => (ar ? entityHintsAr : entityHintsEn)[type],
    nameAr: ar ? "الاسم بالعربية" : "Arabic name", nameEn: ar ? "الاسم بالإنجليزية" : "English name", nameArPlaceholder: "مثال: عائلة أحمد", nameEnPlaceholder: "Example: Ahmed Family",
    regionAr: ar ? "المحافظة بالعربية" : "Governorate in Arabic", regionEn: ar ? "المحافظة بالإنجليزية" : "Governorate in English", year: ar ? "السنة" : "Year",
    addMedia: ar ? "أضف المواد المرتبطة بهذا الاسم" : "Add the material belonging to this name", addMediaHint: ar ? "كل ملف تختاره هنا سيبقى مرتبطاً بهذا السجل. يمكنك إضافة أكثر من ملف من كل نوع." : "Every file selected here stays assigned to this archive. You can add several of each type.",
    mediaHint: (kind: IntakeCollection) => ar ? ({ DOCUMENT: "PDF أو صورة ممسوحة", BOOK: "صفحات مرتبة من الغلاف الأمامي إلى الخلفي", PHOTO: "JPG أو PNG", VIDEO: "MP4 أو MOV" } as const)[kind] : ({ DOCUMENT: "PDF or scanned image", BOOK: "Pages in order, front cover to back cover", PHOTO: "JPG or PNG", VIDEO: "MP4 or MOV" } as const)[kind],
    chooseFiles: ar ? "اختيار الملفات" : "Choose files", noFiles: ar ? "لم تُضف ملفات بعد" : "No files added yet", remove: ar ? "حذف" : "Remove",
    recordDestination: ar ? "بعد الإضافة" : "After adding", recordDestinationHint: ar ? "ينتقل السجل إلى قائمة المراجعة" : "The archive moves to the review queue",
    spreadsheetTitle: ar ? "استيراد الأسماء من Excel" : "Import names from Excel", spreadsheetHint: ar ? "نزّل النموذج، املأ صفاً لكل اسم، ثم ارفعه. ستراجع الأسماء وتضيف الملفات لكل سجل قبل الحفظ." : "Download the template, use one row per name, then upload it. You will review the names and assign files before saving.",
    downloadTemplate: ar ? "تنزيل نموذج الجدول" : "Download spreadsheet template", chooseSpreadsheet: ar ? "اختيار ملف Excel" : "Choose Excel file", importFailed: ar ? "تعذر قراءة ملف الجدول." : "The spreadsheet could not be read.", emptySpreadsheet: ar ? "لا يحتوي الجدول على أسماء قابلة للاستيراد." : "The spreadsheet does not contain any archives to import.", spreadsheetRowError: (row: number) => ar ? `تحقق من الاسم العربي والفئة في الصف ${row}.` : `Check the Arabic name and category in row ${row}.`,
    archiveListEyebrow: ar ? "دفعة الإضافة" : "Archive batch", archiveList: ar ? "الأسماء والجهات" : "Names and entities", archiveListHint: ar ? "افتح أي اسم لإكمال بياناته وربط ملفاته." : "Open any name to complete its details and assign its files.", archiveCount: (count: number) => ar ? `${count} سجل` : `${count} archive${count === 1 ? "" : "s"}`,
    addArchive: ar ? "إضافة اسم" : "Add a name", addFirstArchive: ar ? "إضافة أول اسم" : "Add the first name", noDraftsTitle: ar ? "ابدأ بإضافة اسم أو استيراد جدول" : "Add a name or import a spreadsheet", noDraftsHint: ar ? "لن يتم حفظ أي شيء حتى تراجعه وتضغط على زر الإضافة." : "Nothing is saved until you review it and confirm the batch.", unnamedArchive: ar ? "سجل بلا اسم" : "Unnamed archive",
    edit: ar ? "فتح وتعديل" : "Open and edit", editArchiveEyebrow: ar ? "تفاصيل السجل وملفاته" : "Archive details and files", newArchive: ar ? "سجل جديد" : "New archive", close: ar ? "إغلاق" : "Close", done: ar ? "تم" : "Done",
    readyForReview: ar ? "جاهز للمراجعة" : "Ready to check", reviewSummary: (archives: number, files: number) => ar ? `${archives} سجل و${files} ملف` : `${archives} archive${archives === 1 ? "" : "s"} and ${files} file${files === 1 ? "" : "s"}`, checkAndAdd: ar ? "تحقق وأضف إلى المراجعة" : "Check and add to review",
    stage: (value: Exclude<IntakeStage, null>) => ar ? ({ CHECKING: "جاري التحقق...", CREATING: "جاري إضافة السجلات...", UPLOADING: "جاري رفع الملفات..." } as const)[value] : ({ CHECKING: "Checking details...", CREATING: "Adding archives...", UPLOADING: "Uploading files..." } as const)[value],
    noArchives: ar ? "أضف اسماً واحداً على الأقل." : "Add at least one archive.", fixHighlighted: ar ? "أكمل الحقول المحددة قبل المتابعة." : "Complete the highlighted fields before continuing.", nameArRequired: ar ? "الاسم العربي مطلوب." : "Arabic name is required.", yearInvalid: ar ? "أدخل سنة صحيحة من أربعة أرقام." : "Enter a valid four-digit year.", duplicateArchive: ar ? "هذا السجل مكرر في الدفعة." : "This archive is duplicated in the batch.", validationFailed: ar ? "توجد بيانات تحتاج إلى تصحيح قبل الإضافة." : "Some details need correction before the archives can be added.", saveFailed: ar ? "تعذر إضافة الأرشيف. حاول مرة أخرى." : "The archives could not be added. Please try again.",
    addedSuccessfully: ar ? "تمت الإضافة بنجاح" : "Added successfully", needsAttention: ar ? "تحتاج الدفعة إلى مراجعة" : "This batch needs attention", addedSummary: (archives: number, files: number) => ar ? `أُضيف ${archives} سجل ورُفع ${files} ملف` : `${archives} archive${archives === 1 ? "" : "s"} added and ${files} file${files === 1 ? "" : "s"} uploaded`, reviewProblems: ar ? "راجع الملاحظات ثم أعد المحاولة" : "Review the notes and try again",
    archives: ar ? "السجلات" : "Archives", created: ar ? "جديد" : "Created", updated: ar ? "محدّث" : "Updated", filesUploaded: ar ? "ملفات مرفوعة" : "Files uploaded", warnings: ar ? "تنبيهات" : "Warnings", failed: ar ? "بحاجة لتصحيح" : "Needs correction", unknownArchive: ar ? "سجل غير معروف" : "Unknown archive", openReviewQueue: ar ? "فتح قائمة المراجعة" : "Open review queue", addMore: ar ? "إضافة المزيد" : "Add more", confirmWarnings: ar ? "تأكيد المتابعة بعد مراجعة التنبيهات" : "Confirm after reviewing warnings",
    recentAdds: ar ? "عمليات الإضافة الأخيرة" : "Recent additions", historySummary: (batch: IngestBatchReport) => ar ? `${batch.totals.records} سجل، ${batch.totals.failed} ملاحظة` : `${batch.totals.records} archives, ${batch.totals.failed} issues`
  };
}
