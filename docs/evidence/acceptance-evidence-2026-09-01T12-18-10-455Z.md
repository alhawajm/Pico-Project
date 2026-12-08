# Acceptance Evidence

Generated at: 2026-09-01T12:18:10.455Z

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
| ID | rec_source_1968 |
| Arabic name | روضة العالم الواحد |
| English name | One World Kindergarten |
| Entity type | ORGANISATION |
| Media items | DOCUMENT:READY, PHOTO:READY, PHOTO:READY, PHOTO:READY, PHOTO:READY, PHOTO:READY, PHOTO:READY |

## Admin Snapshot

| Field | Value |
| --- | --- |
| Auth provider | local |
| Total records | 9 |
| Published records | 9 |
| Pending review | 0 |
| Complete media sets | 0 |
| Ingest batches | 0 |
| Audit entries | 0 |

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
| Audit CSV export | PASS | http://localhost:4000/v1/admin/audit/export (88 bytes) |
| Public search | PASS | http://localhost:4000/v1/search?q=One%20World%20Kindergarten&type=ALL |
| Public record API | PASS | http://localhost:4000/v1/records/rec_source_1968 |
| Signed media URL DOCUMENT | PASS | http://localhost:4000/v1/media/rec_source_1968_document_board/url |
| Signed media URL PHOTO | PASS | http://localhost:4000/v1/media/rec_source_1968_book_001/url |
| Signed media URL PHOTO | PASS | http://localhost:4000/v1/media/rec_source_1968_book_002/url |
| Signed media URL PHOTO | PASS | http://localhost:4000/v1/media/rec_source_1968_book_003/url |
| Signed media URL PHOTO | PASS | http://localhost:4000/v1/media/rec_source_1968_book_004/url |
| Signed media URL PHOTO | PASS | http://localhost:4000/v1/media/rec_source_1968_book_005/url |
| Signed media URL PHOTO | PASS | http://localhost:4000/v1/media/rec_source_1968_book_006/url |
| Public Arabic home | PASS | http://localhost:3000/ar (9404 bytes) |
| Public English home | PASS | http://localhost:3000/en (9574 bytes) |
| Public record page | PASS | http://localhost:3000/ar/record/rec_source_1968 (7677 bytes) |
| Admin monitoring page | PASS | http://localhost:3002/ar/monitoring (9013 bytes) |
| Museum console | PASS | http://localhost:3001/ar/console (9692 bytes) |
| Museum document display | PASS | http://localhost:3001/ar/display/document (7206 bytes) |
| Museum photo display | PASS | http://localhost:3001/ar/display/photo (7188 bytes) |
| Museum video display | PASS | http://localhost:3001/ar/display/video (7190 bytes) |
