# Final Acceptance Pack

Last updated: 2026-08-30

This pack is the working sign-off artifact for Documenting National Resilience. It connects the implemented system, the demo rehearsal, the deployment handover, and the remaining MOI-owned dependencies into one acceptance checklist.

## Acceptance Scope

The current release covers:

- Public Arabic-first archive website with English support.
- Public search and published record detail pages.
- Admin console for ingest, validation, verification, publishing, media management, monitoring, and audit export.
- API gateway for public, admin, media, museum, health, and deployment checks.
- Museum tablet console and three display routes for document, photo, and video screens.
- Attract-state display behavior so museum screens are not blank.
- PostgreSQL/Prisma persistence boundary with in-memory local fallback.
- Streamed media upload/reference validation, malware enforcement boundary, derivatives, signed media delivery, audited removal/order, and cleanup recovery.
- Persistent protected museum display sessions with a server-only control token.
- Per-tab Admin sessions with inactivity logout and final-super-admin safeguards.
- Production environment checker, deployment runbook, rollback notes, and demo rehearsal command.

Out of scope for this release unless contracted separately:

- MOI hosting account provisioning.
- Production storage/CDN bucket creation and billing.
- Final MOI identity provider setup beyond the trusted-header SSO boundary.
- Final approved Arabic/English legal/public copy.
- Final production archive data and media handover.
- Physical museum hardware procurement, mounting, cabling, calibration, and network setup.

## Sign-Off Roles

| Role | Responsibility | Sign-off |
| --- | --- | --- |
| MOI Product Owner | Confirms public archive workflow, entity taxonomy, language behavior, and publication gate. | Pending |
| MOI Archive/Data Owner | Confirms manifest format, migration dry-run result, duplicate handling, and media references. | Pending |
| MOI IT/Hosting | Confirms production environment variables, database, storage/CDN, SSO/gateway, DNS, TLS, and deployment process. | Pending |
| Museum Operations | Confirms tablet console, three display routes, attract/reveal behavior, and screen mapping. | Pending |
| Delivery Team | Confirms build, verification, rehearsal evidence, deployment runbook, and known assumptions. | Pending |

## Acceptance Checklist

| Area | Acceptance item | Evidence source | Status |
| --- | --- | --- | --- |
| Public homepage | Arabic homepage loads with the approved royal portrait, Committee for Documenting National Resilience logo, four entity icons, and bilingual navigation. | `WEB_BASE_URL/ar`, `WEB_BASE_URL/en` | Ready |
| Bahrain brand colors | Red treatments use official Bahrain reds and block maroon/Qatar-style dark red drift. | `docs/brand-color-system.md`, `pnpm brand:check` | Ready |
| Entity taxonomy | Public navigation and filters use `INDIVIDUAL`, `FAMILY`, `ORGANISATION`, `MINISTRY`. | Public homepage/search, `docs/decisions.md` | Ready |
| Public search | Published records are searchable by Arabic/English names and entity type. | `GET /v1/search` | Ready |
| Publish gate | Ingested records are hidden until verified and published by admin. | `pnpm demo:rehearse`, audit log | Ready |
| Record detail | Published record page shows available document/photo/video media and composed missing-media panels. | `WEB_BASE_URL/ar/record/:id` | Ready |
| Admin login | Local credentials and trusted-header SSO boundary are available. | `/v1/admin/auth/provider`, `/v1/admin/auth/sso` | Ready |
| Admin roles | SUPER_ADMIN, APPROVER, ADMIN, and legacy compatibility roles use central role-permission policy. | `apps/api/src/modules/auth/admin-auth-policy.ts` | Ready |
| Admin accounts | Super admins can create, update, password-reset, delete, and assign hierarchy roles to managed admin accounts. | Admin > Users, `/v1/admin/users` | Ready |
| Ingestion | Admin supports validate-only dry-run and commit for CSV/JSON manifest records. | Admin > Ingestion, `/v1/admin/ingest/dry-run` | Ready |
| Bulk media references | Ingestion manifests can link document/photo/video media references for new or existing records. | `documentRef`, `photoRef`, `videoRef` fields | Ready |
| Bulk media file upload | Admin can upload document/photo/video files in one package using a JSON media manifest. | Admin > Ingestion, `docs/templates/wathiqa-bulk-media-manifest-template.json` | Ready |
| Duplicate handling | Dry-run warns on duplicate external keys and possible same-name/entity matches. | `docs/data-migration-readiness.md` | Ready |
| Verification/publish | Admin can verify, publish, withhold, and require reasons for status changes. | Admin > Records, audit trail | Ready |
| Media pipeline | Documents/photos/videos can be uploaded singly or referenced, validated, audited, and served through signed URLs. | Admin > Records media manager, `/v1/media/:id/url` | Ready |
| Media lifecycle | Unpublished media can be previewed, ordered, and removed with audit evidence; deferred object cleanup can be retried. | Admin > Records > Media, Admin > Monitoring | Ready |
| Monitoring | Admin monitoring shows readiness, status counts, entity mix, media health, ingestion, and audit activity. | Admin > Monitoring | Ready |
| Audit export | Admin can export CSV audit evidence from monitoring. | `/v1/admin/audit/export` | Ready |
| Museum tablet | Tablet console searches names and sends a selected record to displays. | `MUSEUM_BASE_URL/ar/console` | Ready |
| Museum session protection | Display control uses a server-only token and PostgreSQL-persisted session state. | Museum server proxy, `MuseumSession` migration | Ready |
| Museum displays | Document/photo/video display routes show attract content when idle and record-specific reveal content when selected. | `/ar/display/document`, `/photo`, `/video` | Ready |
| Screens not blank | Attract state remains composed even with no active visitor search. | Museum display routes | Ready |
| Health checks | API health and deep health expose runtime readiness and dependency states. | `/v1/health`, `/v1/health/deep` | Ready |
| Deployment | Environment checker, build gate, deployment order, smoke checks, and rollback procedure are documented. | `docs/deployment-env.md`, `docs/deployment-runbook.md` | Ready |
| Operator walkthrough | Structured MOI walkthrough pack, readiness probes, feedback form, and sign-off flow are prepared. | `pnpm walkthrough:prep`, `docs/operator-walkthrough-playbook.md` | Ready |
| Demo rehearsal | End-to-end command validates ingest, publish, public, museum, and audit flow. | `pnpm demo:rehearse` | Ready |
| Acceptance evidence | Read-only capture command writes timestamped evidence report. | `pnpm acceptance:capture` | Ready |

## Required Acceptance Evidence

Before client sign-off, capture or attach:

- `pnpm verify` output.
- `pnpm build` output.
- `pnpm test:e2e` output.
- `pnpm test:load` output.
- `pnpm walkthrough:prep -- --strict` generated Markdown/JSON report.
- `pnpm demo:rehearse` output.
- `pnpm acceptance:capture` generated Markdown/JSON report.
- `pnpm import:rehearse` generated Markdown/JSON report for the approved MOI manifest.
- Environment check output from the production target.
- MOI dry-run import report for the approved production manifest.
- Audit CSV export after demo/import actions.
- Screenshots or photos of:
  - public homepage,
  - public search result,
  - public record detail,
  - admin monitoring,
  - admin ingest dry-run report,
  - museum tablet console,
  - three museum display screens in attract state,
  - three museum display screens in reveal state.

## Go-Live Conditions

Go-live should proceed only when:

- Production `pnpm env:check` passes.
- PostgreSQL database is provisioned, migrated, backed up, and reachable.
- Media storage/CDN variables are configured or approved API-served downloads are accepted.
- Admin auth mode is selected and tested (`local` or `trusted-header`).
- MOI-approved manifest dry-run has zero unapproved failures.
- MOI-approved content has been ingested, reviewed, and published.
- Museum tablet and three display devices can reach the deployed museum/API endpoints.
- Public DNS/TLS and internal API routes are reachable from intended networks.
- Rollback artifact and database backup exist before release.

## Acceptance Outcome

| Decision | Notes |
| --- | --- |
| Accepted | Pending MOI review |
| Accepted with conditions | Pending MOI review |
| Rework required | Pending MOI review |

## Related Documents

- `README.md`
- `docs/decisions.md`
- `docs/deployment-env.md`
- `docs/deployment-runbook.md`
- `docs/data-migration-readiness.md`
- `docs/handover-assumptions.md`
- `docs/admin-operator-guide.md`
- `docs/museum-operations-guide.md`
- `docs/troubleshooting-guide.md`
- `docs/milestones.md`
