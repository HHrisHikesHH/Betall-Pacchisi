import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ui } from '../i18n/hi';
import { useScene, type SceneCue } from '../scene/SceneContext';
import { Icon } from '../pothi/Icons';
import { soundUrl } from './assets';
import { TURN_SOUND, transitionFor } from './cues';
import type { SoundEngine } from './engine';
import { soundEnabled } from './flag';
import { clampVolume, loadPrefs, savePrefs, VOLUME_LEVELS } from './prefs';
import { TURN_EVENT } from './turn';

type EngineModule = typeof import('./engine');

/** The ambience a scene asks for; a page without cues, or a cue with no recording, is silent (D-027). */
export function ambienceUrl(cue: SceneCue | undefined): string | undefined {
  return cue && soundUrl('ambience', cue.ambience);
}

/**
 * The reader's sound switch. Off by default; the engine is not even downloaded until the first tap (D-028).
 * Sound follows the scene (D-026): its cues choose the ambience, the sound of the change and the music that enters.
 */
/** How long the volume slider stays after it was opened or moved. */
export const VOLUME_SHOWN_MS = 2500;

/** Sound is a trial feature (src/audio/flag.ts): without the flag nothing is drawn and nothing is loaded. */
export function SoundControl({ slot }: { slot?: Element | null }) {
  return soundEnabled() ? <Sound slot={slot} /> : null;
}

function Sound({ slot }: { slot?: Element | null }) {
  const scene = useScene();
  const [showVolume, setShowVolume] = useState(false);
  const [prefs, setPrefs] = useState(loadPrefs);
  // A saved "on" is not obeyed at load: browsers need a tap before any sound, so the reader taps again.
  const [on, setOn] = useState(false);
  const engineRef = useRef<SoundEngine | null>(null);
  const loading = useRef<Promise<SoundEngine> | null>(null);
  const sceneRef = useRef(scene);
  const volumeRef = useRef(prefs.volume);
  const entered = useRef<SceneCue | undefined>(undefined);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  sceneRef.current = scene;
  volumeRef.current = prefs.volume;
  const ambience = ambienceUrl(scene.cue);

  useEffect(() => {
    engineRef.current?.setAmbience(on ? ambience : undefined);
  }, [ambience, on]);

  const key = scene.cue?.key;
  useEffect(() => {
    const cue = sceneRef.current.cue;
    const engine = engineRef.current;
    if (!on || !cue || !engine || entered.current?.key === cue.key) return;
    const prev = entered.current;
    entered.current = cue;
    const transition = transitionFor(prev, cue);
    engine.enter({
      music: cue.music,
      musicUrl: soundUrl('music', cue.music),
      transitionUrl: soundUrl('transition', transition),
    });
  }, [key, on]);

  // a leaf turned inside a scene: paper
  useEffect(() => {
    if (!on) return;
    const rustle = () => engineRef.current?.turn(soundUrl('transition', TURN_SOUND));
    window.addEventListener(TURN_EVENT, rustle);
    return () => window.removeEventListener(TURN_EVENT, rustle);
  }, [on]);

  /** Shows the slider, and hides it again a moment after the reader stops using it. */
  function peekVolume() {
    setShowVolume(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setShowVolume(false), VOLUME_SHOWN_MS);
  }

  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      engineRef.current?.dispose();
      engineRef.current = null;
      loading.current = null;
    },
    [],
  );

  async function getEngine(): Promise<SoundEngine> {
    if (engineRef.current) return engineRef.current;
    loading.current ??= import('./engine').then((m: EngineModule) => {
      const engine = m.createEngine();
      engineRef.current = engine;
      return engine;
    });
    return loading.current;
  }

  async function toggle() {
    if (on) {
      setOn(false);
      setShowVolume(false);
      savePrefs({ ...prefs, on: false });
      await engineRef.current?.stop();
      return;
    }
    try {
      const engine = await getEngine();
      engine.setVolume(volumeRef.current / VOLUME_LEVELS);
      const now = sceneRef.current.cue;
      engine.setAmbience(ambienceUrl(now));
      await engine.start();
      // the scene in view starts quietly: no change sound, but its music may enter
      entered.current = now;
      if (now) engine.enter({ music: now.music, musicUrl: soundUrl('music', now.music) });
      setOn(true);
      peekVolume();
      setPrefs((p) => ({ ...p, on: true }));
      savePrefs({ ...prefs, on: true });
    } catch {
      setOn(false); // no Web Audio here: the page stays silent and readable
    }
  }

  function changeVolume(value: number) {
    const volume = clampVolume(value);
    setPrefs((p) => ({ ...p, volume }));
    savePrefs({ ...prefs, on, volume });
    engineRef.current?.setVolume(volume / VOLUME_LEVELS);
    peekVolume();
  }

  // Drawn into the reader's own toolbar when it offers a place, so it covers neither the picture nor the title.
  // The component itself stays where it is, so moving between views does not stop the sound.
  const control = (
    <div className="sound-control">
      <button
        type="button"
        className="pothi-button sound-toggle"
        aria-pressed={on}
        title={ui.sound(on)}
        data-sound-ambience={on ? (scene.cue?.ambience ?? 'silence') : 'off'}
        onClick={() => void toggle()}
      >
        <Icon name={on ? 'soundOn' : 'soundOff'} />
        <span className="pothi-hidden">{ui.sound(on)}</span>
      </button>
      {on && (
        <button
          type="button"
          className="pothi-button pothi-button--word"
          aria-expanded={showVolume}
          onClick={() => (showVolume ? setShowVolume(false) : peekVolume())}
        >
          {ui.soundVolume}
        </button>
      )}
      {on && showVolume && (
        <label className="sound-volume">
          <span>{ui.soundVolume}</span>
          <input
            type="range"
            min={1}
            max={VOLUME_LEVELS}
            step={1}
            value={prefs.volume}
            aria-valuetext={ui.soundVolumeLevels[prefs.volume - 1]}
            onChange={(e) => changeVolume(Number(e.target.value))}
          />
        </label>
      )}
    </div>
  );
  return slot ? createPortal(control, slot) : control;
}
