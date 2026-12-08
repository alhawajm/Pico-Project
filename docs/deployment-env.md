# Deployment Environment

Last updated: 2026-09-01

This checklist captures the environment variables and infrastructure dependencies MOI or the hosting provider must configure before production deployment.

## Required Runtime Variables

| Variable | Surface | Purpose |
| --- | --- | --- |
| `NODE_ENV` | API, web, admin, museum | Use `production` in deployed environments. |
| `API_BASE_URL` | server-side apps | Internal/public API base URL. |
| `NEXT_PUBLIC_API_BASE_URL` | web, admin, museum | Browser-visible API base URL. |
| `WEB_BASE_URL` | release smoke checks | Public web base URL. |
| `MUSEUM_BASE_URL` | release smoke checks | Museum tablet/display base URL. |
| `ADMIN_BASE_URL` | release smoke checks | Admin base URL. |
| `DATABASE_URL` | API | PostgreSQL connection string for Prisma. |
| `CORS_ALLOWED_ORIGINS` | API | Comma-separated public, museum, and admin browser origins. Required in production when the applications use separate origins. |
| `API_RATE_LIMIT_MAX` | API | Maximum requests per client in the global rate-limit window. Defaults to `600`. |
| `API_RATE_LIMIT_WINDOW` | API | Global rate-limit window. Defaults to `1 minute`. |
| `ADMIN_AUTH_PROVIDER` | API | `local` for environment-managed admins or `trusted-header` for MOI SSO/reverse-proxy handoff. |
| `ADMIN_AUTH_SECRET` | API | Secret for signing admin bearer tokens. |
| `ADMIN_USERS_JSON` | API | Temporary admin user source when `ADMIN_AUTH_PROVIDER=local`. |
| `ADMIN_SSO_SHARED_SECRET` | API | Required when `ADMIN_AUTH_PROVIDER=trusted-header`; validates the trusted SSO handoff before issuing an internal admin token. |
| `NEXT_PUBLIC_ADMIN_IDLE_TIMEOUT_SECONDS` | admin | Per-tab inactivity timeout before local sign-out; defaults to `1800`. |
| `MUSEUM_CONTROL_TOKEN` | museum server, API | Server-only secret used by the museum proxy to select or clear display sessions. Never expose it as a `NEXT_PUBLIC_*` variable. |
| `MUSEUM_DISPLAY_OFFLINE_SECONDS` | API | Seconds without a wall-display heartbeat before the tablet marks that screen offline. Defaults to `18`; accepted range is `10` to `120`. |
| `CDN_BASE_URL` | API, web, museum | Public CDN base for served media. |
| `SIGNED_URL_TTL` | API | Signed media URL lifetime in seconds. |
| `MEDIA_URL_SIGNING_SECRET` | API | HMAC secret for signed media URLs. Defaults to admin/internal secret only for local development. |
| `API_PUBLIC_BASE_URL` | API | Public API base used when signed downloads are served by the API instead of the CDN. |

## Storage Variables

| Variable | Purpose |
| --- | --- |
| `S3_ENDPOINT` | S3-compatible endpoint, local MinIO, or cloud S3 endpoint. |
| `S3_FORCE_PATH_STYLE` | Use path-style requests for MinIO or another compatible provider; normally `false` for AWS S3. |
| `S3_BUCKET_ORIGINALS` | Original uploaded decrees/photos/videos. |
| `S3_BUCKET_DERIVATIVES` | Processed media, thumbnails, posters, previews. |
| `S3_REGION` | Storage region, expected `me-south-1` for Bahrain/AWS Bahrain. |
| `MEDIA_STORAGE_ROOT` | Local/dev storage root for API-served uploaded media. |
| `MEDIA_UPLOAD_MAX_BYTES` | Absolute multipart upload limit. |
| `MEDIA_BULK_UPLOAD_MAX_FILES` | Maximum number of files accepted in one admin bulk media package. |
| `MEDIA_BULK_UPLOAD_MAX_PARTS` | Maximum number of multipart fields/files accepted in one admin bulk media request. |
| `MEDIA_MAX_DOCUMENT_BYTES` | Optional document upload limit override. |
| `MEDIA_MAX_PHOTO_BYTES` | Optional photo upload limit override. |
| `MEDIA_MAX_VIDEO_BYTES` | Optional video upload limit override. |
| `MEDIA_MALWARE_SCAN_MODE` | `required` for local ClamAV enforcement or `external` when the approved storage boundary scans before release. Production fails validation for disabled/optional scanning. |
| `CLAMAV_COMMAND` | Scanner command when `MEDIA_MALWARE_SCAN_MODE=required`, normally `clamscan`. |
| `MEDIA_MALWARE_SCAN_TIMEOUT_MS` | Maximum local scanner execution time. |
| `MEDIA_DERIVATIVES_ENABLED` | Generates web-ready photo previews; production value should be `true`. |
| `MEDIA_DERIVATIVES_REQUIRED` | Fails an upload if derivative generation fails. |
| `MEDIA_VIDEO_POSTERS_ENABLED` | Generates video poster frames when FFmpeg is available. |
| `MEDIA_DERIVATIVE_TIMEOUT_MS` | Maximum derivative generation time. |
| `FFMPEG_PATH` | FFmpeg executable used for optional video posters. |
| `CLOUDFRONT_KEY_PAIR_ID` | Required if CloudFront signed URLs are used. |
| `CLOUDFRONT_PRIVATE_KEY` | Required if CloudFront signed URLs are used. |

## Optional / Planned Variables

| Variable | Purpose |
| --- | --- |
| `OPENSEARCH_URL` | Dedicated search backend once replacing in-process search. |
| `OPENSEARCH_USER` | Search username. |
| `OPENSEARCH_PASS` | Search password. |
| `SEARCH_INDEX` | Search index name. |
| `REDIS_URL` | Session/cache/job coordination. |
| `SENTRY_DSN` | Error monitoring. |
| `ADMIN_IP_ALLOWLIST` | Optional admin network restriction. |
| `WATHIQA_ARCHIVE_STORE=memory` | Forces in-memory archive fallback even when `DATABASE_URL` exists. Use only for local/demo troubleshooting. |

## Local Infrastructure

Local `docker-compose.yml` provides:

- PostgreSQL on `localhost:5432`
- Redis on `localhost:6379`
- OpenSearch on `localhost:9200`
- MinIO on `localhost:9000`, console on `localhost:9001`

Recommended local setup:

```bash
pnpm infra.up
pnpm db:generate
pnpm db:migrate:dev
pnpm db:seed
pnpm verify
```

## Environment Check

Before production deployment, run:

```bash
pnpm env:check
```

For local rehearsals against `.env.example`, run:

```bash
node scripts/check-production-env.mjs --env-file .env.example --profile local --report-only
```

The production check fails on missing required values, localhost URLs, unsafe placeholder secrets, in-memory archive mode, invalid admin user JSON, invalid numeric limits, missing originals/derivatives storage configuration, unsafe museum control, or a production upload pipeline without required/external malware scanning.

## Production Migration Flow

1. Set `DATABASE_URL`.
2. Set `ADMIN_AUTH_SECRET`.
3. Run `pnpm install --frozen-lockfile`.
4. Run `pnpm env:check`.
5. Run `pnpm db:generate`.
6. Run `pnpm db:migrate`.
7. Run `pnpm db:seed` only for approved bootstrap/demo data.
8. Run `pnpm verify`.
9. Run `pnpm build`.
10. Deploy API, public web, admin, and museum surfaces using `docs/deployment-runbook.md`.

## Notes

- Current admin credentials are environment-configured for local development and demo. MOI SSO can use `ADMIN_AUTH_PROVIDER=trusted-header` without changing archive workflows.
- Trusted SSO handoff must be restricted to the MOI gateway or private network path; browsers should not call `/v1/admin/auth/sso` directly.
- Archive APIs use the Prisma/PostgreSQL repository when `DATABASE_URL` is configured. Without `DATABASE_URL`, they fall back to the in-memory demo store.
- Museum session state and the latest heartbeat for each dedicated wall-display role are persisted in PostgreSQL. Online status is derived from the last heartbeat, so stale or closed displays correctly appear offline. The museum browser sends controls and heartbeats only through server routes so `MUSEUM_CONTROL_TOKEN` remains server-side.
- Production media uses separate originals and derivatives buckets. Removal deletes both objects; any failed cleanup is retained in the audit trail and can be retried from Admin > Monitoring.
- Real media assets use signed URLs. Demo seed media can still return composed placeholder panels when local files are not present.
- Deep health checks report database as `not_configured`, `ok`, or `unreachable` depending on `DATABASE_URL` and connection state.
