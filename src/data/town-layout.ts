import { inTownOutline } from './town-outline';

export type RegionKind = 'road' | 'river' | 'forest' | 'landmark' | 'buildable';
export type Point = { x: number; z: number };

export interface WorldRegion {
  id: string;
  kind: RegionKind;
  polygon: Point[];
}

export type TownBuildingStyle =
  | 'cottage' | 'townhouse' | 'stonehouse' | 'villa' | 'rowhouse' | 'workshop'
  | 'shop' | 'forge' | 'inn' | 'watchtower' | 'chapel' | 'windmill' | 'clocktower';

export type TownSpecialStyle = Extract<TownBuildingStyle, 'shop' | 'forge' | 'inn' | 'watchtower' | 'chapel' | 'windmill' | 'clocktower'>;

/** Extra empty ground kept around each building for a readable town scale. */
export const BUILDING_GAP = 1.30;

/** Shared world coordinate frame used by Babylon and the article mini-map. */
export const townBoard = { minX: -34.56, maxX: 34.56, minZ: -28.80, maxZ: 28.80 } as const;

export interface TownPlot {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  roof: 'gable' | 'hip' | 'flat';
  walls: 'stone' | 'plaster' | 'timber';
  accent: number;
  postId?: string;
  floor?: number;
  style: TownBuildingStyle;
  special?: TownSpecialStyle;
  seedIndex: number;
  seriesPostIds?: string[];
  category?: string;
  wordCount?: number;
  landmarkTier?: 'standard' | 'grand';
}

export interface LayoutPost {
  id: string;
  series?: string;
  seriesIndex?: number;
  date?: string;
  category?: string;
  wordCount?: number;
}

export type TownEntityKind = 'farm' | 'fence' | 'shrub';

export interface TownEntity {
  id: string;
  kind: TownEntityKind;
  x: number;
  z: number;
  width: number;
  depth: number;
  rotation?: number;
}

export interface TownFeature extends Point {
  id: string;
  kind: 'about' | 'chronicle';
  width: number;
  depth: number;
  title: string;
  summary: string;
  href: string;
}
export interface TownFriendHut extends Point {
  id: string;
  width: number;
  depth: number;
  rotation: number;
  accent: number;
  variant?: 'cottage' | 'cafe' | 'atelier' | 'courtyard';
}
export interface TownHamlet {
  center: Point;
  radius: number;
  huts: TownFriendHut[];
  path: Point[];
}
export type TownCompanionId = 'bailongniang' | 'jiqimao' | 'dafeiyu';
export interface TownCompanionHouse extends Point {
  id: TownCompanionId;
  width: number;
  depth: number;
  rotation: number;
  pond?: Point;
}
export interface TownCompanionEnclave {
  center: Point;
  radius: number;
  houses: TownCompanionHouse[];
  path: Point[];
}
const FRIEND_HUT_VARIANTS: Array<NonNullable<TownFriendHut['variant']>> = ['cottage', 'cafe', 'atelier', 'courtyard'];
const createTownHamlet = (friends: { id: string }[]): TownHamlet | undefined => {
  if (!friends.length) return;
  const center = { x: 22, z: -13 };
  const entrance = Math.atan2(-center.z, -center.x);
  const slots: Array<Point & { radius: number; rotation: number }> = [];
  // Fill the far arc first, leaving the green and empty lots for future friends.
  for (let radius = 9.6; radius <= 16.1; radius += 3.2) {
    const count = Math.floor(Math.PI * 2 * radius / 3);
    for (let index = 0; index < count; index++) {
      const offset = index === 0 ? 0 : Math.ceil(index / 2) * (index % 2 ? -1 : 1);
      const angle = entrance + Math.PI + offset * Math.PI * 2 / count;
      const entranceDistance = Math.abs(Math.atan2(Math.sin(angle - entrance), Math.cos(angle - entrance)));
      if (entranceDistance < Math.PI / 6) continue;
      const x = center.x + Math.cos(angle) * radius, z = center.z + Math.sin(angle) * radius;
      const footprint = { x, z, width: 2.8, depth: 2.8 };
      if ([-1, 1].some(dx => [-1, 1].some(dz => !inTownOutline({ x: x + dx * 1.4, z: z + dz * 1.4 })))) continue;
      if ([river, ...roads].some(region => intersectsRegion(footprint, region))) continue;
      slots.push({ x, z, radius, rotation: Math.atan2(center.x - x, center.z - z) });
    }
  }
  if (friends.length > slots.length) throw new Error(`The friend hamlet's ${slots.length} terrain-safe lots are full; extend its reserved area before adding more friends.`);
  const usedSlots = slots.slice(0, friends.length);
  const huts: TownFriendHut[] = friends.map((friend, index) => ({
    x: usedSlots[index].x,
    z: usedSlots[index].z,
    rotation: usedSlots[index].rotation,
    id: friend.id,
    width: 1.44,
    depth: 1.08,
    accent: index % 5,
    variant: FRIEND_HUT_VARIANTS[index % FRIEND_HUT_VARIANTS.length],
  }));
  const radius = Math.max(9.6, ...usedSlots.map(slot => slot.radius));
  const ring = Array.from({ length: 49 }, (_, index) => {
    const angle = entrance + index * Math.PI / 24;
    return { x: center.x + Math.cos(angle) * 8.3, z: center.z + Math.sin(angle) * 8.3 };
  });
  return { center, radius, huts, path: [...ring, { x: 11.5, z: -6.8 }, { x: 9.2, z: 1.6 }] };
};

export const townFeatures: TownFeature[] = [
  {
    id: 'about', kind: 'about', x: 0, z: 0, width: 2.24, depth: 2,
    title: '关于', summary: '关于作者，以及这座积木小镇。', href: '/about/',
  },
  {
    id: 'chronicle', kind: 'chronicle', x: -2.30, z: 2.15, width: 0.96, depth: 0.96,
    title: '镇志迎客碑', summary: '小镇建镇记录、馆藏字数与热门地标。', href: '/about/',
  },
];

export interface LayoutDiaryEntry {
  id: string;
  /** ISO date; used to place month markers and to order the lane. */
  date?: string;
}

/**
 * One notice board in the diary district. Each short note gets its own board,
 * mirroring how every article gets its own building: the town stays readable
 * as "one place, one entry" instead of hiding all notes behind a single prop.
 */
export interface TownDiaryBoard {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  rotation: number;
  /** Lean in radians; older boards lean, archived ones lean furthest. */
  tilt: number;
  /** Stable accent index so a board keeps its colour across builds. */
  accent: number;
  form: 'board' | 'cork' | 'chalk' | 'awning';
  state: 'new' | 'mid' | 'old' | 'archived';
}

/** A season tree that divides the diary lane by month. */
export interface TownDiaryMonthMarker {
  key: string;
  month: number;
  x: number;
  z: number;
  rotation: number;
}

export interface TownDiaryDistrict {
  id: string;
  kind: 'diary';
  x: number;
  z: number;
  boards: TownDiaryBoard[];
  archived: TownDiaryBoard[];
  months: TownDiaryMonthMarker[];
  singleBoard: TownDiaryBoard;
  path: Point[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export type DiaryLayoutMode = 'district' | 'single';

export interface TownLayout {
  seed: string;
  regions: WorldRegion[];
  entities: TownEntity[];
  plots: TownPlot[];
  /** All collision-reserved article lots, including currently empty lots. */
  reservedPlots: TownPlot[];
  features?: TownFeature[];
  hamlet?: TownHamlet;
  companions?: TownCompanionEnclave;
  /** Diary notice-board district, when the site has short notes. */
  diary?: TownDiaryDistrict;
  center: Point;
}

// Article plots can now use the quiet outer field as well as the town core.
// This is still kept just inside the diorama edge so every building retains a
// small grass margin and never clips the raised board wall. Existing ground
// bricks and decorations are not removed: layout is calculated before the
// world renderer and the same occupancy contract makes the reservation win.
export const visibleBuildingBounds = {
  minX: -31.0,
  maxX: 31.0,
  minZ: -25.0,
  maxZ: 25.0,
};

const worldBounds: WorldRegion = {
  id: 'world-buildable',
  kind: 'buildable',
  polygon: [{ x: -32.4, z: -26.6 }, { x: 32.4, z: -26.6 }, { x: 32.4, z: 26.6 }, { x: -32.4, z: 26.6 }],
};

const catmullRomPoint = (p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point => {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    z: 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
  };
};

const samplePath = (points: Point[], detail = 6) => {
  const samples: Point[] = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[Math.max(0, index - 1)];
    const p1 = points[index];
    const p2 = points[index + 1];
    const p3 = points[Math.min(points.length - 1, index + 2)];
    for (let step = 0; step < detail; step += 1) samples.push(catmullRomPoint(p0, p1, p2, p3, step / detail));
  }
  samples.push(points[points.length - 1]);
  return samples;
};

const corridorPolygon = (centerline: Point[], halfWidth: number): Point[] => {
  const samples = samplePath(centerline);
  const left: Point[] = [];
  const right: Point[] = [];
  samples.forEach((point, index) => {
    const previous = samples[Math.max(0, index - 1)];
    const next = samples[Math.min(samples.length - 1, index + 1)];
    const tangentX = next.x - previous.x;
    const tangentZ = next.z - previous.z;
    const length = Math.hypot(tangentX, tangentZ) || 1;
    const normalX = -tangentZ / length;
    const normalZ = tangentX / length;
    const taper = index === 0 || index === samples.length - 1 ? 0.84 : 1;
    left.push({ x: point.x + normalX * halfWidth * taper, z: point.z + normalZ * halfWidth * taper });
    right.push({ x: point.x - normalX * halfWidth * taper, z: point.z - normalZ * halfWidth * taper });
  });
  return [...left, ...right.reverse()];
};

export const riverCenterline: Point[] = [
  { x: -18.8, z: -30 }, { x: -15.1, z: -17.4 }, { x: -13.7, z: -12.2 }, { x: -12.0, z: -8.4 },
  { x: -11.5, z: -4.4 }, { x: -10.8, z: -0.7 }, { x: -9.2, z: 3.6 }, { x: -8.2, z: 8.0 },
  { x: -7.3, z: 13.8 }, { x: -8.8, z: 22.5 }, { x: -10.0, z: 32 },
].map(point => ({ x: point.x + 3.0, z: point.z }));

export const roadCenterlines: Record<string, Point[]> = {
  main: [{ x: -0.7, z: -36 }, { x: 0.15, z: -15 }, { x: 0.3, z: -10.5 }, { x: 0.8, z: -6 }, { x: 0.35, z: -1.8 }, { x: 0.2, z: 2.5 }, { x: -0.5, z: 7.2 }, { x: -1.65, z: 11.4 }, { x: -2.4, z: 36 }],
  // Branch roads overshoot the board so their paved surface is clipped by
  // the diorama edge instead of stopping in the field.
  east: [{ x: 0.1, z: 0.1 }, { x: 3.7, z: 0.4 }, { x: 7.6, z: 1.2 }, { x: 11.4, z: 2.2 }, { x: 15, z: 3.8 }, { x: 38, z: 11.8 }],
  west: [{ x: -0.2, z: 0 }, { x: -3.5, z: -1.1 }, { x: -6.9, z: -2.8 }, { x: -10.2, z: -4.5 }, { x: -13.4, z: -6.6 }, { x: -38, z: -14.2 }],
  north: [{ x: -0.8, z: 4.2 }, { x: 1.1, z: 6.3 }, { x: 3.5, z: 8.7 }, { x: 5.8, z: 11.2 }, { x: 7.2, z: 13.8 }, { x: 14.8, z: 34 }],
};

export const roadWidths = { main: 1.72, east: 1.6, west: 1.56, north: 1.64 } as const;
export const riverWidth = 1.96;

// A narrow loop keeps moving characters on the edge of the central plaza
// instead of sending them through the well and benches. The first point is
// the south gate, then the route travels clockwise around the east side to
// the north gate. The final repeated point closes the rendered corridor.
export const townCenterRing: Point[] = [
  { x: 0.31, z: -2.20 },
  { x: 1.30, z: -1.79 },
  { x: 2.06, z: -0.75 },
  { x: 2.20, z: 0.31 },
  { x: 1.79, z: 1.33 },
  { x: 0.81, z: 2.06 },
  { x: -0.31, z: 2.20 },
  { x: -1.46, z: 1.68 },
  { x: -2.13, z: 0.57 },
  { x: -2.13, z: -0.57 },
  { x: -1.46, z: -1.68 },
  { x: -0.68, z: -2.10 },
  { x: 0.31, z: -2.20 },
];
export const townCenterRingWidth = 0.66;
// Visual road disk under the plaza. The plaza is rendered above this disk,
// while the larger disk edge meets the four existing road branches.
export const townCenterRoundaboutRadius = 2.28;
export const townCenterRingConnectors: Point[][] = [[townCenterRing[6], roadCenterlines.north[0]]];

// These are the routes used by pedestrians. They reuse the authored road
// exits but replace the plaza-crossing center sections with the
// ring's outer arc. Keeping them data-driven also gives the spatial verifier a
// single source of truth for the movement network.
export const townTravelRoutes: Record<string, Point[]> = {
  // South main road -> the east side of the ring -> north main road.
  main: [
    ...roadCenterlines.main.slice(0, 4),
    townCenterRing[0], townCenterRing[1], townCenterRing[2], townCenterRing[3], townCenterRing[4], townCenterRing[5], townCenterRing[6],
    ...roadCenterlines.main.slice(5),
  ],
  // East road -> the north side of the ring -> north road.
  east: [
    ...roadCenterlines.east.slice(1).reverse(),
    townCenterRing[3], townCenterRing[4], townCenterRing[5], townCenterRing[6],
    roadCenterlines.north[0], ...roadCenterlines.north.slice(1),
  ],
  // West road -> the south side of the ring -> south main road.
  west: [
    ...roadCenterlines.west.slice(1).reverse(),
    townCenterRing[9], townCenterRing[10], townCenterRing[11], townCenterRing[0],
    ...roadCenterlines.main.slice(0, 4).reverse(),
  ],
  // North road -> the west side of the ring -> west road.
  north: [
    ...roadCenterlines.north.slice(1).reverse(),
    roadCenterlines.north[0], townCenterRing[6], townCenterRing[7], townCenterRing[8], townCenterRing[9],
    ...roadCenterlines.west.slice(1),
  ],
};

const river: WorldRegion = {
  id: 'river-west',
  kind: 'river',
  polygon: corridorPolygon(riverCenterline, riverWidth / 2),
};

const forest: WorldRegion = {
  id: 'pine-grove-east',
  kind: 'forest',
  polygon: [{ x: 9.1, z: 6.6 }, { x: 17.2, z: 6.3 }, { x: 17.8, z: 14.6 }, { x: 7.2, z: 14.4 }, { x: 7.1, z: 9.4 }],
};

const northGrove: WorldRegion = {
  id: 'north-grove',
  kind: 'forest',
  polygon: [{ x: -16.6, z: 9.5 }, { x: -11.6, z: 10.2 }, { x: -10.4, z: 14.8 }, { x: -17.5, z: 14.9 }],
};

const southOrchard: WorldRegion = {
  id: 'south-orchard',
  kind: 'forest',
  polygon: [{ x: 7.5, z: -14.6 }, { x: 12.1, z: -14.2 }, { x: 12.6, z: -11.1 }, { x: 9.9, z: -10.2 }, { x: 7.2, z: -11.8 }],
};


const roads: WorldRegion[] = [
  { id: 'road-main', kind: 'road', polygon: corridorPolygon(roadCenterlines.main, roadWidths.main / 2) },
  { id: 'road-branch-east', kind: 'road', polygon: corridorPolygon(roadCenterlines.east, roadWidths.east / 2) },
  { id: 'road-branch-west', kind: 'road', polygon: corridorPolygon(roadCenterlines.west, roadWidths.west / 2) },
  { id: 'road-north', kind: 'road', polygon: corridorPolygon(roadCenterlines.north, roadWidths.north / 2) },
  { id: 'road-town-center-ring', kind: 'road', polygon: corridorPolygon(townCenterRing, townCenterRingWidth / 2) },
  ...townCenterRingConnectors.map((path, index) => ({ id: `road-town-center-connector-${index}`, kind: 'road' as const, polygon: corridorPolygon(path, townCenterRingWidth / 2) })),
];

const landmark: WorldRegion = {
  id: 'town-center',
  kind: 'landmark',
  polygon: [{ x: -3.1, z: -3.1 }, { x: 3.1, z: -3.1 }, { x: 3.1, z: 3.1 }, { x: -3.1, z: 3.1 }],
};

// These are authored scene entities, not decorative afterthoughts. They are
// shared by the renderer and the article plot allocator so a new house cannot
// be placed through a farm bed, fence, or fixed shrub cluster.
export const townEntities: TownEntity[] = [
  { id: 'farm-west', kind: 'farm', x: 5.7, z: -7.7, width: 2.5, depth: 1.55, rotation: 0.12 },
  { id: 'farm-south', kind: 'farm', x: 8.8, z: -6.8, width: 2.7, depth: 1.6, rotation: 0.12 },
  { id: 'farm-north-east', kind: 'farm', x: 8.4, z: 5.4, width: 3.0, depth: 1.65, rotation: 0.12 },
  { id: 'fence-west-edge', kind: 'fence', x: -2.8, z: 5.0, width: 2.0, depth: 0.32, rotation: -0.2 },
  { id: 'fence-east-edge', kind: 'fence', x: 7.75, z: -5.25, width: 2.5, depth: 0.32, rotation: 0.28 },
  { id: 'shrub-west-1', kind: 'shrub', x: -6.2, z: -8.8, width: 1.15, depth: 1.0 },
  { id: 'shrub-west-2', kind: 'shrub', x: -6.3, z: -10.8, width: 1.15, depth: 1.0 },
  { id: 'shrub-east-1', kind: 'shrub', x: 8.5, z: -8.5, width: 1.15, depth: 1.0 },
  { id: 'shrub-east-2', kind: 'shrub', x: 9.75, z: 3.25, width: 1.15, depth: 1.0 },
  { id: 'shrub-north-1', kind: 'shrub', x: -7.25, z: 8.5, width: 1.15, depth: 1.0 },
  { id: 'shrub-north-2', kind: 'shrub', x: 6.5, z: 9.5, width: 1.15, depth: 1.0 },
];

export const worldRegions: WorldRegion[] = [worldBounds, river, forest, northGrove, southOrchard, ...roads, landmark];

const pointInPolygon = (point: Point, polygon: Point[]) => {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    const intersect = ((a.z > point.z) !== (b.z > point.z)) && point.x < ((b.x - a.x) * (point.z - a.z)) / (b.z - a.z) + a.x;
    if (intersect) inside = !inside;
  }
  return inside;
};

const polygonBounds = (polygon: Point[]) => ({
  minX: Math.min(...polygon.map((point) => point.x)),
  maxX: Math.max(...polygon.map((point) => point.x)),
  minZ: Math.min(...polygon.map((point) => point.z)),
  maxZ: Math.max(...polygon.map((point) => point.z)),
});

const overlaps = (a: { x: number; z: number; width: number; depth: number }, b: { x: number; z: number; width: number; depth: number }) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 + BUILDING_GAP && Math.abs(a.z - b.z) < (a.depth + b.depth) / 2 + BUILDING_GAP;

const intersectsRegion = (plot: { x: number; z: number; width: number; depth: number }, region: WorldRegion) => {
  const bounds = polygonBounds(region.polygon);
  if (plot.x + plot.width / 2 < bounds.minX || plot.x - plot.width / 2 > bounds.maxX || plot.z + plot.depth / 2 < bounds.minZ || plot.z - plot.depth / 2 > bounds.maxZ) return false;
  const corners = [
    { x: plot.x - plot.width / 2, z: plot.z - plot.depth / 2 },
    { x: plot.x + plot.width / 2, z: plot.z - plot.depth / 2 },
    { x: plot.x + plot.width / 2, z: plot.z + plot.depth / 2 },
    { x: plot.x - plot.width / 2, z: plot.z + plot.depth / 2 },
  ];
  return corners.some((corner) => pointInPolygon(corner, region.polygon)) || pointInPolygon({ x: plot.x, z: plot.z }, region.polygon);
};

export const isBuildablePlot = (plot: { x: number; z: number; width: number; depth: number }, occupied: Array<{ x: number; z: number; width: number; depth: number }>) => {
  const insideVisibleBand = plot.x - plot.width / 2 >= visibleBuildingBounds.minX
    && plot.x + plot.width / 2 <= visibleBuildingBounds.maxX
    && plot.z - plot.depth / 2 >= visibleBuildingBounds.minZ
    && plot.z + plot.depth / 2 <= visibleBuildingBounds.maxZ;
  if (!insideVisibleBand || !pointInPolygon({ x: plot.x, z: plot.z }, worldBounds.polygon)) return false;
  if ([river, forest, northGrove, southOrchard, ...roads, landmark].some((region) => intersectsRegion(plot, region))) return false;
  if (townEntities.some((entity) => overlaps(plot, entity))) return false;
  return !occupied.some((other) => overlaps(plot, other));
};

// Diary boards line the outer stretch of the east road. The newest note sits
// closest to town and time recedes down the lane. A single straight row on the
// far verge reads as one quiet line of notices well clear of the plaza.
const DIARY_BOARD_WIDTH = 1.3;
const DIARY_BOARD_DEPTH = 0.66;
const DIARY_FORMS: TownDiaryBoard['form'][] = ['board', 'cork', 'chalk', 'awning'];
const DIARY_ROW_OFFSET = 2.6;
const DIARY_LINE_ORIGIN = { x: 0.1, z: 0.1 } as const;
const DIARY_LINE_END = { x: 38, z: 11.8 } as const;
const DIARY_LANE_START = 13.0;
const DIARY_LANE_END_PAD = 2.0;
const DIARY_LANE_STEP = 1.9;
const DIARY_MAX_BOARDS = 9;
const DIARY_ARCHIVE_OFFSET = 1.9;
const DIARY_ARCHIVE_STEP = 1.45;
const DIARY_ARCHIVE_TILT = 0.03;

/** One civic notice board beside the windmill, used in `single` mode. */
export const DIARY_SINGLE_BOARD = { x: -1.2, z: 4.3, width: 1.62, depth: 0.70 } as const;

const DIARY_SINGLE: TownDiaryBoard = {
  id: 'diary-all',
  x: DIARY_SINGLE_BOARD.x,
  z: DIARY_SINGLE_BOARD.z,
  width: DIARY_SINGLE_BOARD.width,
  depth: DIARY_SINGLE_BOARD.depth,
  rotation: 0,
  tilt: 0,
  accent: 0,
  form: 'board',
  state: 'new',
};

export const createTownDiaryDistrict = (
  entries: LayoutDiaryEntry[],
  existingPlots: TownPlot[] = [],
  hamlet?: TownHamlet,
  companions?: TownCompanionEnclave,
): TownDiaryDistrict | undefined => {
  if (!entries.length) return undefined;

  const slots: { along: number; x: number; z: number }[] = [];
  const DIORAMA_ALPHA = Math.PI * 0.68;
  const DIORAMA_BETA = 0.96;
  const cosA = Math.cos(DIORAMA_ALPHA), sinA = Math.sin(DIORAMA_ALPHA);
  const cosB = Math.cos(DIORAMA_BETA), sinB = Math.sin(DIORAMA_BETA);
  const screenOf = (x: number, y: number, z: number) => ({
    x: -x * sinA + z * cosA,
    y: -x * cosA * cosB + y * sinB - z * sinA * cosB,
    depth: -x * cosA * sinB + y * cosB + z * sinA * sinB,
  });
  const BOARD_HEIGHT = 3.0;
  const FLOOR_HEIGHT_ESTIMATE = 1.512;
  const buildingHeight = (plot: TownPlot) => {
    const floors = Math.max(1, plot.seriesPostIds?.length ?? 1);
    return 1.2 + floors * FLOOR_HEIGHT_ESTIMATE + 1.0;
  };
  const rectOf = (x: number, z: number, width: number, depth: number, height: number) => {
    const halfW = width / 2, halfD = depth / 2;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minDepth = Infinity, maxDepth = -Infinity;
    for (const dx of [-halfW, halfW]) {
      for (const dz of [-halfD, halfD]) {
        for (const dy of [0, height]) {
          const p = screenOf(x + dx, dy, z + dz);
          minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
          minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
          minDepth = Math.min(minDepth, p.depth); maxDepth = Math.max(maxDepth, p.depth);
        }
      }
    }
    return { minX, maxX, minY, maxY, minDepth, maxDepth };
  };
  const boardRect = (x: number, z: number) =>
    rectOf(x, z, DIARY_BOARD_WIDTH, DIARY_BOARD_DEPTH, BOARD_HEIGHT);
  const occludedByBuilding = (x: number, z: number) => {
    const board = boardRect(x, z);
    for (const plot of existingPlots) {
      const building = rectOf(plot.x, plot.z, plot.width, plot.depth, buildingHeight(plot));
      if (building.minDepth <= board.maxDepth) continue;
      const overlapX = Math.min(board.maxX, building.maxX) - Math.max(board.minX, building.minX);
      const overlapY = Math.min(board.maxY, building.maxY) - Math.max(board.minY, building.minY);
      if (overlapX > 0.15 && overlapY > 0.15) return true;
    }
    return false;
  };
  const blocked = (x: number, z: number) => {
    if (Math.hypot(x, z) < 4.4) return true;
    for (const plot of existingPlots) {
      if (Math.abs(x - plot.x) < (DIARY_BOARD_WIDTH + plot.width) / 2 + 0.28
        && Math.abs(z - plot.z) < (DIARY_BOARD_DEPTH + plot.depth) / 2 + 0.28) return true;
    }
    for (const entity of townEntities) {
      if (Math.abs(x - entity.x) < (DIARY_BOARD_WIDTH + entity.width) / 2 + 0.2
        && Math.abs(z - entity.z) < (DIARY_BOARD_DEPTH + entity.depth) / 2 + 0.2) return true;
    }
    for (const feature of townFeatures) {
      if (Math.abs(x - feature.x) < (DIARY_BOARD_WIDTH + feature.width) / 2 + 0.4
        && Math.abs(z - feature.z) < (DIARY_BOARD_DEPTH + feature.depth) / 2 + 0.4) return true;
    }
    if (hamlet) {
      if (Math.hypot(x - hamlet.center.x, z - hamlet.center.z) < hamlet.radius + 0.8) return true;
      for (const hut of hamlet.huts) {
        if (Math.abs(x - hut.x) < (DIARY_BOARD_WIDTH + hut.width) / 2 + 0.3
          && Math.abs(z - hut.z) < (DIARY_BOARD_DEPTH + hut.depth) / 2 + 0.3) return true;
      }
    }
    if (companions) {
      if (Math.hypot(x - companions.center.x, z - companions.center.z) < companions.radius + 0.8) return true;
      for (const house of companions.houses) {
        if (Math.abs(x - house.x) < (DIARY_BOARD_WIDTH + house.width) / 2 + 0.3
          && Math.abs(z - house.z) < (DIARY_BOARD_DEPTH + house.depth) / 2 + 0.3) return true;
      }
    }
    for (const region of worldRegions) {
      if (region.kind !== 'road' && region.kind !== 'river') continue;
      if (pointInPolygon({ x, z }, region.polygon)) return true;
    }
    return false;
  };
  const lineDx = DIARY_LINE_END.x - DIARY_LINE_ORIGIN.x;
  const lineDz = DIARY_LINE_END.z - DIARY_LINE_ORIGIN.z;
  const lineLength = Math.hypot(lineDx, lineDz);
  const lineUx = lineDx / lineLength;
  const lineUz = lineDz / lineLength;
  const normalX = lineUz;
  const normalZ = -lineUx;
  const spaced: typeof slots = [];
  for (let index = 0; ; index += 1) {
    const along = DIARY_LANE_START + index * DIARY_LANE_STEP;
    if (along > lineLength - DIARY_LANE_END_PAD) break;
    const x = DIARY_LINE_ORIGIN.x + lineUx * along + normalX * DIARY_ROW_OFFSET;
    const z = DIARY_LINE_ORIGIN.z + lineUz * along + normalZ * DIARY_ROW_OFFSET;
    if (blocked(x, z)) continue;
    if (occludedByBuilding(x, z)) continue;
    spaced.push({ along, x, z });
  }
  const capacity = Math.min(spaced.length, DIARY_MAX_BOARDS);
  spaced.length = capacity;

  const toBoard = (entry: LayoutDiaryEntry, slot: { x: number; z: number }, index: number): TownDiaryBoard => {
    const jitter = (index % 3) - 1;
    return {
      id: entry.id,
      x: Number(slot.x.toFixed(3)),
      z: Number(slot.z.toFixed(3)),
      width: DIARY_BOARD_WIDTH,
      depth: DIARY_BOARD_DEPTH,
      rotation: jitter * 0.05,
      tilt: 0,
      accent: index % 4,
      form: DIARY_FORMS[index % DIARY_FORMS.length],
      state: 'new',
    };
  };

  const activeEntries = entries.slice(0, capacity);
  const overflowEntries = entries.slice(capacity);
  const boardCount = activeEntries.length;
  const thirdSize = Math.max(1, Math.ceil(boardCount / 3));
  const boards = activeEntries.map((entry, index) => {
    const board = toBoard(entry, spaced[index], index);
    const third = Math.floor(index / thirdSize);
    board.state = third <= 0 ? 'new' : third === 1 ? 'mid' : 'old';
    board.tilt = board.state === 'new' ? 0 : board.state === 'mid' ? 0.026 : 0.052;
    return board;
  });

  const lastActive = spaced[spaced.length - 1];
  const archiveStart = (lastActive?.along ?? DIARY_LANE_START) + 2.6;
  const archived: TownDiaryBoard[] = overflowEntries.map((entry, index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const along = Math.min(lineLength - 1.0, archiveStart - column * DIARY_ARCHIVE_STEP);
    const across = DIARY_ROW_OFFSET + DIARY_ARCHIVE_OFFSET + row * 1.15;
    const x = DIARY_LINE_ORIGIN.x + lineUx * along + normalX * across;
    const z = DIARY_LINE_ORIGIN.z + lineUz * along + normalZ * across;
    return {
      id: entry.id,
      x: Number(x.toFixed(3)),
      z: Number(z.toFixed(3)),
      width: DIARY_BOARD_WIDTH,
      depth: DIARY_BOARD_DEPTH,
      rotation: (index % 2 ? 1 : -1) * 0.08,
      tilt: DIARY_ARCHIVE_TILT,
      accent: index % 4,
      form: 'board',
      state: 'archived',
    };
  });

  const months: TownDiaryMonthMarker[] = [];
  for (let index = 1; index < activeEntries.length; index += 1) {
    const previousKey = (activeEntries[index - 1].date ?? '').slice(0, 7);
    const currentKey = (activeEntries[index].date ?? '').slice(0, 7);
    if (!currentKey || currentKey === previousKey) continue;
    const along = (spaced[index - 1].along + spaced[index].along) / 2;
    const offset = DIARY_ROW_OFFSET + 2.0;
    const x = DIARY_LINE_ORIGIN.x + lineUx * along + normalX * offset;
    const z = DIARY_LINE_ORIGIN.z + lineUz * along + normalZ * offset;
    months.push({ key: currentKey, month: Number(currentKey.slice(5, 7)), x: Number(x.toFixed(3)), z: Number(z.toFixed(3)), rotation: 0 });
  }

  const all = [...boards, ...archived, ...months, DIARY_SINGLE];
  const bounds = {
    minX: Math.min(...all.map((item) => item.x)) - 1.4,
    maxX: Math.max(...all.map((item) => item.x)) + 1.4,
    minZ: Math.min(...all.map((item) => item.z)) - 1.4,
    maxZ: Math.max(...all.map((item) => item.z)) + 1.4,
  };
  return {
    id: 'diary-district',
    kind: 'diary',
    x: Number(((bounds.minX + bounds.maxX) / 2).toFixed(3)),
    z: Number(((bounds.minZ + bounds.maxZ) / 2).toFixed(3)),
    boards,
    archived,
    months,
    singleBoard: DIARY_SINGLE,
    path: roadCenterlines.east,
    bounds,
  };
};

const hashSeed = (seed: string) => [...seed].reduce((acc, char) => (acc * 31 + char.charCodeAt(0)) >>> 0, 2166136261);
const rngFor = (seed: string) => {
  let state = hashSeed(seed);
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

const normalBuildingStyles: Array<{ style: Exclude<TownBuildingStyle, TownSpecialStyle>; roof: TownPlot['roof']; walls: TownPlot['walls'] }> = [
  { style: 'cottage', roof: 'gable', walls: 'plaster' },
  { style: 'townhouse', roof: 'gable', walls: 'timber' },
  { style: 'stonehouse', roof: 'hip', walls: 'stone' },
  { style: 'villa', roof: 'hip', walls: 'plaster' },
  { style: 'rowhouse', roof: 'flat', walls: 'timber' },
  { style: 'workshop', roof: 'flat', walls: 'stone' },
];

const specialBuildingStyles: Array<{ style: TownSpecialStyle; roof: TownPlot['roof']; walls: TownPlot['walls'] }> = [
  { style: 'shop', roof: 'hip', walls: 'timber' },
  { style: 'forge', roof: 'flat', walls: 'stone' },
  { style: 'inn', roof: 'gable', walls: 'plaster' },
  { style: 'watchtower', roof: 'flat', walls: 'stone' },
  { style: 'chapel', roof: 'gable', walls: 'plaster' },
  { style: 'windmill', roof: 'gable', walls: 'timber' },
  { style: 'clocktower', roof: 'flat', walls: 'stone' },
];

const pickBuildingStyle = (random: () => number, index: number) => {
  // Special landmarks remain uncommon so the town keeps a believable skyline.
  const special = random() < 0.11;
  const catalog = special ? specialBuildingStyles : normalBuildingStyles;
  return catalog[(index + Math.floor(random() * catalog.length)) % catalog.length];
};

const groupPosts = (posts: LayoutPost[]) => {
  const groups: LayoutPost[][] = [];
  const seriesGroups = new Map<string, LayoutPost[]>();
  posts.forEach((post) => {
    if (!post.series) {
      groups.push([post]);
      return;
    }
    const key = post.series;
    const group = seriesGroups.get(key) ?? [];
    group.push(post);
    seriesGroups.set(key, group);
  });
  seriesGroups.forEach((group) => groups.push([...group].sort((a, b) => (a.seriesIndex ?? 0) - (b.seriesIndex ?? 0))));
  return groups;
};


const groupKey = (group: LayoutPost[]) => group[0].series ? `series:${group[0].series}` : `post:${group[0].id}`;

type StableArticlePlot = {
  id: string;
  order: number;
  x: number;
  z: number;
  roof: TownPlot['roof'];
  walls: TownPlot['walls'];
  accent: number;
  style: TownBuildingStyle;
};

// The formal blog already has a public town map. Keep these existing article
// groups pinned while new groups use the next available reserved lot.
const stableArticlePlots: Record<string, Record<string, StableArticlePlot>> = {
  'heavens-door-town-v1': {
    'post:post-first-service-outsourcing-competition': { id: 'article-building-1', order: 0, x: -4.36, z: 1.82, roof: 'hip', walls: 'plaster', accent: 0, style: 'villa' },
    'series:Obsidian': { id: 'article-building-2', order: 1, x: 4.28, z: -1.42, roof: 'flat', walls: 'timber', accent: 1, style: 'rowhouse' },
    'series:Hello, Blog!': { id: 'article-building-3', order: 2, x: -2.20, z: -4.66, roof: 'flat', walls: 'stone', accent: 2, style: 'workshop' },
  },
};

const stableGroupOrder = (group: LayoutPost[]) => {
  const dates = group.map((post) => post.date ? Date.parse(post.date) : Number.POSITIVE_INFINITY).filter(Number.isFinite);
  return dates.length ? Math.min(...dates) : Number.POSITIVE_INFINITY;
};
const stableBuildingStyle = (seed: string, key: string) => pickBuildingStyle(rngFor(`${seed}:article-style:${key}`), 0);

const visibleSlots: Point[] = [
  { x: -7.6, z: -5.8 }, { x: -6.0, z: -5.8 }, { x: -4.4, z: -5.8 }, { x: -2.8, z: -5.8 },
  { x: 3.0, z: -5.8 }, { x: 4.6, z: -5.8 }, { x: 6.2, z: -5.8 }, { x: 7.8, z: -5.8 },
  { x: -7.6, z: -2.2 }, { x: -6.0, z: -2.2 }, { x: -4.4, z: -2.2 }, { x: 3.0, z: -2.2 },
  { x: 4.6, z: -2.2 }, { x: 6.2, z: -2.2 }, { x: 7.8, z: -2.2 },
  { x: -7.6, z: 1.4 }, { x: -6.0, z: 1.4 }, { x: -4.4, z: 1.4 }, { x: -2.8, z: 1.4 },
  { x: 3.0, z: 1.4 }, { x: 4.6, z: 1.4 }, { x: 6.2, z: 1.4 }, { x: 7.8, z: 1.4 },
  { x: -6.8, z: 5.0 }, { x: -5.2, z: 5.0 }, { x: -3.6, z: 5.0 }, { x: 2.2, z: 5.0 },
  { x: 3.8, z: 5.0 }, { x: 5.4, z: 5.0 }, { x: 7.0, z: 5.0 },
];

const DIORAMA_CAM_ALPHA = Math.PI * 0.68;
const DIORAMA_CAM_COS_A = Math.cos(DIORAMA_CAM_ALPHA);
const DIORAMA_CAM_SIN_A = Math.sin(DIORAMA_CAM_ALPHA);
/**
 * With ArcRotateCamera(alpha = 0.68*PI, beta = 0.96), the camera sits in the
 * (-X, +Z) quadrant looking toward (0, 0, 0). Higher values are closer to the
 * camera (foreground); lower values are farther back (background).
 */
const dioramaCameraCloseness = (x: number, z: number) => x * DIORAMA_CAM_COS_A + z * DIORAMA_CAM_SIN_A;

const isCompanionFootprintClear = (
  x: number,
  z: number,
  width: number,
  depth: number,
  hamlet?: TownHamlet,
  margin = 0.45,
) => {
  const padded = { x, z, width: width + margin * 2, depth: depth + margin * 2 };
  const halfW = padded.width / 2;
  const halfD = padded.depth / 2;
  const samplePoints: Point[] = [
    { x, z },
    { x: x - halfW, z: z - halfD },
    { x: x + halfW, z: z - halfD },
    { x: x + halfW, z: z + halfD },
    { x: x - halfW, z: z + halfD },
    { x, z: z - halfD },
    { x, z: z + halfD },
    { x: x - halfW, z },
    { x: x + halfW, z },
  ];
  if (samplePoints.some(point => !inTownOutline(point, 0.4))) return false;
  for (const region of [river, forest, northGrove, southOrchard, ...roads, landmark]) {
    if (intersectsRegion(padded, region) || samplePoints.some(point => pointInPolygon(point, region.polygon))) {
      return false;
    }
  }
  if (townEntities.some(entity =>
    Math.abs(x - entity.x) < (padded.width + entity.width) / 2
    && Math.abs(z - entity.z) < (padded.depth + entity.depth) / 2,
  )) return false;
  if (hamlet && Math.hypot(
    Math.max(0, Math.abs(x - hamlet.center.x) - halfW),
    Math.max(0, Math.abs(z - hamlet.center.z) - halfD),
  ) < hamlet.radius + 1.2) return false;
  return true;
};

const nudgeCompanionSpot = (
  base: Point,
  width: number,
  depth: number,
  hamlet?: TownHamlet,
  margin = 0.45,
  extraCheck?: (point: Point) => boolean,
): Point => {
  const isOk = (point: Point) =>
    isCompanionFootprintClear(point.x, point.z, width, depth, hamlet, margin)
    && (!extraCheck || extraCheck(point));
  if (isOk(base)) return base;
  for (let step = 1; step <= 12; step++) {
    const radius = step * 0.28;
    for (let index = 0; index < 16; index++) {
      const angle = (index / 16) * Math.PI * 2;
      const candidate = {
        x: Number((base.x + Math.cos(angle) * radius).toFixed(3)),
        z: Number((base.z + Math.sin(angle) * radius).toFixed(3)),
      };
      if (isOk(candidate)) return candidate;
    }
  }
  return base;
};

const createTownCompanionEnclave = (
  companions: { id: TownCompanionId }[],
  hamlet?: TownHamlet,
): TownCompanionEnclave | undefined => {
  if (!companions.length) return undefined;

  const houseWidth = 2.16;
  const houseDepth = 1.80;

  // All 3 houses rotate toward the (-X, +Z) diorama camera so every front door,
  // porch detail, lamp, flowerbed, bookshelf, terminal and aquarium window faces the viewer.
  const planned: Record<TownCompanionId, { pos: Point; rotation: number; pondOffset?: Point }> = {
    bailongniang: {
      pos: { x: -15.4, z: 5.8 },
      rotation: -0.45,
    },
    jiqimao: {
      pos: { x: -15.0, z: 1.4 },
      rotation: -0.58,
    },
    dafeiyu: {
      pos: { x: -11.0, z: 3.8 },
      rotation: -0.28,
      // East riverbank flank (+X side), cleanly clear of house footprint, front apron and river.
      pondOffset: { x: 2.05, z: -0.15 },
    },
  };

  const houses: TownCompanionHouse[] = [];
  for (const item of companions) {
    const spec = planned[item.id];
    if (!spec) continue;
    const safePos = nudgeCompanionSpot(spec.pos, houseWidth, houseDepth, hamlet, 0.45);
    let pond: Point | undefined;
    if (spec.pondOffset) {
      const rawPond = {
        x: Number((safePos.x + spec.pondOffset.x).toFixed(3)),
        z: Number((safePos.z + spec.pondOffset.z).toFixed(3)),
      };
      const cosR = Math.cos(spec.rotation);
      const sinR = Math.sin(spec.rotation);
      const pondClearsHouseAndApron = (pt: Point) => {
        const dx = pt.x - safePos.x;
        const dz = pt.z - safePos.z;
        const lx = dx * cosR - dz * sinR;
        const lz = dx * sinR + dz * cosR;
        const houseDist = Math.hypot(
          Math.max(0, Math.abs(lx) - houseWidth / 2),
          Math.max(0, Math.abs(lz) - houseDepth / 2),
        );
        if (houseDist < 0.75) return false;
        // Front stepping stones sit around localX in [-0.65, 0.65], localZ in [1.1, 1.75].
        const apronDist = Math.hypot(
          Math.max(0, Math.abs(lx) - 0.65),
          Math.max(0, Math.abs(lz - 1.425) - 0.325),
        );
        return apronDist >= 0.75;
      };
      // Verify the miniature pond clears the river (>= 0.45 margin), house footprint (>= 0.75),
      // front stepping-stone apron, roads, grove, entities and hamlet.
      pond = nudgeCompanionSpot(rawPond, 1.35, 1.35, hamlet, 0.45, pondClearsHouseAndApron);
    }
    houses.push({
      id: item.id,
      x: safePos.x,
      z: safePos.z,
      width: houseWidth,
      depth: houseDepth,
      rotation: spec.rotation,
      ...(pond ? { pond } : {}),
    });
  }
  if (!houses.length) return undefined;

  const center = {
    x: Number((houses.reduce((sum, h) => sum + h.x, 0) / houses.length).toFixed(3)),
    z: Number((houses.reduce((sum, h) => sum + h.z, 0) / houses.length).toFixed(3)),
  };
  const furthest = houses.reduce((maxDist, house) => (
    Math.max(maxDist, Math.hypot(house.x - center.x, house.z - center.z))
  ), 0);
  const radius = Number((furthest + 2.2).toFixed(3));

  // Smooth stepping-stone path connecting the camera-facing (-X, +Z) front
  // aprons of all 3 houses around a cozy shared forecourt, then heading south
  // west of the river to road-branch-west without crossing behind houses or pond.
  const path: Point[] = [
    { x: -11.45, z: 5.35 },
    { x: -13.5, z: 6.45 },
    { x: -16.1, z: 7.25 },
    { x: -17.35, z: 5.2 },
    { x: -16.95, z: 3.4 },
    { x: -15.9, z: 2.65 },
    { x: -16.85, z: 0.6 },
    { x: -16.2, z: -2.5 },
    { x: -15.3, z: -5.5 },
    { x: -14.6, z: -7.0 },
  ];

  return { center, radius, houses, path };
};

// Candidate geometry and per-ring capacity depend only on the town seed, not
// article content. Keep one prepared seed (bounded cache); never cache returned
// layouts, so content edits still rebuild article groups and reservations.
let preparedLots: ReturnType<typeof prepareLots> | undefined;
let preparedSeed: string | undefined;
function prepareLots(seed: string) {
  const plotWidth = 2.16;
  const plotDepth = 1.80;
  const gridStep = 0.36;
  const gridMinX = visibleBuildingBounds.minX + plotWidth / 2;
  const gridMaxX = visibleBuildingBounds.maxX - plotWidth / 2;
  const gridMinZ = visibleBuildingBounds.minZ + plotDepth / 2;
  const gridMaxZ = visibleBuildingBounds.maxZ - plotDepth / 2;
  const expandedSlots: Point[] = [];
  for (let x = gridMinX; x <= gridMaxX + 1e-6; x += gridStep) {
    for (let z = gridMinZ; z <= gridMaxZ + 1e-6; z += gridStep) expandedSlots.push({ x: Number(x.toFixed(4)), z: Number(z.toFixed(4)) });
  }
  const uniqueSlots = new Map<string, Point>();
  [...visibleSlots, ...expandedSlots].forEach((slot) => uniqueSlots.set(`${slot.x.toFixed(4)}:${slot.z.toFixed(4)}`, slot));
  const slotRandom = rngFor(`${seed}:plot-order`);
  const ringWidth = 8.2;
  const candidates = [...uniqueSlots.values()]
    .map((slot, slotIndex) => ({
      slot,
      slotIndex,
      distance: Math.hypot(slot.x, slot.z),
      ring: Math.floor(Math.hypot(slot.x, slot.z) / ringWidth),
      angle: Math.atan2(slot.z, slot.x),
      camCloseness: dioramaCameraCloseness(slot.x, slot.z),
      jitter: slotRandom(),
      buildable: isBuildablePlot({ x: slot.x, z: slot.z, width: plotWidth, depth: plotDepth }, []),
    }))
    .sort((a, b) => a.ring - b.ring || a.distance + a.jitter * 1.8 - (b.distance + b.jitter * 1.8) || a.slotIndex - b.slotIndex);

  // Estimate how many safely spaced plots each ring can hold. This is only a
  // layout metric; it does not create buildings or touch the rendered world.
  const ringCapacity = new Map<number, number>();
  const ringCandidates = new Map<number, typeof candidates>();
  for (const candidate of candidates) {
    let ringSlots = ringCandidates.get(candidate.ring);
    if (!ringSlots) { ringSlots = []; ringCandidates.set(candidate.ring, ringSlots); }
    ringSlots.push(candidate);
  }
  ringCandidates.forEach((ringSlots, ring) => {
    const ringOccupied: Array<{ x: number; z: number; width: number; depth: number }> = [];
    for (const candidate of ringSlots) {
      const footprint = { x: candidate.slot.x, z: candidate.slot.z, width: plotWidth, depth: plotDepth };
      if (!candidate.buildable || ringOccupied.some(other => overlaps(footprint, other))) continue;
      ringOccupied.push(footprint);
    }
    ringCapacity.set(ring, ringOccupied.length);
  });

  return { candidates, ringCapacity, plotWidth, plotDepth };
}

export const createTownLayout = (
  seed = 'river-bend-demo-v2',
  posts: LayoutPost[] = [],
  friends: { id: string }[] = [],
  diary: LayoutDiaryEntry[] = [],
  companions: { id: TownCompanionId }[] = [],
): TownLayout => {
  const hamlet = createTownHamlet(friends);
  const companionEnclave = createTownCompanionEnclave(companions, hamlet);
  const accessRegion: WorldRegion | undefined = hamlet ? { id: 'hamlet-access', kind: 'road', polygon: corridorPolygon(hamlet.path.slice(-3), .95) } : undefined;
  const companionAccessRegion: WorldRegion | undefined = companionEnclave
    ? { id: 'companion-access', kind: 'road', polygon: corridorPolygon(companionEnclave.path.slice(-4), 0.85) }
    : undefined;
  const inHamlet = (plot: { x: number; z: number; width: number; depth: number }) => hamlet && Math.hypot(
    Math.max(0, Math.abs(plot.x - hamlet.center.x) - plot.width / 2),
    Math.max(0, Math.abs(plot.z - hamlet.center.z) - plot.depth / 2),
  ) < hamlet.radius + 1.6 || !!accessRegion && intersectsRegion(plot, accessRegion);
  const inCompanions = (plot: { x: number; z: number; width: number; depth: number }) => {
    if (!companionEnclave) return false;
    if (Math.hypot(
      Math.max(0, Math.abs(plot.x - companionEnclave.center.x) - plot.width / 2),
      Math.max(0, Math.abs(plot.z - companionEnclave.center.z) - plot.depth / 2),
    ) < companionEnclave.radius + 1.2) return true;
    if (companionEnclave.houses.some(house =>
      overlaps(plot, house)
      || (house.pond && overlaps(plot, { x: house.pond.x, z: house.pond.z, width: 1.4, depth: 1.4 })),
    )) return true;
    return !!companionAccessRegion && intersectsRegion(plot, companionAccessRegion);
  };
  const groups = groupPosts(posts);
  const presets = stableArticlePlots[seed] ?? {};
  const orderedGroups = [...groups].sort((a, b) => {
    const aPreset = presets[groupKey(a)];
    const bPreset = presets[groupKey(b)];
    if (aPreset && bPreset) return aPreset.order - bPreset.order;
    if (aPreset) return -1;
    if (bPreset) return 1;
    return stableGroupOrder(a) - stableGroupOrder(b) || hashSeed(`${seed}:article-group:${groupKey(a)}`) - hashSeed(`${seed}:article-group:${groupKey(b)}`);
  });
  const distinctCategories = Array.from(new Set(
    orderedGroups.map(group => group[0].category?.trim()).filter((value): value is string => Boolean(value)),
  )).sort();
  const categorySector = new Map<string, number>();
  distinctCategories.forEach((cat, idx) => {
    const sectorAngle = -Math.PI * 0.72 + (idx / Math.max(1, distinctCategories.length)) * Math.PI * 2;
    categorySector.set(cat, sectorAngle);
  });

  const occupied: TownPlot[] = [];
  const plots: TownPlot[] = [];
  const roofs: TownPlot['roof'][] = ['gable', 'hip', 'flat'];
  const walls: TownPlot['walls'][] = ['stone', 'plaster', 'timber'];
  if (!preparedLots || preparedSeed !== seed) {
    preparedLots = prepareLots(seed); preparedSeed = seed;
  }
  const { candidates: preparedCandidates, ringCapacity, plotWidth, plotDepth } = preparedLots;
  // Reserve the friend hamlet and companion enclave before assigning any article lots.
  const candidates = preparedCandidates.filter(({ slot }) => {
    const footprint = { ...slot, width: plotWidth, depth: plotDepth };
    return !inHamlet(footprint) && !inCompanions(footprint);
  });
  const maxRing = Math.max(0, ...ringCapacity.keys());

  let unlockedRing = 0;
  const ringOccupied = new Map<number, number>();
  const unlockThreshold = 0.42;
  orderedGroups.forEach((group, groupIndex) => {
    const key = groupKey(group);
    const totalWords = group.reduce((sum, post) => sum + (post.wordCount ?? 0), 0);
    const landmarkTier: 'standard' | 'grand' = totalWords >= 5000 ? 'grand' : 'standard';
    const category = group[0].category?.trim() || undefined;
    const floors = group.length;
    const isTallOrGrand = floors >= 2 || landmarkTier === 'grand';

    const preset = presets[key];
    const rawPresetCandidate = preset
      ? candidates.find(({ slot }) => Math.abs(slot.x - preset.x) < 0.001 && Math.abs(slot.z - preset.z) < 0.001)
      : undefined;
    const presetCandidate = rawPresetCandidate
      && rawPresetCandidate.buildable
      && !occupied.some(other => overlaps({ x: rawPresetCandidate.slot.x, z: rawPresetCandidate.slot.z, width: plotWidth, depth: plotDepth }, other))
      ? rawPresetCandidate
      : undefined;

    const selectBestCandidate = (ringLimit: number) => {
      const targetSector = category && distinctCategories.length > 1 ? categorySector.get(category) : undefined;
      let best: (typeof candidates)[number] | undefined;
      let bestScore = Number.POSITIVE_INFINITY;
      for (const item of candidates) {
        if (item.ring > ringLimit) break;
        if (!item.buildable) continue;
        if (occupied.some(other => overlaps({ x: item.slot.x, z: item.slot.z, width: plotWidth, depth: plotDepth }, other))) continue;
        // Front-low, back-tall stepped skyline:
        // Taller / grand buildings prefer farther-back slots (lower camCloseness),
        // while shorter 1-floor cottages prefer closer/front slots (higher camCloseness).
        const skylineTerm = isTallOrGrand
          ? item.camCloseness * (0.42 + Math.min(2, floors - 1) * 0.14 + (landmarkTier === 'grand' ? 0.18 : 0))
          : -item.camCloseness * 0.24;
        // Gentle category neighborhood affinity without disrupting ring spacing.
        let categoryTerm = 0;
        if (targetSector !== undefined) {
          const delta = Math.abs(Math.atan2(Math.sin(item.angle - targetSector), Math.cos(item.angle - targetSector)));
          categoryTerm = delta * 1.4;
        }
        const score = item.ring * 5.2 + item.distance * 0.85 + item.jitter * 1.5 + skylineTerm + categoryTerm;
        if (score < bestScore) {
          bestScore = score;
          best = item;
        }
      }
      return best;
    };

    let candidate = presetCandidate;
    if (!candidate) {
      candidate = selectBestCandidate(unlockedRing);
      while (!candidate && unlockedRing < maxRing) {
        unlockedRing += 1;
        candidate = selectBestCandidate(unlockedRing);
      }
    }
    const slot = candidate?.slot;
    if (!slot) throw new Error(`No collision-free article building lot remains for article group ${groupIndex + 1}.`);
    const style = preset ? { style: preset.style, roof: preset.roof, walls: preset.walls } : stableBuildingStyle(seed, key);
    const groupRandom = rngFor(`${seed}:article-plot:${key}`);
    const plot: TownPlot = {
      id: preset?.id ?? `article-building-${plots.length + 1}`,
      x: slot.x, z: slot.z, width: plotWidth, depth: plotDepth,
      roof: style.roof ?? roofs[Math.floor(groupRandom() * roofs.length)],
      walls: style.walls ?? walls[Math.floor(groupRandom() * walls.length)],
      accent: preset?.accent ?? hashSeed(`${seed}:accent:${key}`) % 4,
      style: style.style, postId: group[0].id,
      special: specialBuildingStyles.some((item) => item.style === style.style) ? style.style as TownSpecialStyle : undefined,
      seedIndex: preset?.order ?? plots.length, seriesPostIds: group.length > 1 ? group.map((post) => post.id) : undefined,
      ...(category ? { category } : {}),
      ...(totalWords > 0 ? { wordCount: totalWords } : {}),
      landmarkTier,
    };
    occupied.push(plot); plots.push(plot);
    const placedRing = candidate?.ring ?? 0;
    ringOccupied.set(placedRing, (ringOccupied.get(placedRing) ?? 0) + 1);
    const capacity = ringCapacity.get(placedRing) ?? 0;
    if (capacity > 0 && (ringOccupied.get(placedRing) ?? 0) / capacity >= unlockThreshold) unlockedRing = Math.max(unlockedRing, placedRing + 1);
  });

  const diaryDistrict = createTownDiaryDistrict(diary, plots, hamlet, companionEnclave);
  const diaryFurniture = diaryDistrict
    ? [...diaryDistrict.boards, ...diaryDistrict.archived, diaryDistrict.singleBoard]
    : [];
  const collidesWithDiary = (x: number, z: number, width: number, depth: number) =>
    diaryFurniture.some((board) =>
      Math.abs(x - board.x) < (width + board.width) / 2 + 0.24
      && Math.abs(z - board.z) < (depth + board.depth) / 2 + 0.24);

  // Reserve a modest buffer of empty lots using the exact same collision
  // contract as article lots, leaving outer meadows free for trees and flowers.
  const reservedPlots = [...plots];
  const reservedCap = Math.max(plots.length + 14, 34);
  for (const { slot, buildable } of candidates) {
    if (reservedPlots.length >= reservedCap) break;
    if (!buildable || reservedPlots.some(other => overlaps({ x: slot.x, z: slot.z, width: plotWidth, depth: plotDepth }, other))) continue;
    if (collidesWithDiary(slot.x, slot.z, plotWidth, plotDepth)) continue;
    reservedPlots.push({
      id: `reserved-building-lot-${reservedPlots.length + 1}`,
      x: slot.x, z: slot.z, width: plotWidth, depth: plotDepth,
      roof: 'gable', walls: 'plaster', accent: reservedPlots.length % 4, style: 'cottage',
      seedIndex: reservedPlots.length,
    });
  }
  return {
    seed, regions: worldRegions,
    entities: townEntities.filter(entity => !inHamlet(entity) && !inCompanions(entity)),
    plots, reservedPlots, features: townFeatures, hamlet,
    ...(companionEnclave ? { companions: companionEnclave } : {}),
    diary: diaryDistrict,
    center: { x: 0, z: 0 },
  };
};
