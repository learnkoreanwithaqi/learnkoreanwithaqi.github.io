# Learn Korean: Basic to Pro

Static website hosted on GitHub Pages.

- `index.html` - the site
- `style.css` - styling (keep next to index.html)
- `config.js` - settings: Google Sheet link and Google Client ID
- `assets/` - lesson images (keep next to index.html)
- `SETUP-GOOGLE-SHEET.md` - how to use your Google Drive as the database
- `.nojekyll` - tells GitHub to serve files as-is
- `p/` and `l/` - Reading and Listening question pictures (from question-pictures.zip)

## Upload these files to GitHub (v4 update)
index.html, style.css, sw.js, manifest.webmanifest, icon-192.png, icon-512.png (new: lets phones "Add to Home Screen" and makes repeat visits load instantly). Keep your own config.js. Then reload with Ctrl+Shift+R.

## Every update from now on
Upload these files to GitHub (all of them, every time): index.html, style.css, sw.js, version.json, offline-manifest.json, offline.html, manifest.webmanifest, config.js only if you changed it (they change together on each update). Phones and tablets that have the site open will notice the new version.json and refresh themselves, no hard reload needed.

## Speed update (one-time): upload the image folders first
Pictures now load only when a page needs them, so the site opens much faster.
1. Upload the folders `i1`, `i2`, `i3`, `i4`, `i5` to the repo root (GitHub allows about 100 files per upload, so do one folder at a time).
2. Then upload `index.html`, `style.css`, `sw.js`, `version.json`, `offline-manifest.json`.
3. Later updates only need those four files. Do not delete `p`, `l` or `config.js`.
