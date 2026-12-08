# Acceptance Evidence

Generated at: 2026-09-01T12:14:26.083Z

Status: PASS

## URLs

| Surface | URL |
| --- | --- |
| API | http://localhost:4000 |
| Public web | http://localhost:3000 |
| Museum | http://localhost:3001 |
| Admin | http://localhost:3002 |

## Selected Record

| Field | Value |
| --- | --- |
| ID | rec_27740fa8e12a69fed6 |
| Arabic name | تجربة العرض 20260901120443-qa6nn1 |
| English name | Demo Rehearsal 20260901120443-qa6nn1 |
| Entity type | INDIVIDUAL |
| Media items | DOCUMENT:READY, PHOTO:READY, VIDEO:READY |

## Admin Snapshot

| Field | Value |
| --- | --- |
| Auth provider | local |
| Total records | 11 |
| Published records | 11 |
| Pending review | 0 |
| Complete media sets | 2 |
| Ingest batches | 2 |
| Audit entries | 4 |

## Checks

| Check | Status | Detail |
| --- | --- | --- |
| API discovery | PASS | http://localhost:4000/v1/health (83 bytes) |
| Web discovery | PASS | http://localhost:3000/ar (9404 bytes) |
| Museum discovery | PASS | http://localhost:3001/ar/console (9692 bytes) |
| Admin discovery | PASS | http://localhost:3002/ar (8518 bytes) |
| API health | PASS | http://localhost:4000/v1/health |
| API deep health | PASS | http://localhost:4000/v1/health/deep |
| Admin auth provider | PASS | http://localhost:4000/v1/admin/auth/provider |
| Admin login | PASS | admin@archive.local |
| Admin monitoring | PASS | http://localhost:4000/v1/admin/monitoring |
| Audit CSV export | PASS | http://localhost:4000/v1/admin/audit/export (2464 bytes) |
| Public search | PASS | http://localhost:4000/v1/search?q=Demo%20Rehearsal%2020260901120443-qa6nn1&type=ALL |
| Public record API | PASS | http://localhost:4000/v1/records/rec_27740fa8e12a69fed6 |
| Signed media URL DOCUMENT | PASS | http://localhost:4000/v1/media/rec_27740fa8e12a69fed6_document/url |
| Signed media URL PHOTO | PASS | http://localhost:4000/v1/media/rec_27740fa8e12a69fed6_photo/url |
| Signed media URL VIDEO | PASS | http://localhost:4000/v1/media/rec_27740fa8e12a69fed6_video/url |
| Public Arabic home | PASS | http://localhost:3000/ar (9404 bytes) |
| Public English home | PASS | http://localhost:3000/en (9574 bytes) |
| Public record page | PASS | http://localhost:3000/ar/record/rec_27740fa8e12a69fed6 (7719 bytes) |
| Admin monitoring page | PASS | http://localhost:3002/ar/monitoring (9013 bytes) |
| Museum console | PASS | http://localhost:3001/ar/console (9692 bytes) |
| Museum document display | PASS | http://localhost:3001/ar/display/document (7206 bytes) |
| Museum photo display | PASS | http://localhost:3001/ar/display/photo (7188 bytes) |
| Museum video display | PASS | http://localhost:3001/ar/display/video (7190 bytes) |
