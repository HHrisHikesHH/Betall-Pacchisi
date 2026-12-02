import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { glossUi } from '../i18n/hi';

/** The pointer event that last closed a note by tapping outside it; the page must not also turn on that tap. */
let closedBy: number | null = null;
export function tapClosedNote(event: { nativeEvent?: Event; timeStamp: number }): boolean {
  return closedBy !== null && closedBy === (event.nativeEvent?.timeStamp ?? event.timeStamp);
}

/**
 * A hard word, dotted underneath. Hovering (or focusing) it shows its meaning in a small tooltip; tapping it, or
 * pressing Enter or Space, opens the meaning as a paper note with a close button. A tap outside, or Escape, closes it.
 */
export function Gloss({ word, meaning, children }: { word: string; meaning: string; children?: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [near, setNear] = useState(false);
  const [place, setPlace] = useState<CSSProperties>();
  const root = useRef<HTMLSpanElement>(null);
  const note = useRef<HTMLSpanElement>(null);
  const shown = open || near;

  // The note is fixed to the screen, so the leaf's edges cannot clip it; it sits over the word, or under it near the top.
  useLayoutEffect(() => {
    const anchor = root.current?.getBoundingClientRect();
    const box = note.current?.getBoundingClientRect();
    if (!shown || !anchor || !box) return setPlace(undefined);
    const margin = 8;
    const left = Math.min(Math.max(anchor.left + anchor.width / 2 - box.width / 2, margin), window.innerWidth - box.width - margin);
    const above = anchor.top - box.height - 6;
    setPlace({ left, top: above >= margin ? above : anchor.bottom + 6 });
  }, [shown, open]);

  useEffect(() => {
    if (!near || open) return;
    const away = () => setNear(false);
    window.addEventListener('scroll', away, true);
    return () => window.removeEventListener('scroll', away, true);
  }, [near, open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (event.target instanceof Node && root.current?.contains(event.target)) return;
      closedBy = event.timeStamp;
      setOpen(false);
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      root.current?.querySelector<HTMLElement>('.pothi-gloss-word')?.focus();
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const onWordKey = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setOpen((now) => !now);
    }
  };

  return (
    <span
      className="pothi-gloss"
      ref={root}
      data-open={open || undefined}
      onPointerEnter={(event: ReactPointerEvent) => event.pointerType === 'mouse' && setNear(true)}
      onPointerLeave={() => setNear(false)}
    >
      <span
        className="pothi-gloss-word"
        role="button"
        tabIndex={0}
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => setOpen((now) => !now)}
        onKeyDown={onWordKey}
        onFocus={(event) => event.currentTarget.matches(':focus-visible') && setNear(true)}
        onBlur={() => setNear(false)}
      >
        {children ?? word}
      </span>
      <span
        className="pothi-gloss-note"
        id={id}
        ref={note}
        style={place}
        data-show={shown || undefined}
        role={open ? 'dialog' : 'tooltip'}
        aria-label={open ? glossUi.meaningOf(word) : undefined}
      >
        <span className="pothi-gloss-meaning">{meaning}</span>
        {open && (
          <button
            type="button"
            className="pothi-gloss-close"
            aria-label={glossUi.close}
            onClick={() => {
              setOpen(false);
              root.current?.querySelector<HTMLElement>('.pothi-gloss-word')?.focus();
            }}
          >
            ×
          </button>
        )}
      </span>
    </span>
  );
}
