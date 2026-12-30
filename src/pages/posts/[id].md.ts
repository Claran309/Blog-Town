import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { siteConfig } from '../../config/site';

type PublishedEntry = Awaited<ReturnType<typeof getCollection<'posts'>>>[number];

const normalizeMarkdownForAgents = (
  markdown: string,
  origin: string,
  postUrlByKey: Map<string, { url: string; title: string }>,
) => {
  const toAbs = (path: string) => new URL(path, origin).href;
  return markdown
    // Convert Bilibili embed blocks into readable Markdown links
    .replace(/!\[\[bilibili:(BV[0-9A-Za-z]{10,})(?:\|([^|\]]*))?(?:\|[^\]]*)?\]\]/gi, (_m, bvid: string, title?: string) => {
      const cleanTitle = (title ?? '').trim() || `哔哩哔哩视频 ${bvid}`;
      return `[哔哩哔哩视频：${cleanTitle}](https://www.bilibili.com/video/${bvid}/)`;
    })
    // Convert wikilinks [[target|label]] into standard Markdown links
    .replace(/(?<!!)\[\[([^\]\n]+)\]\]/g, (_m, inner: string) => {
      const [rawTarget, ...rest] = inner.split('|');
      const target = rawTarget.trim();
      const label = rest.join('|').trim();
      const key = target.replace(/\.md$/i, '').toLowerCase();
      const matched = postUrlByKey.get(key);
      if (matched) return `[${label || matched.title}](${matched.url})`;
      return label || target;
    })
    // Expand root-relative Markdown links and images to absolute URLs
    .replace(/(!?\[[^\]]*\]\()(\/[^)\s]+)(\))/g, (_m, prefix: string, path: string, suffix: string) => (
      `${prefix}${toAbs(path)}${suffix}`
    ))
    .trim();
};

export async function getStaticPaths() {
  const now = new Date();
  const entries = (await getCollection('posts'))
    .filter((entry) => !entry.data.draft && entry.data.date <= now);

  const postUrlByKey = new Map<string, { url: string; title: string }>();
  for (const entry of entries) {
    const url = new URL(`/posts/${encodeURIComponent(entry.data.townId)}/`, siteConfig.siteUrl).href;
    const record = { url, title: entry.data.title };
    postUrlByKey.set(entry.id.replace(/\.md$/i, '').toLowerCase(), record);
    postUrlByKey.set(entry.data.townId.toLowerCase(), record);
    postUrlByKey.set(entry.data.title.toLowerCase(), record);
  }

  return entries.map((entry) => ({
    params: { id: entry.data.townId },
    props: { entry, postUrlByKey },
  }));
}

export const GET: APIRoute = ({ props }) => {
  const { entry, postUrlByKey } = props as {
    entry: PublishedEntry;
    postUrlByKey: Map<string, { url: string; title: string }>;
  };
  const canonicalUrl = new URL(`/posts/${encodeURIComponent(entry.data.townId)}/`, siteConfig.siteUrl).href;
  const dateStr = entry.data.date.toISOString();
  const tagsLine = entry.data.tags.length ? entry.data.tags.join(', ') : '无';
  const headerLines = [
    `# ${entry.data.title}`,
    '',
    `- URL: ${canonicalUrl}`,
    `- Author: ${siteConfig.profile.name}`,
    `- Date: ${dateStr}`,
    `- Category: ${entry.data.category}`,
    `- Tags: ${tagsLine}`,
    ...(entry.data.series ? [`- Series: ${entry.data.series} (#${(entry.data.seriesIndex ?? 0) + 1})`] : []),
    `- Summary: ${entry.data.description}`,
    '',
    '---',
    '',
  ];
  const body = normalizeMarkdownForAgents(entry.body ?? '', siteConfig.siteUrl, postUrlByKey);
  return new Response(`${headerLines.join('\n')}${body}\n`, {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
};
