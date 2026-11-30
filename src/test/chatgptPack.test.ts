import { describe, expect, it } from 'vitest';
import artNotes from '../../content/art.json';
import { library, scenes } from '../content';
import { buildPack } from '../content/pack';
import type { ArtNotes } from '../content/scenes';

// Kept outside src/content so a stale pack fails CI but never blocks a deploy.
const committed = import.meta.glob<string>('/content/art/chatgpt/*.md', { query: '?raw', import: 'default', eager: true });

describe('content/art/chatgpt', () => {
  it('matches the current prompts (run: node scripts/prompt-pack.mjs --write)', () => {
    const built = buildPack(artNotes as ArtNotes, scenes, library.shared);
    for (const [name, text] of Object.entries(built)) {
      expect(committed[`/content/art/chatgpt/${name}`], name).toBe(text);
    }
    expect(Object.keys(committed).filter((path) => !path.endsWith('/START.md'))).toHaveLength(Object.keys(built).length);
  });
});
