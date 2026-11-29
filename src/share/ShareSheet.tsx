import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { shareUi } from '../i18n/hi';
import { copyLink, SHARE_TARGETS, type ShareItem } from './share';

/** A sheet of ways to send a link: the phone's own share sheet where there is one, popular apps, or a copied link. */
export function ShareSheet({ item, onClose }: { item: ShareItem; onClose: () => void }) {
  const dialog = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState(false);
  const native = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    return () => before?.focus?.();
  }, []);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const onKeyDown = (event: KeyboardEvent) => {
    // keys belong to the sheet while it is open: the leaf behind must not turn
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'Tab') {
      const items = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button, a[href]') ?? []);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  const shareNative = async () => {
    try {
      await navigator.share({ title: item.title, text: item.text, url: item.url });
      onClose();
    } catch {
      // the reader closed the phone's sheet: stay here
    }
  };

  return (
    <div className="pothi-panel-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="pothi-panel pothi-share"
        role="dialog"
        aria-modal="true"
        aria-label={shareUi.title}
        ref={dialog}
        onKeyDown={onKeyDown}
      >
        <header className="pothi-panel-head">
          <h2>{shareUi.title}</h2>
          <button type="button" ref={closeButton} className="pothi-panel-close" onClick={onClose}>
            {shareUi.close}
          </button>
        </header>
        <blockquote className="pothi-share-message">
          {item.text.split('\n').map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p className="pothi-share-url">{item.url}</p>
        </blockquote>
        {native && (
          <button type="button" className="pothi-open pothi-share-native" onClick={() => void shareNative()}>
            {shareUi.native}
          </button>
        )}
        <ul className="pothi-share-targets">
          {SHARE_TARGETS.map((target) => (
            <li key={target.id}>
              <a
                className="pothi-choice"
                data-target={target.id}
                href={target.href(item)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => window.setTimeout(onClose, 0)}
              >
                {target.label}
              </a>
            </li>
          ))}
          <li>
            <button
              type="button"
              className="pothi-choice pothi-share-copy"
              onClick={() => void copyLink(item.url).then(setCopied)}
            >
              {copied ? `✓ ${shareUi.copied}` : shareUi.copy}
            </button>
          </li>
        </ul>
        <p className="pothi-hidden" role="status">
          {copied ? shareUi.copied : ''}
        </p>
      </div>
    </div>
  );
}
