# Acceptance Evidence

Generated at: 2026-07-08T09:53:07.051Z

Status: PASS

## URLs

| Surface | URL |
| --- | --- |
| API | http://localhost:4100 |
| Public web | http://localhost:3100 |
| Museum | http://localhost:3101 |
| Admin | http://localhost:3102 |

## Selected Record

| Field | Value |
| --- | --- |
| ID | rec_a5a1c05d8177326a31 |
| Arabic name | تجربة العرض 20260708094129-th92et |
| English name | Demo Rehearsal 20260708094129-th92et |
| Entity type | INDIVIDUAL |
| Media items | DOCUMENT:READY, PHOTO:READY, VIDEO:READY |

## Admin Snapshot

| Field | Value |
| --- | --- |
| Auth provider | local |
| Total records | 5 |
| Published records | 4 |
| Pending review | 1 |
| Complete media sets | 3 |
| Ingest batches | 1 |
| Audit entries | 2 |

## Checks

| Check | Status | Detail |
| --- | --- | --- |
| API discovery | PASS | http://localhost:4100/v1/health (83 bytes) |
| Web discovery | PASS | http://localhost:3100/ar (11465 bytes) |
| Museum discovery | PASS | http://localhost:3101/ar/console (7588 bytes) |
| Admin discovery | PASS | http://localhost:3102/ar (9235 bytes) |
| API health | PASS | http://localhost:4100/v1/health |
| API deep health | PASS | http://localhost:4100/v1/health/deep |
| Admin auth provider | PASS | http://localhost:4100/v1/admin/auth/provider |
| Admin login | PASS | admin@moi.local |
| Admin monitoring | PASS | http://localhost:4100/v1/admin/monitoring |
| Audit CSV export | PASS | http://localhost:4100/v1/admin/audit/export (1250 bytes) |
| Public search | PASS | http://localhost:4100/v1/search?q=Demo%20Rehearsal%2020260708094129-th92et&type=ALL |
| Public record API | PASS | http://localhost:4100/v1/records/rec_a5a1c05d8177326a31 |
| Signed media URL DOCUMENT | PASS | http://localhost:4100/v1/media/rec_a5a1c05d8177326a31_document/url |
| Signed media URL PHOTO | PASS | http://localhost:4100/v1/media/rec_a5a1c05d8177326a31_photo/url |
| Signed media URL VIDEO | PASS | http://localhost:4100/v1/media/rec_a5a1c05d8177326a31_video/url |
| Public Arabic home | PASS | http://localhost:3100/ar (11465 bytes) |
| Public English home | PASS | http://localhost:3100/en (11614 bytes) |
| Public record page | PASS | http://localhost:3100/ar/record/rec_a5a1c05d8177326a31 (9064 bytes) |
| Admin monitoring page | PASS | http://localhost:3102/ar/monitoring (8660 bytes) |
| Museum console | PASS | http://localhost:3101/ar/console (7588 bytes) |
| Museum document display | PASS | http://localhost:3101/ar/display/document (8164 bytes) |
| Museum photo display | PASS | http://localhost:3101/ar/display/photo (8051 bytes) |
| Museum video display | PASS | http://localhost:3101/ar/display/video (8019 bytes) |
