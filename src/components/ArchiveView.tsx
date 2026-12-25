import { useMemo, useState } from 'react';
import type { TownPostSummary } from '../scene/brick-town/types';
import { PostMediaPreviewList } from './MediaWidgets';

type SortKey = 'newest' | 'longest';

type Props = {
  posts: TownPostSummary[];
  totalCount: number;
  query: string;
  activeCategory?: string;
  activeTag?: string;
  onOpen: (id: string) => void;
  onPrefetch: (id: string) => void;
  onChooseCategory: (category?: string) => void;
  onChooseTag: (tag?: string) => void;
  onClearFilters: () => void;
};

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

const CalendarIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
    <path d="M7 3v3M17 3v3M4 9h16M5.5 5.5h13A1.5 1.5 0 0 1 20 7v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19V7a1.5 1.5 0 0 1 1.5-1.5Z" />
  </svg>
);

const FolderIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
    <path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4.6l2 2H19a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5v-10Z" />
  </svg>
);

const WordsIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
    <path d="M5 7h14M5 12h14M5 17h9" />
  </svg>
);

const ClockIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 1.8" />
  </svg>
);

const VideoBadgeIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
    <rect x="3.5" y="6" width="12.5" height="12" rx="2" />
    <path d="m16 10 4.5-2.5v9L16 14" />
  </svg>
);

const AudioBadgeIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
    <path d="M9 18V7l10-2v11" />
    <circle cx="6.5" cy="18" r="2.5" />
    <circle cx="16.5" cy="16" r="2.5" />
  </svg>
);

const CloseSmallIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

export default function ArchiveView({
  posts,
  totalCount,
  query,
  activeCategory,
  activeTag,
  onOpen,
  onPrefetch,
  onChooseCategory,
  onChooseTag,
  onClearFilters,
}: Props) {
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const trimmedQuery = query.trim();
  const hasFilters = Boolean(trimmedQuery || activeCategory || activeTag);

  const orderedPosts = useMemo(() => {
    const list = [...posts];
    if (sortBy === 'longest') {
      list.sort((a, b) => b.wordCount - a.wordCount || +new Date(b.date) - +new Date(a.date));
    } else {
      list.sort((a, b) => +new Date(b.date) - +new Date(a.date));
    }
    return list;
  }, [posts, sortBy]);

  return (
    <section className="archive-page">
      <header className="archive-header">
        <span className="section-eyebrow">THE ARCHIVE · {String(totalCount).padStart(2, '0')} NOTES</span>
        <h1>文章档案</h1>
        <p>按时间与主题整理的全部笔记。点击分类或标签即可快速筛选。</p>
      </header>

      <div className="archive-toolbar" role="region" aria-label="文章筛选与排序">
        <div className="archive-toolbar-left">
          <span className="archive-result-count" aria-live="polite">
            {hasFilters ? `已筛选 ${orderedPosts.length} / ${totalCount} 篇` : `共 ${orderedPosts.length} 篇文章`}
          </span>

          {hasFilters && (
            <div className="archive-active-filters">
              {activeCategory && (
                <button
                  type="button"
                  className="archive-filter-chip"
                  onClick={() => onChooseCategory(undefined)}
                  aria-label={`移除分类筛选：${activeCategory}`}
                >
                  <span>分类：{activeCategory}</span>
                  <CloseSmallIcon />
                </button>
              )}
              {activeTag && (
                <button
                  type="button"
                  className="archive-filter-chip"
                  onClick={() => onChooseTag(undefined)}
                  aria-label={`移除标签筛选：#${activeTag}`}
                >
                  <span>#{activeTag}</span>
                  <CloseSmallIcon />
                </button>
              )}
              {trimmedQuery && (
                <span className="archive-filter-chip is-static">搜索：“{trimmedQuery}”</span>
              )}
              <button type="button" className="archive-clear-btn" onClick={onClearFilters}>
                清除全部
              </button>
            </div>
          )}
        </div>

        <div className="archive-sort-switch" role="group" aria-label="排序方式">
          <button
            type="button"
            className={sortBy === 'newest' ? 'is-active' : ''}
            aria-pressed={sortBy === 'newest'}
            onClick={() => setSortBy('newest')}
          >
            最新
          </button>
          <button
            type="button"
            className={sortBy === 'longest' ? 'is-active' : ''}
            aria-pressed={sortBy === 'longest'}
            onClick={() => setSortBy('longest')}
          >
            字数最多
          </button>
        </div>
      </div>

      {orderedPosts.length > 0 ? (
        <div className="archive-cards" aria-live="polite">
          {orderedPosts.map((post) => {
            const href = `/posts/${encodeURIComponent(post.id)}/`;
            const hasVideo = post.mediaTypes?.includes('video');
            const hasAudio = post.mediaTypes?.includes('audio');

            return (
              <article
                key={post.id}
                className={`archive-card ${post.cover ? 'has-cover' : ''}`}
                onPointerEnter={() => onPrefetch(post.id)}
                onFocus={() => onPrefetch(post.id)}
              >
                <div className="archive-card-main">
                  {(post.series || hasVideo || hasAudio) && (
                    <div className="archive-card-badges">
                      {post.series && (
                        <span className="archive-badge is-series">
                          系列 · {post.series}
                          {post.seriesIndex !== undefined ? ` #${post.seriesIndex + 1}` : ''}
                        </span>
                      )}
                      {hasVideo && (
                        <span className="archive-badge is-media">
                          <VideoBadgeIcon />
                          视频
                        </span>
                      )}
                      {hasAudio && (
                        <span className="archive-badge is-media">
                          <AudioBadgeIcon />
                          音频
                        </span>
                      )}
                    </div>
                  )}

                  <h2 className="archive-card-title">
                    <a
                      href={href}
                      onClick={(event) => handleInternalClick(event, () => onOpen(post.id))}
                    >
                      {post.title}
                    </a>
                  </h2>

                  <div className="archive-card-meta">
                    <span className="archive-meta-item" title="发布日期">
                      <CalendarIcon />
                      <time dateTime={post.date}>{formatFullDate(post.date)}</time>
                    </span>
                    <button
                      type="button"
                      className={`archive-meta-item is-clickable ${activeCategory === post.category ? 'is-active' : ''}`}
                      onClick={() => onChooseCategory(activeCategory === post.category ? undefined : post.category)}
                      title={`按分类筛选：${post.category}`}
                    >
                      <FolderIcon />
                      <span>{post.category}</span>
                    </button>
                    <span className="archive-meta-item" title="总字数">
                      <WordsIcon />
                      <span>{post.wordCount.toLocaleString()} 字</span>
                    </span>
                    <span className="archive-meta-item" title="预计阅读时长">
                      <ClockIcon />
                      <span>{post.readingTime} 分钟</span>
                    </span>
                  </div>

                  {post.description && <p className="archive-card-excerpt">{post.description}</p>}

                  {post.tags.length > 0 && (
                    <div className="archive-card-tags" aria-label="文章标签">
                      {post.tags.slice(0, 5).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          className={`archive-tag-pill ${activeTag === tag ? 'is-active' : ''}`}
                          onClick={() => onChooseTag(activeTag === tag ? undefined : tag)}
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  )}

                  {post.media && post.media.length > 0 && (
                    <div className="archive-card-media">
                      <PostMediaPreviewList media={post.media} compact />
                    </div>
                  )}
                </div>

                {post.cover && (
                  <a
                    href={href}
                    className="archive-card-cover"
                    tabIndex={-1}
                    aria-hidden="true"
                    onClick={(event) => handleInternalClick(event, () => onOpen(post.id))}
                  >
                    <img src={post.cover} alt={post.coverAlt ?? ''} loading="lazy" decoding="async" />
                  </a>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="archive-empty">
          <h2>这里暂时没有匹配的文章</h2>
          <p>可以清除当前筛选条件，或者换一个分类与标签再看看。</p>
          {hasFilters && (
            <button type="button" className="archive-empty-action" onClick={onClearFilters}>
              清除全部筛选
            </button>
          )}
        </div>
      )}
    </section>
  );
}
