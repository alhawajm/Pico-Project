# Handover Assumptions And Dependencies

Last updated: 2026-08-30

This document separates implemented delivery work from MOI or hosting-provider dependencies. It should be reviewed before final acceptance and again before production deployment.

## MOI-Owned Dependencies

| Dependency | Owner | Required before | Notes |
| --- | --- | --- | --- |
| Production hosting environment | MOI / hosting provider | Go-live | Proposal excludes hosting unless separately contracted. |
| PostgreSQL database | MOI / hosting provider | Migration/import | Must provide `DATABASE_URL`, backup process, and migration window. |
| Media storage/CDN | MOI / hosting provider | Real media delivery | Requires agreed object paths or CDN base URL for signed URLs. |
| DNS and TLS | MOI / hosting provider | Public launch | Public web, admin, API, and museum routes need final domain strategy. |
| Admin identity provider | MOI IT | Production admin access | Current code supports local env users or trusted-header SSO handoff. |
| Admin user roles | MOI Product/IT | Production admin access | Roles are `SUPER_ADMIN`, `APPROVER`, `ADMIN`, `CURATOR`, `INGEST_OPERATOR`, `VIEWER`. |
| Approved archive manifest | MOI Archive/Data | Final import | Must follow `docs/data-migration-readiness.md`. |
| Signed decree PDFs | MOI Archive/Data | Record completeness | Referenced through manifest `documentRef` or uploaded in admin. |
| Ceremony photos/videos | MOI Archive/Data | Museum/media completeness | Optional per record but needed for richer museum reveal. |
| Approved public copy | MOI Product/Legal | Public launch | Current bilingual copy is implementation-ready and replaceable. |
| Museum hardware | Museum Operations | Installation acceptance | Tablet and three displays/LED walls must be networked to deployed app. |
| Network routing | MOI IT/Museum Ops | Installation acceptance | Displays need reliable access to museum/API endpoints. |

## Implementation Assumptions

- Arabic RTL is the primary public experience; English LTR is supported across public, admin, and museum surfaces.
- The four accepted entity types are `INDIVIDUAL`, `FAMILY`, `ORGANISATION`, and `MINISTRY`.
- Public users can see only records with `PUBLISHED` status.
- Ingested records start unpublished and require admin verification/publication.
- Museum screens must not be blank; attract mode shows composed archive content while idle.
- Missing media should not break a record; screens show a composed national panel.
- Media references may initially be object paths, CDN paths, external HTTPS URLs, or local dev paths, depending on hosting setup.
- Production should use PostgreSQL through Prisma; in-memory mode is local/demo fallback only.
- Museum selections are persisted in PostgreSQL; the control token remains server-side between the museum application and API.
- Production uploads require an approved malware scanning boundary and separate originals/derivatives object storage.
- Local fallback admin credentials are for development and demo only.
- Trusted-header SSO handoff must be protected by MOI gateway/network controls.
- Audit CSV export is evidence support, not a replacement for MOI's official release log.

## Open Production Choices

| Choice | Options | Recommendation |
| --- | --- | --- |
| Admin auth | `local` env-managed users or `trusted-header` SSO | Use MOI SSO/trusted gateway for production if available. |
| Media delivery | CDN-signed URLs or API-served signed downloads | Use CDN for large museum media and public scalability. |
| Search backend | In-process search or OpenSearch | Current search is ready for current dataset/demo; OpenSearch can be connected when scale requires. |
| Museum deployment | Same domain paths or separate museum host | Separate museum host is operationally cleaner for tablet/display routing. |
| Production data import | One large batch or staged batches | Use staged dry-run/commit batches with archive owner approval. |

## Pre-Go-Live Confirmations

- MOI confirms final public/admin/museum URLs.
- MOI confirms admin authentication mode.
- MOI confirms database and media backup policy.
- MOI confirms approved dataset, manifest checksum, and media object location.
- MOI confirms Arabic/English copy approval.
- Museum operations confirm physical screen mapping:
  - Screen 1: document.
  - Screen 2: synchronized interactive book.
  - Screen 3: video.
- Delivery team confirms acceptance evidence report and deployment smoke results.
