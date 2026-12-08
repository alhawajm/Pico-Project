"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ENTITY_TYPES,
  MEDIA_KINDS,
  RECORD_STATUSES,
  type AdminMediaItem,
  type AdminRecord,
  type AdminRecordUpdateRequest,
  type AuditLogEntry,
  type EntityType,
  type Locale,
  type MediaKind,
  type RecordActionRequest,
  type RecordStatus
} from "@wathiqa/shared-types";
import { apiClient, museumBaseUrl, publicWebBaseUrl } from "../lib/api";
import { useAdminSession } from "./admin-auth-gate";

type StatusFilter = RecordStatus | "ALL";
type EntityFilter = EntityType | "ALL";
type DetailTab = "OVERVIEW" | "MEDIA" | "ACTIVITY";
type RecordAction = (id: string, input: RecordActionRequest) => Promise<{ data: AdminRecord }>;

const statusFilters: StatusFilter[] = ["ALL", ...RECORD_STATUSES];

export function RecordsClient({ locale }: { locale: Locale }) {
  const labels = useMemo(() => getLabels(locale), [locale]);
  const { can } = useAdminSession();
  const [records, setRecords] = useState<AdminRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [entity, setEntity] = useState<EntityFilter>("ALL");
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<DetailTab>("OVERVIEW");
  const [audit, setAudit] = useState<AuditLogEntry[]>([]);
  const [reason, setReason] = useState("");
  const [form, setForm] = useState<RecordForm>(emptyRecordForm);
  const [mediaKind, setMediaKind] = useState<MediaKind>("DOCUMENT");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaReference, setMediaReference] = useState("");
  const [listingFile, setListingFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<string | null>(null);
  const [removalReason, setRemovalReason] = useState("");
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [showReference, setShowReference] = useState(false);
  const [preview, setPreview] = useState<MediaPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const listingInputRef = useRef<HTMLInputElement>(null);

  const canCurate = can("CURATE_RECORDS");
  const canManageMedia = can("MANAGE_MEDIA");
  const filteredRecords = useMemo(() => {
    const needle = normalizeSearch(query);
    return records.filter((record) => {
      if (status !== "ALL" && record.status !== status) return false;
      if (entity !== "ALL" && record.entityType !== entity) return false;
      if (!needle) return true;
      return normalizeSearch(`${record.displayNameAr} ${record.displayNameEn ?? ""} ${record.externalKey}`).includes(needle);
    });
  }, [entity, query, records, status]);
  const selectedRecord = useMemo(
    () => records.find((record) => record.id === selectedId) ?? null,
    [records, selectedId]
  );
  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = { ALL: records.length, INGESTED: 0, VERIFIED: 0, PUBLISHED: 0, WITHHELD: 0 };
    records.forEach((record) => { counts[record.status] += 1; });
    return counts;
  }, [records]);
  const recordAudit = useMemo(() => {
    if (!selectedRecord) return [];
    const targets = new Set([selectedRecord.id, ...selectedRecord.mediaItems.map((item) => item.id)]);
    return audit.filter((entry) => entry.targetId && targets.has(entry.targetId));
  }, [audit, selectedRecord]);

  useEffect(() => {
    void loadWorkspace();
  }, []);

  useEffect(() => {
    if (!selectedRecord) return;
    setForm(toRecordForm(selectedRecord));
    setReason("");
    setMediaFile(null);
    setMediaReference("");
    setListingFile(null);
    setUploadProgress(null);
    setPendingRemoval(null);
    setRemovalReason("");
    setShowReference(false);
  }, [selectedRecord?.id, selectedRecord?.updatedAt]);

  useEffect(() => {
    let cancelled = false;
    setCoverUrl(null);
    if (!selectedRecord?.coverMediaId) return;

    void apiClient.getAdminMediaUrl(selectedRecord.coverMediaId)
      .then((response) => {
        if (!cancelled) setCoverUrl(response.data.url);
      })
      .catch(() => {
        if (!cancelled) setCoverUrl(null);
      });

    return () => { cancelled = true; };
  }, [selectedRecord?.coverMediaId]);

  useEffect(() => {
    if (!selectedRecord && !preview) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (preview) setPreview(null);
      else setSelectedId(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [preview, selectedRecord]);

  useEffect(() => {
    if (selectedId && !records.some((record) => record.id === selectedId)) {
      setSelectedId(null);
    }
  }, [records, selectedId]);

  async function loadWorkspace() {
    setIsLoading(true);
    setError(null);
    try {
      const [recordResponse, auditResponse] = await Promise.all([
        apiClient.getAdminRecords("ALL"),
        apiClient.getAuditLog()
      ]);
      setRecords(recordResponse.data);
      setAudit(auditResponse.data);
      setSelectedId((current) => current && recordResponse.data.some((item) => item.id === current) ? current : null);
    } catch (caught) {
      setError(errorMessage(caught, labels.loadError));
    } finally {
      setIsLoading(false);
    }
  }

  async function refreshAudit() {
    try {
      const response = await apiClient.getAuditLog();
      setAudit(response.data);
    } catch {
      // The record operation succeeded even if the activity refresh fails.
    }
  }

  function applyUpdatedRecord(record: AdminRecord) {
    setRecords((current) => current.some((item) => item.id === record.id)
      ? current.map((item) => item.id === record.id ? record : item)
      : [record, ...current]);
    setSelectedId(record.id);
  }

  async function saveMetadata() {
    if (!selectedRecord || !canCurate) return;
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setError(labels.reasonRequired);
      return;
    }
    if (!form.displayNameAr.trim()) {
      setError(labels.arabicNameRequired);
      return;
    }

    const input: AdminRecordUpdateRequest = {
      entityType: form.entityType,
      displayNameAr: form.displayNameAr.trim(),
      displayNameEn: nullableText(form.displayNameEn),
      regionAr: nullableText(form.regionAr),
      regionEn: nullableText(form.regionEn),
      year: form.year ? Number(form.year) : null,
      reason: trimmedReason
    };

    setBusy("save-metadata");
    clearFeedback();
    try {
      const response = await apiClient.updateAdminRecord(selectedRecord.id, input);
      applyUpdatedRecord(response.data);
      setReason("");
      setNotice(response.data.status === "INGESTED" && selectedRecord.status === "VERIFIED"
        ? labels.savedNeedsReview
        : labels.saved);
      await refreshAudit();
    } catch (caught) {
      setError(errorMessage(caught, labels.saveError));
    } finally {
      setBusy(null);
    }
  }

  async function applyAction(actionName: "verify" | "publish" | "withhold", action: RecordAction) {
    if (!selectedRecord || !canCurate) return;
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setError(labels.reasonRequired);
      return;
    }

    setBusy(actionName);
    clearFeedback();
    try {
      const response = await action(selectedRecord.id, { reason: trimmedReason });
      applyUpdatedRecord(response.data);
      setReason("");
      setNotice(labels.actionComplete[actionName]);
      await refreshAudit();
    } catch (caught) {
      setError(errorMessage(caught, labels.actionError));
    } finally {
      setBusy(null);
    }
  }

  async function uploadMedia() {
    if (!selectedRecord || !mediaFile || !canManageMedia) {
      if (!mediaFile) setError(labels.mediaFileRequired);
      return;
    }

    setBusy("upload-media");
    setUploadProgress(0);
    clearFeedback();
    try {
      const response = await apiClient.uploadRecordMedia(selectedRecord.id, mediaKind, mediaFile, mediaFile.name, setUploadProgress);
      applyUpdatedRecord(response.data);
      setMediaFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setNotice(labels.mediaSaved);
      await refreshAudit();
    } catch (caught) {
      setError(errorMessage(caught, labels.mediaActionError));
    } finally {
      setBusy(null);
      setUploadProgress(null);
    }
  }

  async function saveMediaReference() {
    if (!selectedRecord || !canManageMedia) return;
    if (!mediaReference.trim()) {
      setError(labels.mediaReferenceRequired);
      return;
    }

    setBusy("reference-media");
    clearFeedback();
    try {
      const response = await apiClient.referenceRecordMedia(selectedRecord.id, mediaKind, {
        sourceRef: mediaReference.trim(),
        status: "READY"
      });
      applyUpdatedRecord(response.data);
      setMediaReference("");
      setNotice(labels.mediaSaved);
      await refreshAudit();
    } catch (caught) {
      setError(errorMessage(caught, labels.mediaActionError));
    } finally {
      setBusy(null);
    }
  }

  async function uploadListingImage() {
    if (!selectedRecord || !listingFile || !canManageMedia) {
      if (!listingFile) setError(labels.listingFileRequired);
      return;
    }

    setBusy("upload-listing-image");
    setUploadProgress(0);
    clearFeedback();
    try {
      const response = await apiClient.uploadRecordListingLogo(selectedRecord.id, listingFile, listingFile.name, setUploadProgress);
      applyUpdatedRecord(response.data);
      setListingFile(null);
      if (listingInputRef.current) listingInputRef.current.value = "";
      setNotice(labels.listingImageSaved);
      await refreshAudit();
    } catch (caught) {
      setError(errorMessage(caught, labels.listingImageError));
    } finally {
      setBusy(null);
      setUploadProgress(null);
    }
  }

  async function selectListingImage(mediaId: string | null) {
    if (!selectedRecord || !canManageMedia) return;
    setBusy(`cover-${mediaId ?? "automatic"}`);
    clearFeedback();
    try {
      const response = await apiClient.updateRecordCover(selectedRecord.id, {
        mediaId,
        reason: mediaId ? "Existing archive photo selected as listing image" : "Listing image returned to automatic fallback"
      });
      applyUpdatedRecord(response.data);
      setNotice(mediaId ? labels.listingImageSaved : labels.listingImageAutomatic);
      await refreshAudit();
    } catch (caught) {
      setError(errorMessage(caught, labels.listingImageError));
    } finally {
      setBusy(null);
    }
  }

  async function previewMedia(item: AdminMediaItem) {
    setBusy(`preview-${item.id}`);
    clearFeedback();
    try {
      const response = await apiClient.getAdminMediaUrl(item.id);
      setPreview({ item, url: response.data.url });
    } catch (caught) {
      setError(errorMessage(caught, labels.previewError));
    } finally {
      setBusy(null);
    }
  }

  async function removeMedia(item: AdminMediaItem) {
    if (!selectedRecord || !canManageMedia || isPublished) return;
    const trimmedReason = removalReason.trim();
    if (trimmedReason.length < 3) {
      setError(labels.removalReasonRequired);
      return;
    }

    setBusy(`remove-${item.id}`);
    clearFeedback();
    try {
      const response = await apiClient.removeRecordMedia(selectedRecord.id, item.id, { reason: trimmedReason });
      applyUpdatedRecord(response.data);
      setPendingRemoval(null);
      setRemovalReason("");
      setNotice(response.meta.storageCleaned ? labels.mediaRemoved : labels.mediaRemovedCleanupPending);
      await refreshAudit();
    } catch (caught) {
      setError(errorMessage(caught, labels.mediaRemoveError));
    } finally {
      setBusy(null);
    }
  }

  async function moveMedia(item: AdminMediaItem, direction: -1 | 1) {
    if (!selectedRecord || !canManageMedia || isPublished) return;
    const currentIndex = selectedRecord.mediaItems.findIndex((candidate) => candidate.id === item.id);
    const nextIndex = currentIndex + direction;
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= selectedRecord.mediaItems.length) return;

    const orderedMediaIds = selectedRecord.mediaItems.map((candidate) => candidate.id);
    [orderedMediaIds[currentIndex], orderedMediaIds[nextIndex]] = [orderedMediaIds[nextIndex]!, orderedMediaIds[currentIndex]!];
    setBusy(`order-${item.id}`);
    clearFeedback();
    try {
      const response = await apiClient.reorderRecordMedia(selectedRecord.id, {
        orderedMediaIds,
        reason: direction < 0 ? labels.movedEarlierReason : labels.movedLaterReason
      });
      applyUpdatedRecord(response.data);
      setNotice(labels.mediaMoved);
      await refreshAudit();
    } catch (caught) {
      setError(errorMessage(caught, labels.mediaMoveError));
    } finally {
      setBusy(null);
    }
  }

  async function sendToMuseum() {
    if (!selectedRecord) return;
    setBusy("museum");
    clearFeedback();
    try {
      await apiClient.selectMuseumRecord(selectedRecord.id);
      setNotice(labels.sentToMuseum);
    } catch (caught) {
      setError(errorMessage(caught, labels.museumError));
    } finally {
      setBusy(null);
    }
  }

  async function clearMuseum() {
    setBusy("museum-clear");
    clearFeedback();
    try {
      await apiClient.clearMuseumSession();
      setNotice(labels.museumCleared);
    } catch (caught) {
      setError(errorMessage(caught, labels.museumError));
    } finally {
      setBusy(null);
    }
  }

  function openRecord(recordId: string) {
    clearFeedback();
    setTab("OVERVIEW");
    setSelectedId(recordId);
  }

  function closeRecord() {
    if (busy) return;
    setPreview(null);
    setSelectedId(null);
    setTab("OVERVIEW");
    clearFeedback();
  }

  function clearFeedback() {
    setError(null);
    setNotice(null);
  }

  const isPublished = selectedRecord?.status === "PUBLISHED";

  return (
    <div className="records-console">
      <section className="records-queue" aria-label={labels.queue}>
        <div className="records-queue-head">
          <div><p>{labels.queueEyebrow}</p><h2>{labels.queue}</h2><span>{labels.queueHint}</span></div>
          <span className="records-total"><b>{filteredRecords.length}</b><small>{labels.ofRecords} {records.length}</small></span>
        </div>

        <div className="records-filter-bar">
          <label className="records-search">
            <span className="sr-only">{labels.search}</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={labels.searchPlaceholder} />
            {query ? <button type="button" onClick={() => setQuery("")} aria-label={labels.clearSearch}>x</button> : null}
          </label>

          <label className="records-entity-filter">
            <span>{labels.entity}</span>
            <select value={entity} onChange={(event) => setEntity(event.target.value as EntityFilter)}>
              <option value="ALL">{labels.allEntities}</option>
              {ENTITY_TYPES.map((type) => <option key={type} value={type}>{labels.entityTypes[type]}</option>)}
            </select>
          </label>
        </div>

        <div className="records-status-tabs" role="group" aria-label={labels.filters}>
          {statusFilters.map((filter) => (
            <button className={filter === status ? "active" : ""} key={filter} onClick={() => setStatus(filter)} type="button">
              <span>{labels.statuses[filter]}</span><b>{statusCounts[filter]}</b>
            </button>
          ))}
        </div>

        <div className="records-queue-list" aria-busy={isLoading}>
          {error && !selectedRecord ? <p className="admin-feedback error" role="alert">{error}</p> : null}
          {isLoading ? <p className="admin-muted records-empty">{labels.loading}</p> : null}
          {!isLoading && filteredRecords.length === 0 ? <p className="admin-muted records-empty">{labels.empty}</p> : null}
          {filteredRecords.map((record) => {
            const readyCount = record.mediaItems.filter((item) => item.status === "READY").length;
            return (
              <button className="record-queue-item" aria-haspopup="dialog" key={record.id} onClick={() => openRecord(record.id)} type="button">
                <span className="record-queue-identity">
                  <strong>{locale === "ar" ? record.displayNameAr : record.displayNameEn ?? record.displayNameAr}</strong>
                  <small>{locale === "ar" ? record.displayNameEn ?? record.externalKey : record.displayNameAr}</small>
                </span>
                <span className="record-queue-type">{labels.entityTypes[record.entityType]}</span>
                <span className="record-queue-meta">
                  <i className={`status-dot status-${record.status.toLocaleLowerCase("en")}`} aria-hidden="true" />
                  {labels.statuses[record.status]}<b>{readyCount}/{record.mediaItems.length}</b>
                </span>
                <span className="record-queue-open" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </section>

      {selectedRecord ? (
        <div className="record-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeRecord(); }}>
          <section className="record-review" role="dialog" aria-modal="true" aria-labelledby="record-dialog-title" aria-hidden={preview ? true : undefined}>
            <div className="record-dialog-bar">
              <strong>{labels.recordDetails}</strong>
              <button disabled={busy !== null} type="button" onClick={closeRecord} aria-label={labels.close}>x</button>
            </div>
            <div className="record-review-scroll">
            <header className="record-review-head">
              <div className="record-review-title">
                <span className={`status-pill status-${selectedRecord.status.toLocaleLowerCase("en")}`}>{labels.statuses[selectedRecord.status]}</span>
                <p>{selectedRecord.externalKey}</p>
                <h2 id="record-dialog-title">{locale === "ar" ? selectedRecord.displayNameAr : selectedRecord.displayNameEn ?? selectedRecord.displayNameAr}</h2>
                <small>{locale === "ar" ? selectedRecord.displayNameEn : selectedRecord.displayNameAr}</small>
              </div>
              <div className="record-channel-actions">
                {isPublished ? <a href={`${publicWebBaseUrl}/${locale}/record/${selectedRecord.id}`} target="_blank" rel="noreferrer">{labels.openPublic}</a> : null}
                <a href={`${museumBaseUrl}/${locale}`} target="_blank" rel="noreferrer">{labels.openMuseum}</a>
                {isPublished && canCurate ? <button disabled={busy !== null} type="button" onClick={() => void sendToMuseum()}>{labels.sendMuseum}</button> : null}
                {canCurate ? <button disabled={busy !== null} type="button" onClick={() => void clearMuseum()}>{labels.clearMuseum}</button> : null}
              </div>
            </header>

            <Workflow record={selectedRecord} labels={labels} />

            <div className="record-detail-tabs" role="tablist">
              {(["OVERVIEW", "MEDIA", "ACTIVITY"] as const).map((value) => (
                <button className={tab === value ? "active" : ""} key={value} onClick={() => setTab(value)} role="tab" type="button">
                  {labels.tabs[value]}{value === "MEDIA" ? <b>{selectedRecord.mediaItems.length}</b> : null}{value === "ACTIVITY" ? <b>{recordAudit.length}</b> : null}
                </button>
              ))}
            </div>

            {error ? <p className="admin-feedback error" role="alert">{error}</p> : null}
            {notice ? <p className="admin-feedback success" role="status">{notice}</p> : null}

            {tab === "OVERVIEW" ? (
              <div className="record-overview-panel">
                <section className="record-form-section">
                  <div className="record-section-head">
                    <div><h3>{labels.metadata}</h3><p>{isPublished ? labels.publishedLock : labels.metadataHint}</p></div>
                    <span>{formatDate(selectedRecord.updatedAt, locale)}</span>
                  </div>
                  <div className="record-form-grid">
                    <Field label={labels.nameAr} wide><input value={form.displayNameAr} disabled={!canCurate || isPublished} onChange={(event) => setForm({ ...form, displayNameAr: event.target.value })} /></Field>
                    <Field label={labels.nameEn} wide><input dir="ltr" value={form.displayNameEn} disabled={!canCurate || isPublished} onChange={(event) => setForm({ ...form, displayNameEn: event.target.value })} /></Field>
                    <Field label={labels.entity}><select value={form.entityType} disabled={!canCurate || isPublished} onChange={(event) => setForm({ ...form, entityType: event.target.value as EntityType })}>{ENTITY_TYPES.map((type) => <option key={type} value={type}>{labels.entityTypes[type]}</option>)}</select></Field>
                    <Field label={labels.year}><input inputMode="numeric" value={form.year} disabled={!canCurate || isPublished} onChange={(event) => setForm({ ...form, year: event.target.value.replace(/[^0-9]/g, "").slice(0, 4) })} /></Field>
                    <Field label={labels.regionAr}><input value={form.regionAr} disabled={!canCurate || isPublished} onChange={(event) => setForm({ ...form, regionAr: event.target.value })} /></Field>
                    <Field label={labels.regionEn}><input dir="ltr" value={form.regionEn} disabled={!canCurate || isPublished} onChange={(event) => setForm({ ...form, regionEn: event.target.value })} /></Field>
                  </div>
                </section>

                <section className="record-decision-section">
                  <div className="record-section-head">
                    <div><h3>{labels.decision}</h3><p>{labels.decisionHint}</p></div>
                    <Readiness record={selectedRecord} labels={labels} />
                  </div>
                  {canCurate ? (
                    <>
                      <label className="record-decision-reason"><span>{labels.reason}</span><textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} placeholder={labels.reasonPlaceholder} /></label>
                      <div className="record-decision-actions">
                        {!isPublished ? <button className="admin-secondary" disabled={busy !== null} onClick={() => void saveMetadata()} type="button">{busy === "save-metadata" ? labels.working : labels.saveMetadata}</button> : null}
                        {selectedRecord.status !== "PUBLISHED" && selectedRecord.status !== "VERIFIED" ? <button className="admin-secondary" disabled={busy !== null} onClick={() => void applyAction("verify", apiClient.verifyRecord)} type="button">{busy === "verify" ? labels.working : labels.verify}</button> : null}
                        {selectedRecord.status === "VERIFIED" ? <button className="admin-primary compact" disabled={busy !== null} onClick={() => void applyAction("publish", apiClient.publishRecord)} type="button">{busy === "publish" ? labels.working : labels.publish}</button> : null}
                        {selectedRecord.status !== "WITHHELD" ? <button className="admin-danger" disabled={busy !== null} onClick={() => void applyAction("withhold", apiClient.withholdRecord)} type="button">{busy === "withhold" ? labels.working : labels.withhold}</button> : null}
                      </div>
                    </>
                  ) : <p className="admin-muted">{labels.readOnly}</p>}
                </section>
              </div>
            ) : null}

            {tab === "MEDIA" ? (
              <div className={`record-media-panel${isPublished ? " is-published" : ""}`}>
                <section className="media-library">
                  <div className="record-section-head"><div><h3>{labels.mediaLibrary}</h3><p>{labels.mediaLibraryHint}</p></div></div>
                  <div className="listing-image-manager">
                    <div className="listing-image-copy">
                      <span>{labels.listingImageEyebrow}</span>
                      <h4>{labels.listingImage}</h4>
                      <p>{labels.listingImageHint}</p>
                    </div>
                    <div className="listing-image-current">
                      <div className="listing-image-preview">
                        {coverUrl ? <img src={coverUrl} alt={labels.currentListingImage} /> : <span aria-hidden="true">{(selectedRecord.displayNameEn ?? selectedRecord.displayNameAr).slice(0, 1)}</span>}
                      </div>
                      <div><strong>{labels.currentListingImage}</strong><small>{selectedRecord.coverMediaId ? labels.readyForListings : labels.automaticFallback}</small></div>
                      {canManageMedia ? <button className="admin-secondary" disabled={busy !== null} onClick={() => void selectListingImage(null)} type="button">{busy === "cover-automatic" ? labels.working : labels.useAutomatic}</button> : null}
                    </div>
                    {canManageMedia ? (
                      <div className="listing-image-upload">
                        <input ref={listingInputRef} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={(event) => setListingFile(event.target.files?.[0] ?? null)} />
                        <span>{listingFile?.name ?? labels.listingImageFileHint}</span>
                        <button className="admin-primary compact" disabled={busy !== null || !listingFile} onClick={() => void uploadListingImage()} type="button">{busy === "upload-listing-image" ? labels.working : labels.uploadListingImage}</button>
                        {busy === "upload-listing-image" && uploadProgress !== null ? <UploadProgress value={uploadProgress} label={labels.uploadProgress} /> : null}
                      </div>
                    ) : null}
                  </div>
                  {selectedRecord.mediaItems.length ? (
                    <div className="media-asset-grid">
                      {selectedRecord.mediaItems.map((item, mediaIndex) => (
                        <article className={`media-asset${selectedRecord.coverMediaId === item.id ? " is-listing-image" : ""}${pendingRemoval === item.id ? " is-removing" : ""}`} key={item.id}>
                          <span className={`media-kind-mark kind-${item.kind.toLocaleLowerCase("en")}`}>{labels.mediaKinds[item.kind].slice(0, 1)}</span>
                          <div><strong>{item.collection === "LOGO" ? labels.listingImage : locale === "ar" ? item.titleAr : item.titleEn}</strong><small>{item.collection === "LOGO" ? labels.dedicatedListingImage : labels.mediaKinds[item.kind]} · {labels.mediaStatuses[item.status]}{selectedRecord.coverMediaId === item.id ? ` · ${labels.selectedForListings}` : ""}</small><em>{item.mimeType ?? labels.unknownFormat}{item.bytes ? ` · ${formatBytes(item.bytes)}` : ""}</em></div>
                          <div className="media-asset-actions">
                            {canManageMedia && !isPublished ? <div className="media-order-controls" role="group" aria-label={labels.mediaOrder}>
                              <button aria-label={labels.moveEarlier} className="media-order-button" disabled={busy !== null || mediaIndex === 0} onClick={() => void moveMedia(item, -1)} title={labels.moveEarlier} type="button"><span className="media-order-arrow is-up" aria-hidden="true" /></button>
                              <button aria-label={labels.moveLater} className="media-order-button" disabled={busy !== null || mediaIndex === selectedRecord.mediaItems.length - 1} onClick={() => void moveMedia(item, 1)} title={labels.moveLater} type="button"><span className="media-order-arrow is-down" aria-hidden="true" /></button>
                            </div> : null}
                            {canManageMedia && item.kind === "PHOTO" && item.status === "READY" && selectedRecord.coverMediaId !== item.id ? <button disabled={busy !== null} onClick={() => void selectListingImage(item.id)} type="button">{busy === `cover-${item.id}` ? labels.working : labels.useForListings}</button> : null}
                            <button disabled={busy !== null} onClick={() => void previewMedia(item)} type="button">{busy === `preview-${item.id}` ? labels.working : labels.preview}</button>
                            {canManageMedia && !isPublished ? <button className="media-remove-trigger" disabled={busy !== null} onClick={() => { setPendingRemoval((current) => current === item.id ? null : item.id); setRemovalReason(""); }} type="button">{labels.removeMedia}</button> : null}
                          </div>
                          {pendingRemoval === item.id ? <div className="media-remove-confirm"><p>{labels.removeMediaHint}</p><input value={removalReason} onChange={(event) => setRemovalReason(event.target.value)} placeholder={labels.removalReasonPlaceholder} autoFocus /><div><button className="admin-secondary" onClick={() => { setPendingRemoval(null); setRemovalReason(""); }} type="button">{labels.cancel}</button><button className="admin-danger" disabled={busy !== null || removalReason.trim().length < 3} onClick={() => void removeMedia(item)} type="button">{busy === `remove-${item.id}` ? labels.working : labels.confirmRemove}</button></div></div> : null}
                        </article>
                      ))}
                    </div>
                  ) : <p className="admin-muted">{labels.noMedia}</p>}
                </section>

                {canManageMedia && !isPublished ? (
                  <section className="media-add-section">
                    <div className="record-section-head"><div><h3>{labels.addMedia}</h3><p>{labels.addMediaHint}</p></div></div>
                    <div className="media-kind-tabs" role="group" aria-label={labels.mediaType}>{MEDIA_KINDS.map((kind) => <button className={mediaKind === kind ? "active" : ""} key={kind} onClick={() => setMediaKind(kind)} type="button">{labels.mediaKinds[kind]}</button>)}</div>
                    <div className="media-upload-row"><input ref={fileInputRef} type="file" accept={acceptForKind(mediaKind)} onChange={(event) => setMediaFile(event.target.files?.[0] ?? null)} /><span>{mediaFile?.name ?? labels.noFile}</span><button className="admin-primary compact" disabled={busy !== null || !mediaFile} onClick={() => void uploadMedia()} type="button">{busy === "upload-media" ? labels.working : labels.upload}</button></div>
                    {busy === "upload-media" && uploadProgress !== null ? <UploadProgress value={uploadProgress} label={labels.uploadProgress} /> : null}
                    <button className="media-reference-toggle" onClick={() => setShowReference((current) => !current)} type="button">{labels.referenceToggle}</button>
                    {showReference ? <div className="media-reference-row"><input value={mediaReference} onChange={(event) => setMediaReference(event.target.value)} placeholder={labels.referencePlaceholder} /><button className="admin-secondary" disabled={busy !== null} onClick={() => void saveMediaReference()} type="button">{busy === "reference-media" ? labels.working : labels.saveReference}</button></div> : null}
                  </section>
                ) : null}
              </div>
            ) : null}

            {tab === "ACTIVITY" ? (
              <section className="record-activity-panel">
                <div className="record-section-head"><div><h3>{labels.activity}</h3><p>{labels.activityHint}</p></div></div>
                {recordAudit.length ? <div className="record-timeline">{recordAudit.map((entry) => <article key={entry.id}><i aria-hidden="true" /><div><strong>{labels.auditActions[entry.action] ?? (entry.action === "RECORD_COVER_UPDATED" ? labels.listingImageUpdated : entry.action === "MEDIA_REMOVED" ? labels.mediaRemovedAction : entry.action === "MEDIA_REORDERED" ? labels.mediaReorderedAction : entry.action)}</strong><p>{entry.reason ?? labels.noReason}</p><small>{formatDate(entry.occurredAt, locale)}</small></div></article>)}</div> : <p className="admin-muted">{labels.noAudit}</p>}
              </section>
            ) : null}
            </div>
          </section>
        </div>
      ) : null}

      {preview ? <PreviewDialog preview={preview} locale={locale} labels={labels} onClose={() => setPreview(null)} /> : null}
    </div>
  );
}

function Workflow({ record, labels }: { record: AdminRecord; labels: Labels }) {
  const active = record.status === "PUBLISHED" ? 3 : record.status === "VERIFIED" ? 2 : 1;
  return <ol className="record-workflow" aria-label={labels.workflow}>{labels.workflowSteps.map((step, index) => <li className={index + 1 <= active ? "complete" : ""} key={step}><b>{index + 1}</b><span>{step}</span></li>)}</ol>;
}

function Readiness({ record, labels }: { record: AdminRecord; labels: Labels }) {
  const ready = new Set(record.mediaItems.filter((item) => item.status === "READY").map((item) => item.kind));
  return <span className="record-readiness">{ready.size}/{MEDIA_KINDS.length} {labels.mediaReady}</span>;
}

function Field({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={wide ? "wide" : undefined}><span>{label}</span>{children}</label>;
}

function UploadProgress({ value, label }: { value: number; label: string }) {
  return <div className="admin-upload-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}><span style={{ width: `${value}%` }} /><b>{value}%</b></div>;
}

function PreviewDialog({ preview, locale, labels, onClose }: { preview: MediaPreview; locale: Locale; labels: Labels; onClose: () => void }) {
  const title = locale === "ar" ? preview.item.titleAr : preview.item.titleEn;
  const mimeType = preview.item.mimeType?.toLocaleLowerCase("en") ?? "";
  const isImage = preview.item.kind === "PHOTO" || mimeType.startsWith("image/");
  const isVideo = preview.item.kind === "VIDEO" || mimeType.startsWith("video/");
  return <div className="admin-media-modal" role="dialog" aria-modal="true" aria-label={labels.preview} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="admin-media-dialog"><header><div><strong>{title}</strong><span>{labels.mediaKinds[preview.item.kind]}</span></div><button type="button" onClick={onClose} aria-label={labels.close}>x</button></header><div className="admin-media-preview">{isImage ? <img src={preview.url} alt={title} /> : null}{isVideo ? <video src={preview.url} controls autoPlay /> : null}{!isImage && !isVideo ? <iframe src={preview.url} title={title} /> : null}</div></div></div>;
}

type MediaPreview = { item: AdminMediaItem; url: string };
type RecordForm = { entityType: EntityType; displayNameAr: string; displayNameEn: string; regionAr: string; regionEn: string; year: string };
type Labels = ReturnType<typeof getLabels>;
const emptyRecordForm: RecordForm = { entityType: "INDIVIDUAL", displayNameAr: "", displayNameEn: "", regionAr: "", regionEn: "", year: "" };

function toRecordForm(record: AdminRecord): RecordForm { return { entityType: record.entityType, displayNameAr: record.displayNameAr, displayNameEn: record.displayNameEn ?? "", regionAr: record.regionAr ?? "", regionEn: record.regionEn ?? "", year: record.year ? String(record.year) : "" }; }
function nullableText(value: string) { return value.trim() || null; }
function normalizeSearch(value: string) { return value.normalize("NFKD").replace(/[\u064B-\u065F\u0670]/g, "").replace(/[أإآ]/g, "ا").toLocaleLowerCase(); }
function errorMessage(value: unknown, fallback: string) { return value instanceof Error ? value.message : fallback; }
function formatBytes(value?: number) { if (!value) return "-"; return value >= 1048576 ? `${(value / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(value / 1024))} KB`; }
function formatDate(value: string | undefined, locale: Locale) { return value ? new Intl.DateTimeFormat(locale === "ar" ? "ar-BH" : "en-BH", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "-"; }
function acceptForKind(kind: MediaKind) { return kind === "DOCUMENT" ? "application/pdf,.pdf" : kind === "PHOTO" ? "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" : "video/mp4,video/webm,video/quicktime,.mp4,.mov,.webm"; }

function getLabels(locale: Locale) {
  const listing = locale === "ar" ? {
    automaticFallback: "اختيار تلقائي من الصور الأرشيفية",
    currentListingImage: "الصورة الحالية في القوائم",
    dedicatedListingImage: "صورة عرض مخصصة",
    listingFileRequired: "اختر صورة قبل الرفع.",
    listingImage: "صورة العرض",
    listingImageAutomatic: "عادت صورة العرض إلى الاختيار التلقائي.",
    listingImageError: "تعذر تحديث صورة العرض.",
    listingImageEyebrow: "الظهور في الموقع",
    listingImageFileHint: "PNG أو JPG أو WebP، ويفضل شعار بخلفية شفافة",
    listingImageHint: "الشعار أو الصورة التي تظهر مع الاسم في نتائج البحث والصفحات العامة.",
    listingImageSaved: "تم حفظ صورة العرض وتحديث القنوات العامة.",
    listingImageUpdated: "تحديث صورة العرض",
    readyForListings: "جاهزة للموقع العام وشاشات المتحف",
    selectedForListings: "مختارة للعرض",
    uploadListingImage: "رفع واستخدام",
    useAutomatic: "اختيار تلقائي",
    useForListings: "استخدام للعرض"
  } : {
    automaticFallback: "Automatically selected from archive photos",
    currentListingImage: "Current listing image",
    dedicatedListingImage: "Dedicated listing image",
    listingFileRequired: "Choose an image before uploading.",
    listingImage: "Listing image",
    listingImageAutomatic: "The listing image now uses the automatic fallback.",
    listingImageError: "Unable to update the listing image.",
    listingImageEyebrow: "Public presentation",
    listingImageFileHint: "PNG, JPG, or WebP; a transparent logo works best",
    listingImageHint: "The logo or portrait shown beside this name in search results and public pages.",
    listingImageSaved: "Listing image saved and public channels updated.",
    listingImageUpdated: "Listing image updated",
    readyForListings: "Ready for the public site and museum displays",
    selectedForListings: "Selected for listings",
    uploadListingImage: "Upload and use",
    useAutomatic: "Use automatic",
    useForListings: "Use for listings"
  } as const;
  const common = {
    ...listing,
    statuses: locale === "ar" ? { ALL: "الكل", INGESTED: "قيد المراجعة", VERIFIED: "تم التحقق", PUBLISHED: "منشور", WITHHELD: "محجوب" } : { ALL: "All", INGESTED: "In review", VERIFIED: "Verified", PUBLISHED: "Published", WITHHELD: "Withheld" },
    entityTypes: locale === "ar" ? { INDIVIDUAL: "فرد", FAMILY: "عائلة", ORGANISATION: "مؤسسة", MINISTRY: "وزارة" } : { INDIVIDUAL: "Individual", FAMILY: "Family", ORGANISATION: "Organisation", MINISTRY: "Ministry" },
    mediaKinds: locale === "ar" ? { DOCUMENT: "وثيقة", PHOTO: "صورة", VIDEO: "فيديو" } : { DOCUMENT: "Document", PHOTO: "Photo", VIDEO: "Video" },
    mediaStatuses: locale === "ar" ? { PROCESSING: "قيد المعالجة", READY: "جاهز", FAILED: "فشل" } : { PROCESSING: "Processing", READY: "Ready", FAILED: "Failed" },
    ofRecords: locale === "ar" ? "من أصل" : "of",
    queueHint: locale === "ar" ? "ابحث ثم اختر اسماً لفتح مساحة المراجعة." : "Search, then select a name to open its review workspace.",
    recordDetails: locale === "ar" ? "تفاصيل السجل" : "Record details",
    cancel: locale === "ar" ? "إلغاء" : "Cancel",
    confirmRemove: locale === "ar" ? "إزالة الوسيط" : "Remove media",
    mediaRemoveError: locale === "ar" ? "تعذرت إزالة الوسيط." : "Unable to remove the media item.",
    mediaRemoved: locale === "ar" ? "تمت إزالة الوسيط وملف التخزين بنجاح." : "Media and its stored file were removed.",
    mediaRemovedAction: locale === "ar" ? "إزالة وسيط" : "Media removed",
    mediaRemovedCleanupPending: locale === "ar" ? "تمت إزالة الوسيط من السجل، وتحتاج عملية تنظيف التخزين إلى إعادة المحاولة." : "Media was removed from the record; storage cleanup needs a retry.",
    removeMedia: locale === "ar" ? "إزالة" : "Remove",
    removeMediaHint: locale === "ar" ? "سيختفي هذا الوسيط من السجل والقنوات العامة. اكتب سبباً للتدقيق." : "This item will be removed from the record and public channels. Add an audit reason.",
    removalReasonPlaceholder: locale === "ar" ? "سبب إزالة الوسيط..." : "Reason for removing this media...",
    removalReasonRequired: locale === "ar" ? "أدخل سبباً واضحاً لإزالة الوسيط." : "Enter a clear reason for removing this media.",
    uploadProgress: locale === "ar" ? "تقدم رفع الملف" : "File upload progress",
    mediaOrder: locale === "ar" ? "ترتيب الوسائط" : "Media order",
    moveEarlier: locale === "ar" ? "نقل إلى الأعلى" : "Move earlier",
    moveLater: locale === "ar" ? "نقل إلى الأسفل" : "Move later",
    movedEarlierReason: locale === "ar" ? "تقديم الوسيط في ترتيب العرض" : "Media moved earlier in the presentation order",
    movedLaterReason: locale === "ar" ? "تأخير الوسيط في ترتيب العرض" : "Media moved later in the presentation order",
    mediaMoved: locale === "ar" ? "تم حفظ ترتيب الوسائط." : "Media order saved.",
    mediaMoveError: locale === "ar" ? "تعذر حفظ ترتيب الوسائط." : "Unable to save the media order.",
    mediaReorderedAction: locale === "ar" ? "إعادة ترتيب الوسائط" : "Media reordered"
  } as const;
  return locale === "ar" ? {
    ...common, actionComplete: { verify: "تم التحقق من السجل.", publish: "تم نشر السجل على الموقع العام.", withhold: "تم حجب السجل." }, actionError: "تعذر تنفيذ الإجراء.", activity: "سجل النشاط", activityHint: "كل تغيير على هذا السجل ووسائطه محفوظ مع الوقت والسبب.", addMedia: "إضافة أو استبدال وسيط", addMediaHint: "اختر النوع ثم ارفع ملفاً واحداً. يخضع الملف للمراجعة قبل النشر.", allEntities: "جميع أنواع الكيانات", arabicNameRequired: "الاسم العربي مطلوب.", auditActions: { RECORD_UPDATED: "تحديث البيانات", RECORD_VERIFIED: "التحقق من السجل", RECORD_PUBLISHED: "نشر السجل", RECORD_WITHHELD: "حجب السجل", MEDIA_UPSERTED: "تحديث الوسائط", MEDIA_ADDED: "إضافة وسيط", MEDIA_STATUS_UPDATED: "تحديث حالة الوسيط" } as Record<string, string>, clearMuseum: "إعادة العرض التلقائي", clearSearch: "مسح البحث", close: "إغلاق", decision: "قرار المراجعة", decisionHint: "اكتب سبباً واضحاً ثم احفظ أو غيّر مرحلة السجل.", empty: "لا توجد سجلات مطابقة.", entity: "نوع الكيان", filters: "حالة السجل", loadError: "تعذر تحميل مساحة مراجعة السجلات.", loading: "جاري تحميل السجلات...", mediaActionError: "تعذر حفظ الوسائط.", mediaFileRequired: "اختر ملفاً قبل الرفع.", mediaLibrary: "مكتبة الوسائط", mediaLibraryHint: "راجع كل أصل مرتبط بالسجل قبل التحقق والنشر.", mediaReady: "أنواع وسائط جاهزة", mediaReferenceRequired: "أدخل مساراً أو رابطاً للوسائط.", mediaSaved: "تم حفظ الوسيط وربطه بالسجل.", mediaType: "نوع الوسيط", metadata: "بيانات السجل", metadataHint: "صحح الحقول الأساسية. تعديل سجل متحقق منه يعيده للمراجعة.", museumCleared: "عادت شاشات المتحف إلى العرض التلقائي.", museumError: "تعذر تحديث شاشات المتحف.", nameAr: "الاسم بالعربية", nameEn: "الاسم بالإنجليزية", noAudit: "لا يوجد نشاط مسجل لهذا السجل بعد.", noFile: "لم يتم اختيار ملف", noMedia: "لا توجد وسائط مرتبطة بهذا السجل.", noReason: "لا يوجد وصف إضافي", openMuseum: "فتح شاشة المتحف", openPublic: "فتح الملف العام", preview: "معاينة", previewError: "تعذر فتح معاينة الوسيط.", publishedLock: "السجل منشور. احجبه أولاً قبل تعديل البيانات.", publishedMediaLock: "السجل منشور. احجبه أولاً قبل استبدال وسائطه.", publish: "اعتماد ونشر", queue: "قائمة السجلات", queueEyebrow: "مساحة المراجعة", readOnly: "حسابك مخصص للعرض. لا يملك صلاحية تعديل أو اعتماد السجلات.", reason: "سبب التغيير أو القرار", reasonPlaceholder: "اكتب ملاحظة تدقيق واضحة...", reasonRequired: "أدخل سبباً واضحاً قبل تنفيذ الإجراء.", referencePlaceholder: "مسار التخزين أو رابط HTTPS", referenceToggle: "ربط مسار تخزين بدلاً من الرفع", regionAr: "المحافظة بالعربية", regionEn: "المحافظة بالإنجليزية", saveError: "تعذر حفظ بيانات السجل.", saveMetadata: "حفظ التعديلات", saveReference: "حفظ المسار", saved: "تم حفظ بيانات السجل.", savedNeedsReview: "تم الحفظ وإعادة السجل إلى مرحلة المراجعة.", search: "بحث", searchPlaceholder: "ابحث بالاسم أو المفتاح الخارجي...", sendMuseum: "إرسال إلى الشاشات", sentToMuseum: "تم إرسال السجل إلى شاشات المتحف.", tabs: { OVERVIEW: "نظرة عامة", MEDIA: "الوسائط", ACTIVITY: "النشاط" }, unknownFormat: "صيغة غير محددة", upload: "رفع الملف", verify: "التحقق", withhold: "حجب السجل", workflow: "مراحل السجل", workflowSteps: ["الإضافة والمراجعة", "التحقق", "النشر"], working: "جاري التنفيذ...", year: "السنة"
  } : {
    ...common, actionComplete: { verify: "Record verified.", publish: "Record published to the public archive.", withhold: "Record withheld." }, actionError: "Unable to apply the record action.", activity: "Activity trail", activityHint: "Every change to this record and its media is retained with its reason and time.", addMedia: "Add or replace media", addMediaHint: "Choose a type and upload one file. Assets are reviewed before publication.", allEntities: "All entity types", arabicNameRequired: "The Arabic name is required.", auditActions: { RECORD_UPDATED: "Metadata updated", RECORD_VERIFIED: "Record verified", RECORD_PUBLISHED: "Record published", RECORD_WITHHELD: "Record withheld", MEDIA_UPSERTED: "Media updated", MEDIA_ADDED: "Media added", MEDIA_STATUS_UPDATED: "Media state updated" } as Record<string, string>, clearMuseum: "Return to attract mode", clearSearch: "Clear search", close: "Close", decision: "Review decision", decisionHint: "Provide a clear reason, then save or move the record to its next stage.", empty: "No records match these filters.", entity: "Entity type", filters: "Record status", loadError: "Unable to load the records workspace.", loading: "Loading records...", mediaActionError: "Unable to save media.", mediaFileRequired: "Choose a file before uploading.", mediaLibrary: "Media library", mediaLibraryHint: "Inspect every asset linked to the record before verification and publishing.", mediaReady: "media types ready", mediaReferenceRequired: "Enter a media storage path or URL.", mediaSaved: "Media saved and linked to the record.", mediaType: "Media type", metadata: "Record metadata", metadataHint: "Correct the core fields. Editing a verified record returns it to review.", museumCleared: "Museum screens returned to attract mode.", museumError: "Unable to update the museum screens.", nameAr: "Arabic name", nameEn: "English name", noAudit: "No activity has been recorded for this record yet.", noFile: "No file selected", noMedia: "No media is linked to this record.", noReason: "No additional description", openMuseum: "Open museum display", openPublic: "Open public profile", preview: "Preview", previewError: "Unable to open the media preview.", publishedLock: "This record is published. Withhold it before editing metadata.", publishedMediaLock: "This record is published. Withhold it before replacing media.", publish: "Approve and publish", queue: "Record queue", queueEyebrow: "Review workspace", readOnly: "Your account is read only and cannot modify or approve records.", reason: "Reason for change or decision", reasonPlaceholder: "Add a clear audit note...", reasonRequired: "Enter a clear reason before applying this action.", referencePlaceholder: "Storage path or HTTPS URL", referenceToggle: "Attach a storage reference instead", regionAr: "Governorate in Arabic", regionEn: "Governorate in English", saveError: "Unable to save record metadata.", saveMetadata: "Save changes", saveReference: "Save reference", saved: "Record metadata saved.", savedNeedsReview: "Changes saved and record returned to review.", search: "Search", searchPlaceholder: "Search by name or external key...", sendMuseum: "Send to displays", sentToMuseum: "Record sent to the museum screens.", tabs: { OVERVIEW: "Overview", MEDIA: "Media", ACTIVITY: "Activity" }, unknownFormat: "Unknown format", upload: "Upload file", verify: "Verify", withhold: "Withhold record", workflow: "Record workflow", workflowSteps: ["Added and reviewed", "Verification", "Publication"], working: "Working...", year: "Year"
  };
}
