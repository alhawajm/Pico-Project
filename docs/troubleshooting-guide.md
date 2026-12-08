# Troubleshooting Guide

Last updated: 2026-09-03

This guide covers common Documenting National Resilience issues during local rehearsal, deployment, admin operation, and museum operation.

## Quick Health Commands

```bash
curl -f "$API_BASE_URL/v1/health"
curl -f "$API_BASE_URL/v1/health/deep"
curl -f "$WEB_BASE_URL/ar"
curl -f "$MUSEUM_BASE_URL/ar/console"
curl -f "$ADMIN_BASE_URL/ar"
```

Local development URLs:

```bash
curl -f http://localhost:4000/v1/health
curl -f http://localhost:3000/ar
curl -f http://localhost:3001/ar/console
curl -f http://localhost:3002/ar
```

## Public Site Looks Unstyled

Symptom:

- page loads as plain HTML,
- huge logo/image appears,
- CSS and JS chunks return 404.

Likely cause:

- Next.js production build output overwrote `.next` while a dev server was running.

Local fix:

1. Stop the affected Next dev server.
2. Remove only the generated `.next` directory for that app.
3. Restart the dev server.

Example for public web:

```powershell
Stop-Process -Id (Get-NetTCPConnection -LocalPort 3000).OwningProcess -Force
Remove-Item -LiteralPath "C:\Project\Pico Project\apps\web\.next" -Recurse -Force
corepack pnpm --filter @wathiqa/web exec next dev -p 3000
```

Use the same pattern for museum/admin with the correct app path and port.

## Admin Login Fails

Check:

- API is running.
- `ADMIN_AUTH_PROVIDER` is correct.
- local credentials are correct for local mode.
- `ADMIN_AUTH_SECRET` is set consistently for token verification.
- production SSO gateway is passing trusted headers if using `trusted-header`.

Local fallback credentials:

- Email: `admin@archive.local`
- Password: `WathiqaAdmin#2026`

Provider check:

```bash
curl -f "$API_BASE_URL/v1/admin/auth/provider"
```

## Admin Action Returns 403

Likely cause:

- user role does not have the required permission.

Role summary:

- `SUPER_ADMIN`: full access.
- `APPROVER`: review, verify, publish, withhold, and audit export.
- `ADMIN`: ingest and upload document/photo/video media.
- `CURATOR`: legacy curate, media, audit export.
- `INGEST_OPERATOR`: legacy ingest and media.
- `VIEWER`: read-only admin access.

Change the role in MOI identity provider or `ADMIN_USERS_JSON`, then sign in again.

## Import Dry-Run Has Failed Rows

Common causes:

- missing `externalKey`,
- invalid `entityType`,
- missing `displayNameAr`,
- invalid year,
- malformed CSV quoting,
- JSON file missing `records`.

Run:

```bash
pnpm import:rehearse -- --manifest path/to/manifest.csv
```

Open the generated `docs/evidence/import-rehearsal-*.md` report and resolve failed rows before committing.

## Import Dry-Run Has Duplicate Warnings

Warnings may be acceptable, but must be reviewed by the MOI archive owner.

Common warnings:

- duplicate `externalKey` in the same manifest,
- possible duplicate Arabic name and entity type already exists,
- missing English/transliteration name,
- no media references supplied.

Do not commit final imports until warnings are resolved or accepted in writing.

## Media Does Not Load

Check:

- record is published,
- media status is `READY`,
- media has `storageKey`, `cdnPath`, or valid `sourceRef`,
- `MEDIA_URL_SIGNING_SECRET` is configured,
- `CDN_BASE_URL` or `API_PUBLIC_BASE_URL` is correct,
- object path exists in storage/CDN.

Signed URL check:

```bash
curl -f "$API_BASE_URL/v1/media/<media-id>/url"
```

If API-served local media is used, confirm `MEDIA_STORAGE_ROOT` points to persistent storage.

## Public Search Does Not Find A Record

Check:

- record status is `PUBLISHED`,
- search query uses Arabic or English/transliteration name,
- entity filter is not excluding the record,
- API health is green.

API search:

```bash
curl -f "$API_BASE_URL/v1/search?q=<name>&type=ALL"
```

If record is not published, publish it from Admin > Records after approval.

## Museum Display Does Not Update

Check:

- tablet selected a published record,
- display route is correct,
- API museum session has mode `REVEAL`,
- display browser can reach the API,
- display browser has not lost network.

Commands:

```bash
curl -f "$API_BASE_URL/v1/museum/session"
curl -f "$MUSEUM_BASE_URL/ar/display/document"
curl -f "$MUSEUM_BASE_URL/ar/display/photo"
curl -f "$MUSEUM_BASE_URL/ar/display/video"
```

Reset:

```bash
curl -X DELETE -H "x-wathiqa-museum-token: $MUSEUM_CONTROL_TOKEN" "$API_BASE_URL/v1/museum/session"
```

If the tablet can read the session but cannot select or clear a record, confirm the museum server and API have the same server-only `MUSEUM_CONTROL_TOKEN`. Never put that token in a browser-visible variable.

## Museum Showcase Says Ready But Windows Are Missing

Use `STOP_MUSEUM_SHOWCASE.cmd`, then double-click `START_MUSEUM_SHOWCASE.cmd` again. The launcher now requires a visible top-level browser window for every role, applies the correct portrait orientation to the three external displays, and places each kiosk on the exact detected monitor bounds before reporting success.

If startup stops instead:

- press `Windows + P` and select **Extend**,
- confirm Windows detects the laptop plus exactly three external displays,
- keep the laptop selected as the main display,
- use `-WallOrientation PortraitFlipped` only when the physical panels are mounted with the opposite rotation.

## Removed Media Still Exists In Storage

This means record removal succeeded while object-storage deletion was temporarily unavailable.

1. Restore S3-compatible storage connectivity and credentials.
2. Open Admin > Monitoring.
3. Run `Retry storage cleanup`.
4. Confirm the report shows the pending item as cleaned.
5. Export the audit CSV if the action is part of a release or incident record.

Do not recreate the removed database media item merely to delete the object. The pending audit entry retains the original and derivative storage keys for recovery.

## Upload Is Rejected By Security Scan

Check `MEDIA_MALWARE_SCAN_MODE`, `CLAMAV_COMMAND`, scanner availability, and the configured timeout. Production intentionally fails closed when scan mode is `required` and the scanner cannot return a clean result. With `external` mode, confirm the approved storage boundary performs scanning before assets become available.

## Database Health Is `unreachable`

Check:

- `DATABASE_URL`,
- database network route,
- database credentials,
- PostgreSQL service health,
- migration status.

Commands:

```bash
pnpm db:generate
pnpm db:migrate
curl -f "$API_BASE_URL/v1/health/deep"
```

Production should not run with `WATHIQA_ARCHIVE_STORE=memory`.

## Build Passes But Local Dev Breaks

After `pnpm build`, Next app dev caches may need cleanup if dev servers were running during the build.

Use the CSS/chunk 404 fix under "Public Site Looks Unstyled" for each affected app.

## Evidence Capture Fails

Check:

- API/web/museum/admin are running,
- the API has at least one published record,
- local admin credentials work or `ADMIN_BEARER_TOKEN` is set,
- the museum session endpoint is reachable.

Run:

```bash
pnpm acceptance:capture
```

Use a specific record if needed:

```bash
pnpm acceptance:capture -- --record-id <published-record-id>
```

## When To Roll Back

Roll back if:

- `pnpm env:check` fails in production,
- migration partially fails,
- API health is red after deployment,
- public archive exposes unpublished data,
- signed media URLs fail for approved production records,
- museum display routes cannot recover after API/session reset.

Follow `docs/deployment-runbook.md`.
