import { analyticsConfig } from '../config/analytics';

export type ViewSnapshot = {
  /** False when the counter is not configured or the request failed. */
  enabled: boolean;
  views: Record<string, number>;
  totals?: { pageviews: number; visitors: number };
};

const EMPTY: ViewSnapshot = { enabled: false, views: {} };
const REQUEST_TIMEOUT = 4000;
const CACHE_TTL = 60 * 1000;
const PATH_CHUNK_SIZE = 60;
const cache = new Map<string, { at: number; value: number }>();
let totalsCache: { at: number; value: { pageviews: number; visitors: number } } | undefined;

/** Production hostnames only: preview deployments must not pollute the count. */
export const viewsEnabled = () =>
  typeof window !== 'undefined' && (analyticsConfig.allowedHosts as readonly string[]).includes(window.location.hostname);

const chunkPaths = (paths: string[], size = PATH_CHUNK_SIZE): string[][] => {
  const unique = [...new Set(paths)];
  const chunks: string[][] = [];
  for (let index = 0; index < unique.length; index += size) {
    chunks.push(unique.slice(index, index + size));
  }
  return chunks;
};

const read = async (paths: string[], wantsTotals = false): Promise<ViewSnapshot> => {
  if (!paths.length && !wantsTotals) return { enabled: true, views: {} };
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    const params = new URLSearchParams();
    if (paths.length) params.set('paths', paths.join(','));
    if (wantsTotals) params.set('totals', '1');
    const response = await fetch(`/api/views?${params.toString()}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return EMPTY;
    const payload = (await response.json()) as Partial<ViewSnapshot>;
    if (!payload || payload.enabled === false) return EMPTY;
    return { enabled: true, views: payload.views ?? {}, totals: payload.totals };
  } catch {
    return EMPTY;
  } finally {
    window.clearTimeout(timer);
  }
};

/**
 * Records one read for `path`. The server dedupes within a 30 minute window,
 * so calling this on every article open is safe and does not inflate counts.
 * Returns the updated total, or undefined when counting is unavailable.
 */
export const recordView = async (path: string): Promise<number | undefined> => {
  if (!viewsEnabled()) return undefined;
  try {
    const response = await fetch('/api/views', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path }),
    });
    if (!response.ok) return undefined;
    const payload = (await response.json()) as { enabled?: boolean; views?: number };
    if (!payload?.enabled || typeof payload.views !== 'number') return undefined;
    cache.set(path, { at: Date.now(), value: payload.views });
    return payload.views;
  } catch {
    return undefined;
  }
};

/** Batched read used by list surfaces (About stats, archive rows). */
export const readViews = async (paths: string[]): Promise<ViewSnapshot> => {
  if (!viewsEnabled() || !paths.length) return EMPTY;
  const now = Date.now();
  const fresh: Record<string, number> = {};
  const stale: string[] = [];
  for (const path of paths) {
    const hit = cache.get(path);
    if (hit && now - hit.at < CACHE_TTL) fresh[path] = hit.value;
    else stale.push(path);
  }
  if (!stale.length) return { enabled: true, views: fresh };
  const chunks = chunkPaths(stale);
  const snapshots = await Promise.all(chunks.map((chunk) => read(chunk, false)));
  const merged: Record<string, number> = { ...fresh };
  let anyEnabled = false;
  for (const snapshot of snapshots) {
    if (!snapshot.enabled) continue;
    anyEnabled = true;
    for (const [path, value] of Object.entries(snapshot.views)) {
      cache.set(path, { at: now, value });
      merged[path] = value;
    }
  }
  return { enabled: anyEnabled, views: merged };
};

/**
 * Fetches article view counts together with site-wide totals for the 3D town
 * traffic thermometer and Chronicle Stele card. Safely chunks requests and
 * returns `{ enabled: false, views: {} }` on localhost/preview hosts.
 */
export const readTownTraffic = async (paths: string[]): Promise<ViewSnapshot> => {
  if (!viewsEnabled()) return EMPTY;
  const now = Date.now();
  const fresh: Record<string, number> = {};
  const stale: string[] = [];
  for (const path of paths) {
    const hit = cache.get(path);
    if (hit && now - hit.at < CACHE_TTL) fresh[path] = hit.value;
    else stale.push(path);
  }
  const freshTotals = totalsCache && now - totalsCache.at < CACHE_TTL ? totalsCache.value : undefined;
  if (!stale.length && freshTotals) {
    return { enabled: true, views: fresh, totals: freshTotals };
  }
  const chunks = chunkPaths(stale);
  const requests = chunks.length
    ? chunks.map((chunk, index) => read(chunk, index === 0 && !freshTotals))
    : [read([], !freshTotals)];
  const snapshots = await Promise.all(requests);
  const merged: Record<string, number> = { ...fresh };
  let enabled = false;
  let totals = freshTotals;
  for (const snapshot of snapshots) {
    if (!snapshot.enabled) continue;
    enabled = true;
    for (const [path, value] of Object.entries(snapshot.views)) {
      cache.set(path, { at: now, value });
      merged[path] = value;
    }
    if (snapshot.totals) {
      totals = snapshot.totals;
      totalsCache = { at: now, value: snapshot.totals };
    }
  }
  if (!enabled) return EMPTY;
  return { enabled: true, views: merged, totals };
};

/** Site-wide accumulated traffic for the About stat card. */
export const readSiteTotals = async (): Promise<{ pageviews: number; visitors: number } | undefined> => {
  if (!viewsEnabled()) return undefined;
  const now = Date.now();
  if (totalsCache && now - totalsCache.at < CACHE_TTL) return totalsCache.value;
  try {
    const response = await fetch('/api/views?totals=1', { headers: { Accept: 'application/json' } });
    if (!response.ok) return undefined;
    const payload = (await response.json()) as { enabled?: boolean; totals?: { pageviews: number; visitors: number } };
    if (!payload?.enabled || !payload.totals) return undefined;
    totalsCache = { at: now, value: payload.totals };
    return payload.totals;
  } catch {
    return undefined;
  }
};

export const articlePath = (postId: string) => `/posts/${encodeURIComponent(postId)}/`;

export const formatViews = (value: number | undefined) => {
  if (value === undefined) return '—';
  if (value < 1000) return String(value);
  if (value < 10000) return `${(value / 1000).toFixed(1)}k`;
  return `${Math.round(value / 1000)}k`;
};
