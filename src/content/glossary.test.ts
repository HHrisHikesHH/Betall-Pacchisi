import { describe, expect, it } from 'vitest';
import { findGlosses, glossSegments } from './glossary';
import { buildStories } from './stories';

describe('findGlosses', () => {
  const glossary = { ख़ज़ांची: 'पैसे और ख़ज़ाने का रखवाला', कोतवाल: 'नगर का पुलिस-प्रधान' };

  it('marks only the first occurrence of each word in the whole story', () => {
    const glosses = findGlosses(['पहले कोतवाल आया।', 'फिर कोतवाल गया।'], glossary);
    expect(glosses[0]).toEqual([{ start: 5, end: 11, meaning: glossary.कोतवाल }]);
    expect(glosses[1]).toEqual([]);
  });

  it('skips a match that sits inside a longer word', () => {
    const glosses = findGlosses(['कोतवालों ने देखा। कोतवाल हँसा।'], glossary);
    expect(glosses[0]).toHaveLength(1);
    expect(glosses[0][0].start).toBe('कोतवालों ने देखा। '.length);
  });

  it('accepts a word that is followed by a danda or punctuation', () => {
    expect(findGlosses(['वह कोतवाल।'], glossary)[0]).toHaveLength(1);
    expect(findGlosses(['"कोतवाल," उसने कहा।'], glossary)[0]).toHaveLength(1);
  });

  it('skips words already glossed in an earlier story and records new ones', () => {
    const seen = new Set<string>();
    expect(findGlosses(['पहले कोतवाल आया।'], glossary, seen)[0]).toHaveLength(1);
    expect(seen.has('कोतवाल')).toBe(true);
    expect(findGlosses(['फिर कोतवाल गया।'], glossary, seen)).toEqual([[]]);
  });

  it('gives nothing for an empty glossary', () => {
    expect(findGlosses(['कोतवाल'], {})).toEqual([[]]);
  });
});

describe('glossSegments', () => {
  const glosses = [{ start: 4, end: 10, meaning: 'अर्थ' }];

  it('cuts the text around the glossed word', () => {
    expect(glossSegments('0123456789abc', 0, glosses)).toEqual([
      { text: '0123' },
      { text: '456789', meaning: 'अर्थ' },
      { text: 'abc' },
    ]);
  });

  it('keeps the part of a word that falls on a leaf', () => {
    expect(glossSegments('6789abc', 6, glosses)).toEqual([{ text: '6789', meaning: 'अर्थ' }, { text: 'abc' }]);
  });

  it('returns the text whole when there is no gloss', () => {
    expect(glossSegments('abc', 0)).toEqual([{ text: 'abc' }]);
  });
});

describe('buildStories with a glossary', () => {
  const source = '---\norder: 1\nslug: one\ntitle: एक\nsummary: सार\nstatus: placeholder\n---\nएक {k|कोतवाल} आया।\n\nदूसरा कोतवाल आया।\n';

  it('adds glosses over the plain text, beside the marks', () => {
    const [story] = buildStories({ 'a.md': source }, { कोतवाल: 'नगर का पुलिस-प्रधान' });
    expect(story.marks[0]).toEqual([{ start: 3, end: 9, kind: 'k' }]);
    expect(story.glosses?.[0]).toEqual([{ start: 3, end: 9, meaning: 'नगर का पुलिस-प्रधान' }]);
    expect(story.glosses?.[1]).toEqual([]);
    expect(story.paragraphs[0]).toBe('एक कोतवाल आया।');
  });
});
