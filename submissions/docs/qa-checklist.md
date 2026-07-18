# Submission QA checklist

## Completed locally

- [x] Production HTML5 entry point is named `index.html` and sits at ZIP root.
- [x] Asset paths in the build are relative.
- [x] CrazyGames HTML5 SDK v3 script loads before the game bundle.
- [x] SDK initialization is awaited by the platform adapter.
- [x] Gameplay start/stop events are implemented.
- [x] English UI and English submission metadata are present.
- [x] Game reaches playable state with one click (`New game`).
- [x] No custom fullscreen control, external promotion, login, IAP, or external ads.
- [x] Desktop keyboard/mouse controls are documented.
- [x] Three covers use mandatory dimensions and contain only the game title.
- [x] Landscape preview: H.264, 1920x1080, 30 fps, 17.7 s, no audio.
- [x] Portrait preview: H.264, 1080x1620, 30 fps, 17.7 s, no audio.
- [x] Videos contain no cursor, opening logo, black bars, or promotional CTA.
- [x] Build is far below 50 MB and contains far fewer than 1,500 files.

## Complete in Developer Portal

- [ ] Upload the ZIP and test it in CrazyGames Preview.
- [ ] Confirm SDK events in the portal QA panel.
- [ ] Test Chrome and Edge at 907x510, 1216x684, 1366x768, and 1920x1080.
- [ ] Select Desktop only and Landscape orientation.
- [ ] Paste the metadata from `metadata.md`.
- [ ] Upload all three covers and both preview videos.
- [ ] Confirm ownership/distribution rights and accept the current portal terms.

## Known source-tree note

The existing TypeScript project contains type-check errors in unfinished optional
systems. They do not prevent Vite from producing or running this packaged build.
The distributable was rebuilt successfully with Vite and checked through a local
HTTP server before packaging.

