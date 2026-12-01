// Which recording a scene asks for. Pure and free of Web Audio, so it is cheap to test and costs nothing to load.
import type { SceneCue } from '../scene/SceneContext';

/**
 * The sound that marks a scene change. A scene's own `transition` wins; otherwise the music cue, which names the
 * scene's feeling, chooses (coordinator's mapping, 2026-12-01; change it here). Scares (riser, impact, drop) are
 * only ever chosen by a scene itself: they stay rare (D-104).
 */
export function transitionFor(prev: SceneCue | undefined, cue: SceneCue): string {
  if (cue.transition && cue.transition !== 'auto') return cue.transition;
  if (!prev) return 'none'; // the tale has just opened, or sound was just switched on
  if (cue.ambience === 'silence' && cue.music === 'none') return 'none'; // the riddle is silent
  if (cue.key.startsWith('shared/flight')) return 'whoosh-low';
  if (cue.ambience === 'temple') return 'bell';
  if (cue.music === 'damru') return 'swell';
  if (cue.music === 'playful') return 'tabla';
  if (cue.music === 'grief-string') return 'bell-2';
  if (cue.music === 'bansuri') return 'reveal';
  if (cue.ambience !== prev.ambience) return 'whoosh-slow';
  return 'page';
}

/** The leaf-turn sound inside a scene. */
export const TURN_SOUND = 'page-flip';
