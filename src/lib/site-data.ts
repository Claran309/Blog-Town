import { resolve } from 'node:path';
import { getCollection } from 'astro:content';
import { createTownLayout } from '../data/town-layout';
import { friendLinks, siteConfig } from '../config/site';
import { sortedDiaryEntries } from '../data/town-diary';
import { townCompanions } from '../data/town-companions';
import { createMarkdownResources, resolveBilibiliMeta } from './markdown-embeds';
import { renderArticleMarkdown } from './markdown';
import type { PostMediaItem, SearchEntry, TownPost, TownPostContent, TownPostSummary } from '../scene/brick-town/types';

const detectMediaTypes = (
  media: PostMediaItem[] | undefined,
  sections: TownPost['sections'],
): ('video' | 'audio')[] | undefined => {
  const types = new Set<'video' | 'audio'>();
  for (const item of media ?? []) {
    if (item.type === 'audio') types.add('audio');
    else if (item.type === 'video' || item.type === 'bilibili') types.add('video');
  }
  const html = sections.map((section) => section.html).join('');
  if (/<video\b/i.test(html) || /<div\b[^>]*data-video-provider=/i.test(html)) types.add('video');
  if (/<audio\b/i.test(html)) types.add('audio');
  const ordered = (['video', 'audio'] as const).filter((kind) => types.has(kind));
  return ordered.length ? ordered : undefined;
};


const buildSiteData = async () => {
  const now = new Date();
  const allEntries = await getCollection('posts');
  const entries = allEntries.filter((entry) => !entry.data.draft && entry.data.date <= now);

  const seenTownIds = new Map<string, string>();
  for (const entry of allEntries) {
    const previous = seenTownIds.get(entry.data.townId);
    if (previous) {
      throw new Error(`Duplicate townId "${entry.data.townId}" in ${previous} and ${entry.id}. townId values must be globally unique.`);
    }
    seenTownIds.set(entry.data.townId, entry.id);
  }


  const seriesOrders = new Map<string, Map<number, string>>();
  for (const entry of allEntries) {
    if (!entry.data.series || entry.data.seriesIndex === undefined) continue;
    const orders = seriesOrders.get(entry.data.series) ?? new Map<number, string>();
    const previous = orders.get(entry.data.seriesIndex);
    if (previous) {
      throw new Error(`Duplicate seriesIndex ${entry.data.seriesIndex} in series "${entry.data.series}" for ${previous} and ${entry.id}.`);
    }
    orders.set(entry.data.seriesIndex, entry.id);
    seriesOrders.set(entry.data.series, orders);
  }

  const resources = createMarkdownResources(resolve('public'), entries.map((entry) => ({
    key: entry.id, title: entry.data.title, markdown: entry.body ?? '',
    href: `/posts/${encodeURIComponent(entry.data.townId)}/`, assetDirectory: `/assets/posts/${entry.id}`,
  })));
  const enrichMedia = async (media: PostMediaItem[] | undefined): Promise<PostMediaItem[] | undefined> => {
    if (!media?.length) return media;
    return Promise.all(
      media.map(async (item) => {
        if (item.type !== 'bilibili' || (item.poster && item.title)) return item;
        const bvid = item.src.match(/\b(BV[0-9A-Za-z]{10,})\b/)?.[1];
        if (!bvid) return item;
        const meta = await resolveBilibiliMeta(bvid);
        if (!meta) return item;
        return {
          ...item,
          poster: item.poster ?? meta.poster,
          title: item.title ?? meta.title,
        };
      }),
    );
  };

  const fullPosts = (await Promise.all(entries
    .map(async (entry) => {
      const [rendered, enrichedMedia] = await Promise.all([
        renderArticleMarkdown(entry.body ?? '', { resources, documentKey: entry.id }),
        enrichMedia(entry.data.media),
      ]);
      return {
        id: entry.data.townId,
        townId: entry.data.townId,
        title: entry.data.title,
        category: entry.data.category,
        tags: entry.data.tags,
        series: entry.data.series,
        seriesIndex: entry.data.seriesIndex,
        description: entry.data.description,
        date: entry.data.date.toISOString(),
        updatedAt: entry.data.updatedAt?.toISOString(),
        readingTime: rendered.readingTime,
        wordCount: rendered.wordCount,
        cover: entry.data.cover,
        coverAlt: entry.data.coverAlt ?? entry.data.title,
        media: enrichedMedia,
        mediaTypes: detectMediaTypes(enrichedMedia, rendered.sections),
        sections: rendered.sections,
        searchText: rendered.searchText,
      };
    })))
    .sort((a, b) => +new Date(b.date) - +new Date(a.date)) as TownPost[];

  const posts: TownPostSummary[] = fullPosts.map(({ sections: _sections, searchText: _searchText, ...summary }) => summary);
  const contents: Record<string, TownPostContent> = Object.fromEntries(
    fullPosts.map((post) => [post.id, { id: post.id, sections: post.sections }]),
  );
  const searchIndex: SearchEntry[] = fullPosts.map((post) => ({
    id: post.id,
    title: post.title,
    category: post.category,
    tags: post.tags,
    series: post.series,
    description: post.description,
    searchText: post.searchText,
  }));

  return {
    posts,
    contents,
    searchIndex,
    layout: createTownLayout(siteConfig.townSeed, posts, friendLinks, sortedDiaryEntries(), [...townCompanions]),
  };
};

let siteDataPromise: ReturnType<typeof buildSiteData> | undefined;
export const getSiteData = () => {
  // Astro's dev content loader can invalidate Markdown entries while this
  // module stays warm. Do not hold the first layout promise in dev, otherwise
  // a newly-added draft=false post never reaches the town layout until the
  // server is restarted. Static builds keep the safe per-process memoization.
  if (import.meta.env.DEV) return buildSiteData();
  siteDataPromise ??= buildSiteData();
  return siteDataPromise;
};
