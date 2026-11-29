export { runsOf, type Run } from '../content/marks';

const graphemes = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('hi', { granularity: 'grapheme' }) : null;

/** Length of the first written letter (a whole akshara, matras included) when the text opens with one; else 0. */
export function initialLength(text: string): number {
  if (!/^\p{L}/u.test(text)) return 0;
  if (graphemes) return graphemes.segment(text)[Symbol.iterator]().next().value?.segment.length ?? 0;
  return /^\p{L}\p{M}*/u.exec(text)?.[0].length ?? 0;
}

/** Splits text around dandas, which pothi scribes picked out in red. Odd entries are the dandas. */
export function aroundDandas(text: string): string[] {
  return text.split(/([।॥]+)/);
}
