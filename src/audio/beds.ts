// Which sounds a scene gets. Pure and free of Web Audio, so it is cheap to test and costs nothing to load.
import type { Mood } from '../scene/moods';

export const BED_NAMES = ['day', 'dusk', 'night', 'fire', 'forest', 'crowd', 'room', 'workshop', 'sea'] as const;
export type BedName = (typeof BED_NAMES)[number];

/** Ambience cue (content/sound.json) → the generated bed that stands in until a recording is registered. */
export const AMBIENCE_BED: Record<string, BedName | null> = {
  silence: null,
  night: 'night',
  pyre: 'fire',
  river: 'day',
  forest: 'forest',
  court: 'crowd',
  city: 'crowd',
  indoors: 'room',
  workshop: 'workshop',
  sea: 'sea',
};

/** Mood → bed, for a page without cues. `neutral` is deliberately absent: it is silence (D-027). */
const MOOD_BED: Partial<Record<Mood, BedName>> = {
  day: 'day',
  dusk: 'dusk',
  night: 'night',
  fire: 'fire',
  forest: 'forest',
};

/** The bed for a scene, or null for silence. Its ambience cue beats its mood (D-026, D-027). */
export function bedFor(scene: { mood: Mood; cue?: { ambience: string } }): BedName | null {
  const ambience = scene.cue?.ambience;
  if (ambience !== undefined && Object.hasOwn(AMBIENCE_BED, ambience)) return AMBIENCE_BED[ambience];
  return MOOD_BED[scene.mood] ?? null;
}
