import { buildMovePrompt, buildRefPrompt, buildScenePrompt, type PromptParts } from './prompts';
import { sharedScene, type ArtNotes, type SceneLibrary } from './scenes';
import type { Scene } from './types';

/**
 * One file per picture in content/art/chatgpt/, each prompt in a block the user copies from GitHub into ChatGPT.
 * Generated: node scripts/prompt-pack.mjs --write
 */
export const PACK_STORIES = ['katha-ka-aarambh', 'kamal-ke-teen-ishare', 'teen-nazuk-mizaj-bhai', 'raakh-ka-rakhwala', 'do-aanwle', 'badle-hue-sir', 'madanasena-ka-vachan', 'khula-katora'];
/** Shared scenes the frame does not use, still to be painted. */
export const PACK_SHARED = ['shared/riddle', 'shared/verdict', 'shared/betal-argues'];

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

/**
 * File name → content. Reference sheets, the scenes of PACK_STORIES and PACK_SHARED, every other view of a shared
 * scene, then the extras.
 */
export function buildPack(art: ArtNotes, scenes: Record<string, Scene[]>, shared: SceneLibrary['shared']): Record<string, string> {
  const files: Record<string, string> = {};
  for (const id of Object.keys(art.refs)) {
    files[`ref-${id}.md`] = page(`Reference sheet: ${id}`, `${id}.png`, buildRefPrompt(art, id));
  }
  const all = Object.values(scenes).flat();
  const wanted = [
    ...PACK_STORIES.flatMap((slug) => scenes[slug] ?? []),
    ...PACK_SHARED.flatMap((key) => all.find((scene) => scene.key === key) ?? []),
  ];
  for (const scene of wanted) {
    const name = scene.key.replace('/', '--');
    const moves = scene.moves.map(buildMovePrompt).filter((m): m is string => Boolean(m));
    files[`${name}.md`] = page(`Scene: ${scene.key}`, `${scene.key.split('/')[1]}.png`, scene.fullPrompt, moves);
  }
  for (const id of Object.keys(shared)) {
    const view = sharedScene(shared, id) as unknown as PromptParts & { variantOf?: string };
    if (!view.variantOf) continue;
    const prompt = buildScenePrompt(art, { ...view, places: view.places ?? [], avoid: view.avoid ?? [] });
    files[`shared--${id}.md`] = page(`Scene: shared/${id}`, `${id}.png`, prompt);
  }
  for (const [id, extra] of Object.entries(art.extras ?? {})) {
    files[`${id}.md`] = page(extra.title, `${id}.png`, buildScenePrompt(art, extra));
  }
  return files;
}
