# My library

A home library app: physical and digital books, loans, borrowed books, a wishlist and reading dates.
Plain HTML and JavaScript with no build step, served by GitHub Pages.

- `store.js` keeps the books on the device, `sync.js` shares them between devices through Firebase (`firebase-config.js`, `firestore.rules`).
- `lookup.js` finds books in Open Library, `scan.js` reads barcodes.
- `vendor/` holds bundled copies of firebase 13.5.1, zxing-wasm 3.1.9 (reader) and the Literata font.
- Change the version in `sw.js` with every release, or installed copies keep the old files.
- `tools/preview.sh DIR` builds a preview with sample books.
