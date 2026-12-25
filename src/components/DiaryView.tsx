import { useEffect, useMemo } from 'react';
import { groupDiaryByMonth, sortedDiaryEntries } from '../data/town-diary';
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
