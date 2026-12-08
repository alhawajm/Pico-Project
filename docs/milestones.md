# Milestones

Last updated: 2026-09-06

This file is the live progress board for the Documenting National Resilience build. Update it after every production slice.

## Status Legend

- `[x]` Done and verified
- `[~]` In progress / partially implemented
- `[ ]` Not started

## Current Readiness

- Verify: passing with 51 unit/integration tests
- Browser regression: 7 Playwright journeys passing across public, museum, and Admin tablet/desktop surfaces
- Accessibility: no serious or critical axe violations across Arabic/English public pages, museum tablet/wall views, and Admin login/queue/dialog
- Load smoke: 8 requests/second for 10 seconds against live health/search/record/museum routes, 0 failures, 0 throttling, 2.9 ms p95
- Build: passing across all workspaces
- Public web: running locally
- Museum app: running locally
- Admin app: running locally
- API: running locally
- Database schema: Prisma/PostgreSQL migration and seed workflow ready
- Runtime archive store: database-backed repository when `DATABASE_URL` is configured, in-memory fallback for local/demo mode
- Deployment handover: environment check, start scripts, build gate, smoke checks, and rollback runbook ready
- Public/museum polish: clean Arabic and English copy, responsive/touch refinements, accessibility focus states, and large-screen display polish verified
- Data migration readiness: MOI manifest templates, dry-run validation, duplicate policy, and final import checklist ready
- Admin hardening: SSO-ready auth provider boundary, SUPER_ADMIN/APPROVER/ADMIN hierarchy, central role-permission policy, and protected audit CSV export ready
- Demo rehearsal: single-command end-to-end operator story across ingest, publish, public archive, museum reveal, and audit export ready
- Final acceptance pack: sign-off checklist, assumptions register, and generated evidence capture ready
- Production import rehearsal tooling: manifest checksum, dry-run report, media reference summary, and evidence output ready
- Operations handover: admin guide, museum guide, and troubleshooting guide ready
- Admin operations completeness: account management with hierarchy role assignment, live dashboard analytics, bulk media file uploads, single document/photo/video uploads, and audited workflow controls ready
- Operator walkthrough prep: structured MOI walkthrough playbook, feedback template, readiness probe, and PASS evidence ready
- Bahrain brand color guard: official red system documented and enforced in `pnpm verify`
- Public visual acceptance checkpoint: final homepage background, red navbar texture, renewal mark artwork, pill navigation, full verify/build, acceptance evidence, and strict walkthrough prep ready
- Public design: Documenting National Resilience identity, approved royal hero, four archive category cards, archive listing, and record media gallery implemented and visually checked at desktop/mobile sizes
- First supplied archive batch: 9 real records and 80 reviewed media derivatives integrated; source anomalies recorded; one incorrect duplicate board quarantined
- Showcase archive expansion: 26 additional bilingual records and 205 edited-only media derivatives integrated across individuals, families, and organisations; raw captures and setup frames are explicitly excluded
- Admin production console: permission-aware records workbench, audited metadata correction, protected media preview, focused ingestion modes, managed accounts, live channel routing, and responsive operator QA complete
- Listing presentation workflow: Admin can upload, select, replace, or clear a dedicated organisation logo/record listing image with audit evidence; archive galleries and readiness counts remain media-only
- Application security baseline: explicit CORS allowlist, HTTP security headers, global API throttling, and stricter authentication throttling are implemented and covered by tests
- Production media lifecycle: streamed local/S3 upload, file-signature and malware policy checks, original/derivative separation, signed delivery, upload progress, audited remove/order, and deferred cleanup recovery are implemented
- Museum state continuity: PostgreSQL-persisted display sessions and server-only museum control proxy are implemented and protected
- Museum console connection hardening: same-origin archive proxy, local control-token loading, and `localhost`/`127.0.0.1` support verified through a live search-and-select journey
- Museum document exhibition: attract mode now presents one approved `Documents` asset per unique archive record, rotates three distinct records as a synchronized deck, and preserves the smooth preloaded transition; live search reveal remains fixed until the operator returns to attract mode
- Museum interactive book: Screen 2 opens the selected record's ordered book pages, supports touch swipe, on-screen arrows, and keyboard navigation, and synchronizes page turns bidirectionally with the tablet console; selecting another record resets the book to page 1
- Museum physical-screen readiness: dedicated document/photo/video routes register authenticated heartbeats, tablet status is live rather than assumed, and a Windows kiosk launcher plus strict `pnpm museum:check` gate prepare the three-screen installation
- Admin session safety: per-tab tokens, inactivity logout, duplicate-confirmation gate, and final-super-admin protection are implemented
- Hosting ownership: deployment and runtime configuration remain client-managed; this repository provides the tested application build, migrations, environment contract, health checks, and runbooks

## Completed Milestones

- [x] Production monorepo scaffold
  - Apps: public web, museum, admin, API
  - Packages: shared types, validation, API client, i18n, search, UI tokens
  - Root verification/build scripts wired through workspaces

- [x] Product decisions captured
  - Entity taxonomy: `INDIVIDUAL`, `FAMILY`, `ORGANISATION`, `MINISTRY`
  - Arabic RTL primary, English LTR supported
  - MOI hosting boundary documented
  - Museum screens must never be blank
  - Admin access-control boundary documented

- [x] Public archive web experience
  - Arabic-first homepage with approved Bahrain visual background
  - Bilingual public search
  - Published-record detail view
  - Public media URL flow prepared for real CDN/storage
  - Unpublished records hidden from public search and media APIs

- [x] Core API
  - Health endpoint
  - Public search endpoint
  - Published record endpoint
  - Signed media URL placeholder endpoint
  - Museum session endpoint
  - Admin ingest endpoint
  - Admin records, audit, monitoring, and auth endpoints

- [x] Search foundation
  - Arabic normalization
  - Arabic/English name matching
  - Entity filters
  - Suggestions for empty result searches

- [x] Admin ingestion workflow
  - CSV/JSON paste and file ingestion UI
  - Batch report with created/updated/failed/warnings
  - Recent batch history
  - Ingested records default to unpublished

- [x] Admin publish workflow
  - Records list with status filters
  - Record detail panel
  - Verify, publish, and withhold actions
  - Required action reason
  - Audit trail entries for status transitions
  - Publish gate tested end to end

- [x] Museum installation workflow
  - Tablet console search
  - Record selection sends session to displays
  - Standalone routes for document, interactive book, and video screens
  - Attract-mode content loop when no record is selected
  - Reveal-mode screen-specific document/book/video presentation
  - Tablet and Screen 2 page turns share a synchronized session index
  - Missing media still shows a composed national panel

- [x] Admin monitoring dashboard
  - Archive readiness summary
  - Record status counts
  - Entity mix
  - Media completeness metrics
  - Ingestion totals and recent batches
  - Audit activity
  - Protected monitoring endpoint

- [x] Admin authentication and roles
  - Admin login endpoint
  - Signed bearer tokens with expiry
  - Admin session check endpoint
  - UI sign-in gate
  - Role-guarded admin APIs
  - Admin hierarchy enforced: SUPER_ADMIN manages accounts, APPROVER reviews/publishes, ADMIN ingests/uploads
  - Local fallback admin credentials documented

- [x] Database persistence foundation
  - Prisma schema finalized for current archive contracts
  - Baseline PostgreSQL migration added
  - Seed workflow added for baseline archive records
  - Database deep-health check added
  - Public, museum, ingest, admin records, audit, and monitoring routes wired through async repository
  - Repository uses PostgreSQL when `DATABASE_URL` is configured and memory fallback when it is not

- [x] Media pipeline
  - Document/PDF upload with MIME, size, and file-signature validation
  - Photo upload with JPEG, PNG, and WebP validation
  - Video upload/reference workflow with MP4, MOV, and WebM validation
  - Admin object-path and external URL reference workflow
  - Media status transitions: processing, ready, failed
  - Media update audit entries
  - Signed public media URL generation
  - API-served signed local downloads for development and CDN-signed path support for production
  - Public record page renders signed document/photo/video previews when real media is available

- [x] First production source-data intake
  - Nine supplied family/organisation records catalogued with bilingual names
  - Board scans mapped to signed-document media
  - Seventy-two ordered book scans mapped to Books galleries
  - Search cards use real supplied cover media
  - Multiple media items per record supported in memory and PostgreSQL
  - 1962 duplicate Al Shamil board quarantined instead of mispublished
  - Row-level checksums and import evidence captured in `artifacts/source-review/source-import-report.json`

- [x] Deployment readiness handover
  - Production environment checker added
  - Runtime start scripts added for API, public web, museum, and admin
  - Deployment runbook added with build gate, deployment order, smoke checks, artifact strategy, and rollback guidance
  - README and environment checklist updated for MOI hosting handover

- [x] Public and museum polish pass
  - Public homepage updated with final background, seal logo, and four entity icons
  - Mojibake Arabic copy repaired across public and museum source
  - English copy reviewed for public and museum surfaces
  - Public search/about/record pages use shared bilingual copy and accessible labels
  - Museum tablet console touch targets enlarged
  - Museum display routes polished for large-screen wall use
  - Keyboard focus states and skip-link copy localized
  - Responsive web and museum layouts verified by build and live smoke checks

- [x] Data migration readiness
  - MOI CSV manifest template added
  - MOI JSON manifest template added
  - Data migration readiness guide added
  - Dry-run ingest API added without record writes or batch history mutation
  - Admin ingestion UI supports validate-only reports before commit
  - Duplicate policy documented
  - Duplicate external-key and possible same-name warnings added to dry-run reports
  - Final import checklist documented

- [x] Admin hardening and production polish
  - Local credential validation isolated behind an admin identity-provider boundary
  - Trusted-header SSO handoff route added for MOI gateway integration
  - Admin route access moved to a central role-permission policy
  - Protected audit CSV export added for monitoring/release evidence
  - Production environment checker validates `local` vs `trusted-header` auth modes
  - Deployment docs updated for SSO handoff headers and audit export smoke

- [x] End-to-end demo rehearsal
  - Local rehearsal command added as `pnpm demo:rehearse`
  - Script auto-discovers local API, web, museum, and admin URLs
  - Validates ingest dry-run before commit
  - Commits, verifies, and publishes a unique demo record
  - Confirms unpublished records stay hidden before publish
  - Confirms public search/detail visibility after publish
  - Generates signed media URLs for document/photo/video
  - Sends the record to the museum reveal session and checks all three display routes
  - Exports audit CSV evidence
  - Blocks non-local writes unless explicitly allowed

- [x] Final acceptance pack
  - MOI sign-off checklist added
  - Handover assumptions and dependency register added
  - Acceptance evidence capture command added as `pnpm acceptance:capture`
  - Generated Markdown/JSON evidence written under `docs/evidence`
  - README and deployment runbook linked to the acceptance pack

- [x] Production import rehearsal tooling
  - Command added as `pnpm import:rehearse -- --manifest <file>`
  - CSV and JSON manifests parsed from file
  - Manifest byte size and SHA-256 checksum captured
  - Document/photo/video reference counts summarized
  - Optional `--media-root` local media existence checks supported
  - API dry-run report captured to Markdown/JSON evidence
  - Commit mode gated behind `--commit`
  - Non-local commits gated behind `--allow-remote-write`
  - Template manifest dry-run evidence generated under `docs/evidence`

- [x] Operations handover pack
  - Admin operator guide added
  - Museum operations guide added
  - Troubleshooting guide added
  - README, deployment runbook, and acceptance pack linked to operator guides

- [x] Admin operations completeness
  - Admin > Users added for `SUPER_ADMIN` account creation, deletion, hierarchy role/name updates, and password resets
  - Admin creation/editing supports `SUPER_ADMIN`, `APPROVER`, normal upload `ADMIN`, and legacy compatibility roles
  - `ADMIN` upload and `APPROVER` publish boundaries covered by auth tests
  - Managed admin accounts backed by Prisma in production and memory fallback locally
  - Admin account actions audited and exported through the existing audit trail
  - Admin home dashboard now pulls live monitoring analytics instead of static counters
  - Dashboard shows the three-step operational workflow: ingestion, review, approval/publication
  - Bulk archive creation/update and document/photo/video media references supported through ingestion manifests
  - Singular document, photo, and video uploads covered by API tests
  - Operator guide, acceptance pack, README, and deployment smoke checklist updated

- [x] Bulk media package upload
  - Admin > Ingestion now supports one package upload for decree PDFs, photos, and videos
  - Manifest rows can target records by `externalKey` or internal record ID
  - API validates media kind, MIME type, file signatures, size limits, duplicate file names, and missing records
  - Uploaded files are stored through the existing media storage path and attached to records with audit evidence
  - Operator guide, manifest template, README, deployment env docs, runbook, and acceptance pack updated
  - API route coverage verifies document/photo/video bulk upload in one request

- [x] MOI operator walkthrough preparation
  - Walkthrough playbook added for super admin, archive operator, media operator, approver, museum operations, and delivery team roles
  - Feedback/sign-off template added for workflow outcomes, issues, owners, decisions, and final acceptance state
  - `pnpm walkthrough:prep` command added to generate Markdown/JSON evidence under `docs/evidence`
  - Prep command probes API, public web, admin, museum tablet, and three display routes
  - `--strict` mode added for hard readiness gates during real rehearsal or production acceptance
  - README, admin guide, museum guide, deployment runbook, and final acceptance pack linked to the walkthrough flow

- [x] Bahrain brand color guard
  - Brand color system documented with official Bahrain reds `#CE1126` and `#DA291C`
  - Public web, admin, museum, and shared UI tokens cleaned of old maroon/dark-red values
  - `pnpm brand:check` added to block Qatar-style maroon, burgundy, red-tinted near-black, and old deep-red values
  - `pnpm verify` now runs the brand color guard before typecheck, lint, and tests
  - README, deployment runbook, and final acceptance pack linked to brand-color verification

- [x] Public homepage visual acceptance checkpoint
  - Homepage background replaced with the approved Bahrain National Museum/flag image `bg1.png`
  - Old dark homepage overlay removed so the background image renders cleanly
  - Wax seal/title/subtitle cluster replaced with the renewal mark artwork
  - Navbar uses the approved red texture asset and keeps Home/language/center actions in the requested RTL/LTR positions
  - Home link now uses the same overlay pill treatment as the other navigation controls
  - Public web, museum, admin, and API local services restarted after production build cache regeneration
  - Fresh acceptance evidence and strict operator walkthrough evidence generated after the visual pass

- [x] Version 117 public visual implementation
  - Public identity updated to `توثيق الصمود الوطني` / `Documenting National Resilience`
  - Approved royal homepage hero and gold product mark integrated from the supplied design exports
  - Four archive category cards rebuilt in the approved Individual, Family, Organisation, Ministry order
  - Archive listing rebuilt with breadcrumb, three-field filter bar, three-column result cards, and live API data
  - Record page rebuilt with breadcrumb, identity mark area, media tabs, and document/photo/video cards
  - Arabic RTL and English LTR layouts visually checked at desktop and mobile viewports
  - Official Bahrain red guard, public web typecheck, and production build pass

- [x] Version 117 source reconciliation
  - New local Figma Make code export reviewed against the three approved JPG references
  - Approved JPGs retained as the public visual authority where the export differs
  - Stale logo wording, hero framing, category artwork, navigation sizing, and demo architecture documented
  - Bundled demonstration records and archive scans excluded from the production dataset
  - Six approved public assets protected by `pnpm design:check` and the main verification gate
  - Public locale routes now reject malformed locale values before message/category lookups

- [x] Compact one-page public homepage
  - Desktop composition now fits navigation, royal hero, four categories, and footer within one viewport
  - Navigation and homepage scale from viewport height instead of the tall design-board dimensions
  - Category cards, medals, typography, gaps, and footer reduced to a restrained presentation
  - Four categories remain in one row through tablet landscape; mobile retains a natural vertical flow
  - Arabic and English checked at 1920x1080, 1366x768, and 1024x768
  - Compact-height rules preserve the same hierarchy under browser zoom and short desktop viewports

- [x] Production admin operations console
  - Records rebuilt as a searchable status queue and focused three-tab review workbench
  - Audited Arabic/English metadata correction added with entity, governorate, and year fields
  - Published records locked until withheld; verified records return to review after correction
  - Protected previews added for image scans, photos, PDFs, and videos, including unpublished assets
  - Single media upload/reference controls grouped by media kind and hidden while publication lock applies
  - Record actions route directly to the matching public profile and museum display session
  - Ingestion split into archive-record and media-package modes with explicit templates and dry-run gates
  - Admin accounts rebuilt as a compact directory plus focused editor with role capabilities and password controls
  - Navigation and direct routes enforce role permissions consistently with the API
  - Dashboard exposes live public, museum, and review-queue channels alongside operational analytics
  - Arabic desktop and 1024px workbench QA completed without horizontal overflow

- [x] Listing-image, application-security, and browser-regression milestone
  - Dedicated listing image/logo upload, selection, replacement, and automatic fallback added to the Admin record media workflow
  - Listing images are persisted separately from archive media collections and do not appear in public galleries or inflate media-readiness counts
  - Listing-image changes require Admin media permission and create audit entries
  - Public and museum record summaries consume the selected listing image through signed media URLs
  - Explicit browser-origin allowlisting, HTTP security headers, global API rate limits, and tighter login/SSO throttles added
  - Production environment validation now rejects wildcard, local, or missing browser origins
  - Playwright regression coverage added for public, museum, Admin listing-image workflow, and tablet-width overflow
  - Desktop Admin media dialog visually reviewed after production rebuild

## Active Milestone

- [x] Persistence, storage, and deployment readiness
  - [x] Finalize Prisma schema against current API contracts
  - [x] Add baseline migration for MOI PostgreSQL handover
  - [x] Add baseline seed workflow
  - [x] Add database deep-health check
  - [x] Prepare production environment variable checklist
  - [x] Replace direct in-memory route usage with database-backed repository
  - [x] Connect object storage paths for documents, photos, and videos
  - [x] Replace placeholder media URLs with signed URLs for real media assets
  - [x] Add production build artifact and rollback guide

- [x] Admin hardening and production polish
  - [x] Replace local credential validation with MOI identity provider or SSO hook
  - [x] Add passwordless/SSO-ready auth adapter boundary
  - [x] Add role management source of truth
  - [x] Add audit export
  - [x] Run Arabic and English copy review
  - [x] Run responsive, accessibility, tablet, and large-screen QA

- [x] End-to-end demo rehearsal
  - [x] Add single-command local rehearsal script
  - [x] Exercise ingest dry-run, ingest commit, verify, publish, public search/detail, museum session/display, and audit export
  - [x] Add remote-write safety guard
  - [x] Document rehearsal command

- [x] Final acceptance pack
  - [x] Demo script output captured for handover
  - [x] Acceptance checklist for public web, admin, museum tablet, and museum screens
  - [x] Known assumptions and MOI dependencies summarized
  - [x] Evidence capture command documented and verified

- [x] Production import rehearsal tooling
  - [x] Add manifest dry-run command
  - [x] Add checksum/media summary/evidence output
  - [x] Add explicit commit and remote-write safety gates
  - [x] Run dry-run against the template manifest

- [x] Operations handover pack
  - [x] Add admin operations guide
  - [x] Add museum operations guide
  - [x] Add troubleshooting guide
  - [x] Link from handover docs

## Upcoming Milestones

- [x] Database implementation
  - Prisma schema finalized for current API contracts
  - Baseline migration added
  - Seed script added
  - Repository layer added
  - Public, museum, ingest, admin records, audit, and monitoring routes use repository boundary
  - Current tests preserved with memory fallback behavior

- [x] Media pipeline
  - Document/PDF upload and validation
  - Photo upload and validation
  - Video reference/upload workflow
  - Media status transitions: processing, ready, failed
  - CDN/signed URL integration

- [x] Admin hardening
  - Replace local credential validation with MOI identity provider or SSO hook
  - Add passwordless/SSO-ready auth adapter boundary
  - Add role management source of truth
  - Add audit export

- [x] Public and museum polish pass
  - Public homepage updated with final background, seal logo, and four entity icons
  - Arabic copy review
  - English copy review
  - Responsive QA
  - Museum large-screen QA
  - Tablet console touch-target QA
  - Accessibility pass

- [x] Data migration readiness
  - MOI manifest template
  - Data validation rules
  - Dry-run ingest report
  - Duplicate detection and merge policy
  - Final import checklist

- [x] Deployment readiness
  - Environment variable matrix added in `docs/deployment-env.md`
  - Build artifact strategy
  - API deployment guide
  - Web/admin/museum deployment guide
  - Health checks and rollback checklist

- [x] Final acceptance pack
  - Demo script output captured for handover
  - Acceptance checklist for public web, admin, museum tablet, and museum screens
  - Known assumptions and MOI dependencies summarized

- [~] Production data/import rehearsal with MOI files
  - [x] Add import rehearsal command and evidence output
  - [x] Run dry-run on template manifest
  - [ ] Run dry-run on MOI-provided manifest
  - [ ] Resolve duplicate warnings with MOI archive owner
  - [ ] Confirm media object paths in production storage
  - [ ] Capture production acceptance evidence after deployment

- [~] MOI operator walkthrough
  - [x] Prepare structured walkthrough playbook
  - [x] Prepare feedback/sign-off template
  - [x] Add readiness/evidence command
  - [ ] Walk MOI archive operators through Admin > Ingestion
  - [ ] Walk MOI approvers through verify/publish/withhold
  - [ ] Walk museum operations through tablet and display setup
  - [ ] Capture live participant feedback and update guides

## Local URLs

- Public web: `http://localhost:3000/ar`
- Museum home: `http://localhost:3001/ar`
- Museum console: `http://localhost:3001/ar/console`
- Museum screen 1: `http://localhost:3001/ar/display/document`
- Museum screen 2: `http://localhost:3001/ar/display/photo`
- Museum screen 3: `http://localhost:3001/ar/display/video`
- Admin: `http://localhost:3002/ar`
- Admin records: `http://localhost:3002/ar/records`
- Admin Add Archives: `http://localhost:3002/ar/ingest`
- Admin users: `http://localhost:3002/ar/users`
- Admin monitoring: `http://localhost:3002/ar/monitoring`
- API health: `http://localhost:4000/v1/health`

## Local Admin Login

- Email: `admin@archive.local`
- Password: `WathiqaAdmin#2026`

## Verification Log

- 2026-09-06: synchronized museum book experience completed. Screen 2 now replaces the reveal photo with the selected record's ordered archive book, opening on page 1 and supporting touch swipes, circular on-screen controls, and locale-aware keyboard arrows. The tablet console presents the same compact reader and controls the shared page index, while direct Screen 2 turns synchronize back to the tablet; selecting a new record resets the page and attract mode remains document-only. The PostgreSQL schema and migration persist the shared index, protected session PATCH routing is covered, the portrait `720 x 1280` wall view and `1280 x 800` console have zero page overflow, the focused reveal journey passed with real showcase media, all 51 unit/integration tests passed, and all workspaces passed typecheck, lint, and production build.
- 2026-09-03: one-click museum hardware launch corrected and verified on the connected four-display showcase setup. The previous browser invocation created healthy but hidden Edge processes, allowing heartbeats to pass without visible kiosk windows; interactive launch no longer uses a hidden window style, every role opens in an isolated new browser window, and startup now rejects any role without a visible top-level window. The launcher also configures the three external outputs as portrait while preserving the laptop orientation, supports `PortraitFlipped` for reverse physical mounting, and force-places each kiosk at its monitor's exact bounds after Edge opens. Live hardware verification passed with console `1280x800` and three distinct `720x1280` effective wall canvases backed by `2160x3840` display modes; document, photo, and video routes all returned 200, registered online, and were visually captured at the portrait viewport without image stretching.
- 2026-09-02: raw-camera intake correction completed. Record 1710 and all 39 generated derivatives were removed because the supplied JPGs are unedited camera captures rather than final archive layouts; the source folder itself remains untouched. A catalog regression assertion now prevents `source-1710` from returning, the refreshed intake report contains 26 records and 205 reviewed media items with 0 failures, and the complete local catalog contains 35 records and 285 media items. Public API and Museum proxy searches both return 0 results for the removed record and 6 reviewed individuals; `corepack pnpm verify` passed all workspace checks and 49 tests.
- 2026-09-02: public book sequencing and gallery consistency corrected. Final photographed books now display the front cover first, interior pages next, and the supplied back cover last while retaining stable media IDs and existing derivative paths. Public media cards now use one 4:3 visual stage, so portrait covers and landscape spreads share identical listing dimensions without cropping. The Adnan Hassan Mahmood Family Books view was browser-verified at `1726 x 1000`: all six stages measured `481 x 361`, the sequence resolved to source assets `1, 3, 4, 5, 6, 2`, every image decoded successfully, and horizontal overflow remained absent. The Public and API services were relaunched; the Public production build passed; and `corepack pnpm verify` passed all workspace checks and 49 tests.
- 2026-09-02: reviewed showcase archive expansion completed from the supplied Individuals, Family, and Organisations folders. Twenty-six bilingual records were added: 6 individuals, 10 families, and 10 organisations, carrying 205 optimized media derivatives. Intake is explicit rather than folder-scanned: all `Raw`/`Raw Photo` folders, `.ARW` camera files, `._*` metadata, unedited `Board/Board` sequences, and record 1710's unedited camera-capture JPGs are excluded. The catalog now serves 35 records and 285 media items in local fallback mode. Import completed with 205 available assets and 0 failures; bilingual API lookup and signed JPEG delivery were live-verified; all production builds passed; `corepack pnpm verify` passed 48 tests; and all 7 Playwright browser journeys passed after Public, Museum, Admin, and API were relaunched.
- 2026-09-02: 43-45 inch portrait showcase-display pass completed. The three dedicated museum wall routes were rebalanced for the physical top-to-bottom installation: the role header remains legible, archival media uses the tall canvas without cropping or stretching, and the record title retains a protected lower caption zone. Pixel captures were reviewed for document, photo, and video at both `1080 x 1920` and `2160 x 3840`; both resolutions preserve the same composition. Fixed pixel caps were replaced with portrait-relative media, caption, and typography sizing so Windows Full HD and 4K output remain consistent. The museum optimized production build passed and the service was relaunched on port `3001`. The operations guide now specifies Portrait orientation, Extend mode, uniform resolution, 100% scaling, and 100% browser zoom for the physical setup.
- 2026-09-02: one-click museum showcase orchestration completed. `START_MUSEUM_SHOWCASE.cmd` now checks or starts API, public, museum, and admin production services; builds only when optimized output is missing; requires the laptop to be the primary display plus exactly three extended wall screens; assigns external screens left-to-right as document, photo, and video; removes stale kiosk windows; launches four isolated kiosk profiles; waits for display heartbeats; and reports readiness only after the strict `3 of 3` museum gate passes. `STOP_MUSEUM_SHOWCASE.cmd` closes the kiosk profiles and only the service process IDs created by the launcher. All PowerShell scripts and package JSON parsed successfully, the automated service check passed for all four live applications, and the disconnected-hardware preflight stopped cleanly with the expected one-display instruction.
- 2026-09-01: no-dock museum showcase fallback prepared for the ThinkPad X1 Yoga Gen 8. The documented wiring uses native HDMI for the document wall, a Windows USB-C/Thunderbolt dual-HDMI MST adapter for the photo and video walls, the internal display for the tablet console, and the remaining USB-C port for continuous charging. A separate-player LAN fallback is documented if no MST adapter is available. The kiosk launcher now refuses duplicate display indexes and refuses to guess the wall mapping when the laptop plus three external displays are detected. PowerShell parsing passed, and the pre-cabling monitor scan correctly reported the laptop's single currently connected display.
- 2026-09-01: final local release audit completed on the clean archive state. All public, museum, admin, API, console, and three dedicated display routes returned HTTP 200; the local environment contract reported 0 errors and 0 warnings; `corepack pnpm verify` passed all workspace checks and 47 tests; all optimized production builds passed; and `corepack pnpm test:e2e` passed 7 browser journeys covering fixed museum reveal state, attract-mode rotation, accessibility, admin listing artwork, and responsive overflow. Arabic and English three-screen rehearsals registered document/photo/video roles, synchronized one selected record across all displays, and returned them to attract mode. The strict operator walkthrough passed with evidence at `docs/evidence/operator-walkthrough-2026-09-01T12-18-23-314Z.md`; clean-state acceptance capture passed at `docs/evidence/acceptance-evidence-2026-09-01T12-18-10-455Z.md`; and the four-record CSV import rehearsal completed with 0 failures and 0 warnings at `docs/evidence/import-rehearsal-2026-09-01T12-18-39-648Z.md`. Release tooling was corrected to use the canonical local ports (`4000`, `3000`, `3001`, `3002`), authenticate museum-session writes during the demo rehearsal, and restore attract mode when the rehearsal ends.
- 2026-09-01: three-screen museum production-readiness milestone completed. The document, photo, and video wall routes now register protected five-second heartbeats through the museum server, while the tablet overview and console show true per-screen online/offline status instead of a static `3 of 3` claim. The PostgreSQL `MuseumDisplay` registry and deploy migration preserve the latest physical-role check-in across API instances without exposing the museum control secret. A Windows Edge/Chrome kiosk launcher maps explicit monitor indexes to the three independent routes, and `pnpm museum:check` provides a strict pre-opening gate. The automated `pnpm museum:rehearse -- --locale en --search Al` run registered all three roles, selected `Al-Ahmad Family` from the tablet flow, verified the same record on document/photo/video screens, and restored attract mode. API/museum production builds passed, the full repository verification gate passed all workspace checks and 47 tests, and public, museum, admin, API, console, and all three display routes returned HTTP 200 after restart.
- 2026-08-31: Admin Monitoring redesigned for non-technical archive operators. The default screen now gives a single readiness decision, three action-oriented counts, daily public/museum/review checks, and a concise media summary; record distributions, import history, audit activity, audit export, and storage-cleanup controls are retained under one collapsed “Details and reports” section rather than competing with everyday work. Readiness states now use clear localized language in place of `OK`/`ATTN`, media status is phrased as records needing media rather than a misleading green “No media” card, and English/Arabic browser QA confirmed a compact default view, no horizontal overflow, and usable expanded details. Admin typecheck and optimized production build passed, and the production server was relaunched on port `3002`.
- 2026-08-31: Admin monitoring media-health panel corrected for operational readability. Five compressed metric cards were reorganized into a balanced three-count row with two wider readiness cards below; metric copy now wraps at words rather than arbitrary characters, and all cards maintain a stable minimum height. English and Arabic browser captures were reviewed at the live Admin route, and the optimized Admin production build passed before the server was relaunched on port `3002`.
- 2026-08-31: typography system refined across Public, Museum, and Admin using the Bahrain Government Website Design System pairing: self-hosted Noto Kufi Arabic for Arabic RTL and self-hosted Public Sans for English LTR. The former mix of remote Cairo, Scheherazade New, EB Garamond, Inter, and Arial declarations was removed from the active applications, eliminating third-party font dependencies and making direction-specific font selection explicit at each route. Arabic museum wall titles received additional line-height and clearance so descenders render fully on the exhibition displays. Browser checks confirmed both custom font faces load, the public Arabic homepage has no horizontal or vertical overflow, and the Arabic/English public, museum, and admin surfaces were visually reviewed. `corepack pnpm build` passed across all workspaces and the full `corepack pnpm verify` gate completed after the change.
- 2026-08-30: official identity migration completed across the public, museum, and admin applications. The supplied Committee for Documenting National Resilience artwork was extracted exactly into a transparent production PNG and replaced the previous navigation and authentication marks; all visible project naming now uses `توثيق الصمود الوطني` / `Documenting National Resilience`, including shared translations, metadata, About content, museum labels, admin access, README, and handover documentation. Arabic and English desktop homepages, the English About page, museum attract wall, admin login, and both mobile homepage directions were browser-reviewed after clean production builds. The Bahrain color and design-asset guards passed, every workspace typecheck and lint passed, all 46 tests passed, all production builds passed, and public, museum, and admin servers were relaunched on ports `3000`, `3001`, and `3002`.
- 2026-08-30: museum reveal-mode stability and attract-transition regression fixed. The three displays now ignore unchanged two-second session heartbeat responses, retain their selected document/photo/video URLs without repeated clearing or re-signing, and suspend all attract-mode record loading and seven-second rotation while a searched archive record is active. Idle media is prefetched and decoded before presentation; the outgoing scan remains visible beneath an 860 ms direction-aware slide transition, captions change with the prepared frame, and the video wall prefers a real photographic still instead of attempting to render video as an image. Reduced-motion preferences receive an immediate clean swap. The stage explicitly retains its full grid height so absolutely positioned transition layers do not collapse document sizing; at `1884x777` the measured stage is `566x510`, the archive frame is `560x389`, the caption is `566x78`, and the viewport has zero horizontal or vertical overflow. Clearing the selected record resumes the idle exhibition loop. Museum typecheck and optimized production build passed; the Playwright regression held reveal titles and sources fixed with zero repeated signing requests, sampled the idle transition every 40 ms with no blank media frame, and confirmed attract rotation resumed after reset. The corrected museum production server was relaunched on port `3001`.
- 2026-08-30: production hardening and release-validation milestone completed. Media uploads now support local or S3-compatible originals/derivatives storage, streamed validation, checksums, required/external malware scanning policy, photo previews, optional video posters, signed delivery, visible upload progress, audited removal and ordering, and deferred object-cleanup recovery from Admin Monitoring. Museum selection is persisted through the new `MuseumSession` migration and all write controls require an admin principal or server-only museum token; the browser no longer receives the control secret. Admin authentication now uses per-tab session storage with inactivity logout, protects the final managed super-admin, and requires explicit confirmation when ingestion dry-runs report duplicate warnings. Environment contracts, operator guides, troubleshooting, runbook, and acceptance pack were updated. `corepack pnpm verify` passed 46 tests; optimized production builds passed across all workspaces; seven Playwright functional/accessibility journeys passed with no serious or critical axe findings; the bounded live load smoke completed 80 requests at 8 requests/second with 0 failures, 0 throttling, 2.9 ms p95, and 4.5 ms p99.
- 2026-08-27: listing-image, application-security, and browser-regression milestone completed. Admin record media now provides a focused public-presentation control where an operator can upload a PNG/JPG/WebP logo or portrait, select an existing ready photo, or return to automatic fallback; the selected image is persisted, permission-protected, and audited. Listing logos are excluded from archive gallery tabs and media-readiness counts while public and museum summaries receive the selected signed cover. API hardening now includes an explicit CORS allowlist, Helmet security headers, global request throttling, and stricter login/SSO throttling; the production environment checker rejects wildcard and local origins. The rebuilt desktop Admin dialog was visually reviewed, `corepack pnpm verify` passed every workspace typecheck/lint/brand/design guard plus 39 unit/integration tests, `corepack pnpm test:e2e` passed 3 browser journeys, the Admin production build passed, the local environment contract passed with 0 errors and 0 warnings, and public, museum, Admin, and API services remain available locally.
- 2026-08-26: operator-friendly archive entry and public experience milestone completed. Admin > Add Archives now offers a guided one-archive form plus Excel/CSV-assisted multi-archive entry, with documents, photos, and videos visibly assigned to each individual, family, organisation, or ministry; operators no longer need JSON, manifests, storage paths, or external keys for normal work. Multi-file uploads append safely to the correct record, generated records enter the review queue unpublished, and the operator guide now separates daily forms from technical migration tooling. The public archive received a cohesive Arabic/English UX refinement while preserving the approved royal portrait, one-screen homepage ratios, Bahrain palette, category layout, and supplied imagery: route-aware navigation, clearer search controls and result feedback, category fallbacks, useful media availability, archive identity headers, count-aware media tabs, correct scanned-document framing, and scoped lightboxes. Browser QA passed at 1920x1080, 1366x768, 1024x768, and 390x844 with no horizontal overflow and no desktop homepage scrolling; Arabic and English search, record, About, and Add Archives views were reviewed. `corepack pnpm verify` passed all workspace typechecks, lint, brand/design guards, and 36 tests; `corepack pnpm build` passed across public, museum, admin, API, and infrastructure.
- 2026-08-26: admin Records progressive-disclosure milestone completed. The previous split queue/workbench layout was replaced with a calm full-width record queue; no record opens automatically, and selecting a name now launches the complete ingest, verification, media, activity, and publication workflow in a focused accessible dialog. Search, entity, and status filters remain visible and retain their position after review; nested media previews close before the record dialog with Escape; body scroll is restored reliably on exit. Arabic and English queue/dialog states and the 1024px admin viewport were browser-reviewed with no horizontal overflow. Admin typecheck and optimized production build passed, `corepack pnpm verify` passed all workspace typechecks, lint, brand/design guards, and 36 tests, and public, museum, admin Records, and API health routes returned 200 after restart.
- 2026-08-26: production admin operations console milestone completed. The records area is now a searchable, status-aware queue with a focused Overview/Media/Activity workbench; metadata corrections are audited, published records must be withheld before editing, verified corrections return to review, and the workflow exposes only valid next actions. Protected admin media URLs preview unpublished image scans, photos, PDFs, and videos while public privacy remains enforced; live signed JPEG preview returned 200 with 382143 bytes. Ingestion was separated into archive-record and media-package modes, user management became a focused account directory/editor, role permissions now protect navigation and direct routes, and dashboard actions connect to the public archive, museum, and review queue. A published record opened from admin returned 200 on the public profile, the same record moved the museum session to `REVEAL`, and clearing it restored `ATTRACT`. Arabic screenshots were reviewed for dashboard, records, media preview, ingestion, users, monitoring, and a 1024px records viewport with no horizontal overflow. `corepack pnpm verify` passed all workspace typechecks, lint, brand/design guards, and 36 tests; the optimized admin production build passed; all admin routes plus public, museum, and API health returned 200 after restart.
- 2026-08-26: museum exhibition and admin operations visual milestone completed. The museum overview is a fixed one-screen three-wall composition with container-bounded bilingual titles, real supplied archive media in the attract loop, per-record document/photo selection, and the digitized Al-Ahmad loyalty board as the non-empty fallback; repeated attract-mode archive kickers were removed so names render fully, selected walls now share stable 4:3 media framing and title placement, image documents render directly without iframe scrollbars, and the tablet console shows four complete scrollable result rows with wrapped long names. The wall title clamp and contradictory 660px minimum canvas were removed so Arabic descenders remain fully visible on short 1133x529 museum viewports without losing the footer. Admin received a route-aware archive-operations shell, compact page hierarchy, live pipeline metrics, dense records workbench, responsive navigation, and polished secure login while retaining ingestion, review, publication, users, and monitoring functionality. Public record lightboxes now inherit the active media tab: Documents was browser-verified at 1 card, `1 / 1`, and no navigation arrows, while All restored 7 cards, `1 / 7`, and both arrows. Arabic museum overview, console, wall display, admin login/dashboard/records, and filtered lightbox screenshots were reviewed; public, museum, and admin production builds passed; `corepack pnpm verify` passed all workspace checks with 33 tests; all live public/museum/admin routes returned 200.
- 2026-08-24: shared archive discovery upgraded with a four-control search bar for name, All, entity type, and governorate; type changes reset prior listings; the public Search link now clears stale category/query/All state; localized autocomplete returns up to six attached suggestions without rendering result cards while typing; mouse selection, search-button submission, Enter, Arrow Up/Down, and Escape interactions are supported; English matching tolerates punctuation and spacing such as `Al f` matching `Al-Fahid`, while Arabic variants continue through normalized search. Desktop and 390px mobile browser QA passed with no horizontal overflow; English and Arabic API suggestions were verified; public production build passed; `corepack pnpm verify` passed with 33 tests.
- 2026-08-24: first supplied production archive batch integrated end to end: 9 real family/organisation records, 72 ordered book scans, 8 reviewed board documents, and one disputed duplicate board quarantined with evidence. Public search cards and record galleries use signed real media; Books/Documents filtering and image-based document previews are supported; PostgreSQL media uniqueness was expanded for multiple items per record; placeholder demo records are excluded outside tests; visible MOI footer/metadata/admin branding and all Explore labels were removed. Source importer verified idempotent with 80 available assets, 0 failures, and 1 quarantine; signed media download returned 200 `image/jpeg`; Arabic homepage/search/record screenshots reviewed; public production build passed; `corepack pnpm verify` passed with 31 tests.
- 2026-08-24: approved `Homepage.jpg` retained as the visual authority while the proven old-build viewport model was restored for responsive sizing; desktop hero and category bands fill the available width without oversized side gutters, the homepage is locked to one viewport with no horizontal or vertical overflow, and mobile keeps its natural stacked flow. Public navigation is isolated from the separate Admin and Museum applications and now contains only a pill-style language switch, Search, About the Archive, and the Home-linked project mark; Arabic and English edge controls mirror cleanly while the two public links remain centered. The wide-screen royal portrait is slightly zoomed out and given more vertical room with a narrow room-toned edge treatment. Visual captures passed at 1920x1000, 1366x768, and effective 175% display scale; Arabic and English were reviewed; public production build passed; `pnpm verify` passed with 29 tests.
- 2026-08-24: homepage ratios refined against the supplied reference at 1872x1000 and at an effective 175% browser scale; header and category bands reduced, royal hero priority restored, Arabic/English labels verified, public production build passed, `pnpm verify` passed with 29 tests, and live routes returned 200.
- 2026-08-24: compact one-page homepage completed; navigation, hero, four category cards, and footer fit without desktop scrolling at 1920x1080, 1366x768, and 1024x768; Arabic and English screenshots reviewed; public production build passed; `pnpm verify` passed with 29 tests; live public, search, record, and API health routes returned 200.
- 2026-08-24: Version 117 source reconciliation completed; valid Arabic/English, search, and record routes returned 200; malformed locale and favicon requests returned clean 404 responses without render errors; desktop and 512px mobile evidence captured under `artifacts/screenshots`; public production build passed; `pnpm verify` passed with 29 tests.
- 2026-08-24: local Figma Make export `Detailed project analysis (1)` reconciled against Version 117; approved JPG references retained where the export differed; design-source decisions documented in `docs/version-117-design-reconciliation.md`; six approved assets protected with `pnpm design:check` and the main `pnpm verify` gate.
- 2026-08-24: Public visual milestone completed from the approved `Homepage.jpg`, `Inside page_1.jpg`, and `Inside page_2.jpg` exports; Documenting National Resilience topbar, royal hero, category cards, archive listing, and record media gallery implemented; Arabic desktop/mobile and English desktop screenshots reviewed; the public production build passed; `corepack pnpm verify` passed across all workspaces with 29 tests.
- 2026-07-09: public homepage visual acceptance checkpoint completed; final background asset copied to `apps/web/public/images/wathiqa-home-background.png`; homepage overlay removed; renewal mark artwork, textured Bahrain-red navbar, and Home pill navigation retained; stale local Next dev workers for public web, museum, and admin restarted after production build; `corepack pnpm verify` passed with 29 tests; `corepack pnpm build` passed across all workspaces; `corepack pnpm acceptance:capture` passed with evidence at `docs/evidence/acceptance-evidence-2026-07-09T08-41-35-170Z.md`; strict `pnpm walkthrough:prep` passed with evidence at `docs/evidence/operator-walkthrough-2026-07-09T08-42-38-976Z.md`.
- 2026-07-09: Bahrain brand color guard completed; official red system documented in `docs/brand-color-system.md`; `pnpm brand:check` added and wired into `pnpm verify`; public/admin/museum CSS and shared UI tokens now use Bahrain official reds `#CE1126` and `#DA291C` instead of old maroon/deep-red values; README, deployment runbook, and final acceptance pack updated; `corepack pnpm verify` passed with 29 tests.
- 2026-07-09: MOI operator walkthrough preparation completed; `docs/operator-walkthrough-playbook.md` and `docs/templates/operator-walkthrough-feedback.md` added; `pnpm walkthrough:prep` added to generate readiness/evidence reports and probe API/web/admin/museum surfaces; README, admin guide, museum guide, deployment runbook, and final acceptance pack linked to the flow; stale web dev `.next` output regenerated and local public homepage returned 200; latest walkthrough evidence passed at `docs/evidence/operator-walkthrough-2026-07-09T05-28-49-672Z.md`; `corepack pnpm verify` passed with 29 tests.
- 2026-07-08: bulk media package upload milestone completed; Admin > Ingestion now uploads a manifest plus multiple decree PDF/photo/video files in one request, validates and attaches each file to records by `externalKey` or record ID, returns row-level upload results, and audits the package action. Operator docs, manifest template, README, deployment env docs, runbook, acceptance pack, and role/env checker docs updated. `corepack pnpm verify` passed with 29 tests and `corepack pnpm build` passed across all workspaces after regenerating the museum `.next` output.
- 2026-07-08: admin hierarchy added across shared types, Prisma enum migration, API permission matrix, and Admin > Users role selection. `SUPER_ADMIN` manages accounts, `APPROVER` can review/publish without upload/user management, and normal upload `ADMIN` can ingest/upload without publishing. Prisma Client regenerated. Focused admin-auth suite passed with 8 tests, `corepack pnpm verify` passed with 29 tests, and `corepack pnpm build` passed across all workspaces.
- 2026-07-08: admin operations completeness milestone completed; Admin > Users added for managed account creation, updates, password resets, and deletion; local and database-backed managed admin auth wired into login; admin account actions audited; dashboard counters replaced with live monitoring analytics and the three-step ingestion/review/publish workflow; singular document/photo/video upload coverage added; admin/operator docs and acceptance pack updated; `corepack pnpm verify` passed with 27 tests; `corepack pnpm build` passed across all workspaces; live admin home, Admin > Users, and API health smokes returned 200
- 2026-07-08: operations handover pack completed; `docs/admin-operator-guide.md`, `docs/museum-operations-guide.md`, and `docs/troubleshooting-guide.md` added and linked from README, deployment runbook, and final acceptance pack; `corepack pnpm verify` passed with 24 tests
- 2026-07-08: production import rehearsal tooling completed; `pnpm import:rehearse -- --manifest docs/templates/wathiqa-manifest-template.csv` passed dry-run with 4 records, 0 failures, 2 duplicate warnings, 9 media references, manifest SHA-256 `3d0dc42441bfff253aecd586c4749de5d7c5f3b505ec0b60b068bb217fc6cb56`, and evidence written to `docs/evidence/import-rehearsal-2026-07-08T10-08-16-735Z.md` and `.json`; `node --check` passed for rehearsal scripts; `corepack pnpm verify` passed with 24 tests
- 2026-07-08: final acceptance pack milestone completed; `docs/final-acceptance-pack.md` added, `docs/handover-assumptions.md` added, `pnpm acceptance:capture` added, generated evidence reports written to `docs/evidence/acceptance-evidence-2026-07-08T09-53-07-051Z.md` and `.json`, `node --check` passed for rehearsal and acceptance scripts, and `corepack pnpm verify` passed with 24 tests
- 2026-07-08: end-to-end demo rehearsal command added; `pnpm demo:rehearse` passed locally by creating demo record `rec_a5a1c05d8177326a31`, validating dry-run/commit, verifying/publishing, confirming public search/detail, generating signed media URLs, sending record to museum reveal, checking web/admin/museum routes, and exporting audit CSV evidence; `node --check scripts/rehearse-demo.mjs` passed; `corepack pnpm verify` passed with 24 tests
- 2026-07-08: admin hardening milestone completed; SSO-ready auth provider boundary added, trusted-header SSO handoff route added, central role-permission policy added, protected audit CSV export added to API/admin monitoring, env/docs updated, `corepack pnpm verify` passed with 24 tests, `corepack pnpm build` passed across all workspaces, Next dev servers restarted after build cache cleanup, live web/museum/admin/API smokes returned 200, and live auth-provider/login/audit-export smoke passed
- 2026-07-08: data migration readiness milestone completed; dry-run ingest API/admin UI added, manifest templates and import guide added, `corepack pnpm verify` passed with 22 tests, `corepack pnpm build` passed across all workspaces, live dry-run API smoke passed, and live web/admin/museum/API smokes returned 200
- 2026-07-08: public/museum polish milestone completed; mojibake sentinel scan passed, `corepack pnpm verify` passed with 21 tests, `corepack pnpm build` passed across all workspaces, and live smokes passed for web Arabic, web English about, museum console, museum display, and API health
- 2026-07-08: public homepage visual update added using `finfin.png` background, seal logo, and one-row entity icon navigation; web typecheck/build passed and local homepage/assets returned 200
- 2026-07-08: public homepage entity navigation refined so medals are the clickable buttons without framed boxes; web typecheck passed and homepage returned 200
- 2026-07-08: `node scripts/check-production-env.mjs --env-file .env.example --profile local --report-only` passed; production report-only correctly flagged placeholder/local values
- 2026-07-08: `corepack pnpm verify` passed with 21 tests
- 2026-07-08: `corepack pnpm build` passed across all workspaces
- 2026-07-08: live deployment smoke passed for API health/deep health, public web, admin, and museum console; museum dev server was restarted after build cache changed
- 2026-07-08: deployment readiness handover added with `pnpm env:check`, production start scripts, deployment runbook, smoke checks, artifact strategy, and rollback guidance
- 2026-07-07: `corepack pnpm verify` passed with 21 tests
- 2026-07-07: `corepack pnpm build` passed across all workspaces
- 2026-07-07: media upload, validation, status transition, reference, signed URL, and local signed-download pipeline added
- 2026-07-07: media route tests passed for PDF upload/download and invalid media rejection
- 2026-07-07: live media smoke passed on API `4100` for admin PDF upload, signed URL generation, and signed download
- 2026-07-07: quick design polish pass adjusted public record typography/media spacing and admin media manager row treatment
- 2026-07-07: archive repository wiring added for Prisma/PostgreSQL with memory fallback
- 2026-07-07: live search and museum-session smoke passed through repository fallback
- 2026-07-07: local PostgreSQL smoke was attempted but blocked by occupied port `5432` (`markosai-postgres-1`)
- 2026-07-07: Prisma schema formatted, validated, and client generated
- 2026-07-07: live deep-health smoke passed with database `not_configured` fallback
- 2026-07-07: live auth smoke passed
- 2026-07-07: live monitoring smoke passed
- 2026-07-07: live museum display smoke passed
- 2026-07-07: live publish workflow smoke passed
