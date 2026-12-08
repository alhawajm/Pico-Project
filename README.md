# Documenting National Resilience

Production monorepo for the Ministry of Interior Documenting National Resilience platform:

- `apps/web` - public Arabic-first archive.
- `apps/museum` - tablet console and display surfaces for the Bahrain National Museum installation.
- `apps/admin` - MOI back-office for archive entry, verification, curation, and audit.
- `apps/api` - Fastify API gateway for public read APIs, admin APIs, and workers.

The Figma Make export is treated as visual direction. The production source of truth is the project specification plus the decisions recorded in `docs/decisions.md`.

## Local Start

```bash
corepack enable
corepack prepare pnpm@9.15.5 --activate
pnpm install
pnpm verify
pnpm dev
```

For a local showcase using the optimized production builds:

```bash
pnpm build
pnpm start
```

Keep the `pnpm start` terminal open for the duration of the showcase. It starts the API, public web, museum, and admin applications together.

Local infrastructure:

```bash
pnpm infra.up
pnpm db:generate
pnpm db:migrate:dev
pnpm db:seed
```

Ports:

- Web: `http://localhost:3000`
- Museum: `http://localhost:3001`
- Admin: `http://localhost:3002`
- API: `http://localhost:4000/v1/health`

## Production Handover

Deployment references:

- `docs/deployment-env.md` - production environment matrix and validation gate.
- `docs/deployment-runbook.md` - build, deploy, smoke-check, and rollback steps.
- `docs/final-acceptance-pack.md` - MOI sign-off checklist and acceptance evidence requirements.
- `docs/handover-assumptions.md` - MOI-owned dependencies, implementation assumptions, and open production choices.
- `docs/admin-operator-guide.md` - admin console workflows for adding archives, review, publish, media, monitoring, and audit.
- `docs/museum-operations-guide.md` - tablet/display operation, screen mapping, attract/reveal flow, and museum checks.
- `docs/troubleshooting-guide.md` - common failures and recovery steps.
- `docs/milestones.md` - live project progress board.

Useful release commands:

- `pnpm env:check` - fail-fast production environment validation.
- `pnpm verify` - brand/design guards, workspace typechecks/lint, and unit/integration tests.
- `pnpm test:e2e` - Playwright public, museum, Admin, responsive, and accessibility journeys.
- `pnpm test:load` - bounded API load smoke with latency and error-rate thresholds.
- `pnpm demo:rehearse` - local end-to-end demo rehearsal across ingest, publish, public search, museum reveal, and audit export.
- `pnpm museum:check` - verify the museum console/routes and require all three physical display roles online.
- `pnpm museum:rehearse` - exercise the tablet and all three display roles, then restore attract mode.
- `pnpm acceptance:capture` - read-only acceptance evidence report for the currently running stack.
- `pnpm import:rehearse -- --manifest <file>` - manifest dry-run/import rehearsal with checksum and evidence output.
- `pnpm db:migrate` - apply Prisma migrations in deployed environments.
- `pnpm build` - build all production surfaces.
- `pnpm --filter @wathiqa/api start` - start API.
- `pnpm --filter @wathiqa/web start` - start public web.
- `pnpm --filter @wathiqa/museum start` - start museum.
- `pnpm --filter @wathiqa/admin start` - start admin.

## Admin Access

Local fallback credentials are `admin@archive.local` / `WathiqaAdmin#2026`.

Production should set:

- `ADMIN_AUTH_PROVIDER` - `local` for environment-managed admin users or `trusted-header` for MOI SSO/reverse-proxy handoff.
- `ADMIN_AUTH_SECRET` - signing secret for admin bearer tokens.
- `ADMIN_USERS_JSON` - JSON array of `{ "email": "...", "password": "...", "role": "SUPER_ADMIN|APPROVER|ADMIN|CURATOR|INGEST_OPERATOR|VIEWER", "name": "..." }` when `ADMIN_AUTH_PROVIDER=local`.
- `ADMIN_SSO_SHARED_SECRET` - shared handoff secret when `ADMIN_AUTH_PROVIDER=trusted-header`.
- `ADMIN_TOKEN_TTL_SECONDS` - optional token lifetime, default 8 hours.
- `NEXT_PUBLIC_ADMIN_IDLE_TIMEOUT_SECONDS` - per-tab inactivity timeout, default 30 minutes.

The API exposes a trusted SSO handoff at `/v1/admin/auth/sso` for MOI gateway integration. The gateway must send `x-wathiqa-sso-secret`, `x-wathiqa-admin-email`, `x-wathiqa-admin-role`, and optionally `x-wathiqa-admin-name` / `x-wathiqa-admin-id`.

Admin tokens are held in per-tab session storage and are cleared after the configured inactivity timeout. Admin monitoring includes a protected CSV audit export and deferred media-storage cleanup recovery. `SUPER_ADMIN` users can manage admin accounts from Admin > Users; the final managed super-admin cannot be demoted or deleted.

## Persistence

The API includes a Prisma/PostgreSQL schema and baseline migration under `apps/api/prisma`.
When `DATABASE_URL` is configured, archive APIs use the Prisma repository. Without `DATABASE_URL`, local/demo runtime falls back to the in-memory seed store.

Useful commands:

- `pnpm db:generate` - generate Prisma client.
- `pnpm db:migrate` - apply migrations in deployed environments.
- `pnpm db:migrate:dev` - create/apply local development migrations.
- `pnpm db:seed` - seed baseline archive records and local admin row.

## Media

Admin records support document, photo, and video upload/reference workflows with visible progress. Uploads are streamed to temporary storage, checked for declared type, file signature, size, checksum, and malware policy, then stored locally for development or in S3-compatible object storage for production. Photo previews and optional video posters are stored separately from originals. Operators can preview, remove, and reorder unpublished media; all changes are audited, and failed object cleanup can be retried from Monitoring. Admin > Records > Media also provides a dedicated listing-image control: upload an organisation logo or portrait, select an existing ready photo, or return to the automatic archive-photo fallback. Listing images appear in search/public presentation but remain separate from the archival gallery and media-completeness counts. Admin > Add Archives provides a form for one archive and an Excel/CSV-assisted workflow for several archives, with media visibly assigned to each name. Possible duplicate warnings require explicit confirmation before a batch is committed.

Production must configure the originals and derivatives buckets, storage region, signed-delivery settings, and either required ClamAV scanning or an approved external scanning boundary before accepting real MOI media. See `docs/deployment-env.md`.

## Brand Colors

The project uses Bahrain official reds only: `#CE1126` and `#DA291C`. Run `pnpm brand:check` or `pnpm verify` to catch maroon/Qatar-style dark red drift. See `docs/brand-color-system.md`.

## Data Migration

MOI manifest handover references:

- `docs/data-migration-readiness.md` - manifest fields, dry-run workflow, duplicate policy, and final import checklist.
- `docs/templates/wathiqa-manifest-template.csv` - CSV handover template.
- `docs/templates/wathiqa-manifest-template.json` - JSON handover template.

Admin ingestion supports `Validate only` dry-runs before committing a batch. Dry-runs report would-create/would-update counts, media links, warnings, failures, and possible duplicate rows without writing records.

Command-line rehearsal:

```bash
pnpm import:rehearse -- --manifest docs/templates/wathiqa-manifest-template.csv
```

Use `--commit` only after the dry-run report is accepted. Non-local commits also require `--allow-remote-write`.

## Operator Walkthrough

Prepare the MOI operator walkthrough pack with:

```bash
pnpm walkthrough:prep
```

Use `--strict` when the API, public web, admin, and museum surfaces must all be live. The playbook is `docs/operator-walkthrough-playbook.md`, and the feedback form is `docs/templates/operator-walkthrough-feedback.md`.

## Demo Rehearsal

Run a full local operator rehearsal with:

```bash
pnpm demo:rehearse
```

The script discovers the local API/web/museum/admin ports, creates a unique demo record, validates ingestion, commits it, verifies and publishes it, confirms public visibility, sends it to the museum session, checks display routes, and exports audit evidence. It refuses non-local writes unless `--allow-remote-write` is supplied for an approved MOI rehearsal environment.

## Acceptance Capture

After a rehearsal or deployment smoke, run:

```bash
pnpm acceptance:capture
```

This writes timestamped Markdown and JSON evidence into `docs/evidence/`. Use `--record-id <id>` to capture evidence against a specific published record.
