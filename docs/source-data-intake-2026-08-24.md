# Source Data Intake - 2026-08-24 to 2026-09-02

## Intake Result

The supplied photographed/scanned archive batches have been catalogued as 35 public records with 285 reviewed media derivatives. The high-resolution source files remain untouched in their supplied folders.

The 2026-09-02 showcase intake added 26 bilingual records and 205 media derivatives:

| Category | Records | Media | Reviewed source policy |
| --- | ---: | ---: | --- |
| Individuals | 6 | 45 | Final numbered JPGs and one edited board |
| Families | 10 | 68 | Final numbered JPGs and edited boards only |
| Organisations | 10 | 92 | Final numbered JPGs and edited boards/documents only |

The added records are Mohammad Nawaz Haji Mohammad Hussain Badar; Saleh Mohammed Hussain Nasser (Abu Sami); Fatima Mohammed Ali Al Bandari; Kamal Obaid Al Awn; Juma Saud Al Enezi; Hassan Mohammed Mahmood Janahi; Adnan Hassan Mahmood Family; The Late Ali Hassan Al Mudaifa Family; Kazim Mohammed Zaman Family; Al Ruwaie Family and Relatives; Haji Hersi Family; Sattam Al Abdeen Family; Al Freijat and Al Basharat Families; Zayed Family; Boushait Family; Al Bastaki Family; Carlton Real Estate Company; Monerti, Level Z and Skiplino; Al Malaki Football Team; Elledor Beauty Lounge; Happy Hearts Kindergarten; Bongo Sanskriti; Serene Psychiatry Hospital; Tumooh Sports Management; Bahrain Athletics Association; and Al Thawawda Hajj and Umrah Campaign.

The intake catalog contains reviewed Arabic display names transcribed from the supplied final artwork and paired English names for public and museum search.

## Initial Batch

| Archive key | Public record | Type | Published media | Intake note |
| --- | --- | --- | ---: | --- |
| 1669 | Yousef Ahmed Bashir Family | Family | 9 | Board plus 8 ordered book pages |
| 1897 | The Discovery Real Estate Development Company | Organisation | 8 | Book files use the 1987 prefix; retained in source references |
| 1961 | Al-Ahmad Family | Family | 7 | Board plus 6 ordered book pages |
| 1962 | The Late Abdo Nasser Hamran Family | Family | 4 | Four book pages published; board quarantined |
| 1963 | Al Shamil Family | Family | 7 | Board plus 6 ordered book pages |
| 1964 | Al-Mansouri Family | Family | 20 | Board plus 19 ordered book pages |
| 1968 | One World Kindergarten | Organisation | 7 | Published spelling follows the supplied artwork |
| 1970 | Al Shaya Group | Organisation | 9 | Board plus 8 ordered book pages |
| 1999 | Al-Fahid Family | Family | 9 | Board plus 8 ordered book pages |

## Classification

- Board scans are delivered as image-based `DOCUMENT` media and appear in the Documents collection.
- Book scans are delivered as `PHOTO` media and appear in the Books collection in source order.
- Folder numbers are preserved as external archive keys and are not treated as years.
- This batch contains six family records and three organisation records. It contains no confirmed individual or ministry record.

## Edited-Only Intake Policy

- Every folder named `Raw` or `Raw Photo` is excluded.
- Every `.ARW` camera original and `._*` macOS metadata file is excluded.
- Unedited camera sequences under `Board/Board` are excluded.
- Only files explicitly listed in the source catalog can be imported. The importer does not scan folders indiscriminately.
- Record 1710 is excluded in full. Its JPG and `.ARW` files are camera captures without a supplied edited deliverable.

## Quarantine

The 1962 board file is not public. It duplicates the 1963 board and visibly names the Al Shamil family, so associating it with the Abdo Nasser Hamran family would publish incorrect archival information. The file is retained under the local quarantine store pending source-owner confirmation.

## Storage

Run the repeatable local intake with:

```powershell
corepack pnpm source:import -- "C:\path\to\Ministries, Individual & Company Images (Scanned & Photographed)"
```

Run the reviewed showcase intake with:

```powershell
corepack pnpm source:import -- `
  --individuals-root "C:\path\to\Individuals" `
  --families-root "C:\path\to\Family" `
  --organisations-root "C:\path\to\Organisations"
```

The command creates max-2400px JPEG derivatives under `var/media/originals/archive/source-batch-2026`, writes checksums and row-level evidence to `artifacts/source-review/source-import-report.json`, and does not alter the supplied originals. Production object storage should receive the preservation originals and publish equivalent derivatives through the configured CDN.
