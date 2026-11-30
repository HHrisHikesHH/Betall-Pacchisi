# Story images

Put each image at `content/images/<story-slug or shared>/<scene-id>.webp` (`.jpg` and `.png` also work). The review panel (`?review=1`) shows each scene's key and the full prompt to copy. Without a file the reader shows a placeholder.

Opening page: `shared/cover.webp`, 1920 × 1080, figures in the left half, calm sky on the right (the pothi and the words stand there). Until it exists, the page shows a plain night.

Story pages: 1860 × 845, painting in the left 63%, paper on the right for the text. `scripts/place-painting.py` builds this page from a painting, so a prompt never asks for empty paper.

## Making a picture (ChatGPT Images)

1. **Reference sheets first, once** (`content/art.json` → `refs`): `style`, then each character and place sheet, attaching `style`. The user approves each; save it as `content/art/refs/<id>.webp`. Sheets keep faces, clothes and places the same everywhere, so prompts no longer describe looks in words.
2. **Prompts:** `node scripts/prompt-pack.mjs <slug> [--refs]` (or "Copy full prompt" in `?review=1`). Each prompt lists the sheets to attach, then the style, the canvas, the scene, the dress rule and "Do not include: …" (ChatGPT has no negative-prompt field).
3. **One new chat per picture**, with only the sheets that prompt lists.
4. **Check before keeping:** faces and clothes match the sheets; everyone is fully and opaquely clothed; no thread across a chest, forehead mark or sect sign; adults look adult; no text, halo or border; it matches the scene (time of day, who is there). One thing wrong → ask ChatGPT to "change only …, keep everything else the same" rather than starting again.
5. **Place:** `python3 scripts/place-painting.py <file> <slug or shared>/<scene-id>`, then `python3 scripts/og-images.py`.

## Motion (optional)

`<scene-id>.motion.json` next to the image adds gentle life without touching the painting. Positions are percentages of the whole painting; each element moves only inside its `window` (percent of one shared `cycle` in seconds), so the scene moves in turns. Keep everything left of the text area (x below about 59).

- `effects`: `breeze` (light passing over a `box`), `glow` (warm light at `x`, `y`, radius `r`), `glint` (a sparkle), `motes` (dust in a `box`). Drawn in code; no files.
- `layers`: transparent cut-outs of the artwork at `<scene-id>/<file>.webp|png`, each with `box`, `motion` (`sway`, `breathe`, `bob`, `blink`), optional `origin` and `amount`. If a layer moves a part that is painted in the base, add `"plate": "plate.webp"` (the painting with that part removed). If any listed file is missing, all layers are skipped and the plain painting shows.

Readers who ask for reduced motion see the still painting. Example: `katha-ka-aarambh/daily-fruit.motion.json`.
