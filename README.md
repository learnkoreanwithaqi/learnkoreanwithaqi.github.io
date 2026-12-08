# Learn Korean with AQI

Website: https://learnkoreanwithaqi.github.io/ (GitHub Pages, static files).
Accounts, plans and progress: Google Sheet + Apps Script (link in `config.js`).

## What is in this repo (public)
- `index.html`, `app.js`, `style.css`, `sw.js`, `version.json`, `offline-manifest.json`, `offline.html`, `manifest.webmanifest`, icons
- `config.js` - your settings (Google Sheet link, Google Client ID, Facebook link)
- `i1` to `i5` - pictures used by the app (Lesson 1 and free content only)
- `m/` - free data (flashcard examples, conversations)
- `vpack/` - teacher voices for flashcards and conversations
- `la/index.json` - which lessons have lesson audio
- `fonts/`, `.nojekyll`

## What is NOT in this repo (private, paid content)
Lessons 2-55 pages, reading/listening question pictures, CBT/UBT mock tests, listening scripts,
lesson videos and lesson audio live in a **private Google Drive folder**. The website asks the
Apps Script for each file with the user's sign-in, and the script checks the user's plan first.
See `PRIVATE-FILES.md` (in the update zip) for the setup.

## Every update
Upload: `index.html`, `app.js`, `style.css`, `sw.js`, `version.json`, `offline-manifest.json`
(plus any folders listed in the update notes). Phones update themselves.

## Lesson videos and audio
Make them with the Lesson video kit, then upload to the private Drive folder:
`v__lesson-01.mp4` (video) and `la__L01.mp3` (lesson audio).
