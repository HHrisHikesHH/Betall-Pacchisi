import { buildMovePrompt, buildRefPrompt } from './prompts';
import type { ArtNotes } from './scenes';
import type { Scene } from './types';

/**
 * One file per picture in content/art/chatgpt/, so ChatGPT can read its prompt straight from the repository
 * (its GitHub app is read-only). Generated: node scripts/prompt-pack.mjs --write
 */
export const PACK_STORIES = ['katha-ka-aarambh'];

const RULES = `Instructions for ChatGPT
- You are only the painter. Do not change, shorten or add to the prompt, and do not read other repository files.
- If you cannot read this whole file, say so and stop. Never write a prompt from memory.
- The reference images named under "Attach" must be attached to this chat. If one is missing, ask for it before painting.
- Use the text in the block below, word for word, as the image prompt, and make one image.`;

function page(title: string, saveAs: string, prompt: string, moves: string[] = []): string {
  return [
    `# ${title}`,
    `Save the kept picture as \`${saveAs}\`.`,
    RULES,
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
