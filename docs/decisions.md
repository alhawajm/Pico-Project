# Decisions

## 2026-07-07 - Entity Taxonomy

The production taxonomy is:

- `INDIVIDUAL`
- `FAMILY`
- `ORGANISATION`
- `MINISTRY`

This follows the client direction for the current proposal and supersedes earlier draft references to tribe/company for this implementation.

## 2026-07-07 - MOI Hosting Boundary

The commercial proposal excludes hosting. The codebase will still include production-ready environment contracts, local infrastructure, and deployment-ready architecture, but cloud account, hosting, storage, CDN, and operational billing are expected to be arranged on MOI's side unless later contracted separately.

## 2026-07-07 - Public Copy

Arabic RTL is primary and English LTR is fully supported. Until MOI provides final approved wording, public-facing text is stored as draft bilingual i18n strings so it can be reviewed and replaced without code restructuring.

## 2026-07-07 - Museum Attract State

The museum screens must never be blank. The default state will run approved archive content in an attract loop. The initial implementation uses structured placeholder slides and will later swap in signed decrees, signing photographs, videos, or MOI-approved national montage content from the public archive.

## 2026-07-07 - Admin Access Control

Admin APIs are protected with signed bearer tokens and role checks. The local build supports environment-configured admin users for development and demos, while the boundary is intentionally isolated so MOI can replace credential validation with SSO or an identity provider without changing archive, ingest, publish, or audit workflows.

## 2026-07-08 - Admin Identity Provider Boundary

Admin authentication now has an explicit provider boundary. Local/demo deployments use environment-managed credentials, while MOI production can use a trusted-header SSO handoff from an upstream gateway. The API still issues short-lived internal admin bearer tokens after the handoff so archive, ingest, publish, media, monitoring, and audit routes keep one authorization model.

Admin route access is managed through a central role-permission policy. This keeps `SUPER_ADMIN`, `APPROVER`, `ADMIN`, `CURATOR`, `INGEST_OPERATOR`, and `VIEWER` behavior auditable and avoids scattering role checks across production routes.
