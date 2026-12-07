# SoundMod 0.8.0

Install: extract the ZIP into its own folder, open chrome://extensions, enable developer mode and select the folder containing manifest.json. Disable the old copy first.

## Changes
- Removed clip UI and manual search from the listening surface; lyrics open via one button. Import and timing editor remain in settings. SVG for instrumental breaks; no fabricated timing for line-only or plain lyrics.
- Ten lyric integrations in code: LRCLIB, Karalyr, Pesni.ru, Lyrics.ovh, Genius, LRCMux, LyricsPlus, LiriQo, Unison, Better Lyrics. LiriQo has multiple upstream sources, not separately tested endpoints. Better Lyrics can require credentials for cache misses; responses without returned metadata require corroboration. Existing integrations may also be unavailable or change. No live API checks passed in this environment (DNS unavailable).
- Matching uses title variants, edit distance, artist credits and duration. Remaster variants are considered; alternate versions are excluded. Ambiguous artist-less matches are rejected. No guarantee of perfect matching; exact metadata is not an audio fingerprint.
- Native SoundCloud cover and oEmbed, fallback iTunes catalog match. Local font stack: Inter if installed, Segoe UI Variable, Segoe UI, system sans. No external font file included.
- Parallel lookups, track request guards, no per-frame animation when tab hidden, more restrained motion and typography. Native controls still require live SoundCloud validation.
- 62 Node assertions (including synthetic provider responses) passed. Chromium injected preview passed play, repeat, shuffle, lyrics display and opening/closing, no JS page errors. Direct navigation was blocked by browser policy; preview is not a live extension test. Audio-ad blocking, full automatic vocal alignment and performance on the real site are not verified.

API docs: https://github.com/AlFarrizi-Studio/LiriQo ; https://github.com/better-lyrics/unison ; https://docs.betterlyrics.org/reference/get-lyrics
