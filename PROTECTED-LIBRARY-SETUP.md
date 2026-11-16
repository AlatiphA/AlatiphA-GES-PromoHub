# PromoHub protected books

PromoHub 1.11.27 moves five paid EPUBs out of the public website files. Firestore serves their contents in small chunks only to a verified, active account with a current paid subscription, legacy Premium access, complimentary reading access, or the PromoHub administrator claim.

Model Aptitude Test for GES 1 (`mat1.epub`) remains the one public guest book for continuity with PromoHub's current guest flow. The app still enforces the three-day guest trial, but a public file URL can bypass that timer. Enforcing the expiry at the file level would require protecting this book too and changing guest trials to use server-backed anonymous sessions.

## One-time migration

Production migration completed on 14 November 2026. All five EPUBs were read back from Firestore and their byte counts and SHA-256 hashes matched the local source files before the protected manifest was published. The administration uploader remains available for future replacements.

The five original EPUBs are kept locally in the ignored `protected-library-source` folder. That folder is excluded from Git and website deployment. Do not add those source files back to `public/library` or commit them.

## Update one or more books (1.11.30 and later)

1. Sign in as an administrator and open Administration → Protected books.
2. Select the book or books to replace and choose a replacement EPUB for each. Filenames do not need to match the original filename.
3. Select Upload selected books. Only the selected entries change; the remaining editions stay available.
4. Wait for the publication confirmation. Each uploaded file is read back from server storage and checked against its SHA-256 digest before the manifest changes. A failed upload or verification never publishes partial files. Transactions preserve unrelated concurrent changes and reject a conflicting newer edition of a selected book.

## Add a new protected title

Select Add new book, enter the title and optional description, and choose an EPUB. Publish it alone or together with replacements. Public catalogue metadata contains only the title, description and stable book identity; EPUB bytes stay in access-controlled storage. New titles require the existing full-library entitlement. Guest/trial users still receive only MAT1. Only administrators manage books; the content-reviewer role does not grant this permission.

The app supports up to 100 titles (the six original titles plus 94 new ones), 20 MB per EPUB and 100 MB per upload. Title metadata and the protected manifest commit together only after complete EPUB and chunk integrity checks. The first-ever setup still requires all five original protected books so that the full manifest is complete.

Readers need app 1.11.30 or later to see dynamic titles. The list refreshes on reconnect/foreground, or through Manage downloads → Check for new books. Previously downloaded editions remain until the reader chooses Download again. Bookmarks and positions retain the same stable book identity; reorganising an EPUB can change where an old CFI points.

No production book was added or replaced while developing this update. Upload behaviour is verified with disposable fixtures and the local Firestore emulator.

The old EPUB copies were previously public in the GitHub repository. Removing the current files closes the normal website URLs, but it does not erase copies already downloaded or the earlier public Git commits. Fully removing the books from repository history requires a coordinated history rewrite and cannot recall copies already made.
