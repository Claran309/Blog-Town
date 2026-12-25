import type { TownLayout } from '../../data/town-layout';
import type { ArticleSection } from '../../lib/markdown';
import type { Season } from '../../data/town-seasons';

export type PostMediaItem = {
  type: 'video' | 'audio' | 'bilibili';
  src: string;
  title?: string;
  artist?: string;
  poster?: string;
  duration?: string;
};

export type TownPostSummary = {
  id: string;
  townId: string;
  title: string;
  category: string;
  tags: string[];
  series?: string;
  seriesIndex?: number;
  description: string;
  date: string;
  updatedAt?: string;
  readingTime: number;
  wordCount: number;
  cover?: string;
  coverAlt?: string;
  media?: PostMediaItem[];
  mediaTypes?: ('video' | 'audio')[];
};

export type TownPostContent = {
  id: string;
  sections: ArticleSection[];
};

export type SearchEntry = {
  id: string;
  title: string;
  category: string;
  tags: string[];
  series?: string;
  description: string;
  searchText: string;
};

export type TownPost = TownPostSummary & {
  sections: ArticleSection[];
  searchText: string;
};

export type SceneAnchor = { x: number; y: number };
export type TownCameraPose = { x: number; y: number; z: number; zoom: number };
export type TownTarget = { kind: 'post' | 'place' | 'diary'; id: string };
export type TownWeatherMode = 'auto' | 'clear' | 'precip';
export type TownQualityMode = 'standard' | 'high';

export type ChatterBubbleKind = 'ambient' | 'duet' | 'poke' | 'hop' | 'alert' | 'postman';
export type ChatterBubbleItem = {
  id: string;
  citizenIndex: number;
  text: string;
  kind: ChatterBubbleKind;
  x: number;
  y: number;
  postId?: string;
  postTitle?: string;
};

export type TownSceneProps = {
  posts: TownPostSummary[];
  layout?: TownLayout;
  active?: boolean;
  initialCamera?: TownCameraPose;
  target?: TownTarget;
  diaryMode?: 'district' | 'single';
  matchingPostIds?: readonly string[];
  newPostIds?: readonly string[];
  guidePostId?: string;
  arcSource?: TownTarget;
  relatedPostIds?: readonly string[];
  tourPostIds?: readonly string[];
  hotPostIds?: readonly string[];
  readPostIds?: readonly string[];
  chatterEnabled?: boolean;
  onOpenChatterPost?: (postId: string) => void;
  colorMode: 'day' | 'night';
  season: Season;
  weatherMode?: TownWeatherMode;
  qualityMode?: TownQualityMode;
  reducedMotion: boolean;
  onHoverTarget: (target?: TownTarget, anchor?: SceneAnchor) => void;
  onResolveTargetAnchor: (target: TownTarget, anchor: SceneAnchor) => void;
  onSelectTarget: (target: TownTarget, pointerType?: string) => void;
  onSelectEmpty?: () => void;
  onTownExplored?: () => void;
};

