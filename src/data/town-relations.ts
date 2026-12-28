import type { FriendLink } from '../config/site';
import type { TownPostSummary } from '../scene/brick-town/types';

export type TownTourRoute = {
  id: string;
  label: string;
  description: string;
  postIds: readonly string[];
};

export const TOWN_TOUR_ROUTES: readonly TownTourRoute[] = [
  {
    id: 'go-micro',
    label: 'Go 后端进阶线',
    description: '从语法并发一路走到微服务与领域驱动设计',
    postIds: ['go-basic', 'go-goroutine', 'go-gin', 'go-sql', 'go-redis', 'go-kitex', 'go-etcd', 'go-DDD'],
  },
  {
    id: 'ai-agent',
    label: 'Agent 与 RAG 线',
    description: '从 Eino 实战到 RAG 与 AIM 项目复盘',
    postIds: ['go-Agent', 'go-rag1', 'go-AIM'],
  },
  {
    id: 'campus-life',
    label: '成长随笔线',
    description: '大学与技术成长路上的一路记录',
    postIds: ['diary1', 'diary2', 'diary4', 'diary6', 'term1', 'diary8', 'diary9', 'summary-2026'],
  },
];

/**
 * Curated semantic bridges linking closely related posts across different
 * town buildings so knowledge trails visibly arc between distinct series.
 */
const SEMANTIC_BRIDGES: readonly (readonly string[])[] = [
  // Concurrency & runtime
  ['go-basic', 'go-usually', 'go-interface', 'go-goroutine'],
  ['go-goroutine', 'go-goroutine-pool', 'CO', 'go-kitex'],
  // Web & auth & gateway
  ['go-gin', 'go-hertz', 'go-jwt', 'go-APIgateway', 'go-user-demo'],
  // Storage & caching & cloud disk
  ['go-sql', 'go-redis', 'go-minio', 'claran-cloud-disk', 'go-DataConsistency'],
  // Microservices & distributed systems
  ['go-kitex', 'go-etcd', 'go-microservice-strategy', 'go-APIgateway', 'go-observability', 'go-DataConsistency', 'go-MQ'],
  // Engineering & architecture
  ['go-DDD', 'go-Newfunc', 'claran-cloud-disk', 'go-user-demo', 'go-AIM'],
  ['go-viper-zap', 'go-observability', 'go-error', 'go-test'],
  ['go-email', 'go-user-demo', 'go-jwt', 'docker'],
  // Agent & RAG
  ['go-Agent', 'go-rag1', 'go-AIM', 'go-kitex', 'go-redis'],
  // Systems & tools & languages
  ['docker', 'linux', 'CO', 'go-etcd', 'go-observability'],
  ['java-basic', 'java-class', 'go-interface', 'go-basic'],
  // Essays & campus milestones
  ['diary1', 'diary2', 'diary3', 'diary4', 'diary5', 'term1'],
  ['diary6', 'diary7', 'diary8', 'diary9', 'term1'],
  ['summary-2026', 'diary9', 'go-AIM', 'go-Agent', 'claran-cloud-disk'],
  ['text-basic-m', 'diary4', 'diary7', 'term1'],
];

const CURATED_NEIGHBORS: ReadonlyMap<string, ReadonlyMap<string, number>> = (() => {
  const graph = new Map<string, Map<string, number>>();
  const link = (a: string, b: string, weight: number) => {
    if (a === b) return;
    let map = graph.get(a);
    if (!map) {
      map = new Map<string, number>();
      graph.set(a, map);
    }
    map.set(b, (map.get(b) ?? 0) + weight);
  };
  for (const chain of SEMANTIC_BRIDGES) {
    for (let i = 0; i < chain.length; i++) {
      for (let j = i + 1; j < chain.length; j++) {
        const dist = j - i;
        const weight = dist === 1 ? 6 : dist === 2 ? 3.5 : 2;
        link(chain[i], chain[j], weight);
        link(chain[j], chain[i], weight);
      }
    }
  }
  return graph;
})();

const buildingKeyOf = (post: TownPostSummary) => (post.series ? `series:${post.series}` : `post:${post.id}`);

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
  const curated = CURATED_NEIGHBORS.get(postId);

  const scored = posts
    .filter((candidate) => candidate.id !== postId)
    .map((candidate) => {
      const sameBuilding = buildingKeyOf(candidate) === sourceBuilding;
      let score = curated?.get(candidate.id) ?? 0;

      for (const tag of candidate.tags ?? []) {
        if (sourceTags.has(tag.trim().toLowerCase())) score += 2.4;
      }
      if (candidate.category && candidate.category === source.category) {
        score += 1.4;
      }

      // Strongly prefer posts in distinct buildings so 3D light trails visibly
      // bridge across different houses in the town.
      if (!sameBuilding && score > 0) score += 3.2;
      else if (sameBuilding) score -= 2.4;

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

  // First pass: pick distinct non-source buildings so arcs fan out cleanly.
  const picked: string[] = [];
  const usedBuildings = new Set<string>([sourceBuilding]);
  for (const entry of scored) {
    if (picked.length >= limit) break;
    if (usedBuildings.has(entry.buildingKey)) continue;
    usedBuildings.add(entry.buildingKey);
    picked.push(entry.candidate.id);
  }
  // Second pass: fill remaining slots if fewer distinct buildings matched.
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

const FRIEND_TAG_RULES: ReadonlyArray<{
  match: (tag: string) => boolean;
  categories: readonly string[];
  keywords: readonly string[];
}> = [
  {
    match: (t) => t === 'go' || t === 'golang',
    categories: ['golang', 'go'],
    keywords: ['go', 'golang', 'gin', 'hertz', 'kitex', 'goroutine', 'ddd', 'etcd'],
  },
  {
    match: (t) => t === 'java',
    categories: ['其他语言', 'java'],
    keywords: ['java', '面向对象'],
  },
  {
    match: (t) => t === 'ai' || t === 'llm',
    categories: ['agent'],
    keywords: ['agent', 'rag', 'llm', 'aim', 'eino', 'ai'],
  },
  {
    match: (t) => t === 'agent',
    categories: ['agent'],
    keywords: ['agent', 'rag', 'aim', 'eino'],
  },
  {
    match: (t) => t.includes('运维') || t === 'ops' || t === 'devops',
    categories: ['工具'],
    keywords: ['linux', 'docker', 'wsl', '可观测', 'etcd', '网关'],
  },
  {
    match: (t) => t.includes('全栈') || t === 'geek',
    categories: ['底层', '工具'],
    keywords: ['项目', '架构', '底层', '网关', '网盘', 'ddd', '微服务', '计组', '计算机组成'],
  },
];

export function getFriendResonancePostIds(
  friend: FriendLink,
  posts: readonly TownPostSummary[],
  limit = 6,
): string[] {
  if (limit <= 0 || !posts.length) return [];
  const friendTags = (friend.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);
  if (!friendTags.length) return [];

  const matchedRules = FRIEND_TAG_RULES.filter((rule) => friendTags.some((t) => rule.match(t)));

  const scored = posts
    .map((post) => {
      const cat = (post.category ?? '').trim().toLowerCase();
      const postTags = (post.tags ?? []).map((t) => t.trim().toLowerCase());
      const haystack = `${post.title} ${post.series ?? ''} ${postTags.join(' ')} ${post.id}`.toLowerCase();

      let score = 0;
      for (const ft of friendTags) {
        if (cat === ft || postTags.some((pt) => pt === ft || pt.includes(ft))) score += 5;
      }
      for (const rule of matchedRules) {
        if (rule.categories.some((c) => cat === c || cat.includes(c))) score += 4;
        for (const kw of rule.keywords) {
          if (haystack.includes(kw)) {
            score += 1.6;
            break;
          }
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

  // Prefer distinct buildings first so friend resonance trails illuminate several roofs.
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
