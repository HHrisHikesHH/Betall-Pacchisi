# Sound files

Put `.m4a` (preferred) or `.mp3` files here. A file plays only when [../sound-assets.json](../sound-assets.json) has an entry for it:

```json
{ "layer": "music", "id": "bansuri", "file": "bansuri-love.m4a", "title": "...", "source": "https://...",
  "licence": "CC BY 4.0", "credit": "...", "checkedOn": "2026-12-01" }
```

`layer` is `ambience`, `music` or `accent`; `id` is a cue in [../sound.json](../sound.json). Read the licence on the file's own page before adding it (D-029). `npm test` fails on a file without an entry. A CC BY file also needs its credit shown to readers: add the credits page with the first one.
