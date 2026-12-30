import type { APIRoute } from 'astro';
import { siteConfig } from '../config/site';

const AI_CRAWLERS = [
  'Googlebot',
  'Google-Extended',
  'GPTBot',
  'ChatGPT-User',
  'OAI-SearchBot',
  'ClaudeBot',
  'Claude-Web',
  'PerplexityBot',
  'Applebot-Extended',
];

export const GET: APIRoute = () => {
  const sections = [
    ...AI_CRAWLERS.map((agent) => `User-agent: ${agent}\nAllow: /`),
    'User-agent: *\nAllow: /',
    `Sitemap: ${new URL('/sitemap.xml', siteConfig.siteUrl).href}`,
  ];
  return new Response(`${sections.join('\n\n')}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
