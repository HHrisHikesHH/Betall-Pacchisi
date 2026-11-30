#!/usr/bin/env node
// Prints the ChatGPT prompts for one story (and any reference sheets it still needs) as Markdown, built by the
// same code as the in-app "Copy full prompt" (src/content/prompts.ts). One new ChatGPT chat per picture.
//
// Also lists each scene's planned motion with its ChatGPT edit prompts (src/content/prompts.ts buildMovePrompt).
// Usage: node scripts/prompt-pack.mjs <story slug | shared> [--refs] > pack.md   ("shared": every shared scene)
//   --refs  also print every reference sheet prompt (make those first: style, then the others)
//        node scripts/prompt-pack.mjs --write   regenerates content/art/chatgpt/ (one copy-and-paste file per picture)
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const [slug, flag] = process.argv.slice(2);
if (!slug) {
  console.error('Usage: node scripts/prompt-pack.mjs <story slug> [--refs]');
  process.exit(1);
}
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { scenes, library } = await server.ssrLoadModule('/src/content/index.ts');
  const { buildRefPrompt, buildMovePrompt } = await server.ssrLoadModule('/src/content/prompts.ts');
  const art = (await server.ssrLoadModule('/content/art.json')).default;
  if (slug === '--write') {
    const { buildPack } = await server.ssrLoadModule('/src/content/pack.ts');
    const dir = 'content/art/chatgpt';
    mkdirSync(dir, { recursive: true });
    const files = buildPack(art, scenes, library.shared);
    for (const old of readdirSync(dir)) if (old !== 'START.md' && !files[old]) rmSync(`${dir}/${old}`);
    for (const [name, text] of Object.entries(files)) writeFileSync(`${dir}/${name}`, text);
    console.log(`${Object.keys(files).length} files in ${dir}`);
    process.exitCode = 0;
  } else {
  const list = slug === 'shared' ? Object.values(scenes).flat().filter((s) => s.key.startsWith('shared/')) : scenes[slug];
  if (!list) throw new Error(`No scenes for "${slug}"`);
  const has = (path) => ['webp', 'jpg', 'png'].some((ext) => existsSync(`${path}.${ext}`));
  const out = [`# Image prompts: ${slug}`, ''];

  if (flag === '--refs') {
    out.push('## Reference sheets (make once; save as content/art/refs/<id>.webp)', '');
    for (const id of Object.keys(art.refs)) {
      out.push(`### ref: ${id}${has(`content/art/refs/${id}`) ? ' (has a picture)' : ''}`, '', '```text', buildRefPrompt(art, id), '```', '');
    }
  }
  out.push('## Scenes (paint, then: python3 scripts/place-painting.py <file> <key>)', '');
  const seen = new Set();
  for (const scene of list) {
    if (seen.has(scene.key)) continue;
    seen.add(scene.key);
    const done = has(`content/images/${scene.key}`) ? ' (has a picture)' : '';
    out.push(`### ${scene.key}${done}`, '', `Hindi alt: ${scene.alt}`, '', '```text', scene.fullPrompt, '```', '');
    if (scene.moves.length) {
      out.push('**Motion plan** (after the base image is kept):', '');
      for (const move of scene.moves) {
        const edit = buildMovePrompt(move);
        out.push(`- ${move.how}: ${move.what}`);
        if (edit) out.push('', '  ```text', `  ${edit}`, '  ```', '');
      }
      out.push('');
    }
  }
  process.stdout.write(out.join('\n'));
  }
} finally {
  await server.close();
}
