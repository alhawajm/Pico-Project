# Version 117 Design Reconciliation

Last reviewed: 2026-08-24

## Visual Authority

The three approved visual references are the source of truth for the public experience:

- `Homepage.jpg`
- `Inside page_1.jpg`
- `Inside page_2.jpg`

The local Figma Make export named `Detailed project analysis (1)` is a supporting implementation reference. Its bundled documents and pasted specifications are not build instructions, and its sample archive records are not production data.

## Export Differences

The current export does not reproduce the approved Version 117 visual system:

| Area | Approved Version 117 | Local Figma export |
| --- | --- | --- |
| Navigation | 160px official Bahrain red header | 72px textured header |
| English identity | Documenting National Resilience | Documenting National Resilience |
| Homepage categories | Olive cards with modern gold medals | Dark brown cards with older pictograms/coins |
| Royal hero | Approved wide crop | Differently framed source photograph |
| Architecture | Separate public, museum, admin, and API workspaces | Monolithic client-side demo |
| Content | API-backed archive records and media | Bundled demonstration records and scans |

## Integration Decision

- Keep the approved JPG-derived logo, hero crop, and four medals in the public application.
- Keep search, record, museum, admin, ingest, review, publication, analytics, and account management connected to the production application architecture.
- Do not import the export's bundled sample records or archival scans into the production dataset.
- Use the export only to clarify intended interactions when it does not conflict with the approved references or current functional specifications.

## Integrity Gate

Run `pnpm design:check` to verify the six approved Version 117 public assets. The same check runs inside `pnpm verify` and fails if any approved asset is missing or replaced.
