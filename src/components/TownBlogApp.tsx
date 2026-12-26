import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SceneAnchor, TownPostSummary, TownSceneHandle } from './TownScene';
import type {
  SearchEntry,
  TownCameraPose,
  TownQualityMode,
  TownSceneProps,
  TownTarget,
  TownWeatherMode,
} from '../scene/brick-town/types';
import type { ArticleSection } from '../lib/markdown';
import TownLoading from './TownLoading';
import TownHud from './TownHud';
import TownChronicleCard from './TownChronicleCard';
import CompanionWhisper from './CompanionWhisper';
import SidebarImage from './SidebarImage';
import { requestTownFonts } from '../lib/town-fonts';
import { loadTownLayout, primeTownLayout } from '../lib/town-layout-client';
import { articlePath, readTownTraffic, type ViewSnapshot } from '../lib/views';
import { composeTownPostcard, downloadBlobOrUrl } from '../lib/postcard';
import {
  TOWN_TOUR_ROUTES,
  getFriendResonancePostIds,
  getRelatedPostIds,
  loadReadPostIds,
  markPostRead,
  type TownTourRoute,
} from '../data/town-relations';
import { updatePageMeta } from './page-meta';
import { useTownNavigation, type MainSurface } from './useTownNavigation';
import { useNewPostIds } from './useNewPostIds';
import { useTownExploration } from './useTownExploration';
import { useColorMode } from './useColorMode';
import { DiaryReadingCard, DiaryTag } from './DiaryOverlays';
import type { LightboxImage } from './ImageLightbox';
import { usePageViews } from './useViewCounts';
import { friendLinks, siteConfig, type FriendLink } from '../config/site';
import type { TownCompanionId, TownLayout } from '../data/town-layout';
import { getTownCompanion, townCompanions } from '../data/town-companions';
import { getSeasonForDate, SEASON_ORDER, SEASON_PROFILES, type Season } from '../data/town-seasons';
import { diaryEntries, sortedDiaryEntries } from '../data/town-diary';

const AboutView = lazy(() => import('./AboutView'));
const ArchiveView = lazy(() => import('./ArchiveView'));
const ArticleView = lazy(() => import('./ArticleView'));
const DiaryView = lazy(() => import('./DiaryView'));
const ImageLightbox = lazy(() => import('./ImageLightbox'));

type SidebarPanel = 'profile' | 'list' | 'categories' | 'category-posts' | 'tags' | 'tag-posts' | 'friends';

type Props = {
  posts: TownPostSummary[];
  layout?: TownLayout;
  initialSurface?: MainSurface;
  initialPostId?: string;
  initialPostContent?: ArticleSection[];
};

const TownScene = lazy(async () => {
  // Fetch the large Babylon runtime in parallel with the React scene wrapper,
  // avoiding a second network waterfall after the wrapper mounts.
  const [component] = await Promise.all([
    import('./TownScene'),
    import('../scene/brick-town/runtime'),
  ]);
  return component;
});

type TownStageProps = TownSceneProps & {
  sceneRef: React.RefObject<TownSceneHandle | null>;
  sortedPosts: TownPostSummary[];
  activeCategory?: string;
  hoveredPostId?: string;
  hoveredPost?: TownPostSummary;
  hoverAnchor?: SceneAnchor;
  touchPost?: TownPostSummary;
  touchPlaceId?: string;
  weatherMode: TownWeatherMode;
  qualityMode: TownQualityMode;
  onCategoryPreview: (category?: string) => void;
  onSelectCategory: (category?: string) => void;
  onHoverPost: (id?: string) => void;
  onPrefetch: (id: string) => void;
  onOpenArticle: (id: string) => void;
  onCycleWeather: () => void;
  tours: readonly TownTourRoute[];
  activeTourId?: string;
  onSelectTour: (tourId?: string) => void;
  onNextTourStop: () => void;
  onCapturePostcard: () => void;
  postcardBusy: boolean;
  onCloseTouchPreview: () => void;
  companionWhisperOpen?: boolean;
  chronicleOpen?: boolean;
  onDismissCompanion?: () => void;
  onSceneReady: () => void;
  onSceneError: () => void;
};

function TownStage({
  sceneRef,
  sortedPosts,
  activeCategory,
  hoveredPostId,
  hoveredPost,
  hoverAnchor,
  touchPost,
  touchPlaceId,
  weatherMode,
  qualityMode,
  onCategoryPreview,
  onSelectCategory,
  onHoverPost,
  onPrefetch,
  onOpenArticle,
  onCycleWeather,
  tours,
  activeTourId,
  onSelectTour,
  onNextTourStop,
  onCapturePostcard,
  postcardBusy,
  onCloseTouchPreview,
  companionWhisperOpen,
  chronicleOpen,
  onDismissCompanion,
  onSceneReady,
  onSceneError,
  ...sceneProps
}: TownStageProps) {
  const [settled, setSettled] = useState(false);
  const settle = () => {
    setSettled(true);
    onSceneReady();
    document.documentElement.dataset.siteReady = 'true';
    void requestTownFonts();
  };
  return (
    <div className="town-stage-wrap">
      <Suspense fallback={null}>
        <TownScene
          {...sceneProps}
          weatherMode={weatherMode}
          qualityMode={qualityMode}
          sceneRef={sceneRef}
          onLoadingStart={() => setSettled(false)}
          onFirstFrame={settle}
          onInitializationError={() => {
            settle();
            onSceneError();
          }}
        />
      </Suspense>
      <TownLoading ready={settled} reducedMotion={sceneProps.reducedMotion} />
      {sceneProps.active !== false && (
        <TownHud
          posts={sortedPosts}
          activeCategory={activeCategory}
          onCategoryPreview={onCategoryPreview}
          onSelectCategory={onSelectCategory}
          hoveredPostId={hoveredPostId}
          onHoverPost={onHoverPost}
          onPrefetch={onPrefetch}
          onOpenArticle={onOpenArticle}
          hasHamlet={Boolean(sceneProps.layout?.hamlet)}
          hasDiary={Boolean(sceneProps.layout?.diary)}
          hasCompanions={Boolean(sceneProps.layout?.companions)}
          onGlideCenter={() => {
            onDismissCompanion?.();
            sceneRef.current?.panToPoint(0, 0, 1.9);
          }}
          onGlideHamlet={() => {
            onDismissCompanion?.();
            const hamlet = sceneProps.layout?.hamlet;
            if (hamlet) sceneRef.current?.panToPoint(hamlet.center.x, hamlet.center.z, 1.65);
          }}
          onGlideDiary={() => {
            onDismissCompanion?.();
            const diary = sceneProps.layout?.diary;
            if (diary) sceneRef.current?.panToPoint(diary.x, diary.z, 1.55);
          }}
          onGlideCompanions={() => {
            onDismissCompanion?.();
            const companions = sceneProps.layout?.companions;
            if (companions) sceneRef.current?.panToPoint(companions.center.x, companions.center.z, 1.72);
          }}
          onZoomIn={() => {
            onDismissCompanion?.();
            sceneRef.current?.zoomBy(0.32);
          }}
          onZoomOut={() => {
            onDismissCompanion?.();
            sceneRef.current?.zoomBy(-0.32);
          }}
          onResetCamera={() => {
            onDismissCompanion?.();
            sceneRef.current?.resetCamera();
          }}
          weatherMode={weatherMode}
          onCycleWeather={onCycleWeather}
          tours={tours}
          activeTourId={activeTourId}
          readPostIds={sceneProps.readPostIds}
          onSelectTour={onSelectTour}
          onNextTourStop={onNextTourStop}
          onCapturePostcard={onCapturePostcard}
          postcardBusy={postcardBusy}
          touchPreviewOpen={Boolean(touchPost || touchPlaceId || companionWhisperOpen || chronicleOpen)}
          ready={settled}
        />
      )}
      {sceneProps.active !== false && <TownTooltip post={hoveredPost} anchor={hoverAnchor} />}
      {sceneProps.active !== false && (touchPost || touchPlaceId) && (
        <div className="town-touch-preview" role="region" aria-label="建筑简介预览">
          <button className="touch-preview-close" aria-label="关闭建筑预览" onClick={onCloseTouchPreview}>
            {icon('close')}
          </button>
          {touchPost ? (
            <>
              <div className="tooltip-meta">
                <span>{touchPost.category}</span>
                <span>{touchPost.readingTime} 分钟</span>
              </div>
              <strong>{touchPost.title}</strong>
              <p>{touchPost.description}</p>
              <a
                className="touch-preview-read"
                href={`/posts/${encodeURIComponent(touchPost.id)}/`}
                onClick={(event) =>
                  handleInternalClick(event, () => {
                    sceneProps.onTownExplored?.();
                    sceneProps.onSelectTarget({ kind: 'post', id: touchPost.id });
                  })
                }
              >
                阅读文章 {icon('arrow')}
              </a>
            </>
          ) : (
            <>
              <PlaceSummary id={touchPlaceId!} layout={sceneProps.layout} />
              {touchPlaceId === 'chronicle' && (
                <button
                  type="button"
                  className="touch-preview-read touch-preview-btn"
                  onClick={() => sceneProps.onSelectTarget({ kind: 'place', id: 'chronicle' })}
                >
                  查看镇志 {icon('arrow')}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

const icon = (name: string) => {
  const paths: Record<string, string> = {
    home: 'M3 10.5 12 3l9 7.5M5.5 9.5V20h13V9.5M9 20v-5h6v5',
    archive: 'M4 5.5h16v3H4zM5.5 8.5V20h13V8.5M8 12h8M8 15.5h6',
    category: 'M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v4H4zM14 15h6v4h-6z',
    tag: 'M5 5h6l8 8-6 6-8-8V5zM8 8.5h.01',
    friends:
      'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM16.5 12a2.5 2.5 0 1 0 0-5M3.5 19c.3-3 2.1-4.5 4.5-4.5s4.2 1.5 4.5 4.5M14 15c2.5-.2 4.1 1.1 4.5 4',
    search: 'm20 20-4.6-4.6M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z',
    sun: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z',
    moon: 'M20 15.5A8 8 0 0 1 8.5 4 8 8 0 1 0 20 15.5Z',
    flower: 'M12 8c-4-7-9-1-4 2-7 2-3 9 2 5 0 7 8 6 6 0 7 2 8-6 2-6 4-6-3-9-6-1ZM12 15v6M8 20h4M10.5 11.5h3',
    leaf: 'M20 4C10 3 4 8 5 15c.5 4 5 5 8 3 5-3 6-9 7-14ZM4 21l10-11M9 16l-1-5M12 13h5',
    snow: 'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9 4.5l3 3 3-3M9 19.5l3-3 3 3M4.5 11l4-1-1-4M16.5 18l-1-4 4-1M4.5 13l4 1-1 4M16.5 6l-1 4 4 1',
    arrow: 'M5 12h13M13 7l5 5-5 5',
    back: 'M19 12H6M11 6l-6 6 6 6',
    close: 'M6 6l12 12M18 6 6 18',
    menu: 'M4 7h16M4 12h16M4 17h16',
    panelLeft: 'M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-13ZM9.5 4v16',
    toc: 'M5 6.5h.01M5 12h.01M5 17.5h.01M10 6.5h10M10 12h10M10 17.5h10',
    external: 'M14 5h5v5M19 5l-8 8M17 13v5H5V6h5',
    chevron: 'm9 6 6 6-6 6',
  };
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
      <path d={paths[name] ?? paths.home} />
    </svg>
  );
};

const handleInternalClick = (event: React.MouseEvent<HTMLAnchorElement>, action: () => void) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  action();
};

const formatDate = (value: string) => {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return value;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const getScore = (post: TownPostSummary, query: string, searchText = '') => {
  const needle = query.trim().toLowerCase();
  if (!needle) return 0;
  let score = 0;
  if (post.title.toLowerCase().includes(needle)) score += 100;
  if (post.category.toLowerCase().includes(needle)) score += 44;
  if (post.tags.join(' ').toLowerCase().includes(needle)) score += 34;
  if (post.series?.toLowerCase().includes(needle)) score += 30;
  if (post.description.toLowerCase().includes(needle)) score += 15;
  if (searchText.toLowerCase().includes(needle)) score += 8;
  return score;
};

export default function TownBlogApp({
  posts,
  layout,
  initialSurface = 'town',
  initialPostId,
  initialPostContent,
}: Props) {
  useEffect(() => {
    const shell = document.querySelector<HTMLElement>('.app-shell');
    if (!shell || !document.documentElement.classList.contains('has-site-entry')) return;
    shell.inert = true;
    return () => {
      shell.inert = false;
    };
  }, []);
  useEffect(() => {
    if (initialSurface !== 'town') document.documentElement.dataset.siteReady = 'true';
  }, [initialSurface]);

  const [resolvedLayout, setResolvedLayout] = useState<TownLayout | undefined>(() => {
    primeTownLayout(layout);
    return layout;
  });
  const [layoutError, setLayoutError] = useState(false);
  const [layoutRetry, setLayoutRetry] = useState(0);
  const retryLayout = useCallback(() => {
    setLayoutError(false);
    setLayoutRetry((value) => value + 1);
  }, []);
  useEffect(() => {
    if (layout) {
      primeTownLayout(layout);
      setResolvedLayout(layout);
      setLayoutError(false);
    }
  }, [layout]);

  const initialPost = initialPostId ? posts.find((post) => post.id === initialPostId) : undefined;
  const [contentById, setContentById] = useState<Record<string, ArticleSection[]>>(() =>
    initialPostId && initialPostContent ? { [initialPostId]: initialPostContent } : {},
  );
  const [contentErrors, setContentErrors] = useState<Record<string, true>>({});
  const contentCache = useRef(contentById);
  const contentRequests = useRef(new Map<string, Promise<ArticleSection[]>>());
  const townSceneRef = useRef<TownSceneHandle | null>(null);
  const preFocusCameraRef = useRef<TownCameraPose | undefined>(undefined);
  const pendingArticle = useRef<{ id: string; camera?: TownCameraPose } | undefined>(undefined);
  const pendingPlace = useRef<{ id: string; camera?: TownCameraPose; restoreView?: () => void } | undefined>(
    undefined,
  );
  const getTownCamera = useCallback(
    () => pendingArticle.current?.camera ?? pendingPlace.current?.camera ?? townSceneRef.current?.getCameraPose(),
    [],
  );
  const [blockedFriend, setBlockedFriend] = useState<FriendLink>();
  const [lightboxImage, setLightboxImage] = useState<LightboxImage | null>(null);

  const loadArticle = useCallback((id: string): Promise<ArticleSection[]> => {
    if (contentCache.current[id]) return Promise.resolve(contentCache.current[id]);
    const existing = contentRequests.current.get(id);
    if (existing) return existing;
    setContentErrors((current) => {
      if (!current[id]) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
    const request = fetch(`/data/posts/${encodeURIComponent(id)}.json`)
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error('Invalid article payload');
        return data as ArticleSection[];
      })
      .then((sections) => {
        contentCache.current = { ...contentCache.current, [id]: sections };
        setContentById(contentCache.current);
        return sections;
      })
      .catch((error) => {
        setContentErrors((current) => ({ ...current, [id]: true }));
        throw error;
      })
      .finally(() => {
        contentRequests.current.delete(id);
      });
    contentRequests.current.set(id, request);
    return request;
  }, []);

  const prefetchArticle = useCallback(
    (id: string) => {
      if (!id || contentCache.current[id]) return;
      void loadArticle(id).catch(() => {});
    },
    [loadArticle],
  );

  const [sidebarPanel, setSidebarPanel] = useState<SidebarPanel>('profile');
  const [hoveredTarget, setHoveredTarget] = useState<TownTarget>();
  const hoveredPostId = hoveredTarget?.kind === 'post' ? hoveredTarget.id : undefined;
  const hoveredPlaceId = hoveredTarget?.kind === 'place' ? hoveredTarget.id : undefined;
  const [hoverAnchor, setHoverAnchor] = useState<SceneAnchor>();
  const placeAnchor = hoverAnchor;
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>();
  const [activeTag, setActiveTag] = useState<string>();
  const [sidebarCategory, setSidebarCategory] = useState<string>();
  const [sidebarTag, setSidebarTag] = useState<string>();
  const [previewCategory, setPreviewCategory] = useState<string>();
  const [previewTag, setPreviewTag] = useState<string>();
  const { colorMode, toggleColorMode } = useColorMode();
  const [season, setSeason] = useState<Season>('summer');
  const [automaticSeason, setAutomaticSeason] = useState(true);
  const [calendarSeason, setCalendarSeason] = useState<Season>('summer');
  useEffect(() => {
    const sync = () => {
      const current = getSeasonForDate();
      setCalendarSeason(current);
      if (automaticSeason) setSeason(current);
    };
    sync();
    const timer = window.setInterval(sync, 60_000);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [automaticSeason]);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResultIndex, setSearchResultIndex] = useState(0);
  const [searchEntries, setSearchEntries] = useState<SearchEntry[]>();
  const [searchIndexStatus, setSearchIndexStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [searchRetry, setSearchRetry] = useState(0);
  const searchIndexRequested = useRef(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [weatherMode, setWeatherMode] = useState<TownWeatherMode>('auto');
  const [qualityMode, setQualityMode] = useState<TownQualityMode>('standard');
  const [isMobile, setIsMobile] = useState(false);
  const [touchTarget, setTouchTarget] = useState<TownTarget>();
  const touchPostId = touchTarget?.kind === 'post' ? touchTarget.id : undefined;
  const touchPlaceId = touchTarget?.kind === 'place' ? touchTarget.id : undefined;
  const [diaryMode, setDiaryMode] = useState<'district' | 'single'>(siteConfig.diaryLayout);
  const [openDiaryId, setOpenDiaryId] = useState<string>();
  const [openDiaryTarget, setOpenDiaryTarget] = useState<TownTarget>();
  const [cardAnchor, setCardAnchor] = useState<SceneAnchor>();
  const [activeCompanionId, setActiveCompanionId] = useState<TownCompanionId>();
  const [companionQuoteIndex, setCompanionQuoteIndex] = useState(0);
  const [companionWhisperVisible, setCompanionWhisperVisible] = useState(false);
  const [companionAnchor, setCompanionAnchor] = useState<SceneAnchor>();
  const companionRevealTimer = useRef<number | undefined>(undefined);
  const companionRestoreView = useRef<(() => void) | undefined>(undefined);
  const companionVisitTokenRef = useRef(0);

  const [readPostIds, setReadPostIds] = useState<string[]>([]);
  const [townTraffic, setTownTraffic] = useState<ViewSnapshot>();
  const [activeTourId, setActiveTourId] = useState<string>();
  const tourCursorRef = useRef(-1);
  const [chronicleOpen, setChronicleOpen] = useState(false);
  const chronicleRestoreView = useRef<(() => void) | undefined>(undefined);
  const chronicleVisitTokenRef = useRef(0);
  const [postcardBusy, setPostcardBusy] = useState(false);
  const [postcardToast, setPostcardToast] = useState<string | null>(null);
  const postcardToastTimerRef = useRef<number | undefined>(undefined);

  const clearCompanionRevealTimer = useCallback(() => {
    window.clearTimeout(companionRevealTimer.current);
    companionRevealTimer.current = undefined;
  }, []);

  const closeChronicle = useCallback((restoreCamera = true) => {
    chronicleVisitTokenRef.current += 1;
    setChronicleOpen(false);
    townSceneRef.current?.cancelFocus();
    const restore = chronicleRestoreView.current;
    chronicleRestoreView.current = undefined;
    if (restoreCamera) restore?.();
  }, []);

  const closeCompanionWhisper = useCallback(
    (restoreCamera = true) => {
      companionVisitTokenRef.current += 1;
      clearCompanionRevealTimer();
      setCompanionWhisperVisible(false);
      setActiveCompanionId(undefined);
      setCompanionAnchor(undefined);
      townSceneRef.current?.cancelFocus();
      const restore = companionRestoreView.current;
      companionRestoreView.current = undefined;
      if (restoreCamera) restore?.();
    },
    [clearCompanionRevealTimer],
  );

  useEffect(
    () => () => {
      clearCompanionRevealTimer();
      if (postcardToastTimerRef.current !== undefined) {
        window.clearTimeout(postcardToastTimerRef.current);
      }
    },
    [clearCompanionRevealTimer],
  );

  useEffect(() => {
    setReadPostIds(loadReadPostIds());
  }, []);

  useEffect(() => {
    let cancelled = false;
    const paths = posts.map((post) => articlePath(post.id));
    void readTownTraffic(paths).then((snapshot) => {
      if (!cancelled) setTownTraffic(snapshot);
    });
    return () => {
      cancelled = true;
    };
  }, [posts]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('town:diary-layout');
      if (saved === 'district' || saved === 'single') setDiaryMode(saved);
      if (window.localStorage.getItem('town:sidebar-collapsed') === 'true') setSidebarCollapsed(true);
      const savedWeather = window.localStorage.getItem('town:weather-mode');
      if (savedWeather === 'auto' || savedWeather === 'clear' || savedWeather === 'precip') {
        setWeatherMode(savedWeather);
      }
      const savedQuality = window.localStorage.getItem('town:quality-mode');
      if (savedQuality === 'standard' || savedQuality === 'high') {
        setQualityMode(savedQuality);
      }
    } catch {
      /* Private mode: keep the configured default. */
    }
  }, []);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((current) => {
      const next = !current;
      try {
        window.localStorage.setItem('town:sidebar-collapsed', String(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const cycleWeatherMode = () => {
    setWeatherMode((current) => {
      const next: TownWeatherMode = current === 'auto' ? 'clear' : current === 'clear' ? 'precip' : 'auto';
      try {
        window.localStorage.setItem('town:weather-mode', next);
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const toggleQualityMode = () => {
    setQualityMode((current) => {
      const next: TownQualityMode = current === 'standard' ? 'high' : 'standard';
      try {
        window.localStorage.setItem('town:quality-mode', next);
      } catch {
        /* ignore */
      }
      townSceneRef.current?.setQuality(next);
      return next;
    });
  };

  const chooseDiaryMode = (mode: 'district' | 'single') => {
    setDiaryMode(mode);
    setOpenDiaryId(undefined);
    setOpenDiaryTarget(undefined);
    try {
      window.localStorage.setItem('town:diary-layout', mode);
    } catch {
      /* ignore */
    }
  };

  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchIme = useRef({ composing: false, endedAt: -Infinity });
  const mainSurfaceRef = useRef<HTMLDivElement>(null);
  const { navigation, navigate: navigateTo } = useTownNavigation(
    posts,
    mainSurfaceRef,
    getTownCamera,
    initialSurface,
    initialPost?.id,
  );
  const { surface, postId: selectedPostId } = navigation;
  const previousSurfaceRef = useRef<MainSurface>(surface);

  // Restore pre-focus camera pose (or default overview) when returning to a kept-alive desktop town.
  useEffect(() => {
    if (surface === 'town' && previousSurfaceRef.current !== 'town') {
      const restorePose = navigation.restore?.camera ?? preFocusCameraRef.current;
      townSceneRef.current?.setCameraPose(restorePose);
      preFocusCameraRef.current = undefined;
    }
    previousSurfaceRef.current = surface;
  }, [navigation.restore?.camera, navigation.revision, surface]);

  // Track whether the user has visited the town so desktop can keep the WebGL scene alive.
  const [hasEnteredTown, setHasEnteredTown] = useState(() => initialSurface === 'town');
  useEffect(() => {
    if (surface === 'town' && resolvedLayout) setHasEnteredTown(true);
  }, [resolvedLayout, surface]);

  // Lazily fetch /data/town-layout.json when the page booted without an embedded layout.
  useEffect(() => {
    if (resolvedLayout) return;
    let cancelled = false;
    const fetchLayout = () => {
      setLayoutError(false);
      void loadTownLayout()
        .then((loaded) => {
          if (!cancelled) {
            setResolvedLayout(loaded);
            setLayoutError(false);
          }
        })
        .catch(() => {
          if (!cancelled) setLayoutError(true);
        });
    };

    if (surface === 'town' || surface === 'article') {
      fetchLayout();
      return () => {
        cancelled = true;
      };
    }

    if (typeof window.requestIdleCallback === 'function') {
      const idleId = window.requestIdleCallback(fetchLayout, { timeout: 2400 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback(idleId);
      };
    }
    const timer = globalThis.setTimeout(fetchLayout, 1200);
    return () => {
      cancelled = true;
      globalThis.clearTimeout(timer);
    };
  }, [layoutRetry, resolvedLayout, surface]);

  // Debounced prefetching when hovering a building in the 3D town.
  useEffect(() => {
    if (!hoveredPostId) return;
    const timer = window.setTimeout(() => prefetchArticle(hoveredPostId), 80);
    return () => window.clearTimeout(timer);
  }, [hoveredPostId, prefetchArticle]);

  const viewPath =
    surface === 'article' && selectedPostId
      ? `/posts/${encodeURIComponent(selectedPostId)}/`
      : surface === 'archive'
        ? '/posts/'
        : surface === 'about'
          ? '/about/'
          : '/';
  const viewSnapshot = usePageViews(viewPath);

  useEffect(() => {
    if (surface !== 'town') void requestTownFonts();
  }, [surface]);

  const postMap = useMemo(() => new Map(posts.map((post) => [post.id, post])), [posts]);
  const sortedPosts = useMemo(() => [...posts].sort((a, b) => +new Date(b.date) - +new Date(a.date)), [posts]);
  const searchTextByPost = useMemo(
    () => new Map((searchEntries ?? []).map((entry) => [entry.id, entry.searchText])),
    [searchEntries],
  );
  const searchScores = useMemo(
    () => new Map(sortedPosts.map((post) => [post.id, getScore(post, query, searchTextByPost.get(post.id))])),
    [sortedPosts, query, searchTextByPost],
  );
  const categories = useMemo(() => [...new Set(posts.map((post) => post.category))], [posts]);
  const tags = useMemo(() => [...new Set(posts.flatMap((post) => post.tags))], [posts]);
  const filteredPosts = useMemo(
    () =>
      sortedPosts.filter((post) => {
        const matchesQuery = !query.trim() || (searchScores.get(post.id) ?? 0) > 0;
        const matchesCategory = !activeCategory || post.category === activeCategory;
        const matchesTag = !activeTag || post.tags.includes(activeTag);
        return matchesQuery && matchesCategory && matchesTag;
      }),
    [activeCategory, activeTag, query, searchScores, sortedPosts],
  );
  const searchResults = useMemo(
    () =>
      filteredPosts
        .map((post) => ({ post, score: searchScores.get(post.id) ?? 0 }))
        .filter((result) => result.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 6)
        .map((result) => result.post),
    [filteredPosts, searchScores],
  );
  const selectedPost = selectedPostId ? postMap.get(selectedPostId) : undefined;
  const selectedSections = selectedPostId ? contentById[selectedPostId] : undefined;

  useEffect(() => {
    if (surface !== 'article' || !selectedPostId || contentById[selectedPostId] || contentErrors[selectedPostId]) return;
    void loadArticle(selectedPostId).catch(() => {});
  }, [contentById, contentErrors, loadArticle, selectedPostId, surface]);

  useEffect(() => {
    if (!(searchOpen || query.trim()) || searchEntries || searchIndexRequested.current) return;
    searchIndexRequested.current = true;
    setSearchIndexStatus('loading');
    fetch('/data/search-index.json')
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error('Invalid search payload');
        return data as SearchEntry[];
      })
      .then((entries) => {
        setSearchEntries(entries);
        setSearchIndexStatus('idle');
      })
      .catch(() => {
        searchIndexRequested.current = false;
        setSearchIndexStatus('error');
      });
  }, [query, searchEntries, searchOpen, searchRetry]);

  useEffect(() => {
    updatePageMeta(surface, selectedPost);
  }, [selectedPost, surface]);

  useEffect(() => {
    if (surface === 'article' && selectedPostId) {
      setReadPostIds(markPostRead(selectedPostId));
    }
  }, [selectedPostId, surface]);

  const newPostIds = useNewPostIds(posts, surface === 'article' ? selectedPost?.id : undefined);
  const { showGuide, markExplored } = useTownExploration();
  const guidePostId = showGuide ? sortedPosts[0]?.id : undefined;
  const hoveredPost = hoveredPostId ? postMap.get(hoveredPostId) : undefined;
  const hoveredDiaryId = hoveredTarget?.kind === 'diary' ? hoveredTarget.id : undefined;
  const activeDiaryEntry = hoveredDiaryId ? diaryEntries.find((entry) => entry.id === hoveredDiaryId) : undefined;
  const diaryBoardSummary = hoveredDiaryId === 'diary-all';
  const touchPost = touchPostId ? postMap.get(touchPostId) : undefined;
  const diaryOrder = useMemo(() => sortedDiaryEntries(), []);
  const openDiaryIndex = openDiaryId ? diaryOrder.findIndex((entry) => entry.id === openDiaryId) : -1;
  const openDiaryEntryData = openDiaryIndex >= 0 ? diaryOrder[openDiaryIndex] : undefined;
  const activeCompanionMeta = activeCompanionId ? getTownCompanion(activeCompanionId) : undefined;
  const sidebarModal = isMobile && mobileSidebarOpen;
  const highlightCategory = previewCategory ?? activeCategory;
  const highlightTag = previewTag ?? activeTag;
  const activeTour = useMemo(
    () => TOWN_TOUR_ROUTES.find((route) => route.id === activeTourId),
    [activeTourId],
  );
  const tourPostIds = useMemo(
    () => activeTour?.postIds.filter((id) => postMap.has(id)),
    [activeTour, postMap],
  );
  const hotPostIds = useMemo(() => {
    if (townTraffic?.enabled) {
      const ranked = posts
        .map((post) => ({ id: post.id, views: townTraffic.views[articlePath(post.id)] ?? 0, words: post.wordCount }))
        .filter((item) => item.views > 0)
        .sort((a, b) => b.views - a.views || b.words - a.words)
        .slice(0, 5)
        .map((item) => item.id);
      if (ranked.length > 0) return ranked;
    }
    const flagship = posts
      .filter((post) => post.wordCount >= 5000)
      .sort((a, b) => b.wordCount - a.wordCount)
      .slice(0, 4)
      .map((post) => post.id);
    if (flagship.length > 0) return flagship;
    return [...posts]
      .sort((a, b) => b.wordCount - a.wordCount)
      .slice(0, 4)
      .map((post) => post.id);
  }, [posts, townTraffic]);

  const hoveredFriend = useMemo(
    () => (hoveredPlaceId?.startsWith('friend:') ? friendLinks.find((item) => `friend:${item.id}` === hoveredPlaceId) : undefined),
    [hoveredPlaceId],
  );
  const friendResonanceIds = useMemo(
    () => (hoveredFriend ? getFriendResonancePostIds(hoveredFriend, posts, 6) : []),
    [hoveredFriend, posts],
  );
  const { arcSource, relatedPostIds } = useMemo<{ arcSource?: TownTarget; relatedPostIds?: string[] }>(() => {
    if (activeTourId) return {};
    if (hoveredPlaceId?.startsWith('friend:') && friendResonanceIds.length > 0) {
      return {
        arcSource: { kind: 'place', id: hoveredPlaceId },
        relatedPostIds: friendResonanceIds.slice(0, 3),
      };
    }
    if (hoveredPostId) {
      const related = getRelatedPostIds(hoveredPostId, posts, 4);
      if (related.length > 0) {
        return {
          arcSource: { kind: 'post', id: hoveredPostId },
          relatedPostIds: related,
        };
      }
    }
    return {};
  }, [activeTourId, friendResonanceIds, hoveredPlaceId, hoveredPostId, posts]);

  const matchingPostIds = useMemo(() => {
    if (activeTourId && tourPostIds && tourPostIds.length > 0) return tourPostIds;
    if (friendResonanceIds.length > 0) return friendResonanceIds;
    if (query.trim() || highlightCategory || highlightTag) {
      return sortedPosts
        .filter(
          (post) =>
            (!query.trim() || (searchScores.get(post.id) ?? 0) > 0) &&
            (!highlightCategory || post.category === highlightCategory) &&
            (!highlightTag || post.tags.includes(highlightTag)),
        )
        .map((post) => post.id);
    }
    return undefined;
  }, [activeTourId, tourPostIds, friendResonanceIds, query, highlightCategory, highlightTag, sortedPosts, searchScores]);
  const sidebarPosts =
    sidebarPanel === 'category-posts'
      ? sortedPosts.filter((post) => post.category === sidebarCategory)
      : sidebarPanel === 'tag-posts'
        ? sortedPosts.filter((post) => sidebarTag && post.tags.includes(sidebarTag))
        : sortedPosts;

  useEffect(() => {
    const media = window.matchMedia('(max-width: 720px)');
    const update = () => {
      setIsMobile(media.matches);
      if (!media.matches) setMobileSidebarOpen(false);
    };
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!isMobile || !searchOpen) return;
    const dismissSearch = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('.topnav-center, .mobile-search-toggle')) return;
      setSearchOpen(false);
      inputRef.current?.blur();
    };
    document.addEventListener('pointerdown', dismissSearch);
    return () => document.removeEventListener('pointerdown', dismissSearch);
  }, [isMobile, searchOpen]);

  useEffect(() => {
    if (!sidebarModal) return;
    const sidebar = sidebarRef.current;
    if (!sidebar) return;
    sidebar.querySelector<HTMLButtonElement>('.mobile-sidebar-close')?.focus();
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const controls = Array.from(sidebar.querySelectorAll<HTMLElement>('button, a[href], input, [tabindex="0"]')).filter(
        (element) => element.getClientRects().length > 0,
      );
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', trapFocus);
    return () => {
      document.removeEventListener('keydown', trapFocus);
      menuButtonRef.current?.focus({ preventScroll: true });
    };
  }, [sidebarModal]);

  useEffect(() => {
    const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setReducedMotion(motionMedia.matches);
    syncMotion();
    motionMedia.addEventListener('change', syncMotion);
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (sidebarRef.current?.getAttribute('aria-modal') === 'true') return;
        setSearchOpen(true);
        window.requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
      }
      if (event.key === 'Escape') {
        if (document.querySelector('.image-lightbox-backdrop')) return;
        pendingArticle.current = undefined;
        if (chronicleRestoreView.current) {
          closeChronicle(true);
        } else {
          setChronicleOpen(false);
        }
        if (companionRestoreView.current || companionRevealTimer.current !== undefined) {
          closeCompanionWhisper(true);
        } else {
          setCompanionWhisperVisible(false);
          setActiveCompanionId(undefined);
          setCompanionAnchor(undefined);
          townSceneRef.current?.cancelFocus();
        }
        pendingPlace.current = undefined;
        setSearchOpen(false);
        inputRef.current?.blur();
        setHoveredTarget(undefined);
        setHoverAnchor(undefined);
        setMobileSidebarOpen(false);
        setTouchTarget(undefined);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      motionMedia.removeEventListener('change', syncMotion);
    };
  }, []);

  useEffect(() => {
    pendingArticle.current = undefined;
    townSceneRef.current?.cancelFocus();
    setMobileSidebarOpen(false);
    setTouchTarget(undefined);
    setSearchOpen(false);
    inputRef.current?.blur();
    setPreviewCategory(undefined);
    setPreviewTag(undefined);
    setHoveredTarget(undefined);
    setHoverAnchor(undefined);
    if (navigation.surface !== 'town') {
      pendingPlace.current = undefined;
      setOpenDiaryId(undefined);
      setOpenDiaryTarget(undefined);
      clearCompanionRevealTimer();
      companionRestoreView.current = undefined;
      setCompanionWhisperVisible(false);
      setActiveCompanionId(undefined);
      setCompanionAnchor(undefined);
      chronicleRestoreView.current = undefined;
      setChronicleOpen(false);
    }
  }, [clearCompanionRevealTimer, navigation]);

  // Dismiss companion whisper naturally when dragging or zooming the canvas.
  // Empty-ground clicks are handled deterministically via runtime's onSelectEmpty.
  useEffect(() => {
    if (!activeCompanionId) return;
    const canvas = document.querySelector<HTMLCanvasElement>('.brick-town-host canvas');
    if (!canvas) return;
    let downPoint: { x: number; y: number; moved: boolean } | undefined;
    const onCanvasWheel = () => closeCompanionWhisper(false);
    const onCanvasDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      downPoint = { x: event.clientX, y: event.clientY, moved: false };
    };
    const onCanvasMove = (event: PointerEvent) => {
      if (!downPoint || downPoint.moved) return;
      if (Math.hypot(event.clientX - downPoint.x, event.clientY - downPoint.y) > 7) {
        downPoint.moved = true;
        closeCompanionWhisper(false);
      }
    };
    const onCanvasUp = () => {
      downPoint = undefined;
    };
    canvas.addEventListener('wheel', onCanvasWheel, { passive: true });
    canvas.addEventListener('pointerdown', onCanvasDown);
    canvas.addEventListener('pointermove', onCanvasMove);
    canvas.addEventListener('pointerup', onCanvasUp);
    canvas.addEventListener('pointercancel', onCanvasUp);
    return () => {
      canvas.removeEventListener('wheel', onCanvasWheel);
      canvas.removeEventListener('pointerdown', onCanvasDown);
      canvas.removeEventListener('pointermove', onCanvasMove);
      canvas.removeEventListener('pointerup', onCanvasUp);
      canvas.removeEventListener('pointercancel', onCanvasUp);
    };
  }, [activeCompanionId, closeCompanionWhisper]);

  // Re-project companion whisper anchor on viewport resize or desktop sidebar collapse.
  useEffect(() => {
    if (!activeCompanionId) return;
    const target: TownTarget = { kind: 'place', id: `companion:${activeCompanionId}` };
    const refresh = () => {
      const next = townSceneRef.current?.getTargetAnchor(target);
      if (next) setCompanionAnchor(next);
    };
    const rafId = window.requestAnimationFrame(refresh);
    const settleTimer = window.setTimeout(refresh, 260);
    window.addEventListener('resize', refresh);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', refresh);
    };
  }, [activeCompanionId, sidebarCollapsed]);

  const cancelPlace = () => {
    pendingPlace.current = undefined;
    setBlockedFriend(undefined);
  };
  const finishPlace = () => {
    const entry = pendingPlace.current;
    if (!entry) return;
    const { id, restoreView } = entry;
    if (id === 'about') navigateTo('about');
    else {
      const friend = friendLinks.find((item) => `friend:${item.id}` === id);
      if (friend) {
        const target = window.open(friend.url, '_blank');
        if (target) target.opener = null;
        else setBlockedFriend(friend);
        restoreView?.();
      }
    }
    pendingPlace.current = undefined;
  };
  const focusPlace = () => {
    const entry = pendingPlace.current;
    if (entry && !townSceneRef.current?.focusPlace(entry.id, finishPlace, cancelPlace)) finishPlace();
  };
  const openChronicle = () => {
    chronicleVisitTokenRef.current += 1;
    const visitToken = chronicleVisitTokenRef.current;
    cancelPlace();
    closeCompanionWhisper(false);
    setOpenDiaryId(undefined);
    setOpenDiaryTarget(undefined);
    setTouchTarget(undefined);
    setHoveredTarget(undefined);
    setHoverAnchor(undefined);
    setMobileSidebarOpen(false);
    const fromTown = surface === 'town' && window.location.pathname === '/';
    if (fromTown && !chronicleRestoreView.current) {
      const camera = getTownCamera();
      if (camera) chronicleRestoreView.current = townSceneRef.current?.captureReturnView(camera);
    }
    const reveal = () => {
      if (visitToken !== chronicleVisitTokenRef.current) return;
      setChronicleOpen(true);
    };
    if (!fromTown || reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      reveal();
      return;
    }
    const started = townSceneRef.current?.focusPlace(
      'chronicle',
      reveal,
      () => {
        if (visitToken !== chronicleVisitTokenRef.current) return;
        setChronicleOpen(false);
        chronicleRestoreView.current = undefined;
      },
      1.95,
    );
    if (!started) reveal();
  };

  const selectPlace = (id: string) => {
    if (id === 'chronicle') {
      openChronicle();
      return;
    }
    if (id === 'about' && surface === 'about') {
      setMobileSidebarOpen(false);
      return;
    }
    if (id !== 'about' && !friendLinks.some((friend) => `friend:${friend.id}` === id)) return;
    const fromTown = surface === 'town' && window.location.pathname === '/';
    const camera = fromTown ? getTownCamera() : undefined;
    if (fromTown && id === 'about' && camera) preFocusCameraRef.current = camera;
    const restoreView =
      camera && id !== 'about'
        ? pendingPlace.current?.restoreView ?? townSceneRef.current?.captureReturnView(camera)
        : undefined;
    const entry = { id, camera, restoreView };
    pendingArticle.current = undefined;
    townSceneRef.current?.cancelFocus();
    pendingPlace.current = entry;
    setBlockedFriend(undefined);
    setMobileSidebarOpen(false);
    setHoveredTarget(undefined);
    setHoverAnchor(undefined);
    if (!fromTown || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finishPlace();
      return;
    }
    mainSurfaceRef.current?.scrollTo({ top: 0, behavior: 'instant' });
    window.requestAnimationFrame(() => {
      if (pendingPlace.current === entry) focusPlace();
    });
  };

  const navigate = (nextSurface: MainSurface, postId?: string, hash?: string) => {
    navigateTo(nextSurface, postId, hash);
    cancelPlace();
    closeCompanionWhisper(false);
    closeChronicle(false);
    townSceneRef.current?.cancelFocus();
    setMobileSidebarOpen(false);
    setTouchTarget(undefined);
    setSearchOpen(false);
    setOpenDiaryId(undefined);
    setOpenDiaryTarget(undefined);
    inputRef.current?.blur();
    pendingArticle.current = undefined;
  };

  const openArticle = (id: string) => {
    // History changes before React commits; a late click must not restart a departing town.
    const fromTown = surface === 'town' && window.location.pathname === '/';
    const camera = fromTown ? getTownCamera() : undefined;
    if (fromTown && camera) preFocusCameraRef.current = camera;
    const entry = { id, camera };
    cancelPlace();
    closeCompanionWhisper(false);
    closeChronicle(false);
    void loadArticle(id).catch(() => {});
    setPreviewCategory(undefined);
    setPreviewTag(undefined);
    setHoveredTarget(undefined);
    setHoverAnchor(undefined);
    setMobileSidebarOpen(false);
    setTouchTarget(undefined);
    setSearchOpen(false);
    inputRef.current?.blur();
    pendingArticle.current = entry;
    const enter = () => {
      if (pendingArticle.current === entry) navigate('article', id);
    };
    if (
      fromTown &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
      townSceneRef.current?.focusPost(id, enter)
    ) {
      return;
    }
    enter();
  };

  useEffect(() => {
    if (!reducedMotion) return;
    const place = pendingPlace.current;
    if (place) {
      townSceneRef.current?.cancelFocus();
      pendingPlace.current = place;
      finishPlace();
    } else if (pendingArticle.current) {
      navigate('article', pendingArticle.current.id);
    }
  }, [reducedMotion]);

  const chooseCategory = (category?: string) => {
    setPreviewCategory(undefined);
    setPreviewTag(undefined);
    setTouchTarget(undefined);
    setActiveTourId(undefined);
    tourCursorRef.current = -1;
    setActiveCategory(category);
    setActiveTag(undefined);
    setSidebarCategory(category);
    setSidebarTag(undefined);
    setSidebarPanel(category ? 'category-posts' : 'categories');
    setHoveredTarget(undefined);
    setHoverAnchor(undefined);
  };
  const selectTownCategory = (category?: string) => {
    setPreviewCategory(undefined);
    setPreviewTag(undefined);
    setTouchTarget(undefined);
    setActiveTourId(undefined);
    tourCursorRef.current = -1;
    setActiveCategory(category);
    setActiveTag(undefined);
    setHoveredTarget(undefined);
    setHoverAnchor(undefined);
    if (sidebarPanel === 'category-posts') {
      setSidebarCategory(category);
      if (!category) setSidebarPanel('categories');
    }
  };
  const handleSelectTour = (tourId?: string) => {
    setActiveTourId(tourId);
    tourCursorRef.current = -1;
    if (tourId) {
      setActiveCategory(undefined);
      setActiveTag(undefined);
      setPreviewCategory(undefined);
      setPreviewTag(undefined);
      setTouchTarget(undefined);
      setHoveredTarget(undefined);
      setHoverAnchor(undefined);
      closeCompanionWhisper(false);
      closeChronicle(false);
    }
  };
  const handleNextTourStop = () => {
    if (!tourPostIds?.length) return;
    const readSet = new Set(readPostIds);
    const total = tourPostIds.length;
    let nextIndex = -1;
    for (let offset = 1; offset <= total; offset += 1) {
      const candidate = (tourCursorRef.current + offset) % total;
      if (!readSet.has(tourPostIds[candidate])) {
        nextIndex = candidate;
        break;
      }
    }
    if (nextIndex === -1) {
      nextIndex = (tourCursorRef.current + 1) % total;
    }
    tourCursorRef.current = nextIndex;
    const nextPostId = tourPostIds[nextIndex];
    if (!nextPostId) return;
    closeCompanionWhisper(false);
    closeChronicle(false);
    setTouchTarget(undefined);
    prefetchArticle(nextPostId);
    const plot = resolvedLayout?.plots.find(
      (item) => item.postId === nextPostId || item.seriesPostIds?.includes(nextPostId),
    );
    if (plot) {
      townSceneRef.current?.panToPoint(plot.x, plot.z, 1.9);
    }
    if (isMobile) {
      setTouchTarget({ kind: 'post', id: nextPostId });
      setHoveredTarget(undefined);
      setHoverAnchor(undefined);
    } else {
      setHoveredTarget({ kind: 'post', id: nextPostId });
      setHoverAnchor(undefined);
    }
  };
  const handleCapturePostcard = async () => {
    if (postcardBusy || !townSceneRef.current) return;
    setPostcardBusy(true);
    const showToast = (message: string) => {
      setPostcardToast(message);
      if (postcardToastTimerRef.current !== undefined) {
        window.clearTimeout(postcardToastTimerRef.current);
      }
      postcardToastTimerRef.current = window.setTimeout(() => {
        setPostcardToast(null);
        postcardToastTimerRef.current = undefined;
      }, 2200);
    };
    try {
      const rawCapture = await townSceneRef.current.capturePostcard();
      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      const postcardUrl = await composeTownPostcard(rawCapture, {
        title: `${siteConfig.title} · 积木小镇`,
        seasonLabel: `${SEASON_PROFILES[season].label}季`,
        colorMode,
        dateText: `${yyyy}.${mm}.${dd}`,
        hostLabel: 'www.claran-blog.work',
      });
      downloadBlobOrUrl(postcardUrl, `claran-town-${yyyy}${mm}${dd}.png`);
      showToast('明信片已保存 ✓');
    } catch {
      showToast('明信片生成失败，请稍后重试');
    } finally {
      setPostcardBusy(false);
    }
  };
  const chooseTag = (tag?: string) => {
    setPreviewCategory(undefined);
    setPreviewTag(undefined);
    setTouchTarget(undefined);
    setActiveTourId(undefined);
    tourCursorRef.current = -1;
    setActiveTag(tag);
    setActiveCategory(undefined);
    setSidebarTag(tag);
    setSidebarCategory(undefined);
    setSidebarPanel(tag ? 'tag-posts' : 'tags');
    setHoveredTarget(undefined);
    setHoverAnchor(undefined);
  };
  const clearFilters = () => {
    setHoveredTarget(undefined);
    setHoverAnchor(undefined);
    setTouchTarget(undefined);
    setPreviewCategory(undefined);
    setPreviewTag(undefined);
    setQuery('');
    setActiveCategory(undefined);
    setActiveTag(undefined);
    setActiveTourId(undefined);
    tourCursorRef.current = -1;
    setSidebarCategory(undefined);
    setSidebarTag(undefined);
    setSearchOpen(false);
  };
  const onHoverTarget = (target?: TownTarget, anchor?: SceneAnchor) => {
    setHoveredTarget(target);
    setHoverAnchor(anchor);
    setTouchTarget(undefined);
    if (!target) {
      setPreviewCategory(undefined);
      setPreviewTag(undefined);
    }
  };
  const onSidebarPostHover = (id?: string) => {
    setHoveredTarget(id ? { kind: 'post', id } : undefined);
    setHoverAnchor(undefined);
  };
  const onCategoryPreview = (category?: string) => {
    setPreviewCategory(category);
    setPreviewTag(undefined);
    setHoveredTarget(undefined);
    setHoverAnchor(undefined);
  };
  const onTagPreview = (tag?: string) => {
    setPreviewTag(tag);
    setPreviewCategory(undefined);
    setHoveredTarget(undefined);
    setHoverAnchor(undefined);
  };
  const onResolveTargetAnchor = (target: TownTarget, anchor: SceneAnchor) => {
    if (hoveredTarget?.kind === target.kind && hoveredTarget.id === target.id) setHoverAnchor(anchor);
    if (openDiaryTarget?.kind === target.kind && openDiaryTarget.id === target.id) setCardAnchor(anchor);
    if (activeCompanionId && target.kind === 'place' && target.id === `companion:${activeCompanionId}`) {
      setCompanionAnchor(anchor);
    }
  };
  const visitCompanion = (id: TownCompanionId, isNeighborStep = false) => {
    const meta = getTownCompanion(id);
    if (!meta) return;
    companionVisitTokenRef.current += 1;
    const visitToken = companionVisitTokenRef.current;
    clearCompanionRevealTimer();
    cancelPlace();
    closeChronicle(false);
    setOpenDiaryId(undefined);
    setOpenDiaryTarget(undefined);
    setTouchTarget(undefined);
    setHoveredTarget(undefined);
    setHoverAnchor(undefined);
    setMobileSidebarOpen(false);
    if (!isNeighborStep && !companionRestoreView.current) {
      const camera = getTownCamera();
      if (camera) companionRestoreView.current = townSceneRef.current?.captureReturnView(camera);
    }
    setCompanionWhisperVisible(false);
    setActiveCompanionId(id);
    setCompanionQuoteIndex(0);
    townSceneRef.current?.pulseCompanion(id);

    const placeId = `companion:${id}`;
    const reveal = () => {
      if (visitToken !== companionVisitTokenRef.current) return;
      const settled = townSceneRef.current?.getTargetAnchor({ kind: 'place', id: placeId });
      if (settled) setCompanionAnchor(settled);
      if (reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setCompanionWhisperVisible(true);
        return;
      }
      companionRevealTimer.current = window.setTimeout(() => {
        if (visitToken !== companionVisitTokenRef.current) return;
        const fresh = townSceneRef.current?.getTargetAnchor({ kind: 'place', id: placeId });
        if (fresh) setCompanionAnchor(fresh);
        setCompanionWhisperVisible(true);
      }, 380);
    };

    const started = townSceneRef.current?.focusPlace(
      placeId,
      reveal,
      () => {
        if (visitToken !== companionVisitTokenRef.current) return;
        clearCompanionRevealTimer();
        setCompanionWhisperVisible(false);
        setActiveCompanionId(undefined);
        setCompanionAnchor(undefined);
        companionRestoreView.current = undefined;
      },
      2.05,
    );
    if (!started) {
      const house = resolvedLayout?.companions?.houses.find((item) => item.id === id);
      if (house) townSceneRef.current?.panToPoint(house.x, house.z, 2.05);
      reveal();
    }
  };
  const handleNextCompanionQuote = () => {
    if (!activeCompanionId) return;
    const meta = getTownCompanion(activeCompanionId);
    if (!meta || meta.quotes.length === 0) return;
    setCompanionQuoteIndex((index) => (index + 1) % meta.quotes.length);
    townSceneRef.current?.pulseCompanion(activeCompanionId);
  };
  const handleNextCompanion = () => {
    if (!activeCompanionId) return;
    const currentIndex = townCompanions.findIndex((item) => item.id === activeCompanionId);
    const next = townCompanions[(currentIndex + 1) % townCompanions.length];
    if (next) visitCompanion(next.id, true);
  };
  const openExplore = (panel: 'categories' | 'tags' | 'friends') => {
    setTouchTarget(undefined);
    setPreviewCategory(undefined);
    setPreviewTag(undefined);
    setHoveredTarget(undefined);
    setHoverAnchor(undefined);
    if (panel === 'categories') setSidebarPanel(sidebarCategory ? 'category-posts' : 'categories');
    if (panel === 'tags') setSidebarPanel(sidebarTag ? 'tag-posts' : 'tags');
    if (panel === 'friends') setSidebarPanel('friends');
  };
  const selectSceneTarget = (target: TownTarget, pointerType?: string) => {
    if (target.kind === 'place' && target.id.startsWith('companion:')) {
      const companion = getTownCompanion(target.id);
      if (companion) {
        if (companion.id === activeCompanionId && companionWhisperVisible) {
          townSceneRef.current?.pulseCompanion(companion.id);
        } else {
          visitCompanion(companion.id, Boolean(activeCompanionId));
        }
      }
      return;
    }
    if (activeCompanionId) {
      closeCompanionWhisper(false);
    }
    if (target.kind === 'diary') {
      setTouchTarget(undefined);
      setHoveredTarget(undefined);
      openDiaryEntry(target.id);
      return;
    }
    if (pointerType === 'touch' && (touchTarget?.kind !== target.kind || touchTarget.id !== target.id)) {
      setTouchTarget(target);
      setHoveredTarget(undefined);
      setHoverAnchor(undefined);
      return;
    }
    setTouchTarget(undefined);
    if (target.kind === 'post') {
      markExplored();
      openArticle(target.id);
    } else {
      selectPlace(target.id);
    }
  };
  const openDiaryEntry = (id: string) => {
    if (id === 'diary-all') {
      navigate('diary');
      return;
    }
    closeCompanionWhisper(false);
    closeChronicle(false);
    const target: TownTarget = { kind: 'diary', id };
    setOpenDiaryId(id);
    setOpenDiaryTarget(target);
    setCardAnchor(hoverAnchor);
    townSceneRef.current?.focusDiary(id, () => {});
  };
  const stepDiary = (delta: number) => {
    const next = diaryOrder[openDiaryIndex + delta];
    if (!next) return;
    const target: TownTarget = { kind: 'diary', id: next.id };
    setOpenDiaryId(next.id);
    setOpenDiaryTarget(target);
    townSceneRef.current?.focusDiary(next.id, () => {});
  };
  const openMobileSidebar = () => {
    closeCompanionWhisper(false);
    closeChronicle(false);
    setHoveredTarget(undefined);
    setHoverAnchor(undefined);
    setTouchTarget(undefined);
    setOpenDiaryId(undefined);
    setOpenDiaryTarget(undefined);
    setPreviewCategory(undefined);
    setPreviewTag(undefined);
    setSearchOpen(false);
    inputRef.current?.blur();
    setMobileSidebarOpen(true);
  };

  const onSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    const imeKey = (event.nativeEvent as { keyCode: number }).keyCode === 229;
    if (
      searchIme.current.composing ||
      event.nativeEvent.isComposing ||
      imeKey ||
      (event.key === 'Enter' && performance.now() - searchIme.current.endedAt < 250)
    ) {
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const index = Math.min(searchResultIndex + 1, Math.max(0, searchResults.length - 1));
      setSearchResultIndex(index);
      onSidebarPostHover(searchResults[index]?.id);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const index = Math.max(0, searchResultIndex - 1);
      setSearchResultIndex(index);
      onSidebarPostHover(searchResults[index]?.id);
    } else if (event.key === 'Enter' && searchResults[searchResultIndex]) {
      openArticle(searchResults[searchResultIndex].id);
      setSearchOpen(false);
    }
  };

  const shouldRenderTown = surface === 'town' || (!isMobile && hasEnteredTown && Boolean(resolvedLayout));
  const desktopSidebarCollapsed = !isMobile && sidebarCollapsed;

  return (
    <div
      className={`app-shell ${colorMode === 'night' ? 'mode-night' : ''} ${sidebarModal ? 'has-mobile-sidebar' : ''} ${desktopSidebarCollapsed ? 'is-sidebar-collapsed' : ''}`}
    >
      {sidebarModal && (
        <button
          className="mobile-sidebar-backdrop"
          type="button"
          tabIndex={-1}
          aria-label="关闭侧边栏"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      <aside
        id="site-sidebar"
        ref={sidebarRef}
        role={sidebarModal ? 'dialog' : undefined}
        aria-modal={sidebarModal ? true : undefined}
        inert={(isMobile && !mobileSidebarOpen) || desktopSidebarCollapsed}
        className={`sidebar ${mobileSidebarOpen ? 'is-mobile-open' : ''}`}
        aria-label={`${siteConfig.title} 侧边栏`}
      >
        <div className="sidebar-scroll">
          <div className="sidebar-fixed-head">
            <div className="brand-block">
              <div className="brand-mark brand-image">
                <SidebarImage src={siteConfig.logo} alt="" mobileOpen={mobileSidebarOpen} />
              </div>
              <div>
                <div className="brand-name">{siteConfig.title}</div>
                <div className="brand-subtitle">{siteConfig.tagline}</div>
              </div>
              <button
                className="mobile-sidebar-close"
                type="button"
                aria-label="关闭侧边栏"
                onClick={() => setMobileSidebarOpen(false)}
              >
                {icon('close')}
              </button>
            </div>
            <div className="sidebar-rule" />
            <nav className="desktop-sidebar-nav" aria-label="侧边栏入口">
              <button
                className={`nav-item ${sidebarPanel === 'profile' ? 'is-active' : ''}`}
                onClick={() => {
                  setSidebarPanel('profile');
                  setActiveCategory(undefined);
                  setActiveTag(undefined);
                  setSidebarCategory(undefined);
                  setSidebarTag(undefined);
                }}
              >
                {icon('home')}
                <span>名片</span>
              </button>
              <button
                className={`nav-item ${sidebarPanel === 'list' ? 'is-active' : ''}`}
                onClick={() => {
                  setSidebarPanel('list');
                }}
              >
                {icon('archive')}
                <span>列表</span>
                <span className="nav-count">{String(posts.length).padStart(2, '0')}</span>
              </button>
              <button
                className={`nav-item ${sidebarPanel === 'categories' || sidebarPanel === 'category-posts' ? 'is-active' : ''}`}
                onClick={() => openExplore('categories')}
              >
                {icon('category')}
                <span>分类</span>
                <span className="nav-count">{String(categories.length).padStart(2, '0')}</span>
              </button>
              <button
                className={`nav-item ${sidebarPanel === 'tags' || sidebarPanel === 'tag-posts' ? 'is-active' : ''}`}
                onClick={() => openExplore('tags')}
              >
                {icon('tag')}
                <span>标签</span>
                <span className="nav-count">{String(tags.length).padStart(2, '0')}</span>
              </button>
              <button
                className={`nav-item ${sidebarPanel === 'friends' ? 'is-active' : ''}`}
                onClick={() => openExplore('friends')}
              >
                {icon('friends')}
                <span>友邻</span>
                <span className="nav-count">{String(friendLinks.length).padStart(2, '0')}</span>
              </button>
            </nav>

            <div className="mobile-sidebar-nav">
              <nav className="primary-nav">
                <a
                  className={`nav-item ${surface === 'town' && sidebarPanel === 'profile' ? 'is-active' : ''}`}
                  href="/"
                  onClick={(event) => handleInternalClick(event, () => navigate('town'))}
                >
                  {icon('home')}
                  <span>小镇</span>
                </a>
                <a
                  className={`nav-item ${surface === 'diary' ? 'is-active' : ''}`}
                  href="/diary/"
                  onClick={(event) => handleInternalClick(event, () => navigate('diary'))}
                >
                  {icon('flower')}
                  <span>短日记</span>
                </a>
                <a
                  className={`nav-item ${surface === 'archive' ? 'is-active' : ''}`}
                  href="/posts/"
                  onClick={(event) =>
                    handleInternalClick(event, () => {
                      setQuery('');
                      setActiveCategory(undefined);
                      setActiveTag(undefined);
                      navigate('archive');
                    })
                  }
                >
                  {icon('archive')}
                  <span>档案</span>
                </a>
                <a
                  className={`nav-item ${surface === 'about' ? 'is-active' : ''}`}
                  href="/about/"
                  onClick={(event) => handleInternalClick(event, () => selectPlace('about'))}
                >
                  {icon('home')}
                  <span>关于</span>
                </a>
              </nav>
              <div className="sidebar-section-label">探索</div>
              <nav className="secondary-nav">
                <button
                  className={`nav-item ${sidebarPanel === 'profile' ? 'is-active' : ''}`}
                  onClick={() => {
                    setSidebarPanel('profile');
                    setActiveCategory(undefined);
                    setActiveTag(undefined);
                    setSidebarCategory(undefined);
                    setSidebarTag(undefined);
                  }}
                >
                  {icon('home')}
                  <span>名片</span>
                </button>
                <button
                  className={`nav-item ${sidebarPanel === 'categories' || sidebarPanel === 'category-posts' ? 'is-active' : ''}`}
                  onClick={() => openExplore('categories')}
                >
                  {icon('category')}
                  <span>分类</span>
                  <span className="nav-count">{String(categories.length).padStart(2, '0')}</span>
                </button>
                <button
                  className={`nav-item ${sidebarPanel === 'tags' || sidebarPanel === 'tag-posts' ? 'is-active' : ''}`}
                  onClick={() => openExplore('tags')}
                >
                  {icon('tag')}
                  <span>标签</span>
                  <span className="nav-count">{String(tags.length).padStart(2, '0')}</span>
                </button>
                <button
                  className={`nav-item ${sidebarPanel === 'friends' ? 'is-active' : ''}`}
                  onClick={() => openExplore('friends')}
                >
                  {icon('friends')}
                  <span>友邻</span>
                  <span className="nav-count">{String(friendLinks.length).padStart(2, '0')}</span>
                </button>
              </nav>
            </div>
          </div>

          <div className={`sidebar-content-scroll ${sidebarPanel === 'profile' ? 'is-profile' : ''}`}>
            <SidebarContent
              onHoverPlace={(id, anchor) => {
                setHoveredTarget(id ? { kind: 'place', id } : undefined);
                setHoverAnchor(anchor);
              }}
              onSelectPlace={selectPlace}
              mobileOpen={mobileSidebarOpen}
              panel={sidebarPanel}
              posts={sidebarPosts}
              categories={categories}
              tags={tags}
              activeCategory={sidebarCategory}
              activeTag={sidebarTag}
              hoveredPostId={hoveredPostId}
              onHover={onSidebarPostHover}
              onPrefetch={prefetchArticle}
              onCategoryPreview={onCategoryPreview}
              onTagPreview={onTagPreview}
              onCategory={chooseCategory}
              onTag={chooseTag}
              onOpenArticle={openArticle}
              onBack={() => {
                setPreviewCategory(undefined);
                setPreviewTag(undefined);
                setSidebarPanel(sidebarCategory ? 'categories' : sidebarTag ? 'tags' : 'profile');
                setSidebarCategory(undefined);
                setSidebarTag(undefined);
                setActiveCategory(undefined);
                setActiveTag(undefined);
              }}
            />
          </div>
        </div>

        <div className="sidebar-footer">
          <div className="sidebar-footer-main">
            <span>
              {siteConfig.copyright}{' '}
              <a className="sidebar-rss-link" href="/rss.xml" aria-label="订阅 RSS">
                RSS
              </a>
            </span>
          </div>
          <div className="sidebar-powered">
            Powered by{' '}
            <a
              className="sidebar-powered-link"
              href="https://github.com/BURIBURI-ZAEMON1/Blog-Town"
              target="_blank"
              rel="noreferrer noopener"
            >
              Blog-Town
            </a>
          </div>
        </div>
      </aside>

      <main className="main-surface" inert={sidebarModal}>
        <header className={`topnav ${searchOpen ? 'is-search-open' : ''}`}>
          <div className="topnav-left">
            <button
              ref={menuButtonRef}
              className="mobile-sidebar-toggle"
              type="button"
              aria-label={mobileSidebarOpen ? '关闭侧边栏' : '打开侧边栏'}
              aria-expanded={mobileSidebarOpen}
              aria-controls="site-sidebar"
              onClick={openMobileSidebar}
            >
              {icon(mobileSidebarOpen ? 'close' : 'menu')}
            </button>

            <button
              className={`desktop-sidebar-toggle ${sidebarCollapsed ? 'is-collapsed' : ''}`}
              type="button"
              aria-label={sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'}
              aria-expanded={!sidebarCollapsed}
              aria-controls="site-sidebar"
              title={sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'}
              onClick={toggleSidebarCollapsed}
            >
              {icon('panelLeft')}
            </button>

            <a
              className="top-wordmark"
              href="/"
              aria-label={`${siteConfig.title} 首页`}
              onClick={(event) => handleInternalClick(event, () => navigate('town'))}
            >
              <span>Claran</span> <strong>Blog</strong>
            </a>

            <nav className="desktop-top-links" aria-label="主导航">
              <a
                className={`topnav-link ${surface === 'town' ? 'is-active' : ''}`}
                href="/"
                onClick={(event) => handleInternalClick(event, () => navigate('town'))}
              >
                <span>小镇</span>
              </a>
              <a
                className={`topnav-link ${surface === 'about' ? 'is-active' : ''}`}
                href="/about/"
                onClick={(event) => handleInternalClick(event, () => selectPlace('about'))}
              >
                <span>关于</span>
              </a>
              <a
                className={`topnav-link ${surface === 'diary' ? 'is-active' : ''}`}
                href="/diary/"
                onClick={(event) => handleInternalClick(event, () => navigate('diary'))}
              >
                <span>短日记</span>
              </a>
              <a
                className={`topnav-link ${surface === 'archive' ? 'is-active' : ''}`}
                href="/posts/"
                onClick={(event) =>
                  handleInternalClick(event, () => {
                    setQuery('');
                    setActiveCategory(undefined);
                    setActiveTag(undefined);
                    navigate('archive');
                  })
                }
              >
                <span>档案</span>
              </a>
              <a
                className="topnav-link topnav-classic"
                href={siteConfig.classicUrl}
                target="_blank"
                rel="noreferrer noopener"
              >
                旧版博客{icon('external')}
              </a>
            </nav>
          </div>

          <div className="topnav-center" id="topnav-search">
            <div className="top-search">
              <span>{icon('search')}</span>
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setHoveredTarget(undefined);
                  setHoverAnchor(undefined);
                  setTouchTarget(undefined);
                  setSearchOpen(true);
                  setSearchResultIndex(0);
                }}
                onFocus={() => setSearchOpen(true)}
                onCompositionStart={() => {
                  searchIme.current.composing = true;
                }}
                onCompositionEnd={() => {
                  searchIme.current.composing = false;
                  searchIme.current.endedAt = performance.now();
                }}
                onKeyDown={onSearchKeyDown}
                placeholder="寻找一篇笔记…"
                aria-label="搜索文章"
              />
              <kbd>⌘K</kbd>
              {searchOpen && query && (
                <SearchDropdown
                  results={searchResults}
                  activeIndex={searchResultIndex}
                  onHover={onSidebarPostHover}
                  onPrefetch={prefetchArticle}
                  onOpen={openArticle}
                  onArchive={() => {
                    setSearchOpen(false);
                    navigate('archive');
                  }}
                  status={searchIndexStatus}
                  onRetry={() => {
                    searchIndexRequested.current = false;
                    setSearchIndexStatus('idle');
                    setSearchRetry((value) => value + 1);
                  }}
                />
              )}
            </div>
          </div>

          <div className="topnav-actions">
            <button
              className="mobile-search-toggle"
              aria-controls="topnav-search"
              aria-label={searchOpen ? '关闭搜索' : '打开搜索'}
              aria-expanded={searchOpen}
              onClick={() => {
                if (searchOpen) {
                  setSearchOpen(false);
                  inputRef.current?.blur();
                } else {
                  setSearchOpen(true);
                  window.requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
                }
              }}
            >
              {icon(searchOpen ? 'close' : 'search')}
            </button>
            {surface === 'town' && (
              <button
                type="button"
                className="mode-button town-quality"
                aria-pressed={qualityMode === 'high'}
                aria-label={`切换画质，当前：${qualityMode === 'high' ? '高清' : '标准'}`}
                title={qualityMode === 'high' ? '切换到标准画质' : '切换到高清画质（超采样抗锯齿）'}
                onClick={toggleQualityMode}
              >
                <svg className="icon" aria-hidden="true" viewBox="0 0 24 24">
                  <rect x="3" y="4" width="18" height="13" rx="2" />
                  <path d="M12 17v3m-4 0h8" />
                </svg>
                <span>{qualityMode === 'high' ? '高清' : '标准'}</span>
              </button>
            )}
            <button className="mode-button" onClick={toggleColorMode} aria-label="切换昼夜模式">
              {colorMode === 'day' ? icon('moon') : icon('sun')}
              <span>{colorMode === 'day' ? '夜间' : '日间'}</span>
            </button>
            <label className="season-control" title={SEASON_PROFILES[season].description}>
              <span className="visually-hidden">小镇季节</span>
              {icon(SEASON_PROFILES[season].glyph)}
              <select
                aria-label="小镇季节"
                value={automaticSeason ? 'auto' : season}
                onChange={(event) => {
                  const value = event.target.value;
                  setAutomaticSeason(value === 'auto');
                  setSeason(value === 'auto' ? calendarSeason : (value as Season));
                }}
              >
                <option value="auto">当季 · {SEASON_PROFILES[calendarSeason].label}</option>
                {SEASON_ORDER.map((value) => (
                  <option key={value} value={value}>
                    {SEASON_PROFILES[value].label}季
                  </option>
                ))}
              </select>
              {icon('chevron')}
            </label>
          </div>
        </header>

        <div
          className={`main-scroll ${surface === 'town' ? 'is-town-surface' : 'is-editorial-surface'}`}
          ref={mainSurfaceRef}
        >
          {shouldRenderTown && (
            <section
              className={`town-home ${surface !== 'town' ? 'is-background' : ''}`}
              hidden={surface !== 'town'}
              aria-hidden={surface !== 'town' || undefined}
            >
              <h1 className="visually-hidden">
                {siteConfig.title} — {siteConfig.tagline}
              </h1>
              {resolvedLayout ? (
                <TownStage
                  active={surface === 'town'}
                  initialCamera={navigation.restore?.camera}
                  onSceneError={finishPlace}
                  onSceneReady={focusPlace}
                  target={openDiaryTarget ?? touchTarget ?? hoveredTarget}
                  diaryMode={diaryMode}
                  matchingPostIds={matchingPostIds}
                  arcSource={arcSource}
                  relatedPostIds={relatedPostIds}
                  tourPostIds={tourPostIds}
                  hotPostIds={hotPostIds}
                  readPostIds={readPostIds}
                  chatterEnabled={!activeCompanionId && !chronicleOpen && !openDiaryId && !touchTarget}
                  onOpenChatterPost={(id) => {
                    markExplored();
                    openArticle(id);
                  }}
                  onHoverTarget={onHoverTarget}
                  onResolveTargetAnchor={onResolveTargetAnchor}
                  onSelectTarget={selectSceneTarget}
                  onSelectEmpty={() => {
                    if (activeCompanionId) closeCompanionWhisper(true);
                    if (chronicleOpen) closeChronicle(true);
                  }}
                  sceneRef={townSceneRef}
                  posts={posts}
                  sortedPosts={sortedPosts}
                  activeCategory={activeCategory}
                  hoveredPostId={hoveredPostId}
                  onCategoryPreview={onCategoryPreview}
                  onSelectCategory={selectTownCategory}
                  onHoverPost={onSidebarPostHover}
                  onPrefetch={prefetchArticle}
                  onOpenArticle={openArticle}
                  layout={resolvedLayout}
                  newPostIds={newPostIds}
                  guidePostId={guidePostId}
                  onTownExplored={markExplored}
                  season={season}
                  colorMode={colorMode}
                  weatherMode={weatherMode}
                  qualityMode={qualityMode}
                  onCycleWeather={cycleWeatherMode}
                  tours={TOWN_TOUR_ROUTES}
                  activeTourId={activeTourId}
                  onSelectTour={handleSelectTour}
                  onNextTourStop={handleNextTourStop}
                  onCapturePostcard={() => void handleCapturePostcard()}
                  postcardBusy={postcardBusy}
                  reducedMotion={reducedMotion}
                  hoveredPost={hoveredPost}
                  hoverAnchor={hoverAnchor}
                  touchPost={touchPost}
                  touchPlaceId={touchPlaceId}
                  companionWhisperOpen={Boolean(activeCompanionId)}
                  chronicleOpen={chronicleOpen}
                  onDismissCompanion={() => {
                    closeCompanionWhisper(false);
                    closeChronicle(false);
                  }}
                  onCloseTouchPreview={() => setTouchTarget(undefined)}
                />
              ) : layoutError ? (
                <div className="town-stage-wrap">
                  <div className="town-layout-error" role="status">
                    <h2>小镇地图暂时无法载入</h2>
                    <p>请检查网络连接后重试，或直接前往文章档案阅读。</p>
                    <div className="town-layout-error-actions">
                      <button type="button" onClick={retryLayout}>
                        重新载入小镇
                      </button>
                      <a href="/posts/" onClick={(event) => handleInternalClick(event, () => navigate('archive'))}>
                        打开文章档案 {icon('arrow')}
                      </a>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="town-stage-wrap">
                  <TownLoading ready={false} reducedMotion={reducedMotion} />
                </div>
              )}
              <p className="mobile-town-hint">
                点击建筑预览，再次点击或选择「阅读文章」打开；单指任意方向拖动小镇，双指捏合缩放。在小镇外滑动可浏览页面。
              </p>
              {surface === 'town' && openDiaryEntryData && (
                <DiaryReadingCard
                  entry={openDiaryEntryData}
                  index={openDiaryIndex}
                  total={diaryOrder.length}
                  anchor={cardAnchor}
                  onPrev={() => stepDiary(-1)}
                  onNext={() => stepDiary(1)}
                  onClose={() => {
                    setOpenDiaryId(undefined);
                    setOpenDiaryTarget(undefined);
                    townSceneRef.current?.cancelFocus();
                  }}
                  onOpenDiaryPage={(id) => navigate('diary', undefined, id)}
                  onOpenImage={setLightboxImage}
                />
              )}
              <div className="town-mobile-support">
                <div className="town-caption">
                  <span>
                    <i className="caption-dot" /> {siteConfig.title} · {SEASON_PROFILES[season].label}季小镇
                  </span>
                  <span>
                    建筑即文章 / {resolvedLayout?.plots.length ?? 0} 栋建筑 / {posts.length} 篇文章
                  </span>
                  <span className="caption-spacer" />
                  <a href="/posts/" onClick={(event) => handleInternalClick(event, () => navigate('archive'))}>
                    打开完整档案 {icon('arrow')}
                  </a>
                </div>
                <RecentPosts
                  posts={filteredPosts.slice(0, 5)}
                  hasFilter={Boolean(query || activeCategory || activeTag)}
                  onOpen={openArticle}
                  onPrefetch={prefetchArticle}
                  onClear={clearFilters}
                />
              </div>
            </section>
          )}

          {surface === 'about' && (
            <Suspense fallback={<div className="surface-loading" role="status">正在载入页面…</div>}>
              <AboutView
                posts={posts}
                totals={viewSnapshot?.totals}
                colorMode={colorMode}
                scrollRoot={mainSurfaceRef}
              />
            </Suspense>
          )}

          {surface === 'archive' && (
            <Suspense fallback={<div className="surface-loading" role="status">正在载入页面…</div>}>
              <ArchiveView
                posts={filteredPosts}
                totalCount={posts.length}
                query={query}
                activeCategory={activeCategory}
                activeTag={activeTag}
                onOpen={openArticle}
                onPrefetch={prefetchArticle}
                onChooseCategory={chooseCategory}
                onChooseTag={chooseTag}
                onClearFilters={clearFilters}
              />
            </Suspense>
          )}

          {surface === 'diary' && (
            <Suspense fallback={<div className="surface-loading" role="status">正在载入页面…</div>}>
              <DiaryView
                hash={navigation.hash}
                diaryMode={diaryMode}
                onChooseMode={chooseDiaryMode}
                onOpenImage={setLightboxImage}
              />
            </Suspense>
          )}

          {surface === 'article' && selectedPost && selectedSections && (
            <Suspense fallback={<div className="surface-loading" role="status">正在载入页面…</div>}>
              <ArticleView
                readerCount={viewSnapshot?.readers}
                colorMode={colorMode}
                navigation={navigation}
                post={selectedPost}
                sections={selectedSections}
                layout={resolvedLayout}
                layoutError={layoutError}
                onRetryLayout={retryLayout}
                scrollRoot={mainSurfaceRef}
                onOpen={openArticle}
                onPrefetch={prefetchArticle}
                onOpenImage={setLightboxImage}
                seriesPosts={
                  selectedPost.series
                    ? sortedPosts
                        .filter((post) => post.series === selectedPost.series)
                        .sort((a, b) => (a.seriesIndex ?? 0) - (b.seriesIndex ?? 0))
                    : []
                }
              />
            </Suspense>
          )}

          {surface === 'article' && selectedPost && !selectedSections && (
            <ArticleLoading
              post={selectedPost}
              error={Boolean(contentErrors[selectedPost.id])}
              onRetry={() => {
                void loadArticle(selectedPost.id).catch(() => {});
              }}
            />
          )}

          {surface === 'article' && !selectedPost && (
            <EmptyView
              title="还没有选择文章"
              copy="从小镇或侧边栏打开一篇笔记吧。"
              action="回到小镇"
              onAction={() => navigate('town')}
            />
          )}
        </div>
      </main>

      {blockedFriend && (
        <div className="friend-visit-fallback" role="status">
          <span>浏览器拦截了新标签页。</span>
          <a
            href={blockedFriend.url}
            target="_blank"
            rel="noreferrer noopener"
            onClick={() => setBlockedFriend(undefined)}
          >
            访问{blockedFriend.nickname}
            {icon('external')}
          </a>
          <button type="button" aria-label="关闭跳转提示" onClick={() => setBlockedFriend(undefined)}>
            {icon('close')}
          </button>
        </div>
      )}

      <PlaceTooltip
        id={activeCompanionId && hoveredPlaceId === `companion:${activeCompanionId}` ? undefined : hoveredPlaceId}
        anchor={placeAnchor}
        layout={resolvedLayout}
      />

      {surface === 'town' && activeCompanionMeta && (
        <CompanionWhisper
          companion={activeCompanionMeta}
          quoteIndex={companionQuoteIndex}
          anchor={companionAnchor}
          visible={companionWhisperVisible}
          onNextQuote={handleNextCompanionQuote}
          onNextCompanion={handleNextCompanion}
          onClose={() => closeCompanionWhisper(true)}
        />
      )}

      {surface === 'town' && chronicleOpen && (
        <TownChronicleCard
          posts={posts}
          readPostIds={readPostIds}
          traffic={townTraffic}
          onPrefetch={prefetchArticle}
          onOpenPost={(postId) => {
            closeChronicle(false);
            markExplored();
            openArticle(postId);
          }}
          onClose={() => closeChronicle(true)}
        />
      )}

      {postcardToast && (
        <div className="town-postcard-toast" role="status" aria-live="polite">
          {postcardToast}
        </div>
      )}

      {surface === 'town' && !openDiaryId && (
        <DiaryTag
          entry={activeDiaryEntry}
          anchor={hoverAnchor}
          single={diaryBoardSummary}
          count={diaryEntries.length}
          onNavigateDiary={(id) => navigate('diary', undefined, id)}
        />
      )}

      {lightboxImage && (
        <Suspense fallback={null}>
          <ImageLightbox image={lightboxImage} onClose={() => setLightboxImage(null)} />
        </Suspense>
      )}
    </div>
  );
}

function SidebarContent({
  onHoverPlace,
  onSelectPlace,
  mobileOpen,
  panel,
  posts,
  categories,
  tags,
  activeCategory,
  activeTag,
  hoveredPostId,
  onHover,
  onPrefetch,
  onCategoryPreview,
  onTagPreview,
  onCategory,
  onTag,
  onOpenArticle,
  onBack,
}: {
  onHoverPlace: (id?: string, anchor?: SceneAnchor) => void;
  onSelectPlace: (id: string) => void;
  mobileOpen: boolean;
  panel: SidebarPanel;
  posts: TownPostSummary[];
  categories: string[];
  tags: string[];
  activeCategory?: string;
  activeTag?: string;
  hoveredPostId?: string;
  onHover: (id?: string) => void;
  onPrefetch: (id: string) => void;
  onCategoryPreview: (value?: string) => void;
  onTagPreview: (value?: string) => void;
  onCategory: (value?: string) => void;
  onTag: (value?: string) => void;
  onOpenArticle: (id: string) => void;
  onBack: () => void;
}) {
  if (panel === 'categories' || panel === 'category-posts') {
    return (
      <div className="sidebar-panel">
        <SidebarPanelHeader
          title={panel === 'category-posts' ? activeCategory ?? '分类文章' : '分类'}
          eyebrow="CATEGORIES"
          onBack={panel === 'category-posts' ? onBack : undefined}
        />
        {panel === 'categories' ? (
          <div className="sidebar-taxonomy">
            {categories.map((category) => (
              <button
                key={category}
                className={activeCategory === category ? 'is-selected' : ''}
                onPointerEnter={(event) => {
                  if (event.pointerType === 'mouse') onCategoryPreview(category);
                }}
                onPointerLeave={(event) => {
                  if (event.pointerType === 'mouse') onCategoryPreview(undefined);
                }}
                onFocus={() => onCategoryPreview(category)}
                onBlur={() => onCategoryPreview(undefined)}
                onClick={() => onCategory(category)}
              >
                <span>{category}</span>
                <b>{posts.filter((post) => post.category === category).length}</b>
              </button>
            ))}
          </div>
        ) : (
          <SidebarPostList
            posts={posts}
            hoveredPostId={hoveredPostId}
            onHover={onHover}
            onPrefetch={onPrefetch}
            onOpenArticle={onOpenArticle}
          />
        )}
      </div>
    );
  }
  if (panel === 'tags' || panel === 'tag-posts') {
    return (
      <div className="sidebar-panel">
        <SidebarPanelHeader
          title={panel === 'tag-posts' ? `#${activeTag ?? '标签'}` : '标签'}
          eyebrow="TAGS"
          onBack={panel === 'tag-posts' ? onBack : undefined}
        />
        {panel === 'tags' ? (
          <div className="sidebar-tags">
            {tags.map((tag) => (
              <button
                key={tag}
                className={activeTag === tag ? 'is-selected' : ''}
                onPointerEnter={(event) => {
                  if (event.pointerType === 'mouse') onTagPreview(tag);
                }}
                onPointerLeave={(event) => {
                  if (event.pointerType === 'mouse') onTagPreview(undefined);
                }}
                onFocus={() => onTagPreview(tag)}
                onBlur={() => onTagPreview(undefined)}
                onClick={() => onTag(tag)}
              >
                #{tag}
              </button>
            ))}
          </div>
        ) : (
          <SidebarPostList
            posts={posts}
            hoveredPostId={hoveredPostId}
            onHover={onHover}
            onPrefetch={onPrefetch}
            onOpenArticle={onOpenArticle}
          />
        )}
      </div>
    );
  }
  if (panel === 'friends') {
    return (
      <div className="sidebar-panel">
        <SidebarPanelHeader title="友邻" eyebrow="FRIEND LINKS" />
        {friendLinks.length ? (
          <div className="friends-list">
            {friendLinks.map((friend) => (
              <a
                className="friend-row"
                onPointerEnter={(event) => {
                  if (event.pointerType === 'mouse')
                    onHoverPlace(`friend:${friend.id}`, { x: event.clientX, y: event.clientY });
                }}
                onPointerLeave={() => onHoverPlace(undefined)}
                onFocus={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  onHoverPlace(`friend:${friend.id}`, { x: rect.right, y: rect.top });
                }}
                onBlur={() => onHoverPlace(undefined)}
                onClick={(event) => handleInternalClick(event, () => onSelectPlace(`friend:${friend.id}`))}
                href={friend.url}
                target="_blank"
                rel="noreferrer noopener"
                key={friend.id}
              >
                <span className="friend-avatar">
                  <img src={friend.avatar} alt="" loading="lazy" />
                </span>
                <span>
                  <strong>{friend.nickname}</strong>
                  {friend.description && <small>{friend.description}</small>}
                </span>
                {icon('external')}
              </a>
            ))}
          </div>
        ) : (
          <div className="sidebar-empty">还没有友邻，等一封新信。</div>
        )}
      </div>
    );
  }
  if (panel === 'list') {
    return (
      <div className="sidebar-panel list-panel">
        <SidebarPanelHeader title="文章列表" eyebrow="ALL NOTES" />
        <SidebarPostList
          posts={posts}
          hoveredPostId={hoveredPostId}
          onHover={onHover}
          onPrefetch={onPrefetch}
          onOpenArticle={onOpenArticle}
        />
      </div>
    );
  }
  return (
    <div className="profile-panel">
      <a
        className="profile-avatar-link"
        href="/about/"
        aria-label={`关于${siteConfig.profile.name}`}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') onHoverPlace('about', { x: event.clientX, y: event.clientY });
        }}
        onPointerLeave={() => onHoverPlace(undefined)}
        onFocus={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          onHoverPlace('about', { x: rect.right, y: rect.top });
        }}
        onBlur={() => onHoverPlace(undefined)}
        onClick={(event) => handleInternalClick(event, () => onSelectPlace('about'))}
      >
        <SidebarImage className="profile-avatar" src={siteConfig.profile.avatar} alt="" mobileOpen={mobileOpen} />
      </a>
      <span className="panel-eyebrow">ABOUT ME</span>
      <h2>{siteConfig.profile.name}</h2>
      <strong className="profile-headline">{siteConfig.profile.headline}</strong>
      <p>{siteConfig.profile.bio}</p>
      {siteConfig.profile.links.length > 0 && (
        <div className="profile-links">
          {siteConfig.profile.links.map((link) => (
            <a
              key={link.id}
              href={link.url}
              aria-label={link.label}
              title={link.label}
              target={link.url.startsWith('http') ? '_blank' : undefined}
              rel={link.url.startsWith('http') ? 'noreferrer noopener' : undefined}
            >
              <img className="profile-link-logo" src={link.logo} alt="" loading="lazy" />
              <span className="visually-hidden">{link.label}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function SidebarPanelHeader({
  title,
  eyebrow,
  onBack,
}: {
  title: string;
  eyebrow: string;
  onBack?: () => void;
}) {
  return (
    <div className="sidebar-panel-header">
      {onBack && (
        <button onClick={onBack} aria-label="返回面板">
          {icon('back')}
        </button>
      )}
      <div>
        <span>{eyebrow}</span>
        <strong>{title}</strong>
      </div>
    </div>
  );
}

function SidebarPostList({
  posts,
  hoveredPostId,
  onHover,
  onPrefetch,
  onOpenArticle,
}: {
  posts: TownPostSummary[];
  hoveredPostId?: string;
  onHover: (id?: string) => void;
  onPrefetch: (id: string) => void;
  onOpenArticle: (id: string) => void;
}) {
  return (
    <div className="sidebar-posts">
      {posts.map((post, index) => (
        <a
          key={post.id}
          href={`/posts/${encodeURIComponent(post.id)}/`}
          className={`sidebar-post ${hoveredPostId === post.id ? 'is-hovered' : ''}`}
          onPointerEnter={(event) => {
            onPrefetch(post.id);
            if (event.pointerType === 'mouse') onHover(post.id);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === 'mouse') onHover(undefined);
          }}
          onFocus={() => {
            onPrefetch(post.id);
            onHover(post.id);
          }}
          onBlur={() => onHover(undefined)}
          onClick={(event) => handleInternalClick(event, () => onOpenArticle(post.id))}
        >
          <span className="sidebar-post-index">{String(index + 1).padStart(2, '0')}</span>
          <span>
            <strong>{post.title}</strong>
            <small>
              {post.category} · {formatDate(post.date)}
            </small>
          </span>
          {icon('chevron')}
        </a>
      ))}
    </div>
  );
}

function SearchDropdown({
  results,
  activeIndex,
  onHover,
  onPrefetch,
  onOpen,
  onArchive,
  status,
  onRetry,
}: {
  results: TownPostSummary[];
  activeIndex: number;
  onHover: (id?: string) => void;
  onPrefetch: (id: string) => void;
  onOpen: (id: string) => void;
  onArchive: () => void;
  status: 'idle' | 'loading' | 'error';
  onRetry: () => void;
}) {
  return (
    <div className="search-dropdown">
      <span className="dropdown-label">SEARCHING THE TOWN · {status === 'loading' ? '…' : results.length}</span>
      {status === 'loading' ? (
        <div className="empty-search" role="status" aria-live="polite">
          正在搜索全文…
        </div>
      ) : status === 'error' ? (
        <div className="empty-search" role="alert">
          全文搜索暂时不可用。
          <button type="button" onClick={onRetry}>
            重新载入
          </button>
        </div>
      ) : results.length ? (
        results.map((post, index) => (
          <a
            key={post.id}
            href={`/posts/${encodeURIComponent(post.id)}/`}
            className={`search-result ${index === activeIndex ? 'is-highlighted' : ''}`}
            onPointerEnter={(event) => {
              onPrefetch(post.id);
              if (event.pointerType === 'mouse') onHover(post.id);
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === 'mouse') onHover(undefined);
            }}
            onFocus={() => {
              onPrefetch(post.id);
              onHover(post.id);
            }}
            onBlur={() => onHover(undefined)}
            onClick={(event) => handleInternalClick(event, () => onOpen(post.id))}
          >
            <span className="search-result-index">0{index + 1}</span>
            <span>
              <strong>{post.title}</strong>
              <small>
                {post.category} · {post.readingTime} 分钟
              </small>
            </span>
            {icon('arrow')}
          </a>
        ))
      ) : (
        <div className="empty-search">没有找到相关笔记。</div>
      )}
      {status === 'idle' && results.length > 0 && (
        <a className="dropdown-full" href="/posts/" onClick={(event) => handleInternalClick(event, onArchive)}>
          查看全部结果 {icon('arrow')}
        </a>
      )}
    </div>
  );
}

function getTooltipPosition(
  anchor: SceneAnchor,
  {
    width = 264,
    estimatedHeight = 180,
    preferAbove = false,
  }: { width?: number; estimatedHeight?: number; preferAbove?: boolean } = {},
) {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const flipLeft = anchor.x + width + 28 > vw;
  const left = flipLeft
    ? Math.max(12, anchor.x - width - 16)
    : Math.min(vw - width - 12, Math.max(12, anchor.x + 16));
  const rawTop = preferAbove ? anchor.y - estimatedHeight - 12 : anchor.y - 16;
  const maxTop = Math.max(76, vh - estimatedHeight - 12);
  const top = Math.max(76, Math.min(rawTop, maxTop));
  return { left, top, flipLeft };
}

function PlaceTooltip({ id, anchor, layout }: { id?: string; anchor?: SceneAnchor; layout?: TownLayout }) {
  if (!id || !anchor || !Number.isFinite(anchor.x) || !Number.isFinite(anchor.y)) return null;
  const companion = id.startsWith('companion:') ? getTownCompanion(id) : undefined;
  const { left, top } = getTooltipPosition(anchor, {
    width: companion ? 200 : 264,
    estimatedHeight: companion ? 56 : 148,
  });
  return (
    <div
      className={`town-tooltip town-place-tooltip ${companion ? 'is-companion-nameplate' : ''}`}
      role="status"
      style={{ left, top }}
    >
      <PlaceSummary id={id} layout={layout} />
    </div>
  );
}

function PlaceSummary({ id, layout }: { id: string; layout?: TownLayout }) {
  const companion = id.startsWith('companion:') ? getTownCompanion(id) : undefined;
  if (companion) {
    return (
      <div className="place-tooltip-companion">
        <i className="place-tooltip-companion-dot" style={{ backgroundColor: companion.accent }} aria-hidden="true" />
        <strong>{companion.houseName}</strong>
      </div>
    );
  }
  const friend = friendLinks.find((item) => `friend:${item.id}` === id);
  const feature = layout?.features?.find((item) => item.id === id);
  if (id === 'chronicle') {
    return (
      <>
        <strong>{feature?.title ?? '镇志迎客碑'}</strong>
        <p>{feature?.summary ?? '点击查看建镇志与热门地标'}</p>
      </>
    );
  }
  if (!friend && !feature) return null;
  return friend ? (
    <>
      <div className="place-tooltip-heading">
        <img src={friend.avatar} alt="" />
        <strong>{friend.nickname}</strong>
      </div>
      {friend.description && <p>{friend.description}</p>}
    </>
  ) : (
    <>
      <strong>{feature!.title}</strong>
      <p>{feature!.summary}</p>
    </>
  );
}

function TownTooltip({ post, anchor }: { post?: TownPostSummary; anchor?: SceneAnchor }) {
  if (!post || !anchor || !Number.isFinite(anchor.x) || !Number.isFinite(anchor.y)) return null;
  const estimatedHeight = post.tags.length > 0 ? 196 : 168;
  const { left, top, flipLeft } = getTooltipPosition(anchor, {
    width: 264,
    estimatedHeight,
    preferAbove: true,
  });
  return (
    <div className={`town-tooltip ${flipLeft ? 'is-flipped' : ''}`} style={{ left, top }}>
      <div className="tooltip-meta">
        <span>{post.category}</span>
        <span>{post.wordCount.toLocaleString()} 字 · {post.readingTime} 分钟</span>
      </div>
      <strong>{post.title}</strong>
      <p>{post.description}</p>
      <div className="tooltip-tags">
        {post.tags.slice(0, 3).map((tag) => (
          <span key={tag}>#{tag}</span>
        ))}
      </div>
    </div>
  );
}

function RecentPosts({
  posts,
  hasFilter,
  onOpen,
  onPrefetch,
  onClear,
}: {
  posts: TownPostSummary[];
  hasFilter: boolean;
  onOpen: (id: string) => void;
  onPrefetch: (id: string) => void;
  onClear: () => void;
}) {
  return (
    <section className="recent-posts">
      <header>
        <div>
          <span className="section-eyebrow">RECENT NOTES</span>
          <h2>{hasFilter ? '当前筛选下的最近笔记' : '最近写下的几件事'}</h2>
        </div>
        <span className="recent-count">{String(posts.length).padStart(2, '0')} 篇</span>
      </header>
      {posts.length ? (
        <div className="recent-grid">
          {posts.map((post) => (
            <a
              key={post.id}
              className="recent-card"
              href={`/posts/${encodeURIComponent(post.id)}/`}
              onPointerEnter={() => onPrefetch(post.id)}
              onFocus={() => onPrefetch(post.id)}
              onClick={(event) => handleInternalClick(event, () => onOpen(post.id))}
            >
              <span className="card-top">
                <span>{post.category}</span>
                <span>{formatDate(post.date)}</span>
              </span>
              <strong>{post.title}</strong>
              <p>{post.description}</p>
              <span className="card-bottom">
                {post.tags[0] ? `#${post.tags[0]}` : post.category} <i /> 阅读 {post.readingTime} 分钟{' '}
                {icon('arrow')}
              </span>
            </a>
          ))}
        </div>
      ) : (
        <EmptyView
          title="这条路暂时没有笔记"
          copy="换一个筛选条件，或者回到地图看看别的房子。"
          action="清除筛选"
          onAction={onClear}
        />
      )}
    </section>
  );
}

function ArticleLoading({
  post,
  error,
  onRetry,
}: {
  post: TownPostSummary;
  error: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="empty-view" role="status" aria-live="polite">
      <h2>{error ? '文章暂时无法载入' : `正在打开「${post.title}」`}</h2>
      <p>{error ? '正文请求失败，请检查网络后重试。' : '正在载入正文…'}</p>
      {error && (
        <button type="button" onClick={onRetry}>
          重新载入 {icon('arrow')}
        </button>
      )}
    </div>
  );
}

function EmptyView({
  title,
  copy,
  action,
  onAction,
}: {
  title: string;
  copy: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="empty-view">
      <h2>{title}</h2>
      <p>{copy}</p>
      <button type="button" onClick={onAction}>
        {action} {icon('arrow')}
      </button>
    </div>
  );
}
