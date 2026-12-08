# Admin Operator Guide

Last updated: 2026-08-30

This guide is for MOI archive operators, curators, and administrators using the Documenting National Resilience admin console.

## Admin URLs

Local development:

- Admin home: `http://localhost:3002/ar`
- Records: `http://localhost:3002/ar/records`
- Add Archives: `http://localhost:3002/ar/ingest`
- Users: `http://localhost:3002/ar/users`
- Monitoring: `http://localhost:3002/ar/monitoring`

Production URLs will be provided by MOI hosting.

## Roles

| Role | Intended user | Capabilities |
| --- | --- | --- |
| `SUPER_ADMIN` | Senior MOI owner / release operator | Full admin access, account management, archive entry, review, media, and audit export. |
| `APPROVER` | Approval authority | Review, verify, publish, withhold, and export audit evidence. |
| `ADMIN` | Archive entry operator | Add one or several archive records and assign documents, photos, and videos. |
| `CURATOR` | Legacy archive reviewer | Review records, manage media, verify/publish/withhold, export audit. |
| `INGEST_OPERATOR` | Legacy data import operator | Add archive records and manage media. |
| `VIEWER` | Read-only reviewer | View admin dashboards and records. |

Production role assignment is owned by MOI. The hierarchy exposed in Admin > Users is SUPER_ADMIN, APPROVER, then normal ADMIN; legacy CURATOR, INGEST_OPERATOR, and VIEWER roles remain available for compatibility. The system enforces route permissions in the API.

## Managing Admin Accounts

Use Admin > Users with a `SUPER_ADMIN` account.

Supported account tasks:

- create admin accounts,
- update account names and roles,
- change/reset account passwords,
- delete managed admin accounts,
- audit account-management actions.

Passwords must be at least 12 characters. The signed-in account cannot delete itself, and the final managed `SUPER_ADMIN` cannot be demoted or deleted. Admin access is scoped to the current browser tab and signs out after the configured inactivity period.

## Daily Start Checklist

1. Open Admin > Monitoring.
2. Confirm readiness counters load.
3. Confirm API health is green:

```bash
curl -f "$API_BASE_URL/v1/health"
curl -f "$API_BASE_URL/v1/health/deep"
```

4. Check pending review count.
5. Check failed archive additions and warnings.
6. Export audit CSV if this is a demo, handover, or release day.

## Adding Archives

Use Admin > Add Archives for normal operations. The screen offers two operator-friendly choices.

### Add One Archive

1. Choose the archive category: individual, family, organisation, or ministry.
2. Enter the Arabic name and, when available, the English name.
3. Add the governorate and year when these details are known.
4. Select the documents, book pages, photographs, and videos belonging to that name. The four media groups are kept visibly separate.
5. Review the summary, then click `Check and add to review`.
6. Open Admin > Records to review the new record before verification and publication.

Multiple files can be selected in every media group. Nothing is published automatically.

### Add Several Archives

1. Download the spreadsheet template from Admin > Add Archives.
2. Enter one person, family, organisation, or ministry per row in Excel. Arabic name and category are required; English name, governorate, and year are optional.
3. Upload the completed `.xlsx` or `.csv` spreadsheet.
4. Review the name list and its automatic upload numbers. Names can also be added using the form. The download icon exports the numbered list.
5. Choose `Continue to media`, then `Choose media folder`. Full names or upload numbers in folders and filenames suggest the correct owner. Documents, Books, Photos and Videos subfolders suggest the type.
6. Check the suggestions and previews. Use `Needs attention` to resolve missing or conflicting assignments, or leave those files out.
7. Choose `Review this batch`. Open `Review files` beside each name to inspect its files and book-page order. Back returns to the assignments.
8. Tick the review confirmation, then choose `Check and add to review`. Review any warnings before confirming them, and check the completion totals before opening Admin > Records.

Nothing is uploaded before confirmation, and nothing is published automatically. Upload numbers are local to the batch, not permanent archive IDs. Matching uses filenames/folder names, not text inside photographs. See [Adding Several Archives](admin-bulk-media.md) for a simple folder example and matching limits.

### Technical Migration Tools

CSV/JSON manifests and command-line rehearsal remain available to the implementation team for an approved data migration or handover. They are not required for everyday archive operators.

```bash
pnpm import:rehearse -- --manifest path/to/moi-manifest.csv
pnpm import:rehearse -- --manifest path/to/moi-manifest.csv --commit
```

For non-local environments, command-line commit also requires `--allow-remote-write`.

## Reviewing Records

1. Open Admin > Records.
2. Use the status filters to find `INGESTED` or `VERIFIED` records.
3. Search by Arabic name, English name, or external key, then select a record from the queue.
4. Review:
   - Arabic display name,
   - English/transliteration name,
   - entity type,
   - year and region,
   - document/photo/video media status.
5. Use the Media tab to preview every protected source asset before approval.
6. Correct metadata or add media while the record is not published.
7. Enter a clear action reason.
8. Click `Verify`.
9. After final approval, click `Publish`.

The Overview, Media, and Activity tabs keep the current record in context. Activity is filtered to the selected record and its media. Links in the record header open the corresponding public profile and museum display, and a published record can be sent directly to the museum screens.

Published records are locked against silent editing. Use `Withhold`, provide the reason, make the correction, verify again, and republish. Editing a verified record returns it to the ingestion/review stage so the revised data receives a fresh approval.

Published records become visible on the public archive and museum search.

## Withholding Records

Use `Withhold` when a record should not be public.

Always provide a reason, for example:

- data correction pending,
- duplicate review required,
- media approval pending,
- legal/publication hold.

Withheld records are hidden from public search and published media APIs.

## Managing Media

Each record can have:

- `DOCUMENT`: signed decree PDF.
- `PHOTO`: ceremony/signing photo.
- `VIDEO`: ceremony video.

Use upload for local/dev or approved production upload workflows. Use reference paths when MOI storage/CDN paths are already prepared.

Single media upload is available from Admin > Records > Media for documents, photos, and videos. The protected Preview action supports images, scanned image documents, PDFs, and videos without exposing unpublished media through the public API. For new batches, use Admin > Add Archives and assign each media group directly to the correct name.

Accepted production references may be:

- object storage keys,
- CDN paths,
- approved HTTPS URLs,
- agreed handover paths mapped by hosting.

Media changes are audited.

### Removing And Ordering Media

Published records are locked against media removal and ordering. Withhold the record first, then open Records > select the name > Media.

- Use the circular up/down controls to set the order used by public galleries and museum media selection. End controls disable automatically.
- Choose `Remove`, enter a clear operational reason, and confirm to remove one item from the record and public channels.
- If object-storage cleanup cannot complete immediately, the record metadata is still removed safely and Monitoring shows an operator recovery action.
- The activity trail records the operator, reason, time, and resulting order/removal.

### Organisation Logos And Listing Images

Use Admin > Records > select a record > Media > Listing image.

1. Upload a dedicated PNG, JPG, or WebP logo/portrait and choose `Upload and use`; or choose `Use for listings` on an existing ready photo.
2. Confirm the current listing-image preview.
3. Open the public profile or search page to confirm presentation.
4. Choose `Use automatic` to return to the first suitable archival photo.

The selected image is used for search cards and public presentation. A dedicated logo is not added to the archival photo gallery and does not count as a ceremony photograph. Uploading or changing a listing image is permission-protected and audited.

## Monitoring

Admin > Monitoring shows:

- total records,
- public records,
- pending review,
- withheld records,
- record status distribution,
- entity mix,
- media completeness,
- ingestion totals,
- recent audit actions.

Monitoring also provides `Retry storage cleanup` for media whose database removal succeeded while object deletion was temporarily unavailable. Run it after the storage service recovers and retain the resulting completed/failed counts with the release log.

Admin home also shows live operational analytics and the three-step workflow:

1. ingestion,
2. review of records, fields, and media,
3. approval and publication.

Export audit CSV after:

- final import,
- demo rehearsal,
- publication batch,
- production deployment,
- any significant correction.

## Publication Rules

- Ingested records are not public by default.
- A record must be verified before publishing.
- Public search returns only published records.
- Public media URLs are generated only for ready media on published records.
- Museum reveal can only select published records.

## Evidence Commands

Use these from the repository root:

```bash
pnpm verify
pnpm walkthrough:prep
pnpm demo:rehearse
pnpm import:rehearse -- --manifest path/to/moi-manifest.csv
pnpm acceptance:capture
```

Evidence files are written under `docs/evidence`.

Use `docs/operator-walkthrough-playbook.md` for the structured MOI operator session and `docs/templates/operator-walkthrough-feedback.md` to capture participant feedback, issues, owners, and sign-off outcome.

## End Of Day Checklist

1. Confirm no unexpected failed import rows.
2. Confirm pending review count is understood.
3. Export audit CSV if records were published, withheld, or corrected.
4. Record any known data/media issues in the MOI release log.
5. Confirm backup and storage policies are active in production.
