import { describe, expect, it } from 'vitest';
import { buildStories } from '../content/stories';
import { insideFacts } from './HomePage';

const words = (n: number) => Array.from({ length: n }, () => 'शब्द').join(' ');
const file = (order: number, slug: string, length: number, kind = 'tale') =>
  `---\norder: ${order}\nslug: ${slug}\ntitle: ${slug}\nsummary: सार\nstatus: draft\nkind: ${kind}\n---\n${words(length)}\n`;

describe('insideFacts', () => {
  const stories = buildStories({
    'f.md': file(1, 'frame', 900, 'frame'),
    'a.md': file(2, 'a', 1800),
    'b.md': file(3, 'b', 3240),
  });

  it('counts the tales and gives the range of minutes per tale, leaving the frame out of both', () => {
    expect(insideFacts(stories, ['पहेली'])).toEqual(['कथामुख और २ कथाएँ', 'हर कथा १०–१८ मिनट']);
  });

  it('names the riddle when there is no hook to say it', () => {
    expect(insideFacts(stories)).toContain('हर कथा के अंत में एक पहेली');
  });

  it('says one length when every tale takes as long', () => {
    expect(insideFacts(stories.slice(0, 2), ['x'])).toEqual(['कथामुख और १ कथा', 'हर कथा लगभग १० मिनट']);
  });
});
