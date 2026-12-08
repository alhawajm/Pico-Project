# Client Railway Showcase

## Access and Isolation

- Hub: https://web-production-7f15e.up.railway.app/showcase
- Main website: https://web-production-7f15e.up.railway.app
- Museum: https://museum-production-a5a7.up.railway.app
- Administration: https://admin-production-3e8e.up.railway.app
- Dedicated project: `9444e790-e4d0-4bb8-be4b-cea3536159d3`
- Environment: `b50e4f5e-9823-4b2e-adf5-ecbe1ce022f1`

This project is separate from MarkOS AI. Do not change the existing project's
services, variables, volumes or workspace-wide spending limits.
The copied archive now includes 36 records and 307 curated files, including Derasat. Client edits
affect this demonstration copy only. There is one shared museum session.

The public site does not require authentication. All museum routes require
the review HTTP Basic credentials; the admin retains its normal login and
role checks. API and Postgres have no public domains. The sites send no-index
headers, but no-index is not a confidentiality barrier for public archive data.

Run `node scripts/write-showcase-handover.mjs` to write `client-access.txt` in
`var/railway-showcase/`. Share that file privately, not `private-settings.json`.
The latter also contains internal database and signing credentials. Both are
excluded from source control and deployment bundles.

## Review Window and Cost

Access was renewed on 11 October. Review ends **Sunday 18 October 2026 at 23:59 Bahrain time**. All five services
run under the expiry wrapper with `SHOWCASE_EXPIRES_AT=2026-10-18T21:00:00Z`
and restart policy `NEVER`. The wrapper terminates running processes at that
time and refuses to start after it. Extending access requires updating this
variable on all five services and redeploying them.

Use `node scripts/renew-railway-showcase.mjs <approved-ISO-expiry>` to renew
only this project, retaining its current deployments, data and credentials.
Then regenerate the client handoff with `node scripts/write-showcase-handover.mjs`.
The database package includes a root `Dockerfile` copied from
`infra/railway/Dockerfile.postgres`, so Railway detects the correct builder.
The renewal script waits for PostgreSQL before starting the archive service.

Resource caps: API 2 GB; each frontend 0.75 GB; Postgres 0.5 GB; one replica
and at most one vCPU per service. Caps are safety limits, not reserved billing.
Observed combined memory was about 0.53 GB before testing and 0.99 GB after
upload scanning and browser checks, with low idle CPU. A $5 additional budget
is plausible for this review window under light use, but is not a guaranteed
project-level spending ceiling. Traffic, uploads and activity change usage.
Prices were checked against https://docs.railway.com/pricing on 29 September.

Automatic expiry stops compute, **not volume billing or data retention**.
The two volumes retain the copied archive and database, with a small ongoing
storage charge. After review, confirm whether client edits need exporting,
then remove only this dedicated project to stop all its remaining charges.
Do not apply a workspace hard cap: that could interrupt the existing project.

## Deployment and Verification

`scripts/configure-railway-showcase.mjs` configures only the guarded project.
It uses the authenticated Railway CLI and writes the ignored private settings.
Do not put real client credentials in build arguments or source control.

`scripts/prepare-railway-showcase.mts` stages one selected application at a time
and excludes other public asset trees and originals from source uploads.
All original archive files are transferred separately to the API volume.
Railway folder uploads append the local basename: upload the `originals`
folder to `/media` on the API volume, yielding `/data/media/originals`.

Before seeding, run `scripts/bootstrap-showcase.ts` in the deployed API using
`corepack pnpm --filter @wathiqa/api exec tsx scripts/bootstrap-showcase.ts`.
It checks all original file sizes and only seeds an empty archive. Never run
the raw seed directly on a demonstration database containing client edits.

Checks:

```powershell
corepack pnpm verify
node scripts/check-railway-showcase.mjs --browser
node scripts/check-railway-upload.mjs
```

The browser check uses installed Edge by default (`PLAYWRIGHT_CHANNEL` can
override it). It tests English/Arabic search, protected media, admin login,
museum selection, book navigation and reset. It resets the shared museum
session when finished, so do not run while a client is presenting.

The upload check creates a uniquely named temporary draft, uploads a book
image through required ClamAV scanning, previews it and removes it. It also
removes its own temporary record and batch, retaining the audit trail.
Evidence and the check report live in `var/railway-showcase/evidence`.

The deployment uses Next.js 14.2.35, including the required security fixes
identified by Railway's deployment scanner. Physical museum hardware is
outside the scope of this remote web verification.
