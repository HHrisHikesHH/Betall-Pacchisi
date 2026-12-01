import { createContext, useContext } from 'react';
import type { Mood } from './moods';

/** What the reader is showing right now. The sound control reads this; nothing here plays audio. */
export interface SceneState {
  mood: Mood;
  /** The scene's sound cues (content/sound.json); absent outside a scene. */
  cue?: SceneCue;
}

export interface SceneCue {
  /** Which scene this is, so that a new one can be told from a redraw. */
  key: string;
  ambience: string;
  music: string;
  accent: string;
  /** The scene's own change sound, or "auto" (src/audio/cues.ts chooses). */
  transition: string;
}

export const NEUTRAL_SCENE: SceneState = { mood: 'neutral' };

export const SceneContext = createContext<SceneState>(NEUTRAL_SCENE);

/** The mood of the scene being read; neutral outside a reader. */
export function useScene(): SceneState {
  return useContext(SceneContext);
}
