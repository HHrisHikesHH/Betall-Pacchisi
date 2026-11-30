import { pothiUi } from '../i18n/hi';
import { imageFor } from '../scene/images';

/** The opening painting, when it exists: content/images/shared/cover.webp (1920 × 1080, figures on the left). */
export const COVER_KEY = 'shared/cover';
/** The painted top board, when it exists: content/images/pothi/front.webp (cropped to the board, title lettered on it).
 * It replaces the drawn one, and the title and subtitle are then only read out, not written over it. */
export const BOARD_KEY = 'pothi/front';

const GOLD = '#d9b45c';
const GOLD_PALE = '#f0d894';
const HOLES = [150, 950];
const PETALS = Array.from({ length: 16 }, (_, i) => i * 22.5);

/** The top board of the pothi, drawn: lacquered wood, gold rules, a lotus-bud border, two string holes and the cord. */
function Board() {
  return (
    <svg className="pothi-board-art" viewBox="0 0 1100 500" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="pothi-lacquer" cx="0.5" cy="0.42" r="0.75">
          <stop offset="0" stopColor="#a83221" />
          <stop offset="0.65" stopColor="#8a2216" />
          <stop offset="1" stopColor="#5a120c" />
        </radialGradient>
        <pattern id="pothi-buds" width="40" height="40" patternUnits="userSpaceOnUse" x="30" y="30">
          <path d="M20 7C27 14 27 22 20 27C13 22 13 14 20 7Z" fill={GOLD} />
          <path d="M20 31C16 25 9 23 5 26C8 31 14 33 20 31ZM20 31C24 25 31 23 35 26C32 31 26 33 20 31Z" fill={GOLD} opacity="0.75" />
          <circle cx="0" cy="10" r="2.2" fill={GOLD_PALE} opacity="0.7" />
          <circle cx="40" cy="10" r="2.2" fill={GOLD_PALE} opacity="0.7" />
        </pattern>
      </defs>
      <rect width="1100" height="500" rx="8" fill="url(#pothi-lacquer)" />
      <rect x="30" y="30" width="1040" height="440" fill="#48100b" />
      <rect x="30" y="30" width="1040" height="40" fill="url(#pothi-buds)" />
      <rect x="30" y="430" width="1040" height="40" fill="url(#pothi-buds)" />
      <rect x="30" y="70" width="40" height="360" fill="url(#pothi-buds)" />
      <rect x="1030" y="70" width="40" height="360" fill="url(#pothi-buds)" />
      <rect x="70" y="70" width="960" height="360" fill="url(#pothi-lacquer)" />
      <g fill="none" stroke={GOLD}>
        <rect x="14" y="14" width="1072" height="472" rx="3" strokeWidth="4" />
        <rect x="28" y="28" width="1044" height="444" strokeWidth="1.5" />
        <rect x="70" y="70" width="960" height="360" strokeWidth="4" />
        <rect x="82" y="82" width="936" height="336" strokeWidth="1.2" />
      </g>
      {HOLES.map((x) => (
        <g key={x}>
          <path d={`M${x} 0V500`} stroke="#2c0804" strokeWidth="17" opacity="0.35" transform="translate(5 0)" />
          <path d={`M${x} 0V500`} stroke="#e0a238" strokeWidth="13" />
          <path d={`M${x} 0V500`} stroke="#8d5a14" strokeWidth="13" strokeDasharray="3 7" opacity="0.8" />
          <g transform={`translate(${x} 250)`}>
            <circle r="52" fill="#48100b" stroke={GOLD} strokeWidth="2.5" />
            {PETALS.map((angle) => (
              <path key={angle} d="M0 -48C8 -39 7 -30 0 -23C-7 -30 -8 -39 0 -48Z" fill={GOLD} transform={`rotate(${angle})`} />
            ))}
            <circle r="21" fill="#1d0603" stroke={GOLD_PALE} strokeWidth="3" />
            {/* the knot that keeps the leaves together */}
            <ellipse rx="15" ry="11" fill="#e0a238" />
            <path d="M-11 -5C-3 2 3 2 11 -5M-11 5C-3 -2 3 -2 11 5" stroke="#8d5a14" strokeWidth="2.5" fill="none" />
          </g>
        </g>
      ))}
    </svg>
  );
}

/** A clay diya. Its flame and its light flicker (CSS), unless the reader asks for less motion. */
function Lamp() {
  return (
    <div className="pothi-lamp" aria-hidden="true">
      <svg viewBox="0 0 80 60" focusable="false">
        <defs>
          <radialGradient id="pothi-flame" cx="0.5" cy="0.7" r="0.6">
            <stop offset="0" stopColor="#fff6d0" />
            <stop offset="0.45" stopColor="#ffc24a" />
            <stop offset="1" stopColor="#e2591c" />
          </radialGradient>
        </defs>
        <g className="pothi-flame">
          <path d="M40 6C47 18 49 27 40 34C31 27 33 18 40 6Z" fill="url(#pothi-flame)" />
        </g>
        <path d="M8 36C18 37 30 38 40 38C50 38 62 37 72 36C70 47 57 55 40 55C23 55 10 47 8 36Z" fill="#8a3b1b" />
        <path d="M8 36C18 37 30 38 40 38C50 38 62 37 72 36C62 41 18 41 8 36Z" fill="#c9692f" />
        <path d="M18 46C28 50 52 50 62 46" stroke="#5a2410" strokeWidth="2" fill="none" />
      </svg>
    </div>
  );
}

interface CoverProps {
  title: string;
  subtitle: string;
  /** A large line, then a smaller one. */
  hook?: string[];
  /** While opening, the cover is only a picture lifting away over the first leaf. */
  opening: boolean;
  onOpen: () => void;
  onOpened: () => void;
}

export function Cover({ title, subtitle, hook, opening, onOpen, onOpened }: CoverProps) {
  const Title = opening ? 'div' : 'h1';
  const painting = imageFor(COVER_KEY);
  const board = imageFor(BOARD_KEY);
  const [large, ...small] = hook ?? [];
  return (
    <div
      className={`pothi-cover pothi-night${painting ? ' pothi-night--painted' : ''}${opening ? ' pothi-cover--opening' : ''}`}
      aria-hidden={opening || undefined}
      inert={opening}
      onAnimationEnd={(event) => {
        if (opening && event.target === event.currentTarget) onOpened();
      }}
    >
      {painting ? (
        <>
          <img className="pothi-night-art" src={painting} alt="" draggable={false} />
        </>
      ) : (
        <div className="pothi-night-sky" aria-hidden="true" />
      )}
      {(painting || board) && <p className="pothi-credit pothi-night-credit">{pothiUi.aiCredit}</p>}
      <div className="pothi-cover-column">
        <div className="pothi-bundle">
          <div className="pothi-under" />
          <div className={board ? 'pothi-lid pothi-lid--painted' : 'pothi-lid'}>
            {board ? <img className="pothi-board-art" src={board} alt="" draggable={false} decoding="sync" /> : <Board />}
            <div className={board ? 'pothi-sr' : 'pothi-board-words'}>
              <Title className="pothi-board-title">{title}</Title>
              <p className="pothi-board-subtitle">{subtitle}</p>
            </div>
          </div>
          <Lamp />
        </div>
        {large && (
          <p className="pothi-hook">
            <span className="pothi-hook-large">{large}</span>
            {small.map((line) => (
              <span key={line} className="pothi-hook-small">
                {line}
              </span>
            ))}
          </p>
        )}
        <button type="button" className="pothi-open" onClick={onOpen}>
          {pothiUi.open}
        </button>
      </div>
    </div>
  );
}
