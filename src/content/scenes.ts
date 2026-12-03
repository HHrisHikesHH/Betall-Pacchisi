import { MOODS, type Mood } from '../scene/moods';
import { buildScenePrompt } from './prompts';
import type { Move, Scene, Story } from './types';

/** A reference sheet made once and attached to every picture that needs it (content/art/refs/<id>.webp). */
export interface ArtRef {
  /** Items of the general "exclude" list this sheet is meant to have. */
  allow?: string[];
  /** "style", "character" (id matches a character) or "place". */
  kind: string;
  name: string;
  prompt: string;
}

/** Style, rules and references that every image prompt is built from (content/art.json). */
export interface ArtNotes {
  style: string;
  /** The painting fills its own canvas; scripts/place-painting.py puts it on the paper. */
  canvas: string;
  /** The positive dress rule. */
  dress: string;
  /** "Do not include" items for every picture. */
  exclude: string[];
  /** The no-text item, left out of reference sheets (they carry a name label). */
  noText: string;
  characters: Record<string, string>;
  refs: Record<string, ArtRef>;
  /** Pictures that belong to no story scene: the opening painting and the pothi itself. */
  extras?: Record<string, ArtExtra>;
}

export interface ArtExtra {
  title: string;
  /** The image key the app looks for: content/images/<key>.webp. */
  key: string;
  /** Which way scripts/place-art.py fits it. */
  place: string;
  characters: string[];
  places: string[];
  canvas: string;
  prompt: string;
  avoid: string[];
  /** Items of the general "exclude" list this picture is meant to have. */
  allow?: string[];
}

/** The named sounds a scene may ask for; also the list of audio still to be made. */
export type SoundPalette = Record<'ambience' | 'music' | 'accent' | 'transition', Record<string, string>>;

export interface SceneLibrary {
  art: ArtNotes;
  sound: SoundPalette;
  /** Scenes reused across tales, by id. One with "variantOf" is another view of that scene (D-102). */
  shared: Record<string, unknown>;
}

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const OVERRIDABLE = ['mood', 'ambience', 'music', 'accent', 'transition', 'alt', 'moves'];

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value);

function slugOf(path: string): string | undefined {
  return /([^/\\]+)\.scenes\.json$/.exec(path)?.[1];
}

/** The shared scene a `use` shows: the scene itself or one of its other views. */
export type PickView = (id: string) => string;

/** A variant takes mood, sound and cast from its base; its picture text (alt, prompt, moves) is its own. */
export function sharedScene(shared: SceneLibrary['shared'], id: string): Record<string, unknown> | undefined {
  const entry = shared[id];
  if (!isObject(entry)) return undefined;
  if (!('variantOf' in entry)) return entry;
  const base = shared[String(entry.variantOf)];
  if (!isObject(base) || 'variantOf' in base) throw new Error(`Shared scene "${id}": unknown base "${String(entry.variantOf)}"`);
  return { ...base, moves: [], ...entry };
}

/**
 * Hands out the views of each shared scene in turn, in reading order, so a picture returns only after all the
 * others have been shown. A variant joins the turn once its picture exists.
 */
export function rotateViews(shared: SceneLibrary['shared'], hasImage: (key: string) => boolean): PickView {
  const turns: Record<string, number> = {};
  return (id) => {
    const views = [
      id,
      ...Object.keys(shared).filter((other) => {
        const entry = shared[other];
        return isObject(entry) && entry.variantOf === id && hasImage(`shared/${other}`);
      }),
    ];
    const turn = turns[id] ?? 0;
    turns[id] = turn + 1;
    return views[turn % views.length];
  };
}

/**
 * Parses and validates one story's scene file. A scene starts at the paragraph that begins with its `at` words
 * (so editing other text does not move it) and holds until the next one.
 */
export function parseSceneFile(
  path: string,
  source: string,
  story: Story,
  library: SceneLibrary,
  pick: PickView = (id) => id,
): Scene[] {
  const fail = (message: string): never => {
    throw new Error(`Scene file ${path}: ${message}`);
  };
  let data: unknown;
  try {
    data = JSON.parse(source);
  } catch (error) {
    return fail(`not valid JSON (${(error as Error).message})`);
  }
  if (!isObject(data) || !Array.isArray(data.scenes) || data.scenes.length === 0) {
    return fail('must be an object with a non-empty "scenes" list');
  }

  const seen = new Set<string>();
  let previous = -1;
  return data.scenes.map((entry: unknown, n) => {
    if (!isObject(entry)) return fail(`scene ${n + 1} must be an object`);
    const at = typeof entry.at === 'string' ? entry.at : '';
    if (!at) fail(`scene ${n + 1}: "at" (the opening words of its paragraph) is required`);
    const matches = story.paragraphs.flatMap((text, index) => (text.startsWith(at) ? [index] : []));
    if (matches.length !== 1) fail(`scene ${n + 1}: ${matches.length} paragraphs begin with "${at}" (need exactly one)`);
    const start = matches[0];
    if (n === 0 && start !== 0) fail('the first scene must start at the first paragraph');
    if (start <= previous) fail(`scene ${n + 1}: scenes must be listed in reading order`);
    previous = start;

    let raw: Raw = entry;
    let folder = story.slug;
    let id = entry.id;
    if ('use' in entry) {
      const use = String(entry.use);
      const named = library.shared[use];
      if (!isObject(named)) fail(`scene ${n + 1}: unknown shared scene "${use}"`);
      if ('variantOf' in (named as Raw)) fail(`scene ${n + 1}: use "${String((named as Raw).variantOf)}"; its views take turns by themselves`);
      const view = pick(use);
      const extra = Object.keys(entry).filter((k) => k !== 'at' && k !== 'use' && !OVERRIDABLE.includes(k));
      if (extra.length) fail(`scene ${n + 1}: a shared scene cannot change ${extra.join(', ')}`);
      raw = { ...sharedScene(library.shared, view), ...entry };
      folder = 'shared';
      id = view;
    }
    if (typeof id !== 'string' || !ID.test(id)) fail(`scene ${n + 1}: "id" must be lowercase letters, digits and hyphens`);
    const key = `${folder}/${id as string}`;
    if (folder !== 'shared') {
      if (seen.has(key)) fail(`scene id "${String(id)}" is used twice`);
      seen.add(key);
    }

    const text = (field: string): string => {
      const value = raw[field];
      if (typeof value !== 'string' || !value.trim()) return fail(`${key}: "${field}" is required`);
      return value.trim();
    };
    const mood = text('mood');
    if (!(MOODS as readonly string[]).includes(mood)) fail(`${key}: "mood" must be one of ${MOODS.join(', ')}`);
    const sound = (field: keyof SoundPalette): string => {
      if (field === 'transition' && (raw.transition === undefined || raw.transition === 'auto')) return 'auto';
      const value = text(field);
      if (!Object.hasOwn(library.sound[field], value)) fail(`${key}: unknown ${field} "${value}" (add it to content/sound.json)`);
      return value;
    };
    const characters = raw.characters ?? [];
    if (!Array.isArray(characters)) fail(`${key}: "characters" must be a list`);
    for (const name of characters as unknown[]) {
      if (!Object.hasOwn(library.art.characters, String(name))) fail(`${key}: unknown character "${String(name)}"`);
    }
    const list = (field: string): string[] => {
      const value = raw[field] ?? [];
      if (!Array.isArray(value) || value.some((v) => typeof v !== 'string' || !v.trim())) {
        return fail(`${key}: "${field}" must be a list of words`);
      }
      return value as string[];
    };
    const places = list('places');
    for (const place of places) {
      if (library.art.refs[place]?.kind !== 'place') fail(`${key}: unknown place "${place}" (add it to "refs" in content/art.json)`);
    }
    const avoid = list('avoid');
    const allow = list('allow');
    const rawMoves = raw.moves ?? [];
    if (!Array.isArray(rawMoves)) fail(`${key}: "moves" must be a list`);
    const moves = (rawMoves as unknown[]).map((entry, i): Move => {
      const move = entry as Raw;
      if (!isObject(move) || !['code', 'patch', 'layer'].includes(String(move.how))) {
        return fail(`${key}: moves[${i}].how must be code, patch or layer`);
      }
      if (typeof move.what !== 'string' || !move.what.trim()) fail(`${key}: moves[${i}].what is required`);
      const change = typeof move.change === 'string' ? move.change.trim() : undefined;
      if (move.how !== 'code' && !change) fail(`${key}: moves[${i}].change is required for ${String(move.how)}`);
      return { how: move.how as Move['how'], what: (move.what as string).trim(), ...(change ? { change } : {}) };
    });
    const prompt = text('prompt');

    return {
      key,
      start,
      mood: mood as Mood,
      alt: text('alt'),
      prompt,
      fullPrompt: buildScenePrompt(library.art, { characters: characters as string[], places, prompt, avoid, allow }),
      moves,
      ambience: sound('ambience'),
      music: sound('music'),
      accent: sound('accent'),
      transition: sound('transition'),
    };
  });
}

/**
 * Builds slug → scenes for every scene file. A scene file must belong to an existing story. `stories` is in reading
 * order, which is the order the views of a shared scene take their turns in.
 */
export function buildScenes(
  files: Record<string, string>,
  stories: Story[],
  library: SceneLibrary,
  hasImage: (key: string) => boolean = () => false,
): Record<string, Scene[]> {
  const result: Record<string, Scene[]> = {};
  const pick = rotateViews(library.shared, hasImage);
  const bySlug = new Map<string, [string, string]>();
  for (const [path, source] of Object.entries(files)) {
    const slug = slugOf(path);
    if (!stories.some((s) => s.slug === slug)) throw new Error(`Scene file ${path}: no story with the slug "${slug}"`);
    bySlug.set(slug as string, [path, source]);
  }
  for (const story of stories) {
    const file = bySlug.get(story.slug);
    if (file) result[story.slug] = parseSceneFile(file[0], file[1], story, library, pick);
  }
  return result;
}

/** The scene a paragraph belongs to. */
export function sceneAt(scenes: Scene[], paragraph: number): Scene | undefined {
  let found: Scene | undefined;
  for (const scene of scenes) if (scene.start <= paragraph) found = scene;
  return found;
}
