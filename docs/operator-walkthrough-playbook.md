# MOI Operator Walkthrough Playbook

Last updated: 2026-07-09

This playbook is the run sheet for the MOI operator walkthrough. It is meant for the first real session with archive operators, approvers, super admins, and Bahrain National Museum operations.

## Goal

Confirm that MOI users can operate the production workflow end to end:

- manage admin accounts,
- validate and ingest archive records,
- bulk upload decree PDFs, photos, and videos,
- review, verify, publish, and withhold records,
- run the museum tablet and three display screens,
- capture evidence and open issues for sign-off.

## Prep Command

Run this from the repository root before the walkthrough:

```bash
pnpm walkthrough:prep
```

For a strict rehearsal where all local or production URLs must be live:

```bash
pnpm walkthrough:prep -- --strict
```

For production URLs:

```bash
pnpm walkthrough:prep -- \
  --api-base-url https://api.example.gov.bh \
  --web-base-url https://walaa.example.gov.bh \
  --admin-base-url https://admin.example.gov.bh \
  --museum-base-url https://museum.example.gov.bh \
  --strict
```

The command writes Markdown and JSON evidence under `docs/evidence` using the `operator-walkthrough-*` prefix.

## Required Participants

| Role | Purpose |
| --- | --- |
| MOI senior admin | Confirms admin account creation, role assignment, and audit visibility. |
| MOI archive operator | Confirms manifest validation, ingest, and warning resolution. |
| MOI media operator | Confirms bulk PDF/photo/video package upload. |
| MOI approver | Confirms review, verify, publish, and withhold workflow. |
| Museum operations | Confirms tablet, three display routes, attract mode, and reveal mode. |
| Delivery team | Runs evidence capture and records open issues. |

## Required Materials

- MOI-approved archive manifest or the template manifest.
- Sample decree PDF, ceremony photo, and ceremony video files.
- Bulk media manifest JSON.
- `SUPER_ADMIN`, `ADMIN`, and `APPROVER` test accounts or SSO test identities.
- Tablet plus three display routes, or local browser windows standing in for the hardware.
- Feedback template: `docs/templates/operator-walkthrough-feedback.md`.

## Walkthrough Flow

1. Run `pnpm walkthrough:prep -- --strict`.
2. Review the generated readiness checks.
3. SUPER_ADMIN creates and updates test admin accounts.
4. Archive operator validates a manifest with `Validate only`.
5. Archive owner approves or resolves warnings.
6. Archive operator commits the ingest batch.
7. Media operator uploads the bulk media package.
8. Approver reviews, verifies, publishes, and withholds test records.
9. Museum operations search from the tablet and confirm all three display routes.
10. Delivery team runs `pnpm acceptance:capture`.
11. Delivery team exports audit CSV.
12. All participants complete sign-off or assign open issues.

## Acceptance Outcomes

| Outcome | Meaning |
| --- | --- |
| Accepted | All critical workflows completed and no launch-blocking issues remain. |
| Accepted with actions | Workflow accepted, with named follow-up items that do not block continued preparation. |
| Blocked | One or more critical workflow, data, hosting, media, or hardware issues prevent acceptance. |

## Evidence To Capture

- Generated `operator-walkthrough-*.md` and `.json`.
- Generated `acceptance-evidence-*.md` and `.json`.
- Audit CSV export after admin account changes and publication actions.
- Import dry-run evidence for the manifest used.
- Photos of museum attract mode and reveal mode.
- Completed `operator-walkthrough-feedback.md`.
