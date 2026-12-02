import { Fragment, createContext, useContext, useEffect, useRef, type Ref } from 'react';
import { Link } from 'react-router-dom';
import { sceneAt, type Scene } from '../content';
import { SceneArt } from '../scene/SceneArt';
import type { Leaf } from './paginate';
import { glossSegments, type GlossRange } from '../content/glossary';
import type { MarkRange } from '../content/marks';
import { Gloss } from './Gloss';
import { pothiUi, shareUi } from '../i18n/hi';
import { aroundDandas, initialLength, runsOf } from './text';

export interface Tale {
  title: string;
  paragraphs: string[];
  /** Highlight ranges over each paragraph's plain text. */
  marks: MarkRange[][];
  /** Hard words to explain, over each paragraph's plain text. */
  glosses?: GlossRange[][];
  scenes: Scene[];
  /** Show prompts and sound cues. */
  review: boolean;
  /** Where the end of the tale leads. */
  next: { to: string; label: string };
  /** The status label shown on every leaf; absent only for approved text. */
  label?: string;
  /** Paragraph where the answer to Betal's riddle begins: the reader is asked to pause before it. */
  answer?: number;
  /** Opens the share sheet; offered again at the tale's end. */
  onShare?: () => void;
}

export type Interlude = 'pause' | 'ornament';

/** What stands before a paragraph: the riddle pause before the answer, an ornament before each later scene. */
export function interludeBefore(tale: Tale, paragraph: number): Interlude | null {
  if (paragraph === tale.answer) return 'pause';
  if (paragraph > 0 && tale.scenes.some((scene) => scene.start === paragraph)) return 'ornament';
  return null;
}

/** The interlude that closes a leaf, when the leaf ends a paragraph that one stands after. */
export function interludeAfter(tale: Tale, leaf: Leaf): Interlude | null {
  const last = leaf[leaf.length - 1];
  if (!last || last.end !== tale.paragraphs[last.paragraph].length) return null;
  return interludeBefore(tale, last.paragraph + 1);
}

/** A gold ornament between scenes or at the tale's end; or the pause before the answer. */
export function InterludeMark({ kind }: { kind: Interlude | 'end' }) {
  if (kind === 'pause') {
    return (
      <div className="pothi-pause">
        <div className="pothi-ornament" aria-hidden="true" />
        <p className="pothi-pause-line">{pothiUi.pause}</p>
      </div>
    );
  }
  return <div className={kind === 'end' ? 'pothi-ornament pothi-ornament--end' : 'pothi-ornament'} aria-hidden="true" />;
}

/** The same markup as `InterludeMark`, for the measuring box. */
export function appendInterlude(into: HTMLElement, kind: Interlude | 'end') {
  const ornament = document.createElement('div');
  ornament.className = kind === 'end' ? 'pothi-ornament pothi-ornament--end' : 'pothi-ornament';
  if (kind !== 'pause') return void into.append(ornament);
  const pause = into.appendChild(document.createElement('div'));
  pause.className = 'pothi-pause';
  pause.append(ornament);
  const line = pause.appendChild(document.createElement('p'));
  line.className = 'pothi-pause-line';
  line.textContent = pothiUi.pause;
}

/**
 * Plain text `text`, found at `from` in its paragraph, with the paragraph's highlight marks and dandas picked out.
 * `initial` draws the tale's first letter large, as a scribe would.
 */
export function Words({
  text,
  from = 0,
  marks,
  glosses,
  initial = false,
}: {
  text: string;
  from?: number;
  marks?: readonly MarkRange[];
  glosses?: readonly GlossRange[];
  initial?: boolean;
}) {
  const letter = initial ? initialLength(text) : 0;
  if (letter > 0) {
    return (
      <>
        <span className="pothi-initial">{text.slice(0, letter)}</span>
        <Words text={text.slice(letter)} from={from + letter} marks={marks} glosses={glosses} />
      </>
    );
  }
  const dandas = (run: string) =>
    aroundDandas(run).map((part, index) =>
      index % 2 ? (
        <span key={index} className="pothi-danda">
          {part}
        </span>
      ) : (
        part
      ),
    );
  // hard words are cut out of each run, so a word inside a highlight keeps both
  const glossed = (run: string, runFrom: number) =>
    glossSegments(run, runFrom, glosses).map((segment, index) =>
      segment.meaning ? (
        <Gloss key={index} word={segment.text} meaning={segment.meaning}>
          {dandas(segment.text)}
        </Gloss>
      ) : (
        <Fragment key={index}>{dandas(segment.text)}</Fragment>
      ),
    );
  let at = from;
  return runsOf(text, from, marks).map((run, index) => {
    const runFrom = at;
    at += run.text.length;
    return run.kind ? (
      <span key={index} className={`pothi-mark--${run.kind}`}>
        {glossed(run.text, runFrom)}
      </span>
    ) : (
      <Fragment key={index}>{glossed(run.text, runFrom)}</Fragment>
    );
  });
}

/** One painted leaf: the scene's picture, its labels, and whatever text is written on its calm side. */
export function Sheet({
  tale,
  paragraph,
  children,
  decorative = false,
  textRef,
}: {
  tale: Tale;
  /** The paragraph whose scene this leaf shows. */
  paragraph: number;
  children?: React.ReactNode;
  /** A leaf in mid-turn repeats another's picture and words, so assistive technology skips it. */
  decorative?: boolean;
  textRef?: Ref<HTMLDivElement>;
}) {
  const scene = sceneAt(tale.scenes, paragraph);
  return (
    <div className="pothi-sheet" aria-hidden={decorative || undefined}>
      <SceneArt key={scene?.key} scene={scene} review={tale.review} decorative={decorative} />
      {tale.label && <p className="pothi-seal">{tale.label}</p>}
      <div className="pothi-text" ref={textRef}>
        {children}
      </div>
    </div>
  );
}

/** Told when the close of the tale has been shown to the reader. */
export const TaleEndSeen = createContext<(() => void) | null>(null);

/** The close of a tale and the way on. On a leaf it counts as seen when it appears; in a scroll, when it scrolls into view. */
export function TaleEnd({ tale, onLeaf = false }: { tale: Tale; onLeaf?: boolean }) {
  const seen = useContext(TaleEndSeen);
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!seen || !el) return;
    if (onLeaf) return seen();
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        seen();
        observer.disconnect();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [seen, onLeaf]);
  return (
    <>
      <InterludeMark kind="end" />
      <p className="pothi-end" ref={ref}>
        <Link to={tale.next.to}>{tale.next.label}</Link>
      </p>
      {tale.onShare && (
        <p className="pothi-end pothi-end-share">
          <button type="button" className="pothi-end-share-button" onClick={tale.onShare}>
            {tale.answer !== undefined ? shareUi.askSomeone : shareUi.sendSomeone}
          </button>
        </p>
      )}
    </>
  );
}

/** Whether a leaf holds the last words of the tale. */
export function endsTale(tale: Tale, leaf: Leaf): boolean {
  const last = leaf[leaf.length - 1];
  return last?.paragraph === tale.paragraphs.length - 1 && last.end === tale.paragraphs[last.paragraph].length;
}

export function LeafText({ tale, leaf, index }: { tale: Tale; leaf: Leaf; index: number }) {
  const interlude = interludeAfter(tale, leaf);
  return (
    <div className="pothi-flow">
      {index === 0 && <h2 className="pothi-tale">{tale.title}</h2>}
      {leaf.map((piece) => (
        <p key={`${piece.paragraph}:${piece.start}`} className="pothi-p">
          <Words
            text={piece.text}
            from={piece.start}
            marks={tale.marks[piece.paragraph]}
            glosses={tale.glosses?.[piece.paragraph]}
            initial={piece.paragraph === 0 && piece.start === 0}
          />
        </p>
      ))}
      {interlude && <InterludeMark kind={interlude} />}
      {endsTale(tale, leaf) && <TaleEnd tale={tale} onLeaf />}
    </div>
  );
}
