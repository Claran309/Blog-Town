import { useEffect, useMemo, useRef } from 'react';
import { siteConfig } from '../config/site';
import { createSiteStats } from '../lib/site-stats';
import { articlePath, type ViewSnapshot } from '../lib/views';
import type { TownPostSummary } from '../scene/brick-town/types';

export type TownChronicleCardProps = {
  posts: TownPostSummary[];
  readPostIds: readonly string[];
  traffic?: ViewSnapshot;
  onOpenPost: (postId: string) => void;
  onPrefetch?: (postId: string) => void;
  onClose: () => void;
};

const handleInternalClick = (event: React.MouseEvent<HTMLAnchorElement>, action: () => void) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  action();
};

export default function TownChronicleCard({
  posts,
  readPostIds,
  traffic,
  onOpenPost,
  onPrefetch,
  onClose,
}: TownChronicleCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeBtnRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key === 'Tab') {
        const card = cardRef.current;
        if (!card) return;
        const focusables = Array.from(
          card.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((element) => element.getClientRects().length > 0);
        if (!focusables.length) {
          event.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (event.shiftKey) {
          if (active === first || !card.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !card.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [onClose]);

  const stats = useMemo(() => createSiteStats(posts), [posts]);

  const readCount = useMemo(() => {
    const validIds = new Set(posts.map((post) => post.id));
    let count = 0;
    for (const id of new Set(readPostIds)) {
      if (validIds.has(id)) count += 1;
    }
    return count;
  }, [posts, readPostIds]);

  const { topPosts, isLiveTraffic } = useMemo(() => {
    if (traffic?.enabled) {
      const scored = posts
        .map((post) => ({
          post,
          views: traffic.views[articlePath(post.id)] ?? 0,
        }))
        .filter((entry) => entry.views > 0)
        .sort((a, b) => b.views - a.views || b.post.wordCount - a.post.wordCount);
      if (scored.length > 0) {
        return {
          isLiveTraffic: true,
          topPosts: scored.slice(0, 3),
        };
      }
    }
    const flagship = [...posts]
      .sort((a, b) => b.wordCount - a.wordCount || +new Date(b.date) - +new Date(a.date))
      .slice(0, 3)
      .map((post) => ({ post, views: 0 }));
    return {
      isLiveTraffic: false,
      topPosts: flagship,
    };
  }, [posts, traffic]);

  const readPercent = posts.length > 0 ? Math.round((readCount / posts.length) * 100) : 0;
  const hasTotals = Boolean(traffic?.enabled && traffic.totals);

  return (
    <div
      className="town-chronicle-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={cardRef}
        className="town-chronicle-card"
        role="dialog"
        aria-modal="true"
        aria-label="镇志迎客碑"
      >
        <header className="town-chronicle-head">
          <div className="town-chronicle-title-wrap">
            <span className="town-chronicle-emblem" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="icon">
                <path d="M7 20h10M8.5 20V8.5a3.5 3.5 0 0 1 7 0V20M10.5 11h3M10.5 14h3M5.5 20h13" />
              </svg>
            </span>
            <div>
              <h2>镇志迎客碑</h2>
              <p>{siteConfig.title} · 积木小镇志</p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="town-chronicle-close"
            aria-label="关闭镇志迎客碑"
            onClick={onClose}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </header>

        <div className="town-chronicle-stats">
          <div className="town-chronicle-stat">
            <span className="town-chronicle-stat-label">建镇天数</span>
            <strong className="town-chronicle-stat-value">
              {stats.days !== undefined ? `${stats.days.toLocaleString()} 天` : '—'}
            </strong>
            <span className="town-chronicle-stat-sub">始于 {siteConfig.launchDate ?? stats.since ?? '2025-10-12'}</span>
          </div>

          <div className="town-chronicle-stat">
            <span className="town-chronicle-stat-label">馆藏字数</span>
            <strong className="town-chronicle-stat-value">{stats.words.toLocaleString()} 字</strong>
            <span className="town-chronicle-stat-sub">共收录 {posts.length} 篇文章</span>
          </div>

          <div className="town-chronicle-stat">
            <span className="town-chronicle-stat-label">累计访客 / 阅读</span>
            <strong className="town-chronicle-stat-value">
              {hasTotals ? `${traffic!.totals!.visitors.toLocaleString()} 人` : '—'}
            </strong>
            <span className="town-chronicle-stat-sub">
              {hasTotals ? `${traffic!.totals!.pageviews.toLocaleString()} 次阅读` : '线上统计中'}
            </span>
          </div>

          <div className="town-chronicle-stat">
            <span className="town-chronicle-stat-label">你的足迹</span>
            <strong className="town-chronicle-stat-value">
              已探索 {readCount} / {posts.length} 篇
            </strong>
            <span className="town-chronicle-stat-sub">
              {readCount > 0 ? `探索进度 ${readPercent}%` : '点开任意建筑留下足迹'}
            </span>
          </div>
        </div>

        {topPosts.length > 0 && (
          <section className="town-chronicle-hot" aria-label="热门地标">
            <div className="town-chronicle-hot-head">
              <span>{isLiveTraffic ? '热门地标 Top 3' : '镇馆长文 Top 3'}</span>
              <small>{isLiveTraffic ? '按累计阅读排行' : '按深度篇幅推荐'}</small>
            </div>
            <div className="town-chronicle-hot-list">
              {topPosts.map(({ post, views }, index) => (
                <a
                  key={post.id}
                  href={`/posts/${encodeURIComponent(post.id)}/`}
                  className="town-chronicle-hot-row"
                  onPointerEnter={() => onPrefetch?.(post.id)}
                  onFocus={() => onPrefetch?.(post.id)}
                  onClick={(event) => handleInternalClick(event, () => onOpenPost(post.id))}
                >
                  <span className="town-chronicle-rank">0{index + 1}</span>
                  <span className="town-chronicle-hot-main">
                    <strong>{post.title}</strong>
                    <small>
                      {post.category} · {isLiveTraffic ? `${views.toLocaleString()} 次阅读` : `${post.wordCount.toLocaleString()} 字`}
                    </small>
                  </span>
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="icon town-chronicle-arrow">
                    <path d="M5 12h13M13 7l5 5-5 5" />
                  </svg>
                </a>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
