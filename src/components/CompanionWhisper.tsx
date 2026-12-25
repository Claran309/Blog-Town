import type { CSSProperties } from 'react';
import type { TownCompanionMeta } from '../data/town-companions';
import type { SceneAnchor } from '../scene/brick-town/types';

export type CompanionWhisperProps = {
  companion: TownCompanionMeta;
  quoteIndex: number;
  anchor?: SceneAnchor;
  visible: boolean;
  onNextQuote: () => void;
  onNextCompanion: () => void;
  onClose: () => void;
};

export default function CompanionWhisper({
  companion,
  quoteIndex,
  anchor,
  visible,
  onNextQuote,
  onNextCompanion,
  onClose,
}: CompanionWhisperProps) {
  const quotes = companion.quotes;
  const safeIndex = quotes.length > 0 ? ((quoteIndex % quotes.length) + quotes.length) % quotes.length : 0;
  const quote = quotes[safeIndex] ?? '';

  const style: CSSProperties & Record<string, string | number> = {
    '--companion-accent': companion.accent,
  };

  if (typeof window !== 'undefined' && anchor && Number.isFinite(anchor.x) && Number.isFinite(anchor.y)) {
    const cardWidth = 320;
    const margin = 16;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const preferRight = anchor.x + 28 + cardWidth <= vw - margin;
    const rawLeft = preferRight ? anchor.x + 28 : anchor.x - cardWidth - 28;
    const clampedLeft = Math.max(margin, Math.min(rawLeft, vw - cardWidth - margin));
    const clampedTop = Math.max(78, Math.min(anchor.y - 84, vh - 216));
    style.left = clampedLeft;
    style.top = clampedTop;
  }

  return (
    <aside
      className={`companion-whisper ${visible ? 'is-visible' : ''} ${anchor ? 'is-anchored' : ''}`}
      style={style}
      role="region"
      aria-label={`${companion.name}的话`}
      aria-hidden={!visible}
      inert={!visible}
    >
      <div className="companion-whisper-head">
        <span className="companion-whisper-name">
          <i className="companion-whisper-dot" aria-hidden="true" />
          <span>{companion.name}</span>
        </span>
        <button
          type="button"
          className="companion-whisper-close"
          aria-label="关闭轻语"
          onClick={onClose}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>

      <p className="companion-whisper-quote" aria-live="polite">
        <span key={`${companion.id}:${safeIndex}`} className="companion-whisper-quote-text">
          「{quote}」
        </span>
      </p>

      <div className="companion-whisper-actions">
        <button type="button" className="companion-whisper-btn" onClick={onNextQuote}>
          再听一句
        </button>
        <button type="button" className="companion-whisper-btn is-neighbor" onClick={onNextCompanion}>
          隔壁 →
        </button>
      </div>
    </aside>
  );
}
