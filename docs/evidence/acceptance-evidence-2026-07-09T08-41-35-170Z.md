# Acceptance Evidence

Generated at: 2026-07-09T08:41:35.170Z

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
| ID | rec_al_hawaj_family |
| Arabic name | عائلة الحواج |
| English name | Al Hawaj Family |
| Entity type | FAMILY |
| Media items | DOCUMENT:READY, PHOTO:READY |

## Admin Snapshot

| Field | Value |
| --- | --- |
| Auth provider | local |
| Total records | 4 |
| Published records | 3 |
| Pending review | 1 |
| Complete media sets | 2 |
| Ingest batches | 0 |
| Audit entries | 0 |

## Checks

| Check | Status | Detail |
| --- | --- | --- |
| API discovery | PASS | http://localhost:4100/v1/health (83 bytes) |
| Web discovery | PASS | http://localhost:3100/ar (11098 bytes) |
| Museum discovery | PASS | http://localhost:3101/ar/console (7588 bytes) |
| Admin discovery | PASS | http://localhost:3102/ar (8350 bytes) |
| API health | PASS | http://localhost:4100/v1/health |
| API deep health | PASS | http://localhost:4100/v1/health/deep |
| Admin auth provider | PASS | http://localhost:4100/v1/admin/auth/provider |
| Admin login | PASS | admin@moi.local |
| Admin monitoring | PASS | http://localhost:4100/v1/admin/monitoring |
| Audit CSV export | PASS | http://localhost:4100/v1/admin/audit/export (88 bytes) |
| Public search | PASS | http://localhost:4100/v1/search?q=Al%20Hawaj%20Family&type=ALL |
| Public record API | PASS | http://localhost:4100/v1/records/rec_al_hawaj_family |
| Signed media URL DOCUMENT | PASS | http://localhost:4100/v1/media/rec_al_hawaj_family_document/url |
| Signed media URL PHOTO | PASS | http://localhost:4100/v1/media/rec_al_hawaj_family_photo/url |
| Public Arabic home | PASS | http://localhost:3100/ar (11098 bytes) |
| Public English home | PASS | http://localhost:3100/en (11251 bytes) |
| Public record page | PASS | http://localhost:3100/ar/record/rec_al_hawaj_family (9049 bytes) |
| Admin monitoring page | PASS | http://localhost:3102/ar/monitoring (8734 bytes) |
| Museum console | PASS | http://localhost:3101/ar/console (7588 bytes) |
| Museum document display | PASS | http://localhost:3101/ar/display/document (8164 bytes) |
| Museum photo display | PASS | http://localhost:3101/ar/display/photo (8051 bytes) |
| Museum video display | PASS | http://localhost:3101/ar/display/video (8019 bytes) |
