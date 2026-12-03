import type { ArtNotes } from './scenes';
import type { Move } from './types';

/**
 * Image prompts for ChatGPT Images (one new chat per picture). Reference sheets in content/art/refs/ carry how
 * characters and places look, so a scene prompt names them and describes only the moment. ChatGPT has no
 * negative-prompt field: exclusions go at the end as "Do not include: …".
 */
export interface PromptParts {
  characters: string[];
  places: string[];
  prompt: string;
  avoid: string[];
  /** Replaces the story pictures' canvas rule. */
  canvas?: string;
  /** Items of the general exclusions that this picture is meant to have. */
  allow?: string[];
}

const ATTACH = 'Attach these images to the chat, in this order:';

function doNotInclude(items: string[]): string {
  return `Do not include: ${items.join(', ')}.`;
}

function styleLine(n: number): string {
  return `Image ${n}: style.webp, style reference only. Copy its painting style, line, palette and paper; ignore its people, setting and layout.`;
}

/** The prompt for one scene picture. */
export function buildScenePrompt(art: ArtNotes, parts: PromptParts): string {
  const images: string[] = [];
  const unsheeted: string[] = [];
  if (art.refs.style) images.push(styleLine(1));
  for (const id of parts.characters) {
    const ref = art.refs[id];
    if (ref?.kind === 'character') {
      images.push(
        `Image ${images.length + 1}: ${id}.webp, character sheet for ${ref.name}. Keep the face, build, skin tone and clothes exactly as on the sheet; ignore its layout and name label.`,
      );
    } else {
      unsheeted.push(art.characters[id]);
    }
  }
  for (const id of parts.places) {
    images.push(
      `Image ${images.length + 1}: ${id}.webp, place reference for ${art.refs[id].name}. Keep its buildings, trees and landmarks; choose a viewpoint that suits the scene.`,
    );
  }
  return [
    images.length ? [ATTACH, ...images].join('\n') : '',
    art.style,
    parts.canvas ?? art.canvas,
    ...unsheeted,
    `Scene: ${parts.prompt}`,
    art.dress,
    doNotInclude([...art.exclude.filter((item) => !parts.allow?.includes(item)), art.noText, ...parts.avoid]),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** The prompt for a reference sheet (content/art.json "refs"). Make "style" first; the others attach it. */
export function buildRefPrompt(art: ArtNotes, id: string): string {
  const ref = art.refs[id];
  if (!ref) throw new Error(`No reference "${id}" in content/art.json`);
  const isStyle = ref.kind === 'style';
  return [
    !isStyle && art.refs.style ? [ATTACH, styleLine(1)].join('\n') : '',
    art.style,
    ref.prompt,
    ref.kind === 'character' ? `The character: ${art.characters[id]}` : '',
    art.dress,
    doNotInclude(isStyle ? [...art.exclude, art.noText] : [...art.exclude.filter((item) => !ref.allow?.includes(item)), 'any lettering except the name at the top']),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * The ChatGPT edit prompt for a planned move, to use in a new chat with the kept painting attached.
 * Edits never rebuild the picture: the app and scripts/make-patch.py use only the changed region.
 */
export function buildMovePrompt(move: Move): string | undefined {
  if (move.how === 'code' || !move.change) return undefined;
  const keep = 'Preserve everything else exactly the same: every other figure, face, colour and line, the background, the composition and the canvas size. Do not add text, borders or new objects.';
  return move.how === 'patch'
    ? `Edit the attached painting. Change only: ${move.change} ${keep}`
    : `Edit the attached painting. Remove ${move.change} and paint what would be behind it, continuing the background naturally. Change nothing else. ${keep}`;
}
