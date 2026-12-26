import type { FriendLink } from '../config/site';
import type { TownPostSummary } from '../scene/brick-town/types';

export type TownTourRoute = {
  id: string;
  label: string;
  description: string;
  postIds: readonly string[];
};

const buildingKeyOf = (post: TownPostSummary) => (post.series ? `series:${post.series}` : `post:${post.id}`);

/**
 * Dynamically builds up to 3 thematic tour routes from the site's largest
 * categories that span at least 2 distinct buildings in the town.
 */
export function buildAutoTourRoutes(posts: readonly TownPostSummary[], maxRoutes = 3): TownTourRoute[] {
  if (posts.length < 2) return [];
  const byCategory = new Map<string, TownPostSummary[]>();
  for (const post of posts) {
    const cat = post.category?.trim();
    if (!cat) continue;
    const list = byCategory.get(cat) ?? [];
    list.push(post);
    byCategory.set(cat, list);
  }

  return [...byCategory.entries()]
    .map(([category, items]) => {
      const sorted = [...items].sort((a, b) => +new Date(a.date) - +new Date(b.date));
      const distinctBuildings = new Set(sorted.map(buildingKeyOf)).size;
      return { category, sorted, distinctBuildings };
    })
    .filter((entry) => entry.distinctBuildings >= 2)
    .sort((a, b) => b.distinctBuildings - a.distinctBuildings || b.sorted.length - a.sorted.length)
    .slice(0, maxRoutes)
    .map(({ category, sorted }) => {
      // Pick up to 8 stops prioritizing distinct buildings so the golden tour arc
      // travels cleanly across the town.
      const picked: string[] = [];
      const seenBuildings = new Set<string>();
      for (const post of sorted) {
        if (picked.length >= 8) break;
        const key = buildingKeyOf(post);
        if (seenBuildings.has(key)) continue;
        seenBuildings.add(key);
        picked.push(post.id);
      }
      return {
        id: `tour:${category}`,
        label: `${category}线`,
        description: `按时间串联「${category}」分类的 ${picked.length} 处建筑`,
        postIds: picked,
      };
    });
}

/**
 * Computes related posts for 3D knowledge light-trail arcs using shared tags
 * and category, preferring posts in distinct buildings so arcs span across roofs.
 */
export function getRelatedPostIds(
  postId: string,
  posts: readonly TownPostSummary[],
  limit = 4,
): string[] {
  if (limit <= 0 || !posts.length) return [];
  const source = posts.find((post) => post.id === postId);
  if (!source) return [];

  const sourceBuilding = buildingKeyOf(source);
  const sourceTags = new Set((source.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean));

  const scored = posts
    .filter((candidate) => candidate.id !== postId)
    .map((candidate) => {
      const sameBuilding = buildingKeyOf(candidate) === sourceBuilding;
      let score = 0;

      for (const tag of candidate.tags ?? []) {
        if (sourceTags.has(tag.trim().toLowerCase())) score += 2.6;
      }
      if (candidate.category && candidate.category === source.category) {
        score += 1.4;
      }

      if (!sameBuilding && score > 0) score += 3.0;
      else if (sameBuilding) score -= 2.2;

      return {
        candidate,
        sameBuilding,
        buildingKey: buildingKeyOf(candidate),
        score,
      };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) =>
      b.score - a.score
      || Number(a.sameBuilding) - Number(b.sameBuilding)
      || (b.candidate.wordCount ?? 0) - (a.candidate.wordCount ?? 0)
      || b.candidate.date.localeCompare(a.candidate.date),
    );

  const picked: string[] = [];
  const usedBuildings = new Set<string>([sourceBuilding]);
  for (const entry of scored) {
    if (picked.length >= limit) break;
    if (usedBuildings.has(entry.buildingKey)) continue;
    usedBuildings.add(entry.buildingKey);
    picked.push(entry.candidate.id);
  }
  if (picked.length < limit) {
    const pickedSet = new Set(picked);
    for (const entry of scored) {
      if (picked.length >= limit) break;
      if (pickedSet.has(entry.candidate.id)) continue;
      pickedSet.add(entry.candidate.id);
      picked.push(entry.candidate.id);
    }
  }
  return picked;
}

/**
 * Matches a friend link's optional `tags` (or keywords in `description`)
 * against article categories, tags, and titles for golden resonance arcs.
 */
export function getFriendResonancePostIds(
  friend: FriendLink,
  posts: readonly TownPostSummary[],
  limit = 6,
): string[] {
  if (limit <= 0 || !posts.length) return [];
  const explicitTags = (friend.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);
  const desc = (friend.description ?? '').trim().toLowerCase();
  if (!explicitTags.length && !desc) return [];

  const scored = posts
    .map((post) => {
      const cat = (post.category ?? '').trim().toLowerCase();
      const postTags = (post.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);
      const haystack = `${post.title} ${post.series ?? ''} ${postTags.join(' ')} ${cat}`.toLowerCase();

      let score = 0;
      for (const ft of explicitTags) {
        if (cat === ft || postTags.some((pt) => pt === ft || pt.includes(ft))) score += 5;
        else if (haystack.includes(ft)) score += 2.2;
      }
      if (!explicitTags.length && desc) {
        if (cat && desc.includes(cat)) score += 3;
        for (const pt of postTags) {
          if (pt.length >= 2 && desc.includes(pt)) score += 2.5;
        }
      }
      return { post, score, buildingKey: buildingKeyOf(post) };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) =>
      b.score - a.score
      || (b.post.wordCount ?? 0) - (a.post.wordCount ?? 0)
      || b.post.date.localeCompare(a.post.date),
    );

  const picked: string[] = [];
  const usedBuildings = new Set<string>();
  for (const entry of scored) {
    if (picked.length >= limit) break;
    if (usedBuildings.has(entry.buildingKey)) continue;
    usedBuildings.add(entry.buildingKey);
    picked.push(entry.post.id);
  }
  if (picked.length < limit) {
    const pickedSet = new Set(picked);
    for (const entry of scored) {
      if (picked.length >= limit) break;
      if (pickedSet.has(entry.post.id)) continue;
      pickedSet.add(entry.post.id);
      picked.push(entry.post.id);
    }
  }
  return picked;
}

const READ_STORAGE_KEY = 'town:read-posts';

export function loadReadPostIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(READ_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (typeof item === 'string' && item.trim() && !seen.has(item)) {
        seen.add(item);
        unique.push(item);
      }
    }
    return unique;
  } catch {
    return [];
  }
}

export function markPostRead(postId: string): string[] {
  const id = postId.trim();
  const current = loadReadPostIds();
  if (!id) return current;
  if (current.includes(id)) return current;
  const next = [...current, id];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / private-mode write errors.
    }
  }
  return next;
}
