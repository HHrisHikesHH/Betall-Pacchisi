import { useEffect } from 'react';
import type { Scene } from '../content';
import { imageFor } from './images';
import { resolveMotion } from './motion';

/** How many decoded pictures are held; the least recently wanted one is dropped first. */
export const KEEP = 10;
/** A page turn waits this long, at most, for the next picture. */
export const WAIT_MS = 1500;

interface Held {
  image: HTMLImageElement;
  done: boolean;
  ready: Promise<void>;
}

const held = new Map<string, Held>();

/** Fetches and decodes a picture ahead of time, and marks it as the most recently wanted. */
export function preload(url: string): Held {
  let entry = held.get(url);
  if (entry) held.delete(url);
  else {
    const image = new Image();
    image.src = url;
    const made: Held = { image, done: typeof image.decode !== 'function', ready: Promise.resolve() };
    if (!made.done) {
      made.ready = image.decode().then(
        () => void (made.done = true),
        // a failed picture must not stay cached as ready, so a later visit tries again
        () => void held.delete(url),
      );
    }
    entry = made;
  }
  held.set(url, entry);
  while (held.size > KEEP) held.delete(held.keys().next().value!);
  return entry;
}

export function heldPictures(): string[] {
  return [...held.keys()];
}

export function forgetPictures() {
  held.clear();
}

/** Every file a scene draws: its painting (or motion plate) and its moving parts. */
export function sceneUrls(scene: Scene | undefined): string[] {
  const painting = scene && imageFor(scene.key);
  if (!scene || !painting) return [];
  const motion = resolveMotion(scene.key);
  return [motion?.plate ?? painting, ...(motion?.layers.map((layer) => layer.url) ?? [])];
}

/** Resolves when the scene's pictures can be drawn at once; undefined when they already can. */
export function waitForScene(scene: Scene | undefined): Promise<unknown> | undefined {
  const waiting = sceneUrls(scene)
    .map(preload)
    .filter((entry) => !entry.done);
  if (waiting.length === 0) return undefined;
  return Promise.race([
    Promise.all(waiting.map((entry) => entry.ready)),
    new Promise((resolve) => window.setTimeout(resolve, WAIT_MS)),
  ]);
}

/** The scenes to hold around the one being read, nearest last so that it is the last to be dropped. */
export function scenesAround(scenes: Scene[], paragraph: number): Scene[] {
  let at = 0;
  scenes.forEach((scene, i) => {
    if (scene.start <= paragraph) at = i;
  });
  return [at - 1, at + 2, at + 1, at].flatMap((i) => scenes[i] ?? []);
}

/** Keeps the pictures around the reader's place loaded. */
export function usePreloadScenes(scenes: Scene[], paragraph: number) {
  useEffect(() => {
    scenesAround(scenes, paragraph).flatMap(sceneUrls).forEach(preload);
  }, [scenes, paragraph]);
}
