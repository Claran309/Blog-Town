import { useEffect, useMemo, useRef, useState } from 'react';
import type { TownPostSummary, TownQualityMode, TownWeatherMode } from '../scene/brick-town/types';
import type { TownTourRoute } from '../data/town-relations';

export type TownHudProps = {
  posts: TownPostSummary[];
  activeCategory?: string;
  onCategoryPreview: (category?: string) => void;
  onSelectCategory: (category?: string) => void;
  hoveredPostId?: string;
  onHoverPost: (id?: string) => void;
  onPrefetch: (id: string) => void;
  onOpenArticle: (id: string) => void;
  hasHamlet: boolean;
  hasDiary: boolean;
  hasCompanions: boolean;
  onGlideCenter: () => void;
  onGlideHamlet: () => void;
  onGlideDiary: () => void;
  onGlideCompanions: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetCamera: () => void;
  weatherMode: TownWeatherMode;
  onCycleWeather: () => void;
  qualityMode: TownQualityMode;
  onToggleQuality: () => void;
  tours?: readonly TownTourRoute[];
  activeTourId?: string;
  readPostIds?: readonly string[];
  onSelectTour?: (tourId?: string) => void;
  onNextTourStop?: () => void;
  onCapturePostcard?: () => void;
  postcardBusy?: boolean;
  touchPreviewOpen: boolean;
  ready: boolean;
};

const WEATHER_META: Record<TownWeatherMode, { label: string; shortLabel: string; icon: string }> = {
  auto: {
    label: '天气：自动',
    shortLabel: '自动',
    icon: 'M12 3v2M5.6 5.6l1.4 1.4M18.4 5.6 17 7M9.5 11.5a3.5 3.5 0 1 1 5.6-2.8M7 18h10a3 3 0 0 0 .5-5.95A4.5 4.5 0 0 0 8.8 11 3.5 3.5 0 0 0 7 18Z',
  },
  clear: {
    label: '天气：晴朗',
    shortLabel: '晴朗',
    icon: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z',
  },
  precip: {
    label: '天气：雨雪',
    shortLabel: '雨雪',
    icon: 'M6.5 14.5h11a3.2 3.2 0 0 0 .4-6.37A4.8 4.8 0 0 0 8.4 7.5 3.6 3.6 0 0 0 6.5 14.5ZM8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5',
  },
};

const formatDate = (value: string) => {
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

const HudIcon = ({ d, className = 'icon' }: { d: string; className?: string }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={className}>
    <path d={d} />
  </svg>
);

export default function TownHud({
  posts,
  activeCategory,
  onCategoryPreview,
  onSelectCategory,
  hoveredPostId,
  onHoverPost,
  onPrefetch,
  onOpenArticle,
  hasHamlet,
  hasDiary,
  hasCompanions,
  onGlideCenter,
  onGlideHamlet,
  onGlideDiary,
  onGlideCompanions,
  onZoomIn,
  onZoomOut,
  onResetCamera,
  weatherMode,
  onCycleWeather,
  qualityMode,
  onToggleQuality,
  tours,
  activeTourId,
  readPostIds = [],
  onSelectTour,
  onNextTourStop,
  onCapturePostcard,
  postcardBusy = false,
  touchPreviewOpen,
  ready,
}: TownHudProps) {
  const [recentOpen, setRecentOpen] = useState(false);
  const [tourMenuOpen, setTourMenuOpen] = useState(false);
  const legendRef = useRef<HTMLDivElement>(null);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    posts.forEach((post) => {
      counts.set(post.category, (counts.get(post.category) ?? 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hans-CN'));
  }, [posts]);

  const readSet = useMemo(() => new Set(readPostIds), [readPostIds]);
  const validPostIds = useMemo(() => new Set(posts.map((post) => post.id)), [posts]);
  const availableTours = useMemo(
    () =>
      (tours ?? [])
        .map((route) => {
          const validStops = route.postIds.filter((id) => validPostIds.has(id));
          const readCount = validStops.filter((id) => readSet.has(id)).length;
          return { route, total: validStops.length, readCount };
        })
        .filter((entry) => entry.total > 0),
    [posts, readSet, tours, validPostIds],
  );
  const activeTourEntry = useMemo(
    () => (activeTourId ? availableTours.find((entry) => entry.route.id === activeTourId) : undefined),
    [activeTourId, availableTours],
  );

  const latestPosts = useMemo(() => posts.slice(0, 5), [posts]);
  const weather = WEATHER_META[weatherMode];

  useEffect(() => {
    if (!recentOpen && !tourMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (tourMenuOpen) setTourMenuOpen(false);
        if (recentOpen) {
          setRecentOpen(false);
          onHoverPost(undefined);
        }
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!tourMenuOpen) return;
      const target = event.target;
      if (target instanceof Node && legendRef.current?.contains(target)) return;
      setTourMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [onHoverPost, recentOpen, tourMenuOpen]);

  return (
    <div
      className={`town-hud ${ready ? 'is-ready' : ''} ${touchPreviewOpen ? 'is-touch-preview-open' : ''}`}
      inert={!ready}
      aria-label="小镇交互控制"
    >
      {/* Top-Left: Category District Legend & Curated Tour Routes */}
      {categoryCounts.length > 0 && (
        <div ref={legendRef} className="town-hud-legend" role="region" aria-label="分类街区图例与漫游路线">
          <div className="town-hud-pills">
            <button
              type="button"
              className={`town-hud-pill ${!activeCategory && !activeTourEntry ? 'is-active' : ''}`}
              aria-pressed={!activeCategory && !activeTourEntry}
              onClick={() => {
                onSelectTour?.(undefined);
                onSelectCategory(undefined);
                setTourMenuOpen(false);
              }}
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') onCategoryPreview(undefined);
              }}
            >
              <span>全部</span>
              <b>{posts.length}</b>
            </button>
            {categoryCounts.map(([category, count]) => {
              const isActive = activeCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  className={`town-hud-pill ${isActive ? 'is-active' : ''}`}
                  aria-pressed={isActive}
                  onPointerEnter={(event) => {
                    if (event.pointerType === 'mouse') onCategoryPreview(category);
                  }}
                  onPointerLeave={(event) => {
                    if (event.pointerType === 'mouse') onCategoryPreview(undefined);
                  }}
                  onFocus={() => onCategoryPreview(category)}
                  onBlur={() => onCategoryPreview(undefined)}
                  onClick={() => {
                    onSelectTour?.(undefined);
                    setTourMenuOpen(false);
                    onSelectCategory(isActive ? undefined : category);
                  }}
                >
                  <span>{category}</span>
                  <b>{count}</b>
                </button>
              );
            })}
            {availableTours.length > 0 && onSelectTour && (
              <button
                type="button"
                className={`town-hud-pill town-hud-tour-trigger ${activeTourEntry || tourMenuOpen ? 'is-active' : ''}`}
                aria-expanded={tourMenuOpen}
                aria-haspopup="menu"
                onClick={() => setTourMenuOpen((open) => !open)}
              >
                <HudIcon d="M4 18a2 2 0 1 0 4 0 2 2 0 0 0-4 0Zm12-12a2 2 0 1 0 4 0 2 2 0 0 0-4 0ZM8 18h4a4 4 0 0 0 0-8h-1a3 3 0 0 1 0-6h5" />
                <span>路线</span>
                {activeTourEntry && (
                  <b>
                    {activeTourEntry.readCount}/{activeTourEntry.total}
                  </b>
                )}
              </button>
            )}
          </div>

          {tourMenuOpen && availableTours.length > 0 && onSelectTour && (
            <div className="town-hud-tour-menu" role="menu" aria-label="精选主题漫游路线">
              <div className="town-hud-tour-menu-head">
                <span>精选主题路线</span>
                {activeTourEntry && (
                  <button
                    type="button"
                    className="town-hud-tour-clear"
                    onClick={() => {
                      onSelectTour(undefined);
                      setTourMenuOpen(false);
                    }}
                  >
                    退出路线
                  </button>
                )}
              </div>
              {availableTours.map(({ route, total, readCount }) => {
                const isSelected = route.id === activeTourId;
                return (
                  <button
                    key={route.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    className={`town-hud-tour-item ${isSelected ? 'is-active' : ''}`}
                    onClick={() => {
                      onSelectTour(isSelected ? undefined : route.id);
                      setTourMenuOpen(false);
                    }}
                  >
                    <span className="town-hud-tour-item-top">
                      <strong>{route.label}</strong>
                      <b>
                        {readCount}/{total}
                      </b>
                    </span>
                    <span className="town-hud-tour-item-desc">{route.description}</span>
                  </button>
                );
              })}
            </div>
          )}

          {activeTourEntry && onSelectTour && (
            <div className="town-hud-tour-bar" role="status" aria-label={`当前路线：${activeTourEntry.route.label}`}>
              <span className="town-hud-tour-bar-dot" aria-hidden="true" />
              <strong className="town-hud-tour-bar-title">{activeTourEntry.route.label}</strong>
              <span className="town-hud-tour-bar-progress">
                已读 {activeTourEntry.readCount}/{activeTourEntry.total}
              </span>
              {onNextTourStop && (
                <button type="button" className="town-hud-tour-next" onClick={onNextTourStop}>
                  下一站 →
                </button>
              )}
              <button
                type="button"
                className="town-hud-tour-exit"
                aria-label="退出路线"
                title="退出路线"
                onClick={() => onSelectTour(undefined)}
              >
                <HudIcon d="M6 6l12 12M18 6 6 18" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Bottom-Left: Desktop Collapsible Recent Notes Peek Drawer */}
      {latestPosts.length > 0 && (
        <div className={`town-hud-recent ${recentOpen ? 'is-open' : ''}`} role="region" aria-label="最近更新笔记">
          {recentOpen && (
            <div className="town-hud-recent-card" id="town-hud-recent-panel">
              <div className="town-hud-recent-head">
                <span className="town-hud-recent-title">最近笔记</span>
                <button
                  type="button"
                  className="town-hud-recent-close"
                  aria-label="收起最近笔记"
                  onClick={() => {
                    setRecentOpen(false);
                    onHoverPost(undefined);
                  }}
                >
                  <HudIcon d="m6 9 6 6 6-6" />
                </button>
              </div>
              <div className="town-hud-recent-list">
                {latestPosts.map((post) => (
                  <a
                    key={post.id}
                    href={`/posts/${encodeURIComponent(post.id)}/`}
                    className={`town-hud-recent-row ${hoveredPostId === post.id ? 'is-hovered' : ''}`}
                    onPointerEnter={(event) => {
                      onPrefetch(post.id);
                      if (event.pointerType === 'mouse') onHoverPost(post.id);
                    }}
                    onPointerLeave={(event) => {
                      if (event.pointerType === 'mouse') onHoverPost(undefined);
                    }}
                    onFocus={() => {
                      onPrefetch(post.id);
                      onHoverPost(post.id);
                    }}
                    onBlur={() => onHoverPost(undefined)}
                    onClick={(event) => handleInternalClick(event, () => onOpenArticle(post.id))}
                  >
                    <strong>{post.title}</strong>
                    <span className="town-hud-recent-meta">
                      <span>{formatDate(post.date)}</span>
                      <i aria-hidden="true" />
                      <span>{post.category}</span>
                      <i aria-hidden="true" />
                      <span>{post.wordCount.toLocaleString()} 字</span>
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}
          <button
            type="button"
            className={`town-hud-recent-toggle ${recentOpen ? 'is-open' : ''}`}
            aria-expanded={recentOpen}
            aria-controls="town-hud-recent-panel"
            onClick={() => {
              setRecentOpen((open) => {
                if (open) onHoverPost(undefined);
                return !open;
              });
            }}
          >
            <span className="town-hud-recent-dot" aria-hidden="true" />
            <span>最近更新 · {latestPosts.length} 篇</span>
            <HudIcon d={recentOpen ? 'm6 9 6 6 6-6' : 'm18 15-6-6-6 6'} />
          </button>
        </div>
      )}

      {/* Bottom-Right: Map Control Cluster */}
      <div className="town-hud-controls" role="region" aria-label="视角与场景控制">
        <div className="town-hud-row town-hud-glide-row" role="group" aria-label="快速定位">
          <button type="button" className="town-hud-btn" onClick={onGlideCenter}>
            镇中心
          </button>
          {hasHamlet && (
            <button type="button" className="town-hud-btn" onClick={onGlideHamlet}>
              友邻
            </button>
          )}
          {hasDiary && (
            <button type="button" className="town-hud-btn" onClick={onGlideDiary}>
              短日记
            </button>
          )}
          {hasCompanions && (
            <button type="button" className="town-hud-btn" onClick={onGlideCompanions}>
              伙伴
            </button>
          )}
        </div>

        <div className="town-hud-row town-hud-tool-row">
          <div className="town-hud-group" role="group" aria-label="缩放与复位">
            <button
              type="button"
              className="town-hud-icon-btn"
              aria-label="放大地图"
              title="放大"
              onClick={onZoomIn}
            >
              <HudIcon d="M12 5v14M5 12h14" />
            </button>
            <button
              type="button"
              className="town-hud-icon-btn"
              aria-label="缩小地图"
              title="缩小"
              onClick={onZoomOut}
            >
              <HudIcon d="M5 12h14" />
            </button>
            <button
              type="button"
              className="town-hud-btn town-hud-reset-btn"
              aria-label="复位视角"
              title="复位视角"
              onClick={onResetCamera}
            >
              <HudIcon d="M4 12a8 8 0 1 0 2.3-5.6L4 8.7M4 4.5v4.2h4.2" />
              <span>复位</span>
            </button>
          </div>

          <button
            type="button"
            className={`town-hud-btn town-hud-weather-btn ${weatherMode !== 'auto' ? 'is-active' : ''}`}
            aria-label={`切换天气，当前：${weather.label}`}
            title="点击切换天气模式（自动 / 晴朗 / 雨雪）"
            onClick={onCycleWeather}
          >
            <HudIcon d={weather.icon} />
            <span className="town-hud-weather-full">{weather.label}</span>
            <span className="town-hud-weather-short">{weather.shortLabel}</span>
          </button>

          <button
            type="button"
            className={`town-hud-btn town-hud-quality-btn ${qualityMode === 'high' ? 'is-active' : ''}`}
            aria-pressed={qualityMode === 'high'}
            aria-label={`切换画质，当前：${qualityMode === 'high' ? '高清' : '标准'}`}
            title="切换 3D 渲染画质（标准 / 高清）"
            onClick={onToggleQuality}
          >
            <HudIcon d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3ZM12 12l8-4.5M12 12v9M12 12 4 7.5" />
            <span>{qualityMode === 'high' ? '高清' : '标准'}</span>
          </button>

          {onCapturePostcard && (
            <button
              type="button"
              className="town-hud-btn town-hud-postcard-btn"
              disabled={postcardBusy}
              aria-label="保存当前视角 3D 小镇明信片"
              title="拍下当前视角，生成拍立得小镇明信片"
              onClick={onCapturePostcard}
            >
              <HudIcon d="M4 8.5A2.5 2.5 0 0 1 6.5 6h2l1.2-1.8A1.5 1.5 0 0 1 11 3.5h2a1.5 1.5 0 0 1 1.3.7L15.5 6h2A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-8ZM12 15.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" />
              <span>{postcardBusy ? '生成中…' : '明信片'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
