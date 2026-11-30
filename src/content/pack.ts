import { buildMovePrompt, buildRefPrompt } from './prompts';
import type { ArtNotes } from './scenes';
import type { Scene } from './types';

/**
 * One file per picture in content/art/chatgpt/, each prompt in a block the user copies from GitHub into ChatGPT.
 * Generated: node scripts/prompt-pack.mjs --write
 */
export const PACK_STORIES = ['katha-ka-aarambh'];

const HOW = 'New ChatGPT chat, GitHub app off. Attach the images the prompt lists, then copy the whole block (copy button, top right) and paste it.';

function page(title: string, saveAs: string, prompt: string, moves: string[] = []): string {
  return [
    `# ${title}`,
    `Save the kept picture as \`${saveAs}\`.`,
    HOW,
    '## Prompt',
    '```text\n' + prompt + '\n```',
    ...(moves.length
      ? ['## Motion edits (later, only when asked for "motion edit N": attach the kept painting first)', ...moves.map((m, i) => `### Motion edit ${i + 1}\n\n\`\`\`text\n${m}\n\`\`\``)]
      : []),
  ].join('\n\n') + '\n';
}

/** File name → content. Reference sheets, then the scenes of PACK_STORIES (shared scenes once). */
export function buildPack(art: ArtNotes, scenes: Record<string, Scene[]>): Record<string, string> {
  const files: Record<string, string> = {};
  for (const id of Object.keys(art.refs)) {
    files[`ref-${id}.md`] = page(`Reference sheet: ${id}`, `${id}.png`, buildRefPrompt(art, id));
  }
  for (const slug of PACK_STORIES) {
    for (const scene of scenes[slug] ?? []) {
      const name = scene.key.replace('/', '--');
      const moves = scene.moves.map(buildMovePrompt).filter((m): m is string => Boolean(m));
      files[`${name}.md`] = page(`Scene: ${scene.key}`, `${scene.key.split('/')[1]}.png`, scene.fullPrompt, moves);
    }
  }
  return files;
}
