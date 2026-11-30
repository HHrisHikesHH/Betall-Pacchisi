# Story images

Put each image at `content/images/<story-slug or shared>/<scene-id>.webp` (`.jpg` and `.png` also work). The review panel (`?review=1`) shows each scene's key and the full prompt to copy. Without a file the reader shows a placeholder.

Opening page: `shared/cover.webp`, 1920 × 1080, figures in the left half, calm sky on the right (the pothi and the words stand there). Until it exists, the page shows a plain night.

The pothi itself (optional; the app draws its own until these exist): `pothi/front.webp`, the top board trimmed to its edges, with the title already lettered on it (the app writes nothing over a painted board, D-103), and `pothi/back.webp`, 1860 × 845, the back of a turning leaf. Fit either, or the cover, with `python3 scripts/place-art.py <file> <cover|front|back>`; prompts are `content/art/chatgpt/{cover,pothi-front,pothi-back}.md`.

The app names the pictures as AI-made once, at the bottom right of the opening page (D-099).

Story pages: 1860 × 845, painting in the left 63%, paper on the right for the text. `scripts/place-painting.py` builds this page from a painting, so a prompt never asks for empty paper.

## Recurring pictures take turns (D-102)

`night-walk`, `flight` and `shinshapa-tree` have other views (`night-walk-2` …, in `content/scenes.shared.hi.json` with `variantOf`). Stories keep naming the base; the app hands the views out in reading order, so none returns within three tales in a row once all are painted. A view joins as soon as its picture is placed (`shared/night-walk-2`, with its own `.motion.json` if wanted).

## Making a picture (ChatGPT Images)

1. **Reference sheets first, once** (`content/art.json` → `refs`): `style`, then each character and place sheet, attaching `style`. The user approves each; save it as `content/art/refs/<id>.webp`. Sheets keep faces, clothes and places the same everywhere, so prompts no longer describe looks in words.
2. **Prompts:** `node scripts/prompt-pack.mjs <slug> [--refs]` (or "Copy full prompt" in `?review=1`). Each prompt lists the sheets to attach, then the style, the canvas, the scene, the dress rule and "Do not include: …" (ChatGPT has no negative-prompt field).
   Ready to copy, one file per picture: [content/art/chatgpt/START.md](../art/chatgpt/START.md).
3. **One new chat per picture**, with only the sheets that prompt lists.
4. **Check before keeping:** faces and clothes match the sheets; everyone is fully and opaquely clothed; no thread across a chest, forehead mark or sect sign; adults look adult; no text, halo or border; it matches the scene (time of day, who is there). One thing wrong → ask ChatGPT to "change only …, keep everything else the same" rather than starting again.
5. **Place:** `python3 scripts/place-painting.py <file> <slug or shared>/<scene-id>`, then `python3 scripts/og-images.py`.

## Motion (optional)

`<scene-id>.motion.json` next to the image adds gentle life without touching the painting. Positions are percentages of the whole painting; each element moves only inside its `window` (percent of one shared `cycle` in seconds), so the scene moves in turns. Keep everything left of the text area (x below about 59).

- `effects`: `breeze` (light passing over a `box`), `glow` (warm light at `x`, `y`, radius `r`), `glint` (a sparkle), `motes` (dust in a `box`). Drawn in code; no files.
- `layers`: transparent cut-outs of the artwork at `<scene-id>/<file>.webp|png`, each with `box`, `motion` (`sway`, `breathe`, `bob`, `blink`), optional `origin` and `amount`. If a layer moves a part that is painted in the base, add `"plate": "plate.webp"` (the painting with that part removed). If any listed file is missing, all layers are skipped and the plain painting shows.

Readers who ask for reduced motion see the still painting. Example: `katha-ka-aarambh/daily-fruit.motion.json`.

## Making it move (planned per scene in `moves`)

Each scene file can list `moves`, printed by `scripts/prompt-pack.mjs` with a ChatGPT edit prompt for each:

| `how` | What it is | Cost |
|---|---|---|
| `code` | Drawn by the app on top of the painting: flame glow, embers, dust, breeze, glint (`effects` in `<scene-id>.motion.json`). | free, no picture |
| `patch` | A small region of an *edited copy* of the finished painting (eyes open, hand raised, head turned), shown for a beat over the original (`layers` with motion `blink`). | 1 ChatGPT edit |
| `layer` | A part that moves as a whole, such as a hanging figure swaying (`layers` with `sway`, `bob` or `breathe`). Needs the painting with that part removed (`plate`) and a cut-out. | 1 ChatGPT edit (plate) |

Only the changed region of an edit is used, never the whole edited picture, because edits redraw everything slightly (OpenAI's own advice: composite the approved edit into the original). Scenes that are shared across tales (`content/scenes.shared.hi.json`) get their motion once and it plays in every tale.
