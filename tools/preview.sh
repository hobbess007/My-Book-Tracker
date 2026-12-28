#!/bin/sh
# Builds the claude.ai preview (sample books, pretend camera and lookup) into the folder given as $1.
set -e
cd "$(dirname "$0")/.."
mkdir -p "$1/vendor"
cp app.css app.js store.js sync.js "$1/"
echo 'export default null;' > "$1/firebase-config.js"
cp vendor/*.woff2 "$1/vendor/"
cp lookup.js "$1/lookup-real.js"
cp tools/preview/*.js "$1/"
sed -e '/rel="manifest"/d' -e '/rel="icon"/d' \
  -e 's|<title>My library</title>|<title>Home library preview</title><meta name="claude:search" content="Preview of a home library app for tracking physical and digital books. Add books, loan them out, keep a wishlist, rate them and pick a next read. Filled with sample books. A book collection catalog.">|' \
  -e 's|<script type="module" src="app.js">|<script src="seed.js"></script>\n&|' index.html > "$1/index.html"
