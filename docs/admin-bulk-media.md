# Adding Several Archives

The admin uses three steps, with one primary action at each step:

1. **Names:** import an Excel/CSV sheet or add names using the form. Each name receives an upload number automatically, such as `001`. The download icon exports the current names and numbers.
2. **Media:** choose the folder containing the edited files. The admin suggests names and media types. Use **Needs attention** to find missing or conflicting assignments; choose the correct name/type or leave those files out.
3. **Final review:** open **Review files** beside a name to inspect its files, including full-size previews and book-page order. Tick **I have checked the names, files and their assignments**, then choose **Check and add to review**.

Nothing is uploaded before the final confirmation. Adding a batch does not publish it.

Back returns to the assignments without losing selections or adding files twice. Changing assignments, names or page order clears the review confirmation. Any duplicate-record warnings require a separate confirmation before saving.

## Simple Folder Example

For a name numbered `001`, choose the parent folder containing:

```text
Edited archives/
  001/
    Documents/pledge.jpg
    Books/front-cover.jpg
    Books/page-01.jpg
    Books/page-02.jpg
    Books/back-cover.jpg
  002/
    Documents/pledge.jpg
    Photos/ceremony.jpg
```

Full Arabic or English names can replace `001` and `002`; existing folders do not need renaming when their names match the list. Descriptive filenames such as `001-document.jpg` or `Al Ahmad Family-front-cover.jpg` also work. Bare filenames such as `001.jpg` are not treated as an owner's number because they may be page numbers.

## Automatic Matching

- Full names in folders or filenames match the Arabic or English name in the upload list. Upload numbers and existing archive references can also identify an owner.
- Matching tolerates spacing, underscores, case, Arabic diacritics, common Arabic letter variants, and Arabic digits. It does not read names inside photographs, translate names or guess partial/misspelled names.
- An ambiguous name requires a selection. Numbers can distinguish identical names, but conflicting name/number/reference evidence is never silently resolved. Changing the name list rechecks automatic suggestions; explicit manual assignments are preserved, unless their target was removed.
- Documents, Books, Photos and Videos subfolders, including their Arabic equivalents, determine the media type. Descriptive filename terms such as `document`, `photo`, `book`, `front-cover` and `page` are also recognised. PDF and video formats identify their type. Unlabelled images require a choice.
- Individual files can also be selected without a folder. ZIP extraction is not included; select the extracted folder instead.

## Numbers, References And Books

Upload numbers belong to the current batch only. They are not permanent archive IDs and do not update an older archive with the same number. Numbers are assigned automatically to rows without one; supplied **Upload number** or **Serial number** cells are retained. Duplicates must be corrected. Removing a name does not renumber the others, and automatic numbering does not reuse a removed number within that batch. Excel's `1`, `001` and Arabic-digit equivalents match the same number.

New archives separately receive a permanent `DNR-...` reference automatically. Staff do not need to enter it. A deliberately supplied **Archive reference** is retained and can update an existing archive; upload numbers are never used for this purpose. The downloaded names-and-numbers list intentionally excludes permanent references.

Books are separate from photographs and reach the museum book reader as `BOOK` media. Named front covers come first, numbered pages follow in numeric order, and named back covers come last. Staff can adjust page order using the arrows in **Review files** before saving. The software cannot identify an unnamed cover from its image.

## File Checks

The picker reports skipped raw/original folders, camera-raw formats, unsupported formats, empty files, duplicate selections and files over 250 MB. An ordinary JPEG cannot be classified as edited or unedited from its filename alone; visual review is still required.

Supported files: PDF documents; JPG, JPEG, PNG and WebP images; MP4, MOV and WebM video. Books use page images, not PDF files. Server-side content checks still apply.

Uploads are sent sequentially in groups of at most 25 files, with a 100 MB batching target. Larger individual files are sent alone. If a transfer cannot be confirmed, the result identifies the file and links to the review queue. Check that archive before re-uploading, since a lost connection can occur after a file was saved.

## Verification

Automated coverage includes upload numbering, Arabic digits, full-name filename matching, conflicting evidence, duplicate numbers, skipped files, duplicate selection, reassignment after going back, page ordering, upload chunking and mandatory confirmation. English/Arabic browser import tests intercept writes so showcase records are not modified. Existing API integration tests cover collection validation using the in-memory repository; a client database deployment should also be acceptance-tested.
