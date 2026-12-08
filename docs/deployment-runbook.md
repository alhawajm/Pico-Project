# Deployment Runbook

Last updated: 2026-08-30

This runbook covers the production handover path for the Documenting National Resilience public web, museum, admin, and API surfaces.

## Release Inputs

- Approved source branch or release archive.
- Frozen `pnpm-lock.yaml`.
- Production environment values from `docs/deployment-env.md`.
- PostgreSQL credentials and migration window.
- Persistent media storage mount or agreed object-storage/CDN paths.
- Previous release artifact and database backup retained for rollback.

## Build Gate

Run these commands from the repository root:

```bash
corepack enable
corepack prepare pnpm@9.15.5 --activate
pnpm install --frozen-lockfile
pnpm env:check
pnpm db:generate
pnpm brand:check
pnpm verify
pnpm build
pnpm test:e2e
pnpm test:load
```

For local rehearsal without production secrets:

```bash
node scripts/check-production-env.mjs --env-file .env.example --profile local --report-only
pnpm demo:rehearse
pnpm walkthrough:prep
pnpm acceptance:capture
pnpm import:rehearse -- --manifest docs/templates/wathiqa-manifest-template.csv
```

`pnpm demo:rehearse` creates and publishes a unique demo record, so use it only against local/dev environments unless MOI has approved the rehearsal dataset. Non-local API writes require `--allow-remote-write`.

`pnpm acceptance:capture` is read-only and writes timestamped Markdown/JSON evidence under `docs/evidence`.

`pnpm walkthrough:prep` prepares the MOI operator walkthrough pack and probes the configured API, web, admin, and museum surfaces. Use `--strict` for a hard readiness gate.

`pnpm import:rehearse` dry-runs an MOI manifest and writes checksum/report evidence under `docs/evidence`. Use `--commit` only after approval; non-local commits require `--allow-remote-write`.

## Deployment Order

1. Put the site behind maintenance or low-traffic release mode if MOI requires it.
2. Back up PostgreSQL.
3. Deploy the API package and workspace dependencies.
4. Run `pnpm db:migrate` against production PostgreSQL.
5. Start the API with `pnpm --filter @wathiqa/api start`.
6. Deploy and start public web with `pnpm --filter @wathiqa/web start`.
7. Deploy and start museum with `pnpm --filter @wathiqa/museum start`.
8. Deploy and start admin with `pnpm --filter @wathiqa/admin start`.
9. Run smoke checks before releasing traffic.

## Runtime Commands

| Surface | Default port | Command |
| --- | ---: | --- |
| API | `4000` | `pnpm --filter @wathiqa/api start` |
| Public web | `3000` | `pnpm --filter @wathiqa/web start` |
| Museum | `3001` | `pnpm --filter @wathiqa/museum start` |
| Admin | `3002` | `pnpm --filter @wathiqa/admin start` |

The API reads `API_PORT` and `API_HOST`. The Next.js apps currently use fixed start ports; hosting can override the command if MOI needs different port bindings.

## Artifact Strategy

- Keep the full monorepo release artifact for the current version because workspace packages are source-linked.
- Keep `.next` build outputs for `apps/web`, `apps/museum`, and `apps/admin`.
- Keep API source and workspace dependencies together; the current API start command uses `tsx` so production installs must include runtime dependencies from the lockfile.
- Keep `apps/api/prisma/schema.prisma` and migrations in the deployed artifact.
- Keep uploaded media outside ephemeral release folders. `MEDIA_STORAGE_ROOT` must point at persistent storage if API-served local media is used.
- For production object storage, keep originals and derivatives in the configured S3 buckets. Release artifacts must never contain uploaded archive media.

## Smoke Checks

```bash
curl -f "$API_BASE_URL/v1/health"
curl -f "$API_BASE_URL/v1/health/deep"
curl -f "$WEB_BASE_URL/ar"
curl -f "$MUSEUM_BASE_URL/ar/console"
curl -f "$ADMIN_BASE_URL/ar"
```

Admin workflow smoke:

1. Sign in with the approved production admin account.
2. Open monitoring and confirm database/media counters load.
3. Export the audit trail CSV from monitoring and confirm the file opens with recent admin actions.
4. Open Users with a `SUPER_ADMIN` account and confirm managed admin accounts load.
5. Open ingestion and confirm the bulk media upload section accepts the approved package manifest format.
6. Search for a known published record on the public site.
7. Open the museum console, select a known published record, and confirm all three display routes update.
8. Open the record media manager and confirm signed document/photo/video URLs resolve when assets exist.
9. Reorder two unpublished media items, refresh the record, and confirm the order persists in Admin and the public gallery after approval.
10. Remove a disposable test item, then confirm Monitoring reports no deferred storage cleanup.

## Rollback

- If `pnpm env:check`, `pnpm verify`, or `pnpm build` fails, do not deploy.
- If `pnpm db:migrate` fails, stop deployment and restore the pre-release database backup if the migration partially applied.
- If the API fails after migration, redeploy the previous API artifact only when the migration is backward-compatible. Otherwise restore the database backup first.
- If one Next.js surface fails, roll back that surface independently and keep the API running if health checks are green.
- Never delete or overwrite media storage during rollback. Treat uploaded decrees, photos, and videos as immutable evidence assets.
- Record rollback reason, operator, timestamp, release id, and health-check output in the MOI release log.

## Production Notes

- `ADMIN_AUTH_PROVIDER=local` uses `ADMIN_USERS_JSON`; `ADMIN_AUTH_PROVIDER=trusted-header` accepts only the protected SSO handoff route from the MOI gateway.
- Trusted SSO handoff requires `ADMIN_SSO_SHARED_SECRET` plus the `x-wathiqa-admin-email` and `x-wathiqa-admin-role` headers.
- `WATHIQA_ARCHIVE_STORE=memory` is forbidden in production.
- `MEDIA_URL_SIGNING_SECRET` and `ADMIN_AUTH_SECRET` must be different strong secrets.
- CDN-backed media should set `CDN_BASE_URL`; otherwise the API serves signed downloads through `API_PUBLIC_BASE_URL`.
- `MUSEUM_CONTROL_TOKEN` is available only to the API and museum server process. Do not expose it through a `NEXT_PUBLIC_*` variable.
- Production uploads require `MEDIA_MALWARE_SCAN_MODE=required` with ClamAV or `external` with an approved scanning storage boundary.
- Museum display selection is persisted in PostgreSQL through the `MuseumSession` migration and survives process restarts.

## Operator Handover

- Admin operators should follow `docs/admin-operator-guide.md`.
- Museum operators should follow `docs/museum-operations-guide.md`.
- The structured walkthrough run sheet is `docs/operator-walkthrough-playbook.md`.
- Support and recovery should follow `docs/troubleshooting-guide.md`.
