# MOI Operator Walkthrough Pack

Generated at: 2026-09-01T12:18:23.314Z

Mode: STRICT

Status: PASS

## URLs

| Surface | URL |
| --- | --- |
| API | http://localhost:4000 |
| Public web | http://localhost:3000 |
| Museum | http://localhost:3001 |
| Admin | http://localhost:3002 |

## Required Materials

- [ ] MOI-approved archive manifest or template manifest for rehearsal
- [ ] Sample decree PDF, ceremony photo, and ceremony video files
- [ ] SUPER_ADMIN, ADMIN, and APPROVER accounts or SSO test users
- [ ] Tablet plus three display routes or local browser windows
- [ ] MOI decision owner for duplicate/data-warning decisions

## Walkthrough Agenda

### SUPER_ADMIN Account Management

Owner: MOI senior admin

Outcome: MOI confirms account creation, role assignment, password reset, deletion, and audit visibility.

- [ ] Open Admin > Users.
- [ ] Create one ADMIN account and one APPROVER account.
- [ ] Change the ADMIN account password.
- [ ] Update one account name or role.
- [ ] Delete a test account that is not the signed-in account.
- [ ] Open Admin > Monitoring and confirm account actions appear in audit export.

### Archive Operator Ingestion

Owner: MOI archive operator

Outcome: Operator can validate, ingest, and understand failed/warning rows before committing.

- [ ] Open Admin > Ingestion.
- [ ] Load the MOI manifest or the template manifest.
- [ ] Run Validate only.
- [ ] Explain created, updated, failed, media linked, and warning totals.
- [ ] Resolve or approve warning rows.
- [ ] Commit the batch only after the archive owner approves the dry-run report.

### Bulk Media Package Upload

Owner: MOI archive/media operator

Outcome: Operator can attach decree PDFs, ceremony photos, and ceremony videos in one controlled package.

- [ ] Prepare the bulk media manifest JSON.
- [ ] Select the PDF/photo/video files listed by fileName.
- [ ] Upload the media package.
- [ ] Review uploaded and failed rows.
- [ ] Open an affected record and confirm document, photo, and video status.
- [ ] Re-upload corrected files for any failed rows.

### Approver Review And Publication

Owner: MOI approver

Outcome: Approver can verify, publish, withhold, and understand public visibility rules.

- [ ] Open Admin > Records.
- [ ] Filter to INGESTED or VERIFIED records.
- [ ] Review Arabic/English names, entity type, year, region, and media.
- [ ] Enter a clear action reason.
- [ ] Verify a record.
- [ ] Publish an approved record.
- [ ] Withhold a separate test record with a reason.
- [ ] Confirm published records appear publicly and withheld records do not.

### Museum Tablet And Three Screens

Owner: Bahrain National Museum operations

Outcome: Museum operations can run the tablet search, display reveal, and idle attract mode without blank screens.

- [ ] Open the tablet console.
- [ ] Open screen 1 document, screen 2 photo, and screen 3 video routes.
- [ ] Confirm all screens show attract mode while idle.
- [ ] Search for a known published name on the tablet.
- [ ] Select the intended result.
- [ ] Confirm screen 1 shows decree/document, screen 2 photo, and screen 3 video or fallback panel.
- [ ] Reset or let the installation return to attract mode.

### Evidence And Sign-Off

Owner: Delivery team and MOI decision owner

Outcome: The walkthrough ends with captured evidence, open issues, owners, and sign-off status.

- [ ] Run pnpm acceptance:capture against the selected environment.
- [ ] Export audit CSV after publication or test account actions.
- [ ] Capture photos of museum attract and reveal mode.
- [ ] Complete the feedback template.
- [ ] Assign owners for every open issue.
- [ ] Confirm whether the walkthrough is accepted, accepted with actions, or blocked.

## Readiness Checks

| Check | Status | Detail |
| --- | --- | --- |
| Admin operator guide | PASS | docs/admin-operator-guide.md |
| Museum operations guide | PASS | docs/museum-operations-guide.md |
| Troubleshooting guide | PASS | docs/troubleshooting-guide.md |
| Archive manifest CSV template | PASS | docs/templates/wathiqa-manifest-template.csv |
| Archive manifest JSON template | PASS | docs/templates/wathiqa-manifest-template.json |
| Bulk media manifest template | PASS | docs/templates/wathiqa-bulk-media-manifest-template.json |
| Walkthrough feedback template | PASS | docs/templates/operator-walkthrough-feedback.md |
| API health | PASS | http://localhost:4000/v1/health |
| API deep health | PASS | http://localhost:4000/v1/health/deep |
| Admin auth provider | PASS | http://localhost:4000/v1/admin/auth/provider |
| Public Arabic homepage | PASS | http://localhost:3000/ar (9404 bytes) |
| Admin home | PASS | http://localhost:3002/ar (8518 bytes) |
| Admin ingestion | PASS | http://localhost:3002/ar/ingest (9408 bytes) |
| Admin records | PASS | http://localhost:3002/ar/records (8992 bytes) |
| Admin users | PASS | http://localhost:3002/ar/users (9157 bytes) |
| Admin monitoring | PASS | http://localhost:3002/ar/monitoring (9013 bytes) |
| Museum tablet console | PASS | http://localhost:3001/ar/console (9692 bytes) |
| Museum document display | PASS | http://localhost:3001/ar/display/document (7206 bytes) |
| Museum photo display | PASS | http://localhost:3001/ar/display/photo (7188 bytes) |
| Museum video display | PASS | http://localhost:3001/ar/display/video (7190 bytes) |

## Feedback Capture

Use `docs/templates/operator-walkthrough-feedback.md` during the session. Record every issue with severity, owner, and final decision before sign-off.
