# Orthodox Prayer Book PWA

GitHub Pages-ready Orthodox prayer book PWA.

## Uploading to GitHub Pages

Upload the contents of this folder to the root of your GitHub repository:

- `index.html`
- `manifest.webmanifest`
- `service-worker.js`
- `src/`
- `data/`
- `icons/`

Do not upload the ZIP itself, and do not upload the enclosing folder.

## What changed in v9

- Prayer text remains outside `index.html` in `data/prayers.json`.
- Daily rule logic remains in `data/prayer-rules.json`.
- Removed front matter, table of contents, dedications, and remarks from the app data.
- Library/search/favorites now show prayers only.
- Psalm references are shown only as appointed references in the daily rule, not as empty prayer cards.
- Communion Mode inserts before the final closing prayer.
- Search state is preserved when opening a prayer and going back.
- Favoriting no longer jumps back to the top of the page.
- Light-mode glass styling was rebuilt for better contrast and fewer iPhone artifacts.
- Service worker cache bumped to v9.
