// Hard-word glossary (content/glossary.hi.json): Hindi word, as written in the text → a short, simple meaning.
// The FIRST occurrence of each word in the whole collection, in reading order, is marked; later ones stay plain
// (user, 2026-12-10: "first use").

/** Word (exact surface form) → meaning. */
export type Glossary = Record<string, string>;

/** A glossed word: range `[start, end)` over a paragraph's plain text, with its meaning. */
export interface GlossRange {
  start: number;
  end: number;
  meaning: string;
}

const WORD_PART = /[\p{L}\p{M}\p{N}]/u;

/** A word is whole when no letter, matra or virama touches it on either side. */
function isWhole(text: string, start: number, end: number): boolean {
  const before = start > 0 ? [...text.slice(Math.max(0, start - 2), start)].pop() : undefined;
  const after = text[end];
  return !(before && WORD_PART.test(before)) && !(after && WORD_PART.test(after));
}

/**
 * For each paragraph, the glossed words: the first whole-word occurrence of each glossary word in the story.
 * Words in `seen` (glossed in an earlier story) are skipped; every word glossed here is added to `seen`.
 */
export function findGlosses(
  paragraphs: readonly string[],
  glossary: Glossary,
  seen: Set<string> = new Set(),
): GlossRange[][] {
  const result: GlossRange[][] = paragraphs.map(() => []);
  // longer words first, so a phrase wins over a shorter word inside it
  const words = Object.keys(glossary).sort((a, b) => b.length - a.length);
  for (const word of words) {
    if (!word || seen.has(word)) continue;
    for (let p = 0; p < paragraphs.length; p++) {
      const text = paragraphs[p];
      let at = text.indexOf(word);
      let found = false;
      while (at !== -1) {
        const end = at + word.length;
        const overlaps = result[p].some((g) => at < g.end && end > g.start);
        if (!overlaps && isWhole(text, at, end)) {
          result[p].push({ start: at, end, meaning: glossary[word] });
          found = true;
          break;
        }
        at = text.indexOf(word, at + 1);
      }
      if (found) {
        seen.add(word);
        break;
      }
    }
  }
  for (const list of result) list.sort((a, b) => a.start - b.start);
  return result;
}

export interface GlossSegment {
  text: string;
  meaning?: string;
}

/** Splits `text`, found at `from` in its paragraph, where glossed words begin and end. */
export function glossSegments(text: string, from: number, glosses: readonly GlossRange[] = []): GlossSegment[] {
  const to = from + text.length;
  const segments: GlossSegment[] = [];
  let at = from;
  for (const gloss of glosses) {
    const start = Math.max(gloss.start, from);
    const end = Math.min(gloss.end, to);
    if (start >= end || start < at) continue;
    if (start > at) segments.push({ text: text.slice(at - from, start - from) });
    segments.push({ text: text.slice(start - from, end - from), meaning: gloss.meaning });
    at = end;
  }
  if (at < to) segments.push({ text: text.slice(at - from) });
  return segments;
}
