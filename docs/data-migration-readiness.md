# Data Migration Readiness

Last updated: 2026-07-08

This guide defines the MOI handover format, validation flow, duplicate policy, and final import checklist for Documenting National Resilience records.

## Manifest Templates

- CSV template: `docs/templates/wathiqa-manifest-template.csv`
- JSON template: `docs/templates/wathiqa-manifest-template.json`

Each row represents one loyalty record. Media references can be storage object paths, CDN paths, or agreed handover paths that MOI hosting will map into object storage.

## Required Fields

| Field | Required | Notes |
| --- | --- | --- |
| `source` | Recommended | Batch name, file name, or MOI data source. CSV can repeat this per row. |
| `externalKey` | Yes | Stable MOI identifier. This is the primary merge key. |
| `entityType` | Yes | One of `INDIVIDUAL`, `FAMILY`, `ORGANISATION`, `MINISTRY`. |
| `displayNameAr` | Yes | Primary Arabic display name. |
| `displayNameEn` | Recommended | English/transliteration display name. Missing values create warnings. |
| `regionAr` | Optional | Arabic governorate/city/region. |
| `regionEn` | Optional | English governorate/city/region. |
| `year` | Optional | Numeric year, currently accepted from 1900 to 2200. |
| `documentRef` | Recommended | Signed decree PDF path/reference. |
| `photoRef` | Optional | Ceremony/signing image path/reference. |
| `videoRef` | Optional | Ceremony video path/reference. |

## Duplicate And Merge Policy

- `externalKey` is authoritative.
- If an incoming row has a new `externalKey`, it creates a new unpublished record.
- If an incoming row reuses an existing `externalKey`, it updates that record and keeps the current publication status.
- If the same `externalKey` appears multiple times in one manifest, later rows are predicted as updates and receive a warning.
- If an incoming row has the same normalized Arabic name and entity type as an existing record but a different `externalKey`, the dry-run report warns of a possible duplicate. MOI should confirm whether this is a true separate record or a merge/correction.
- Published records must not be overwritten during final import without an approved reason and post-import verification pass.

## Dry-Run Workflow

1. Upload or paste the CSV/JSON manifest in Admin > Ingestion.
2. Click `Validate only`.
3. Review totals:
   - Would create
   - Would update
   - Failed
   - Media linked
   - Warnings
4. Review every warning and failed row.
5. Correct the manifest until the dry-run report is accepted by MOI.
6. Click `Ingest batch` only after approval.

Dry-runs do not create records, update records, attach media, or save a batch history entry.

## Command-Line Import Rehearsal

For operator rehearsals and handover evidence, run a manifest dry-run from the repository root:

```bash
pnpm import:rehearse -- --manifest docs/templates/wathiqa-manifest-template.csv
```

The command:

- Parses CSV or JSON manifests.
- Computes manifest byte size and SHA-256 checksum.
- Summarizes document/photo/video references.
- Optionally checks local media files with `--media-root`.
- Calls the API dry-run endpoint.
- Writes Markdown and JSON evidence under `docs/evidence`.

Dry-run is the default and does not write archive records.

To commit a batch after dry-run validation:

```bash
pnpm import:rehearse -- --manifest path/to/moi-manifest.csv --commit
```

Commits against non-local API URLs are blocked unless `--allow-remote-write` is supplied after written MOI approval. For SSO/protected environments, set `ADMIN_BEARER_TOKEN` before running the command.

## Final Import Checklist

- Latest production database backup completed.
- Production `pnpm env:check` passed.
- Manifest source file name and checksum recorded.
- `pnpm import:rehearse` dry-run evidence captured and approved.
- Dry-run report exported or saved in the MOI release log.
- Failed rows are zero, or written approval exists for known failures.
- Duplicate external-key and duplicate-name warnings are resolved or accepted.
- Media object paths are present in the agreed storage location.
- Import is run by an approved `SUPER_ADMIN` or `INGEST_OPERATOR`.
- Post-import monitoring dashboard reviewed.
- Sample records verified in admin, public search, and museum console.
- Records remain unpublished until curator verification and publish approval.

## Post-Import Checks

Run:

```bash
pnpm verify
pnpm build
```

Smoke check:

```bash
curl -f "$API_BASE_URL/v1/health"
curl -f "$API_BASE_URL/v1/health/deep"
curl -f "$WEB_BASE_URL/ar/search"
curl -f "$MUSEUM_BASE_URL/ar/console"
curl -f "$ADMIN_BASE_URL/ar/monitoring"
```
