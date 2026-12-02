import type { GlossRange } from './glossary';
import type { MarkRange } from './marks';

export const STORY_STATUSES = ['placeholder', 'draft', 'approved'] as const;
export type StoryStatus = (typeof STORY_STATUSES)[number];

export const STORY_KINDS = ['tale', 'frame'] as const;
export type StoryKind = (typeof STORY_KINDS)[number];

export interface Story {
  /** Sort key only; gaps are fine. */
  order: number;
  /** `frame` pages (the Vikram–Betal frame) carry no tale number. Default `tale`. */
  kind: StoryKind;
  /** Tale number shown to readers: 1, 2, 3… counted over tales in order. Undefined for frame pages. */
  number?: number;
  slug: string;
  title: string;
  summary: string;
  status: StoryStatus;
  /** Plain text: marks are removed. Positions, pagination and scenes all work on this. */
  paragraphs: string[];
  /** Highlight ranges over each paragraph's plain text; same length as `paragraphs`. */
  marks: MarkRange[][];
  /** Hard words to explain (first occurrence of each, content/glossary.hi.json); same length as `paragraphs`. */
  glosses?: GlossRange[][];
  /** Paragraph where the answer to Betal's riddle begins; the reader pauses before it. Front matter `answer`. */
  answer?: number;
}

/**
 * A planned bit of motion for a scene (see content/images/README.md, "Making it move").
 * - code: drawn by the app (flame, embers, dust, breeze, glint); no picture needed.
 * - patch: a small region of a ChatGPT edit of the finished painting, shown for a beat (eyes open, hand raised).
 * - layer: a part that moves as a whole (a hanging figure swaying); needs the painting with that part removed.
 */
export interface Move {
  how: 'code' | 'patch' | 'layer';
  /** What the reader sees move. */
  what: string;
  /** patch: the changed state to paint. layer: the part to remove from the painting. */
  change?: string;
}

export interface Scene {
  /** "<story slug or shared>/<scene id>": names the picture file. */
  key: string;
  /** 0-based paragraph index where this scene starts; it holds until the next scene. */
  start: number;
  mood: import('../scene/moods').Mood;
  /** Short Hindi description for readers who cannot see the picture. */
  alt: string;
  /** English image prompt for this scene alone. */
  prompt: string;
  /** References to attach, style, the scene and exclusions: what is pasted into ChatGPT (src/content/prompts.ts). */
  fullPrompt: string;
  /** Motion planned for this scene; empty when it is a still. */
  moves: Move[];
  ambience: string;
  music: string;
  accent: string;
  /** Sound at the scene change: "auto" lets the player choose (content/sound.json "transition"). */
  transition: string;
}

export interface Collection {
  title: string;
  subtitle: string;
  intro: string;
  /** The opening page's hook: a large line, then a smaller one. */
  hook?: string[];
}

export interface Neighbours {
  previous?: Story;
  next?: Story;
}
