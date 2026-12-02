import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { pothiUi } from '../i18n/hi';
import { matches } from './hooks';
import { Icon } from './Icons';
import { leafOf, paginate, type Leaf, type Position } from './paginate';
import { announceTurn } from '../audio/turn';
import { sceneAt } from '../content';
import { imageFor } from '../scene/images';
import { preload, waitForScene } from '../scene/preload';
import { shareUi } from '../i18n/hi';
import { appendInterlude, endsTale, interludeAfter, LeafText, Sheet, type Tale } from './Sheet';
import { glossSegments } from '../content/glossary';
import { tapClosedNote } from './Gloss';
import { aroundDandas, initialLength, runsOf } from './text';

const TURN_MS = 750;
const MIN_LINES = 6;
/** A painted back for the leaves, when it exists (content/images/pothi/back.webp); else the drawn one in the CSS. */
const back = imageFor('pothi/back');
const backStyle = back ? { backgroundImage: `url("${back}")` } : undefined;

/** Writes a candidate leaf into the hidden measuring box, with the same markup as `LeafText`. */
function measure(box: HTMLElement, tale: Tale, leaf: Leaf, index: number): boolean {
  const flow = document.createElement('div');
  flow.className = 'pothi-flow';
  if (index === 0) {
    const title = flow.appendChild(document.createElement('h2'));
    title.className = 'pothi-tale';
    title.textContent = tale.title;
  }
  for (const piece of leaf) {
    const p = flow.appendChild(document.createElement('p'));
    p.className = 'pothi-p';
    let text = piece.text;
    let start = piece.start;
    const letter = piece.paragraph === 0 && piece.start === 0 ? initialLength(text) : 0;
    if (letter > 0) {
      const initial = p.appendChild(document.createElement('span'));
      initial.className = 'pothi-initial';
      initial.textContent = text.slice(0, letter);
      text = text.slice(letter);
      start += letter;
    }
    let at = start;
    for (const run of runsOf(text, start, tale.marks[piece.paragraph])) {
      let into: HTMLElement = p;
      if (run.kind) {
        into = p.appendChild(document.createElement('span'));
        into.className = `pothi-mark--${run.kind}`;
      }
      for (const segment of glossSegments(run.text, at, tale.glosses?.[piece.paragraph])) {
        let inside: HTMLElement = into;
        if (segment.meaning) {
          // the same box as `Gloss`: the word, then its note (which takes no room in the flow)
          const gloss = into.appendChild(document.createElement('span'));
          gloss.className = 'pothi-gloss';
          inside = gloss.appendChild(document.createElement('span'));
          inside.className = 'pothi-gloss-word';
          const note = gloss.appendChild(document.createElement('span'));
          note.className = 'pothi-gloss-note';
          note.textContent = segment.meaning;
        }
        aroundDandas(segment.text).forEach((part, i) => {
          if (i % 2 === 0) inside.append(part);
          else {
            const danda = inside.appendChild(document.createElement('span'));
            danda.className = 'pothi-danda';
            danda.textContent = part;
          }
        });
      }
      at += run.text.length;
    }
  }
  const interlude = interludeAfter(tale, leaf);
  if (interlude) appendInterlude(flow, interlude);
  if (endsTale(tale, leaf)) {
    appendInterlude(flow, 'end');
    const end = flow.appendChild(document.createElement('p'));
    end.className = 'pothi-end';
    end.appendChild(document.createElement('a')).textContent = tale.next.label;
    if (tale.onShare) {
      const share = flow.appendChild(document.createElement('p'));
      share.className = 'pothi-end pothi-end-share';
      const button = share.appendChild(document.createElement('button'));
      button.className = 'pothi-end-share-button';
      button.textContent = tale.answer !== undefined ? shareUi.askSomeone : shareUi.sendSomeone;
    }
  }
  box.replaceChildren(flow);
  return flow.offsetHeight <= box.clientHeight;
}

interface PagedLeavesProps {
  tale: Tale;
  fonts: number;
  position: Position;
  onPosition: (position: Position) => void;
  /** Called when no sensible leaf can be cut at this size; the reader then scrolls. */
  onCannotFit: () => void;
  tools: ReactNode;
  onShow: (paragraph: number) => void;
}

interface Turn {
  from: number;
  to: number;
  key: number;
}

export function PagedLeaves({ tale, fonts, position, onPosition, onCannotFit, tools, onShow }: PagedLeavesProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [leaves, setLeaves] = useState<Leaf[] | null>(null);
  const [turn, setTurn] = useState<Turn | null>(null);
  const turns = useRef(0);
  // A turn that is waiting for the next picture; further taps are ignored meanwhile.
  const waiting = useRef<symbol | null>(null);
  useEffect(() => () => void (waiting.current = null), [leaves, position]);

  useEffect(() => {
    if (back) preload(back);
  }, []);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const box = measureRef.current;
    if (!fonts || !wrap || !box) return;
    let size = '';
    const cut = () => {
      const next = `${wrap.clientWidth}x${box.clientWidth}x${box.clientHeight}`;
      if (next === size) return;
      size = next;
      const lineHeight = parseFloat(getComputedStyle(box).lineHeight) || 0;
      const tooSmall = box.clientHeight > 0 && box.clientHeight < MIN_LINES * lineHeight;
      // a new scene starts a new leaf, and so does the answer to the riddle: the turn is the pause
      const breaks = new Set(tale.scenes.map((scene) => scene.start));
      if (tale.answer !== undefined) breaks.add(tale.answer);
      const result = tooSmall ? null : paginate(tale.paragraphs, (leaf, index) => measure(box, tale, leaf, index), breaks);
      box.replaceChildren();
      setTurn(null);
      if (result) setLeaves(result);
      else onCannotFit();
    };
    cut();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(cut);
    observer.observe(wrap);
    observer.observe(box);
    return () => observer.disconnect();
  }, [fonts, tale, onCannotFit]);

  const count = leaves?.length ?? 0;
  const index = leaves ? leafOf(leaves, position) : 0;

  const go = useCallback(
    (step: 1 | -1) => {
      if (!leaves || waiting.current) return;
      const to = index + step;
      if (to < 0 || to >= leaves.length) return;
      const show = () => {
        setTurn(matches('(prefers-reduced-motion: reduce)') ? null : { from: index, to, key: ++turns.current });
        announceTurn();
        onPosition({ paragraph: leaves[to][0].paragraph, offset: leaves[to][0].start });
      };
      // the leaf lifts only once the picture beneath it can be drawn, so no blank page shows
      const pending = waitForScene(sceneAt(tale.scenes, leaves[to][0].paragraph));
      if (!pending) return show();
      const ticket = Symbol();
      waiting.current = ticket;
      void pending.then(() => {
        if (waiting.current !== ticket) return;
        waiting.current = null;
        show();
      });
    },
    [leaves, index, onPosition, tale.scenes],
  );

  // A fallback for the end of the turn, in case the animation event never arrives (a hidden tab, for one).
  useEffect(() => {
    if (!turn) return;
    const timer = window.setTimeout(() => setTurn(null), TURN_MS + 150);
    return () => window.clearTimeout(timer);
  }, [turn]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const onButton = event.target instanceof Element && event.target.closest('button, a, input, summary, .pothi-gloss');
      if (event.target instanceof HTMLInputElement) return;
      let step: 1 | -1;
      if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(event.key)) step = 1;
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(event.key)) step = -1;
      else if (event.key === ' ' && !onButton) step = event.shiftKey ? -1 : 1;
      else return;
      event.preventDefault();
      go(step);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  // Swipe left or up for the next leaf (a pothi leaf is lifted upwards); a tap turns by the side that was tapped.
  const down = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = (event: PointerEvent) => {
    // Links, buttons and the review notes keep their own taps.
    if (event.target instanceof Element && event.target.closest('a, button, .pothi-review, .pothi-gloss')) return;
    if (tapClosedNote(event)) return;
    down.current = event.isPrimary && event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
  };
  const onPointerUp = (event: PointerEvent) => {
    const from = down.current;
    down.current = null;
    if (!from) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    const distance = Math.max(Math.abs(dx), Math.abs(dy));
    if (distance >= 40) {
      if (event.pointerType === 'mouse') return;
      go((Math.abs(dx) > Math.abs(dy) ? dx : dy) < 0 ? 1 : -1);
    } else if (distance < 10 && !window.getSelection()?.toString()) {
      const rect = event.currentTarget.getBoundingClientRect();
      go(event.clientX - rect.left < rect.width * 0.34 ? -1 : 1);
    }
  };

  // The leaf on show decides the mood of the room.
  const paragraph = leaves?.[index]?.[0].paragraph;
  useEffect(() => {
    if (paragraph !== undefined) onShow(paragraph);
  }, [paragraph, onShow]);

  const first = (i: number) => leaves?.[i]?.[0].paragraph ?? position.paragraph;
  const content = (i: number) => leaves?.[i] && <LeafText tale={tale} leaf={leaves[i]} index={i} />;
  // Going on, the old leaf lifts away above the new one; going back, the earlier leaf comes down over the current one.
  const forward = turn !== null && turn.to > turn.from;
  const under = turn && !forward ? turn.from : index;
  const lifted = turn && (forward ? turn.from : turn.to);
  const number = (n: number) => n.toLocaleString('hi-IN-u-nu-deva');

  return (
    <div className="pothi-leafwrap" ref={wrapRef}>
      <div
        className="pothi-leaf pothi-leaf--pages"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (down.current = null)}
      >
        <Sheet tale={tale} paragraph={first(under)}>
          {content(under)}
        </Sheet>
        {turn && lifted !== null && (
          <div
            key={turn.key}
            className={forward ? 'pothi-turn pothi-turn--next' : 'pothi-turn pothi-turn--previous'}
            onAnimationEnd={() => setTurn(null)}
          >
            <div className="pothi-face">
              <Sheet tale={tale} paragraph={first(lifted)} decorative>
                {content(lifted)}
              </Sheet>
            </div>
            <div className="pothi-face pothi-face--back" style={backStyle} />
          </div>
        )}
      </div>
      <div className="pothi-measure" aria-hidden="true">
        <div className="pothi-text" ref={measureRef} />
      </div>
      <div className="pothi-tools">
        {tools}
        <div className="pothi-pager">
          <button type="button" className="pothi-button" aria-label={pothiUi.previousLeaf} disabled={index <= 0} onClick={() => go(-1)}>
            <Icon name="previous" />
          </button>
          <p className="pothi-number">
            {count > 0 && (
              <>
                <span aria-hidden="true">
                  {number(index + 1)} / {number(count)}
                </span>
                <span className="pothi-hidden" role="status">
                  {pothiUi.leafStatus(number(index + 1), number(count))}
                </span>
              </>
            )}
          </p>
          <button type="button" className="pothi-button" aria-label={pothiUi.nextLeaf} disabled={index >= count - 1} onClick={() => go(1)}>
            <Icon name="next" />
          </button>
        </div>
      </div>
    </div>
  );
}
