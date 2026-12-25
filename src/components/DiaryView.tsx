import { useEffect, useMemo, useRef } from 'react';
import type { SceneAnchor } from '../scene/brick-town/types';
import { groupDiaryByMonth, sortedDiaryEntries, type DiaryEntry } from '../data/town-diary';
import type { LightboxImage } from './ImageLightbox';
import { DiaryMediaList } from './MediaWidgets';

const formatFullDate = (value: string) => {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return value;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const handleInternalClick = (event: React.MouseEvent<HTMLAnchorElement>, action: () => void) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  action();
};

const isUsableAnchor = (anchor?: SceneAnchor): anchor is SceneAnchor =>
  Boolean(anchor && Number.isFinite(anchor.x) && Number.isFinite(anchor.y));

const clampAnchor = (anchor: SceneAnchor): SceneAnchor => ({
  x: Math.min(Math.max(anchor.x, 12), window.innerWidth - 12),
  y: Math.min(Math.max(anchor.y, 12), window.innerHeight - 12),
});

const ArrowIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
    <path d="M5 12h13M13 7l5 5-5 5" />
  </svg>
);

const BackIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
    <path d="M19 12H6M11 6l-6 6 6 6" />
  </svg>
);

const CloseIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

export function DiaryTag({
  entry,
  anchor: rawAnchor,
  single,
  count,
  onNavigateDiary,
}: {
  entry?: DiaryEntry;
  anchor?: SceneAnchor;
  single?: boolean;
  count: number;
  onNavigateDiary: (entryId?: string) => void;
}) {
  if (!isUsableAnchor(rawAnchor)) return null;
  const anchor = clampAnchor(rawAnchor);
  if (!entry && !single) return null;
  const flip = anchor.x + 264 + 16 > window.innerWidth;

  return (
    <div
      className={`town-tooltip town-diary-tag ${flip ? 'is-flipped' : ''}`}
      style={{ left: anchor.x, top: anchor.y }}
    >
      {single ? (
        <>
          <div className="tooltip-meta">
            <span>NOTICE BOARD</span>
            <span>{String(count).padStart(2, '0')} NOTES</span>
          </div>
          <strong>小镇布告栏</strong>
          <p>几句话记录当下。点开看看最近写了什么。</p>
          <a
            href="/diary/"
            onClick={(event) => handleInternalClick(event, () => onNavigateDiary())}
          >
            进入短日记 <ArrowIcon />
          </a>
        </>
      ) : (
        <>
          <div className="tooltip-meta">
            <span>{formatFullDate(entry!.date)}</span>
            <span>{entry!.mood ?? '短日记'}</span>
          </div>
          <strong>{entry!.content}</strong>
          <a
            href={`/diary/#${entry!.id}`}
            onClick={(event) => handleInternalClick(event, () => onNavigateDiary(entry!.id))}
          >
            打开这条日记 <ArrowIcon />
          </a>
        </>
      )}
    </div>
  );
}

export function DiaryReadingCard({
  entry,
  index,
  total,
  anchor,
  onPrev,
  onNext,
  onClose,
  onOpenDiaryPage,
  onOpenImage,
}: {
  entry: DiaryEntry;
  index: number;
  total: number;
  anchor?: SceneAnchor;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onOpenDiaryPage: (entryId: string) => void;
  onOpenImage?: (image: LightboxImage) => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const mountedAt = useRef(performance.now());

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (document.querySelector('.image-lightbox-backdrop')) return;
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key === 'ArrowLeft') onPrev();
      if (event.key === 'ArrowRight') onNext();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (performance.now() - mountedAt.current < 250) return;
      const target = event.target as Element | null;
      if (target?.closest('.image-lightbox-backdrop')) return;
      if (!panelRef.current?.contains(target)) onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [onClose, onNext, onPrev]);

  const isMobileViewport = typeof window !== 'undefined' && window.innerWidth <= 720;
  const cardWidth = typeof window !== 'undefined' ? Math.min(430, window.innerWidth - 24) : 430;
  const usable = !isMobileViewport && isUsableAnchor(anchor);
  const safeAnchor = usable ? clampAnchor(anchor) : undefined;
  const left = safeAnchor
    ? Math.min(Math.max(safeAnchor.x, cardWidth / 2 + 12), window.innerWidth - cardWidth / 2 - 12)
    : undefined;
  const cardHeight = 320;
  const spaceAbove = safeAnchor ? safeAnchor.y - 72 : 0;
  const above = safeAnchor ? spaceAbove > cardHeight + 40 : false;
  const top = safeAnchor
    ? above
      ? Math.max(76, safeAnchor.y - 18)
      : Math.min(window.innerHeight - 40, safeAnchor.y + 18)
    : undefined;
  const placementClass = isMobileViewport
    ? 'is-mobile-pinned'
    : !safeAnchor
      ? 'is-centered'
      : above
        ? 'is-above'
        : 'is-below';

  return (
    <div
      className={`diary-reading-card ${placementClass}`}
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-label="短日记内容"
      style={safeAnchor && left !== undefined && top !== undefined ? { left, top } : undefined}
    >
      <div className="diary-reading-head">
        <div className="diary-reading-meta">
          <span>{formatFullDate(entry.date)}</span>
          {entry.location && <span>{entry.location}</span>}
          {entry.mood && <em>{entry.mood}</em>}
        </div>
        <button type="button" className="diary-reading-close" aria-label="关闭" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>

      <p className="diary-reading-text">{entry.content}</p>

      {entry.images && entry.images.length > 0 && (
        <div className="diary-reading-images">
          {entry.images.map((image) => (
            <a
              key={image.src}
              href={image.src}
              target="_blank"
              rel="noreferrer noopener"
              onClick={(event) => {
                if (!onOpenImage || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onOpenImage({ src: image.src, alt: image.alt });
              }}
            >
              <img
                src={image.src}
                alt={image.alt}
                loading="lazy"
                decoding="async"
                width={image.width}
                height={image.height}
              />
            </a>
          ))}
        </div>
      )}

      {(entry.videos?.length || entry.audios?.length) && (
        <div className="diary-reading-media">
          <DiaryMediaList videos={entry.videos} audios={entry.audios} compact />
        </div>
      )}

      <div className="diary-reading-actions">
        <button type="button" onClick={onPrev} disabled={index <= 0} aria-label="上一条">
          <BackIcon />
          <span>上一条</span>
        </button>
        <span className="diary-reading-count">
          {index + 1} / {total}
        </span>
        <button type="button" onClick={onNext} disabled={index >= total - 1} aria-label="下一条">
          <span>下一条</span>
          <ArrowIcon />
        </button>
      </div>

      <a
        className="diary-reading-open"
        href={`/diary/#${entry.id}`}
        onClick={(event) => handleInternalClick(event, () => onOpenDiaryPage(entry.id))}
      >
        打开日记页 <ArrowIcon />
      </a>
    </div>
  );
}

export default function DiaryView({
  hash,
  diaryMode,
  onChooseMode,
  onOpenImage,
}: {
  hash?: string;
  diaryMode: 'district' | 'single';
  onChooseMode: (mode: 'district' | 'single') => void;
  onOpenImage?: (image: LightboxImage) => void;
}) {
  const entries = useMemo(() => sortedDiaryEntries(), []);
  const groups = useMemo(() => groupDiaryByMonth(entries), [entries]);

  useEffect(() => {
    const id = (hash ?? window.location.hash).replace('#', '');
    if (!id) return;
    const frame = window.requestAnimationFrame(() => {
      const element = document.getElementById(id);
      const root = document.querySelector<HTMLElement>('.main-scroll');
      if (!element || !root) return;
      const top = root.scrollTop + element.getBoundingClientRect().top - root.getBoundingClientRect().top - 96;
      root.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [hash]);

  return (
    <section className="diary-page">
      <header className="diary-head">
        <div className="diary-head-top">
          <span className="section-eyebrow">TOWN NOTICE BOARD · {String(entries.length).padStart(2, '0')} NOTES</span>
          <div className="diary-mode-row">
            <span className="diary-mode-label">小镇里的样子</span>
            <div className="diary-mode-switch" role="group" aria-label="短日记在镇上的显示方式">
              <button
                type="button"
                className={diaryMode === 'district' ? 'is-active' : ''}
                aria-pressed={diaryMode === 'district'}
                onClick={() => onChooseMode('district')}
              >
                街区
              </button>
              <button
                type="button"
                className={diaryMode === 'single' ? 'is-active' : ''}
                aria-pressed={diaryMode === 'single'}
                onClick={() => onChooseMode('single')}
              >
                单板
              </button>
            </div>
          </div>
        </div>
        <h1>短日记</h1>
        <p>几句话记录当下。它们不占文章建筑，也不会出现在档案和 RSS 里。</p>
      </header>

      <div className="diary-layout">
        <nav className="diary-months" aria-label="按月份浏览">
          {groups.map((group) => (
            <a
              key={group.key}
              href={`#diary-${group.key}`}
              onClick={(event) =>
                handleInternalClick(event, () => {
                  const element = document.getElementById(`diary-${group.key}`);
                  const root = document.querySelector<HTMLElement>('.main-scroll');
                  if (!element || !root) return;
                  const top =
                    root.scrollTop + element.getBoundingClientRect().top - root.getBoundingClientRect().top - 96;
                  root.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
                })
              }
            >
              <span>{group.label}</span>
              <b>{String(group.entries.length).padStart(2, '0')}</b>
            </a>
          ))}
        </nav>

        <div className="diary-timeline">
          {groups.map((group) => (
            <section className="diary-month" id={`diary-${group.key}`} key={group.key}>
              <h2>{group.label}</h2>
              {group.entries.map((entry) => (
                <article className="diary-card" id={entry.id} key={entry.id}>
                  <div className="diary-meta">
                    <time dateTime={entry.date}>{formatFullDate(entry.date)}</time>
                    {entry.location && <span className="diary-location">{entry.location}</span>}
                    {entry.mood && <em className="diary-mood">{entry.mood}</em>}
                  </div>
                  <p className="diary-card-text">{entry.content}</p>
                  {entry.images && entry.images.length > 0 && (
                    <div className={`diary-images count-${Math.min(entry.images.length, 3)}`}>
                      {entry.images.map((image) => (
                        <a
                          key={image.src}
                          href={image.src}
                          target="_blank"
                          rel="noreferrer noopener"
                          onClick={(event) => {
                            if (!onOpenImage || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                            event.preventDefault();
                            onOpenImage({ src: image.src, alt: image.alt });
                          }}
                        >
                          <img
                            src={image.src}
                            alt={image.alt}
                            loading="lazy"
                            decoding="async"
                            width={image.width}
                            height={image.height}
                          />
                        </a>
                      ))}
                    </div>
                  )}
                  {(entry.videos?.length || entry.audios?.length) && (
                    <div className="diary-card-media">
                      <DiaryMediaList videos={entry.videos} audios={entry.audios} />
                    </div>
                  )}
                </article>
              ))}
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}
