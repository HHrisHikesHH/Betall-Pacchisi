import { afterEach, describe, expect, it } from 'vitest';
import type { Scene } from '../content';
import { forgetPictures, heldPictures, KEEP, preload, scenesAround, waitForScene } from './preload';

afterEach(forgetPictures);

const scene = (start: number) => ({ key: `none/${start}`, start }) as Scene;

describe('preload', () => {
  it('holds only the latest pictures, dropping the least recently wanted', () => {
    for (let i = 0; i < KEEP + 2; i++) preload(`/p${i}.webp`);
    expect(heldPictures()).toHaveLength(KEEP);
    expect(heldPictures()[0]).toBe('/p2.webp');
    preload('/p2.webp');
    preload('/new.webp');
    expect(heldPictures()).toContain('/p2.webp');
    expect(heldPictures()).not.toContain('/p3.webp');
  });

  it('takes the previous scene and two ahead, the current one last', () => {
    const scenes = [scene(0), scene(3), scene(6), scene(9), scene(12)];
    expect(scenesAround(scenes, 4).map((s) => s.start)).toEqual([0, 9, 6, 3]);
    expect(scenesAround(scenes, 0).map((s) => s.start)).toEqual([6, 3, 0]);
    expect(scenesAround([], 0)).toEqual([]);
  });

  it('does not hold up a turn for a scene without a picture', () => {
    expect(waitForScene(scene(0))).toBeUndefined();
    expect(waitForScene(undefined)).toBeUndefined();
  });
});
