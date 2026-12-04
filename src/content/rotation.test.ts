import { describe, expect, it } from 'vitest';
import { library, stories } from '.';
import { buildScenes } from './scenes';

const files = import.meta.glob<string>('/content/stories/hi/*.scenes.json', { query: '?raw', import: 'default', eager: true });
const ROTATED = ['night-walk', 'flight', 'shinshapa-tree'];
const familyOf = (key: string) => key.replace(/^shared\//, '').replace(/-\d+$/, '');

describe('views of a shared scene (D-102)', () => {
  const keys = (hasImage: (key: string) => boolean) => {
    const built = buildScenes(files, stories, library, hasImage);
    return stories.map((story) => (built[story.slug] ?? []).map((s) => s.key).filter((key) => ROTATED.includes(familyOf(key))));
  };

  it('shows the base picture until a variant has one', () => {
    for (const key of keys(() => false).flat()) expect(key).toBe(`shared/${familyOf(key)}`);
  });

  it('repeats no picture within three tales in a row once every view is painted', () => {
    const all = keys(() => true);
    all.forEach((_, i) => {
      const window = all.slice(i, i + 3).flat();
      expect(window, `tales from ${stories[i].slug}`).toEqual([...new Set(window)]);
    });
  });

  it('starts the book with each base picture', () => {
    const all = keys(() => true).flat();
    for (const id of ROTATED) expect(all.find((key) => familyOf(key) === id)).toBe(`shared/${id}`);
  });

  it('refuses a story that names a variant itself', () => {
    const [path] = Object.keys(files);
    const story = stories.find((s) => path.includes(`/${s.slug}.`))!;
    const source = JSON.stringify({ scenes: [{ at: story.paragraphs[0].slice(0, 20), use: 'night-walk-2' }] });
    expect(() => buildScenes({ [path]: source }, stories, library)).toThrow(/take turns/);
  });
});
