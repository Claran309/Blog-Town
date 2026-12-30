import type { APIRoute } from 'astro';
import { siteConfig } from '../config/site';
import { getSiteData } from '../lib/site-data';

export const GET: APIRoute = async () => {
  const { posts } = await getSiteData();
  const origin = siteConfig.siteUrl;
  const abs = (path: string) => new URL(path, origin).href;

  const lines = [
    `# ${siteConfig.title}`,
    '',
    `> ${siteConfig.description}`,
    '',
    `Author: ${siteConfig.profile.name} — ${siteConfig.profile.bio}`,
    '',
    '## Key Endpoints',
    '',
    `- [Home](${abs('/')}): Interactive 3D blog town`,
    `- [All Posts](${abs('/posts/')}): Full article archive`,
    `- [About](${abs('/about/')}): Profile and friend links`,
    `- [RSS Feed](${abs('/rss.xml')}): Full-text Atom/RSS feed`,
    `- [Sitemap](${abs('/sitemap.xml')}): XML sitemap`,
    '',
    '## Articles (Plain Markdown)',
    '',
    'Each article below links directly to its clean Markdown source (`.md`) for fast, low-token reading by AI assistants and crawlers.',
    '',
    ...posts.map((post) => {
      const mdUrl = abs(`/posts/${encodeURIComponent(post.id)}.md`);
      const date = post.date.slice(0, 10);
      const summary = post.description.replace(/\s+/g, ' ').trim();
      return `- [${post.title}](${mdUrl}) (${date}, ${post.category}, ${post.wordCount}字): ${summary}`;
    }),
    '',
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
