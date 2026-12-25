import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Point, TownCompanionHouse, TownFeature, TownFriendHut } from '../../data/town-layout';
import { BrickKit, COLORS as C, COURSE as H, STUD as S } from './kit';
import { FLOOR_HEIGHT, GROUND_Y } from './buildings';

export interface CompanionGlowEntry {
  mesh: Mesh;
  baseHex: string;
  dayBase: number;
  nightBase: number;
}

/**
 * The About landmark: a slender civic windmill tower. The silhouette follows a
 * lighthouse-like stepped profile (broad plinth, segmented shaft, pinched
 * waist, flared lantern room) while the four oversized sails stay mounted on
 * the front of the lantern so the windmill reads instantly from the diorama
 * camera.
 */
const SHAFT_WIDTHS = [5, 4, 4, 3, 3, 2, 3] as const;
const RING_FLOORS = new Set([1, 3, 5]);
const LANTERN_WIDTH = 4;

export function buildFeature(scene: Scene, feature: TownFeature, mobile = false): {
  root: TransformNode;
  rotor: TransformNode | undefined;
  meshes: Mesh[];
  feature: TownFeature;
  anchorY: number;
} {
  if (feature.kind === 'chronicle') return buildChronicleStele(scene, feature, mobile);
  return buildWindmill(scene, feature, mobile);
}

/**
 * The Town Chronicle Welcome Stele (镇志迎客碑): a dignified miniature carved
 * brick monument near the central windmill plaza with a stepped stone plinth,
 * dark slate tablet with crisp golden inscription bars, coral-brass capstone,
 * subtle glowing welcome lantern finial, and tiny flower tufts at its base.
 */
function buildChronicleStele(scene: Scene, feature: TownFeature, mobile = false) {
  const root = new TransformNode(`feature:${feature.id}`, scene);
  root.position.set(feature.x, GROUND_Y, feature.z);
  // Angle slightly toward the (-X, +Z) diorama camera so the golden inscription faces visitors.
  root.rotation.y = -Math.PI * 0.22;
  const kit = new BrickKit(scene, root, 'plastic', !mobile);
  const id = feature.id;

  // Stepped stone & cream plinth grounded cleanly inside the 0.96 x 0.96 lot.
  kit.brick(0, 0, 0, 2, 2, C.roadLight, H * 0.45, false, id);
  kit.box(0, H * 0.22, 0, 0.84, H * 0.42, 0.78, C.sand, 0, id);
  kit.box(0, H * 0.62, 0, 0.68, H * 0.46, 0.56, C.cream, 0, id);

  // Dark slate-navy carved stone tablet flanked by warm ivory side pilasters.
  const tabletBaseY = H * 0.85;
  const tabletH = H * 5.2;
  kit.box(0, tabletBaseY + tabletH / 2, 0, 0.46, tabletH, 0.16, C.navy, 0, id);
  for (const side of [-1, 1]) {
    kit.box(side * 0.26, tabletBaseY + tabletH / 2, 0, 0.085, tabletH + H * 0.16, 0.21, C.ivory, 0, id);
    kit.box(side * 0.26, tabletBaseY + H * 0.18, 0, 0.115, H * 0.34, 0.24, C.sand, 0, id);
  }

  // Crisp golden crest & recessed inscription bars on both front (+Z) and back (-Z) faces.
  for (const face of [-1, 1]) {
    const fz = face * 0.092;
    // Top golden header emblem
    kit.box(0, tabletBaseY + tabletH - H * 0.72, fz, 0.24, 0.075, 0.024, C.yellow, 0, id);
    // Four horizontal golden chronicle lines
    const lineWidths = [0.32, 0.28, 0.31, 0.22];
    lineWidths.forEach((lw, idx) => {
      kit.box(0, tabletBaseY + tabletH - H * (1.55 + idx * 0.82), fz, lw, 0.042, 0.02, '#e8c468', 0, id);
    });
  }

  // Miniature pitched coral & brass capstone crowning the tablet.
  const capBaseY = tabletBaseY + tabletH;
  kit.box(0, capBaseY + H * 0.22, 0, 0.66, H * 0.42, 0.30, C.ivory, 0, id);
  kit.box(0, capBaseY + H * 0.65, 0, 0.74, H * 0.48, 0.36, C.coral, 0, id);
  kit.box(0, capBaseY + H * 1.12, 0, 0.56, H * 0.46, 0.28, C.red, 0, id);
  kit.box(0, capBaseY + H * 1.54, 0, 0.34, H * 0.38, 0.20, C.coral, 0, id);

  // Brass collar + warm glowing welcome lantern finial at the apex.
  const finialY = capBaseY + H * 1.85;
  kit.box(0, finialY, 0, 0.20, H * 0.28, 0.20, C.yellow, 0, id);
  kit.box(0, finialY + H * 0.48, 0, 0.14, H * 0.66, 0.14, '#ffd26b', 0, id, true);
  kit.box(0, finialY + H * 0.90, 0, 0.18, H * 0.20, 0.18, C.navy, 0, id);

  // Tiny colorful flower tufts flanking the front corners of the plinth.
  const flowers: Array<[number, number, string]> = [
    [-0.31, 0.28, C.coral],
    [0.31, 0.28, C.yellow],
    [-0.27, -0.26, C.yellow],
    [0.27, -0.26, C.coral],
  ];
  for (const [fx, fz, bloom] of flowers) {
    kit.cylinder(fx, H * 0.56, fz, 0.13, 0.10, C.leaf, id);
    kit.cylinder(fx, H * 0.80, fz, 0.085, 0.06, bloom, id);
  }

  const meshes = kit.flush(`feature:${feature.id}`);
  for (const mesh of meshes) {
    const isSteleLantern = Boolean(mesh.metadata?.glass && mesh.metadata?.baseColor === '#ffd26b');
    mesh.metadata = {
      ...mesh.metadata,
      postId: undefined,
      featureId: feature.id,
      ...(isSteleLantern ? { steleGlowHex: '#ffd26b' } : {}),
    };
    if (isSteleLantern) {
      const mat = mesh.material as PBRMaterial | null;
      if (mat) {
        mat.emissiveColor = Color3.FromHexString('#ffd26b');
        mat.emissiveIntensity = 0.25;
      }
    }
  }
  return { root, rotor: undefined, meshes, feature, anchorY: finialY + H * 1.65 };
}

/**
 * One friend's house in the outlying hamlet, styled across four cozy variants
 * (`cottage`, `cafe`, `atelier`, `courtyard`). The name is rendered as a DOM
 * label, never as 3D text.
 */
export function buildFriendHut(scene: Scene, hut: TownFriendHut, mobile = false) {
  const root = new TransformNode(`friend-hut:${hut.id}`, scene);
  root.position.set(hut.x, GROUND_Y, hut.z);
  root.rotation.y = hut.rotation;
  const kit = new BrickKit(scene, root, 'plastic', !mobile);
  const id = `friend-hut:${hut.id}`;
  const variant = hut.variant ?? 'cottage';
  const nx = Math.max(4, Math.round(hut.width / S));
  const nz = Math.max(3, Math.round(hut.depth / S));
  const w = nx * S;
  const d = nz * S;
  const roofColors = [C.coral, C.teal, C.yellow, C.pine, C.blue];
  const roof = roofColors[hut.accent % roofColors.length];
  const wall = variant === 'atelier' ? C.ivory : hut.accent % 2 ? C.cream : C.ivory;

  kit.brick(0, 0, 0, nx, nz, C.roadLight, H / 3, false, id);

  const courses = variant === 'atelier' ? 7 : 6;
  for (let course = 0; course < courses; course++) {
    const y = H / 3 + course * H;
    for (const side of [-1, 1]) {
      for (let col = 0; col < nx; col++) {
        const x = (col - (nx - 1) / 2) * S;
        const isWindow = (col === 1 || col === nx - 2) && course >= 2 && course <= (variant === 'atelier' ? 5 : 4);
        const isDoor = side === 1 && col === Math.floor(nx / 2) && course <= 2;
        if (!isWindow && !isDoor) kit.brick(x, y, side * (d - S) / 2, 1, 1, course === 0 ? C.sand : wall, H, course === courses - 1, id);
      }
      for (let row = 1; row < nz - 1; row++) {
        const isWindow = row === 1 && course >= 2 && course <= 4;
        if (!isWindow) kit.brick(side * (w - S) / 2, y, (row - (nz - 1) / 2) * S, 1, 1, course === 0 ? C.sand : wall, H, course === courses - 1, id);
      }
    }
  }

  // Front door with a warm pane and stone step.
  const doorZ = d / 2 - 0.02;
  const doorColor = variant === 'cafe' ? C.navy : variant === 'atelier' ? C.teal : C.brown;
  kit.box(0, H / 3 + H * 1.5, doorZ, S * 0.8, H * 2.9, 0.05, doorColor, 0, id);
  kit.box(0, H / 3 + H * 1.8, doorZ + 0.03, S * 0.4, H * 1.2, 0.02, '#5e97a4', 0, id, true);
  kit.box(0, H / 3 + H * 0.12, doorZ + 0.14, S * 1.2, H * 0.24, 0.22, C.sand, 0, id);

  // Two lit front windows (wider for cafe, taller double-pane for atelier).
  const winW = variant === 'cafe' ? S * 1.05 : S * 0.9;
  const winH = variant === 'atelier' ? H * 2.45 : H * 1.9;
  const winY = variant === 'atelier' ? H / 3 + H * 3.55 : H / 3 + H * 3.1;
  for (const side of [-1, 1]) {
    const x = side * (nx - 2) * S / 2;
    kit.box(x, winY, doorZ + 0.01, winW, winH, 0.04, '#5e97a4', 0, id, true);
    kit.box(x, winY, doorZ + 0.05, 0.03, winH + 0.1, 0.05, C.ivory, 0, id);
    if (variant === 'atelier') kit.box(x, winY, doorZ + 0.05, winW + 0.06, 0.035, 0.05, C.ivory, 0, id);
    kit.box(x, H / 3 + H * 2.05, doorZ + 0.07, winW + 0.22, 0.05, 0.10, C.ivory, 0, id);
  }

  // Roof silhouettes by variant.
  const roofBase = H / 3 + courses * H;
  const levels = Math.max(1, Math.ceil(nz / 2));
  let roofPeakY = roofBase + levels * H * 1.1 + H * 0.7;

  if (variant === 'courtyard') {
    // Classic hip roof with warm finial cap.
    for (let level = 0; level < levels; level++) {
      const rw = Math.max(1, nx - level * 2);
      const rd = Math.max(1, nz - level * 2);
      for (let col = 0; col < rw; col++) for (let row = 0; row < rd; row++) {
        kit.brick((col - (rw - 1) / 2) * S, roofBase + level * H * 1.1, (row - (rd - 1) / 2) * S, 1, 1, (row + col) % 4 === 0 ? C.ivory : roof, H * 1.1, true, id);
      }
    }
    kit.cylinder(0, roofBase + levels * H * 1.1 + H * 0.35, 0, 0.16, H * 0.75, C.yellow, id, 0.06);
  } else if (variant === 'atelier') {
    // Asymmetrical stepped studio roof with north-light glass skylight.
    for (let col = 0; col < nx; col++) for (let row = 0; row < nz; row++) {
      const x = (col - (nx - 1) / 2) * S;
      const z = (row - (nz - 1) / 2) * S;
      const stepH = row === 0 ? H * 1.85 : row === 1 ? H * 1.25 : H * 0.72;
      kit.brick(x, roofBase, z, 1, 1, (col + row) % 4 === 0 ? C.ivory : roof, stepH, true, id);
    }
    // Studio skylight window facing forward on the upper step.
    kit.box(0, roofBase + H * 1.48, -S * 0.35, S * 2.1, H * 0.45, S * 0.75, '#5e97a4', 0, id, true);
    kit.box(0, roofBase + H * 1.72, -S * 0.35, S * 2.2, 0.04, 0.05, C.ivory, 0, id);
    roofPeakY = roofBase + H * 2.1;
  } else {
    // Pitched gable roof (cottage & cafe).
    for (let level = 0; level < levels; level++) {
      const rw = Math.max(1, nx - level * 2);
      const rd = nz;
      for (let col = 0; col < rw; col++) for (let row = 0; row < rd; row++) {
        kit.brick((col - (rw - 1) / 2) * S, roofBase + level * H * 1.1, (row - (rd - 1) / 2) * S, 1, 1, (row + col) % 5 === 0 ? C.ivory : roof, H * 1.1, true, id);
      }
    }
    kit.brick(0, roofBase + levels * H * 1.1, 0, 1, nz, C.navy, H * 0.45, false, id);
  }

  // Porch lamp on the front-right corner.
  kit.box(w / 2 - S * 0.4, H / 3 + H * 3.6, d / 2 + 0.05, 0.07, 0.07, 0.10, C.black, 0, id);
  kit.box(w / 2 - S * 0.4, H / 3 + H * 3.4, d / 2 + 0.10, 0.12, 0.14, 0.12, C.yellow, 0, id, true);

  // Blank nameplate above the door.
  kit.box(0, H / 3 + H * 4.55, d / 2 + 0.03, S * 1.35, H * 0.85, 0.04, C.ivory, 0, id);
  kit.box(0, H / 3 + H * 4.55, d / 2 + 0.055, S * 1.05, H * 0.16, 0.02, roof, 0, id);

  // Variant-specific exterior charm.
  if (variant === 'cottage') {
    // Stone chimney + mailbox + window flower boxes.
    for (let level = 0; level < 3; level++) kit.brick(w * 0.28, roofBase + H * 0.8 + level * H * 0.72, -d * 0.22, 1, 1, C.sand, H * 0.75, level === 2, id);
    kit.box(-w / 2 - 0.12, H / 3 + H * 0.8, d / 2 + 0.12, 0.06, 0.62, 0.06, C.brown, 0, id);
    kit.box(-w / 2 - 0.12, H / 3 + H * 1.2, d / 2 + 0.12, 0.16, 0.13, 0.16, C.red, 0, id);
    for (const side of [-1, 1]) {
      const x = side * (nx - 2) * S / 2;
      kit.box(x, H / 3 + H * 1.95, d / 2 + 0.09, S * 0.95, H * 0.35, 0.12, C.brown, 0, id);
      for (const offset of [-S * 0.28, 0, S * 0.28]) {
        kit.cylinder(x + offset, H / 3 + H * 2.2, d / 2 + 0.09, 0.09, 0.08, offset === 0 ? C.yellow : C.coral, id);
      }
    }
  } else if (variant === 'cafe') {
    // Striped porch awning + tiny outdoor bistro table & parasol umbrella.
    for (let col = 0; col < nx; col++) {
      const ax = (col - (nx - 1) / 2) * S;
      kit.box(ax, H / 3 + H * 4.05, d / 2 + 0.14, S - 0.012, 0.08, 0.30, col % 2 ? C.ivory : roof, 0, id);
    }
    const tx = -w * 0.36, tz = d / 2 + 0.42;
    kit.cylinder(tx, H / 3 + H * 0.55, tz, 0.06, H * 1.1, C.black, id);
    kit.cylinder(tx, H / 3 + H * 1.15, tz, 0.34, 0.06, C.ivory, id);
    kit.cylinder(tx, H / 3 + H * 2.0, tz, 0.045, H * 1.8, C.brown, id);
    kit.cylinder(tx, H / 3 + H * 2.92, tz, 0.52, 0.14, roof, id, 0.12);
    kit.cylinder(tx, H / 3 + H * 3.04, tz, 0.24, 0.08, C.ivory, id, 0.06);
  } else if (variant === 'atelier') {
    // Miniature outdoor artist easel & signboard beside the workshop entrance.
    const ex = -w * 0.36, ez = d / 2 + 0.32;
    for (const leg of [-0.09, 0.09]) kit.box(ex + leg, H / 3 + H * 0.9, ez, 0.04, H * 1.85, 0.04, C.brown, 0, id);
    kit.box(ex, H / 3 + H * 1.55, ez + 0.02, 0.28, 0.24, 0.035, C.ivory, 0, id);
    kit.box(ex - 0.05, H / 3 + H * 1.57, ez + 0.042, 0.09, 0.08, 0.015, C.teal, 0, id);
    kit.box(ex + 0.06, H / 3 + H * 1.53, ez + 0.042, 0.09, 0.07, 0.015, C.coral, 0, id);
    kit.box(ex + 0.01, H / 3 + H * 1.63, ez + 0.042, 0.07, 0.05, 0.015, C.yellow, 0, id);
  } else {
    // Courtyard: low white picket garden fence + blooming shrub planters flanking the step.
    for (const side of [-1, 1]) {
      const fx = side * (w / 2 - S * 0.25);
      kit.box(fx, H / 3 + H * 0.55, d / 2 + 0.38, S * 1.15, 0.045, 0.045, C.ivory, 0, id);
      for (const p of [-0.36, 0, 0.36]) {
        kit.box(fx + p * S, H / 3 + H * 0.55, d / 2 + 0.38, 0.05, H * 1.1, 0.05, C.ivory, 0, id);
      }
      // Blooming shrub planter flanking the front step
      const px = side * S * 0.92;
      kit.box(px, H / 3 + H * 0.36, d / 2 + 0.16, 0.24, H * 0.65, 0.24, C.sand, 0, id);
      kit.cylinder(px, H / 3 + H * 0.9, d / 2 + 0.16, 0.24, 0.18, C.leaf, id);
      kit.cylinder(px, H / 3 + H * 1.16, d / 2 + 0.16, 0.11, 0.07, side === 1 ? C.coral : C.yellow, id);
    }
  }

  const meshes = kit.flush(`friend-hut:${hut.id}`);
  for (const mesh of meshes) {
    mesh.metadata = { ...mesh.metadata, postId: undefined, friendId: hut.id };
  }
  return { root, meshes, hut, anchorY: roofPeakY + H * 0.9 };
}

/**
 * Miniature central tea pavilion for the Friend Hamlet green (~2.0 x 2.0 footprint).
 * Decorative landmark only — all meshes stay non-pickable.
 */
export function buildHamletGazebo(scene: Scene, center: Point, mobile = false): { root: TransformNode; meshes: Mesh[] } {
  const root = new TransformNode('hamlet-gazebo', scene);
  root.position.set(center.x, GROUND_Y, center.z);
  const kit = new BrickKit(scene, root, 'plastic', !mobile);
  const id = 'hamlet-gazebo';

  // Two-step stone plinth (~2.0 x 2.0 footprint).
  kit.brick(0, 0, 0, 5, 5, C.roadLight, H * 0.45, false, id);
  kit.brick(0, H * 0.45, 0, 4, 4, C.sand, H * 0.4, false, id);
  const deckY = H * 0.85;

  // 4 timber corner pillars + low decorative side railings leaving open walkways.
  const pillarOffset = S * 1.72;
  const pillarH = H * 5.2;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = sx * pillarOffset;
      const pz = sz * pillarOffset;
      kit.box(px, deckY + H * 0.35, pz, 0.18, H * 0.7, 0.18, C.ivory, 0, id);
      kit.box(px, deckY + pillarH / 2, pz, 0.12, pillarH, 0.12, C.brown, 0, id);
      kit.box(px, deckY + pillarH - H * 0.2, pz, 0.18, H * 0.35, 0.18, C.ivory, 0, id);
    }
  }
  // Eave ring beam connecting all 4 pillars.
  const beamY = deckY + pillarH;
  for (const side of [-1, 1]) {
    kit.box(0, beamY, side * pillarOffset, pillarOffset * 2 + 0.14, H * 0.42, 0.12, C.ivory, 0, id);
    kit.box(side * pillarOffset, beamY, 0, 0.12, H * 0.42, pillarOffset * 2 + 0.14, C.ivory, 0, id);
  }

  // Central round wooden tea table + tiny ivory teacups & teapot.
  kit.cylinder(0, deckY + H * 0.55, 0, 0.12, H * 1.1, C.brown, id);
  kit.cylinder(0, deckY + H * 1.15, 0, 0.62, 0.07, C.brown, id);
  kit.cylinder(0, deckY + H * 1.38, 0, 0.14, 0.13, C.coral, id, 0.10);
  for (const [cx, cz] of [[-0.18, 0.08], [0.18, -0.08], [0.06, 0.18]]) {
    kit.cylinder(cx, deckY + H * 1.3, cz, 0.08, 0.08, C.ivory, id);
  }

  // Two cozy miniature wooden benches flanking the tea table.
  for (const side of [-1, 1]) {
    const bz = side * S * 1.18;
    kit.box(0, deckY + H * 0.72, bz, S * 1.8, 0.07, 0.22, C.brown, 0, id);
    for (const leg of [-S * 0.65, S * 0.65]) {
      kit.box(leg, deckY + H * 0.36, bz, 0.08, H * 0.72, 0.18, C.dark, 0, id);
    }
  }

  // Stepped pitched terracotta & teal pavilion roof crowned with gold finial.
  const roofBase = beamY + H * 0.22;
  const tiers = [
    { size: 5, color: C.teal, accent: C.coral, height: H * 0.95 },
    { size: 4, color: C.coral, accent: C.teal, height: H * 0.9 },
    { size: 3, color: C.teal, accent: C.ivory, height: H * 0.85 },
    { size: 2, color: C.coral, accent: C.teal, height: H * 0.75 },
  ];
  let roofY = roofBase;
  for (const tier of tiers) {
    for (let col = 0; col < tier.size; col++) {
      for (let row = 0; row < tier.size; row++) {
        const x = (col - (tier.size - 1) / 2) * S;
        const z = (row - (tier.size - 1) / 2) * S;
        kit.brick(x, roofY, z, 1, 1, (col + row) % 3 === 0 ? tier.accent : tier.color, tier.height, true, id);
      }
    }
    roofY += tier.height;
  }
  // Gold finial spire at peak.
  kit.cylinder(0, roofY + H * 0.45, 0, 0.20, H * 0.85, C.yellow, id, 0.08);
  kit.cylinder(0, roofY + H * 1.05, 0, 0.13, H * 0.38, C.yellow, id, 0.04);

  const meshes = kit.flush('hamlet-gazebo');
  for (const mesh of meshes) {
    mesh.isPickable = false;
    mesh.metadata = { ...mesh.metadata, postId: undefined };
  }
  return { root, meshes };
}

type GlowSpec = { hex: string; dayBase: number; nightBase: number };

const addCompanionWindowFrame = (
  kit: BrickKit,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  facade: -1 | 1,
  glassHex: string,
  frameHex: string,
  sillHex: string,
  id: string,
) => {
  kit.box(x, y, z, w, h, 0.045, glassHex, 0, id, true);
  for (const edge of [-1, 1]) kit.box(x + edge * (w / 2 + 0.02), y, z + facade * 0.045, 0.045, h + 0.08, 0.065, frameHex, 0, id);
  for (const edge of [-1, 0, 1]) kit.box(x, y + edge * (h / 2), z + facade * 0.045, w + 0.09, 0.042, 0.065, frameHex, 0, id);
  kit.box(x, y, z + facade * 0.05, 0.028, h + 0.04, 0.06, frameHex, 0, id);
  kit.box(x, y - h / 2 - 0.05, z + facade * 0.07, w + 0.16, 0.065, 0.14, sillHex, 0, id);
};

const addCompanionSideWindow = (
  kit: BrickKit,
  x: number,
  y: number,
  w: number,
  h: number,
  side: -1 | 1,
  glassHex: string,
  frameHex: string,
  sillHex: string,
  id: string,
) => {
  kit.box(x, y, 0, 0.05, h, w, glassHex, 0, id, true);
  for (const t of [-1, 1]) kit.box(x + side * 0.045, y, t * (w / 2 + 0.02), 0.065, h + 0.08, 0.04, frameHex, 0, id);
  for (const t of [-1, 0, 1]) kit.box(x + side * 0.045, y + t * (h / 2), 0, 0.065, 0.04, w + 0.08, frameHex, 0, id);
  kit.box(x + side * 0.06, y - h / 2 - 0.05, 0, 0.12, 0.06, w + 0.14, sillHex, 0, id);
};

/**
 * Bespoke riverside cottage for one of the three AI companions.
 * Strictly leaves the front stepping-stone apron open (no 3D character meshes)
 * and isolates every emissive material under its own unique hex color.
 */
export function buildCompanionHouse(scene: Scene, house: TownCompanionHouse, mobile = false): {
  root: TransformNode;
  meshes: Mesh[];
  house: TownCompanionHouse;
  anchorY: number;
  glowMeshes: CompanionGlowEntry[];
} {
  const root = new TransformNode(`companion-house:${house.id}`, scene);
  root.position.set(house.x, GROUND_Y, house.z);
  root.rotation.y = house.rotation;
  const kit = new BrickKit(scene, root, 'plastic', !mobile);
  const id = `companion:${house.id}`;
  const nx = Math.max(6, Math.round(house.width / S));
  const nz = Math.max(5, Math.round(house.depth / S));
  const w = nx * S;
  const d = nz * S;
  const glowSpecMap = new Map<string, GlowSpec>();
  const registerGlow = (hex: string, dayBase: number, nightBase: number) => {
    glowSpecMap.set(hex, { hex, dayBase, nightBase });
    return hex;
  };

  // Tidy open stepping-stone apron in front of the entrance (space for future models).
  kit.brick(0, 0, 0, nx, nz, C.roadLight, H / 3, false, id);
  kit.box(0, H * 0.12, d / 2 + 0.34, S * 1.45, H * 0.24, 0.26, C.roadLight, 0, id);
  kit.box(0.08, H * 0.10, d / 2 + 0.68, S * 1.05, H * 0.20, 0.24, C.sand, 0, id);

  let anchorY = H / 3 + FLOOR_HEIGHT + H * 4.5;

  if (house.id === 'bailongniang') {
    const winGlow = registerGlow('#ffda78', 0.25, 1.55);
    const lanternGlow = registerGlow('#ffe69c', 0.22, 1.45);
    const ivoryWall = '#f4f2ec';
    const lavenderTrim = '#b8a3e0';
    const lavenderSoft = '#dcd2f2';
    const silverRoofLight = '#e6ebf5';
    const silverRoofMid = '#cdd6e8';
    const hornSilver = '#eef2fa';

    const courses = 7;
    const base = H / 3;
    for (let course = 0; course < courses; course++) {
      const y = base + course * H;
      for (const side of [-1, 1]) {
        for (let col = 0; col < nx; col++) {
          const x = (col - (nx - 1) / 2) * S;
          const isWin = (col === 1 || col === nx - 2) && course >= 3 && course <= 5;
          const isDoor = side === 1 && (col === 2 || col === 3) && course <= 3;
          if (!isWin && !isDoor) {
            const isQuoin = (col === 0 || col === nx - 1) && course % 2 === 1;
            const color = course === 0 ? C.sand : isQuoin ? lavenderTrim : ivoryWall;
            kit.brick(x, y, side * (d - S) / 2, 1, 1, color, H, course === courses - 1, id);
          }
        }
        for (let row = 1; row < nz - 1; row++) {
          const isWin = row === 2 && course >= 3 && course <= 5;
          if (!isWin) kit.brick(side * (w - S) / 2, y, (row - (nz - 1) / 2) * S, 1, 1, course === 0 ? C.sand : ivoryWall, H, course === courses - 1, id);
        }
      }
      if (course === 6) kit.box(0, y + H * 0.78, d / 2 - 0.02, w + 0.02, H * 0.18, 0.06, lavenderTrim, 0, id);
    }

    // Pale-lavender framed warm golden windows on front, back and both sides.
    for (const facade of [-1, 1] as const) {
      for (const side of [-1, 1]) {
        const x = side * (nx - 3) * S / 2;
        addCompanionWindowFrame(kit, x, base + H * 4.5, facade * (d / 2 - 0.06), S * 0.92, H * 2.85, facade, winGlow, lavenderTrim, lavenderSoft, id);
      }
    }
    for (const side of [-1, 1] as const) {
      addCompanionSideWindow(kit, side * (w / 2 - 0.06), base + H * 4.5, S * 0.92, H * 2.85, side, winGlow, lavenderTrim, lavenderSoft, id);
    }

    // Graceful arched timber & lavender doorway + warm lantern.
    kit.box(0, base + H * 1.95, d / 2 - 0.06, S * 1.78, H * 3.75, 0.08, '#937ec4', 0, id);
    kit.box(0, base + H * 2.7, d / 2 - 0.015, S * 1.05, H * 1.35, 0.035, winGlow, 0, id, true);
    kit.cylinder(S * 0.52, base + H * 1.65, d / 2, 0.05, 0.045, '#e6c56c', id);
    kit.box(0, base + H * 4.0, d / 2 + 0.04, S * 2.0, 0.09, 0.24, silverRoofLight, 0, id);
    kit.box(S * 1.04, base + H * 3.15, d / 2 + 0.03, 0.06, 0.06, 0.12, '#7d6aa8', 0, id);
    kit.box(S * 1.04, base + H * 2.94, d / 2 + 0.07, 0.11, 0.14, 0.11, lanternGlow, 0, id, true);

    // Right side (side = +1): lush blooming pastel flowerbed + narrow right-corner bloom strip.
    const pastelColors = ['#c4b0ee', '#fbf5dc', '#f4b8ce'];
    const fx = w / 2 - S * 0.80;
    kit.box(fx, base + H * 0.35, d / 2 + 0.14, S * 1.28, H * 0.55, 0.20, C.ivory, 0, id);
    for (let i = 0; i < 3; i++) {
      const bx = fx + (i - 1) * 0.14;
      kit.cylinder(bx, base + H * 0.82, d / 2 + 0.14, 0.14, 0.14, C.leaf, id);
      kit.cylinder(bx, base + H * 1.12, d / 2 + 0.14, 0.10, 0.07, pastelColors[i % pastelColors.length], id);
    }
    kit.box(w / 2 + 0.11, base + H * 0.35, d / 2 - S * 0.55, 0.18, H * 0.55, S * 0.95, C.ivory, 0, id);
    for (let i = 0; i < 2; i++) {
      const bz = d / 2 - S * (0.35 + i * 0.42);
      kit.cylinder(w / 2 + 0.11, base + H * 0.80, bz, 0.13, 0.13, C.leaf, id);
      kit.cylinder(w / 2 + 0.11, base + H * 1.08, bz, 0.09, 0.065, pastelColors[(i + 1) % pastelColors.length], id);
    }

    // Left side (side = -1): dedicated space for the cozy covered miniature porch bookshelf.
    const shelfX = -w / 2 + S * 0.68;
    const shelfZ = d / 2 + 0.15;
    kit.box(shelfX, base + H * 1.55, shelfZ, 0.44, H * 2.2, 0.16, C.brown, 0, id);
    kit.box(shelfX, base + H * 2.75, shelfZ + 0.03, 0.52, 0.08, 0.24, silverRoofMid, 0, id);
    const bookColors = ['#e07a6b', '#6da8d6', '#79b385', '#e8c468', '#b8a3e0', '#f4eed8'];
    for (let row = 0; row < 2; row++) {
      const by = base + H * (1.05 + row * 0.92);
      kit.box(shelfX, by - 0.08, shelfZ + 0.02, 0.38, 0.04, 0.13, C.tan, 0, id);
      for (let b = 0; b < 5; b++) {
        kit.box(shelfX + (b - 2) * 0.068, by + 0.04, shelfZ + 0.04, 0.052, 0.16 + (b % 2) * 0.03, 0.09, bookColors[(b + row * 3) % bookColors.length], 0, id);
      }
    }

    // Stepped silver-white roof with airy wing-tip eave accents & twin curved ridge horn-finials.
    const roofBase = base + courses * H;
    const levels = 3;
    for (let level = 0; level < levels; level++) {
      const rw = Math.max(2, nx - level * 2);
      for (let col = 0; col < rw; col++) for (let row = 0; row < nz; row++) {
        const x = (col - (rw - 1) / 2) * S;
        const z = (row - (nz - 1) / 2) * S;
        const tileHex = level === 2 ? silverRoofLight : (row + col) % 3 === 0 ? silverRoofLight : silverRoofMid;
        kit.brick(x, roofBase + level * H * 1.08, z, 1, 1, tileHex, H * 1.08, true, id);
      }
    }
    // Airy upturned wing-tip eave accents on all 4 corners.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      kit.box(sx * (w / 2 + 0.06), roofBase + H * 0.45, sz * (d / 2 - 0.04), 0.22, 0.09, 0.24, hornSilver, 0, id);
      kit.box(sx * (w / 2 + 0.14), roofBase + H * 0.65, sz * (d / 2 - 0.04), 0.14, 0.09, 0.18, lavenderSoft, 0, id);
    }
    // Delicate twin curved silver ridge horn-finials at front and back ridge ends.
    const ridgeY = roofBase + levels * H * 1.08;
    for (const endZ of [-d / 2 + S * 0.45, d / 2 - S * 0.45]) {
      for (const side of [-1, 1]) {
        kit.box(side * 0.11, ridgeY + H * 0.45, endZ, 0.09, H * 0.85, 0.09, silverRoofMid, 0, id);
        kit.box(side * 0.20, ridgeY + H * 1.02, endZ, 0.08, H * 0.65, 0.08, hornSilver, 0, id);
        kit.box(side * 0.27, ridgeY + H * 1.48, endZ, 0.07, H * 0.45, 0.07, lavenderSoft, 0, id);
      }
    }
    anchorY = ridgeY + H * 2.1;
  } else if (house.id === 'jiqimao') {
    const starGlow = registerGlow('#ffd24c', 0.35, 1.75);
    const pinkLampGlow = registerGlow('#f687b3', 0.3, 1.8);
    const goldLampGlow = registerGlow('#fbbf24', 0.3, 1.8);
    const terminalGlow = registerGlow('#38d2f8', 0.45, 1.65);
    const winGlow = registerGlow('#ffe294', 0.22, 1.45);
    const whiteWall = '#edf0f9';
    const indigoWall = '#454c8a';
    const roofBand0 = '#2e3570';
    const roofBand1 = '#4b4396';
    const roofBand2 = '#6e58b8';
    const starStudGold = '#f2c957';
    const brassHex = '#d4a24c';

    const courses = 7;
    const base = H / 3;
    for (let course = 0; course < courses; course++) {
      const y = base + course * H;
      for (const side of [-1, 1]) {
        for (let col = 0; col < nx; col++) {
          const x = (col - (nx - 1) / 2) * S;
          const isWin = (col === 1 || col === nx - 2) && course >= 3 && course <= 5;
          const isDoor = side === 1 && (col === 2 || col === 3) && course <= 3;
          if (!isWin && !isDoor) {
            const isTrim = course <= 1 || col === 0 || col === nx - 1;
            const color = isTrim ? indigoWall : whiteWall;
            kit.brick(x, y, side * (d - S) / 2, 1, 1, color, H, course === courses - 1, id);
          }
        }
        for (let row = 1; row < nz - 1; row++) {
          const isWin = row === 2 && course >= 3 && course <= 5;
          if (!isWin) {
            kit.brick(side * (w - S) / 2, y, (row - (nz - 1) / 2) * S, 1, 1, course <= 1 ? indigoWall : whiteWall, H, course === courses - 1, id);
          }
        }
      }
      if (course === 6) kit.box(0, y + H * 0.78, d / 2 - 0.02, w + 0.02, H * 0.18, 0.06, '#7a75bf', 0, id);
    }

    // Warm workshop windows with crisp twilight-indigo frames.
    for (const facade of [-1, 1] as const) {
      for (const side of [-1, 1]) {
        const x = side * (nx - 3) * S / 2;
        addCompanionWindowFrame(kit, x, base + H * 4.5, facade * (d / 2 - 0.06), S * 0.9, H * 2.85, facade, winGlow, indigoWall, whiteWall, id);
      }
    }
    for (const side of [-1, 1] as const) {
      addCompanionSideWindow(kit, side * (w / 2 - 0.06), base + H * 4.5, S * 0.9, H * 2.85, side, winGlow, indigoWall, whiteWall, id);
    }

    // Workshop doorway + asymmetric pink (#f687b3) & gold (#fbbf24) porch lamps!
    kit.box(0, base + H * 1.95, d / 2 - 0.06, S * 1.78, H * 3.75, 0.08, '#394078', 0, id);
    kit.box(0, base + H * 2.65, d / 2 - 0.015, S * 1.05, H * 1.25, 0.035, winGlow, 0, id, true);
    kit.cylinder(S * 0.52, base + H * 1.65, d / 2, 0.055, 0.05, brassHex, id);
    kit.box(0, base + H * 4.0, d / 2 + 0.04, S * 1.98, 0.09, 0.24, roofBand1, 0, id);
    // Left pink lamp, right gold lamp (matching heterochromatic charm).
    const lamps: Array<{ side: -1 | 1; hex: string }> = [
      { side: -1, hex: pinkLampGlow },
      { side: 1, hex: goldLampGlow },
    ];
    for (const lamp of lamps) {
      const lx = lamp.side * S * 1.05;
      kit.box(lx, base + H * 3.25, d / 2 + 0.03, 0.06, 0.06, 0.14, '#2d325e', 0, id);
      kit.box(lx, base + H * 2.98, d / 2 + 0.08, 0.13, 0.17, 0.13, lamp.hex, 0, id, true);
      kit.box(lx, base + H * 3.38, d / 2 + 0.08, 0.16, 0.045, 0.16, '#2d325e', 0, id);
    }

    // Outside workbench (front-left) with glowing cyan terminal monitor & horizontal brass cogwheel.
    const deskX = -0.75;
    const deskZ = d / 2 + 0.22;
    kit.box(deskX, base + H * 1.05, deskZ, 0.62, 0.07, 0.30, C.brown, 0, id);
    for (const leg of [-0.25, 0.25]) kit.box(deskX + leg, base + H * 0.52, deskZ, 0.06, H * 1.0, 0.24, '#323763', 0, id);
    // Glowing cyan terminal monitor + dark bezel + keyboard tile on left side of workbench.
    const monX = deskX - 0.12;
    kit.box(monX, base + H * 1.62, deskZ - 0.03, 0.30, 0.24, 0.07, '#222842', 0, id);
    kit.box(monX, base + H * 1.63, deskZ + 0.015, 0.24, 0.17, 0.025, terminalGlow, 0, id, true);
    kit.box(monX, base + H * 1.15, deskZ + 0.07, 0.24, 0.035, 0.10, '#3a416b', 0, id);
    // Horizontal brass cogwheel with rim, radial teeth & center axle resting on right side of workbench.
    const cogX = deskX + 0.17;
    const cogY = base + H * 1.24;
    const cogZ = deskZ + 0.01;
    kit.cylinder(cogX, cogY, cogZ, 0.17, 0.045, brassHex, id);
    for (const yaw of [0, Math.PI / 4, Math.PI / 2, (Math.PI * 3) / 4]) {
      kit.box(cogX, cogY, cogZ, 0.23, 0.04, 0.042, brassHex, yaw, id);
    }
    kit.cylinder(cogX, cogY + 0.02, cogZ, 0.065, 0.055, '#323763', id);
    // Tiny red-and-brass toolbox on the right side of the front porch.
    const boxX = w / 2 - S * 0.55;
    const boxZ = d / 2 + 0.20;
    kit.box(boxX, base + H * 0.45, boxZ, 0.32, 0.18, 0.20, C.red, 0, id);
    kit.box(boxX, base + H * 0.55, boxZ + 0.105, 0.08, 0.05, 0.025, brassHex, 0, id);
    kit.box(boxX, base + H * 0.92, boxZ, 0.14, 0.04, 0.04, brassHex, 0, id);

    // Starry blue-purple gradient pitched roof dotted with gleaming gold star studs!
    const roofBase = base + courses * H;
    const bandColors = [roofBand0, roofBand1, roofBand2];
    for (let level = 0; level < 3; level++) {
      const rw = Math.max(2, nx - level * 2);
      for (let col = 0; col < rw; col++) for (let row = 0; row < nz; row++) {
        const x = (col - (rw - 1) / 2) * S;
        const z = (row - (nz - 1) / 2) * S;
        kit.brick(x, roofBase + level * H * 1.08, z, 1, 1, bandColors[level], H * 1.08, true, id);
        if ((level + col * 3 + row * 5) % 4 === 1) {
          kit.cylinder(x, roofBase + (level + 1) * H * 1.08 + 0.06, z, 0.12, 0.06, starStudGold, id);
        }
      }
    }

    // Crowning golden four-pointed star weathervane!
    const ridgeY = roofBase + 3 * H * 1.08;
    kit.cylinder(0, ridgeY + H * 0.95, 0, 0.065, H * 1.9, '#323763', id);
    const starY = ridgeY + H * 2.15;
    // Crisp 4-pointed star silhouette (vertical diamond + horizontal diamond + central hub).
    kit.box(0, starY, 0, 0.14, 0.56, 0.08, starGlow, 0, id, true);
    kit.box(0, starY, 0, 0.56, 0.14, 0.08, starGlow, 0, id, true);
    kit.rolledBox(0, starY, 0, 0.26, 0.26, 0.10, Math.PI / 4, starGlow, 0, id, true);
    anchorY = starY + H * 1.8;
  } else {
    // dafeiyu: coastal aquarium cottage + whale-tail ridge finial + stone-rimmed miniature pond!
    const aquaWinGlow = registerGlow('#48c6e6', 0.3, 1.55);
    const pondGlow = registerGlow('#40b8de', 0.15, 0.85);
    const porchGlow = registerGlow('#ffd699', 0.24, 1.5);
    const whiteWall = '#eef6f8';
    const seafoamWall = '#cbe8ee';
    const oceanDeep = '#226ea3';
    const oceanBright = '#3b9ec4';
    const whaleTailHex = '#1b4f78';
    const coralTrim = '#f07b6d';
    const shellTrim = '#f8e6d0';

    const courses = 7;
    const base = H / 3;
    for (let course = 0; course < courses; course++) {
      const y = base + course * H;
      for (const side of [-1, 1]) {
        for (let col = 0; col < nx; col++) {
          const x = (col - (nx - 1) / 2) * S;
          // Wide aquarium windows spanning 2 side bays on front & back!
          const isWin = (col === 1 || col === nx - 2) && course >= 2 && course <= 5;
          const isDoor = side === 1 && (col === 2 || col === 3) && course <= 3;
          if (!isWin && !isDoor) {
            const color = course === 0 ? C.sand : course % 2 === 1 ? seafoamWall : whiteWall;
            kit.brick(x, y, side * (d - S) / 2, 1, 1, color, H, course === courses - 1, id);
          }
        }
        for (let row = 1; row < nz - 1; row++) {
          const isWin = (row === 1 || row === 2 || row === 3) && course >= 2 && course <= 5;
          if (!isWin) {
            kit.brick(side * (w - S) / 2, y, (row - (nz - 1) / 2) * S, 1, 1, course === 0 ? C.sand : course % 2 === 1 ? seafoamWall : whiteWall, H, course === courses - 1, id);
          }
        }
      }
      if (course === 6) kit.box(0, y + H * 0.78, d / 2 - 0.02, w + 0.02, H * 0.18, 0.06, oceanBright, 0, id);
    }

    // Wide translucent aqua-blue glass aquarium windows on front, back and panoramic sides.
    for (const facade of [-1, 1] as const) {
      for (const side of [-1, 1]) {
        const x = side * (nx - 3) * S / 2;
        addCompanionWindowFrame(kit, x, base + H * 3.95, facade * (d / 2 - 0.06), S * 0.98, H * 3.6, facade, aquaWinGlow, whiteWall, shellTrim, id);
      }
    }
    for (const side of [-1, 1] as const) {
      addCompanionSideWindow(kit, side * (w / 2 - 0.06), base + H * 3.95, S * 2.55, H * 3.6, side, aquaWinGlow, whiteWall, shellTrim, id);
    }

    // Coastal doorway with coral & sea-shell trims + warm nautical porch lantern.
    kit.box(0, base + H * 1.95, d / 2 - 0.06, S * 1.78, H * 3.75, 0.08, oceanDeep, 0, id);
    kit.box(0, base + H * 2.65, d / 2 - 0.015, S * 1.05, H * 1.35, 0.035, aquaWinGlow, 0, id, true);
    kit.cylinder(S * 0.52, base + H * 1.65, d / 2, 0.055, 0.045, shellTrim, id);
    kit.box(0, base + H * 4.0, d / 2 + 0.04, S * 2.0, 0.09, 0.24, oceanBright, 0, id);
    // Coral & sea-shell trims flanking the doorway.
    for (const side of [-1, 1]) {
      const tx = side * S * 1.08;
      kit.cylinder(tx, base + H * 0.45, d / 2 + 0.14, 0.16, 0.20, coralTrim, id, 0.22);
      kit.cylinder(tx + side * 0.13, base + H * 0.34, d / 2 + 0.15, 0.13, 0.12, shellTrim, id, 0.08);
    }
    kit.box(S * 1.04, base + H * 3.2, d / 2 + 0.03, 0.06, 0.06, 0.13, whaleTailHex, 0, id);
    kit.box(S * 1.04, base + H * 2.95, d / 2 + 0.08, 0.12, 0.15, 0.12, porchGlow, 0, id, true);

    // Wavy ocean-blue roof with undulating wave tiles & seafoam crest trim.
    const roofBase = base + courses * H;
    for (let level = 0; level < 3; level++) {
      const rw = Math.max(2, nx - level * 2);
      for (let col = 0; col < rw; col++) for (let row = 0; row < nz; row++) {
        const x = (col - (rw - 1) / 2) * S;
        const z = (row - (nz - 1) / 2) * S;
        const waveLift = ((row + level) % 2 === 0 ? 0.14 : 0) * H;
        const tileHex = (row + col + level) % 2 === 0 ? oceanDeep : oceanBright;
        kit.brick(x, roofBase + level * H * 1.05, z, 1, 1, tileHex, H * 1.05 + waveLift, true, id);
      }
    }
    // Seafoam wave-crest eave trim along front and back eaves.
    for (const sz of [-1, 1]) {
      for (let col = 0; col < nx; col++) {
        const x = (col - (nx - 1) / 2) * S;
        kit.box(x, roofBase + H * (0.28 + (col % 2) * 0.12), sz * (d / 2 + 0.03), S * 0.88, 0.075, 0.08, whiteWall, 0, id);
      }
    }

    // Sleek stylized deep-blue whale-tail ridge finial (#1b4f78).
    const ridgeY = roofBase + 3 * H * 1.05 + H * 0.14;
    kit.box(0, ridgeY + H * 0.55, 0, 0.15, H * 1.1, 0.14, whaleTailHex, 0, id);
    kit.box(0, ridgeY + H * 1.15, 0, 0.19, H * 0.45, 0.12, whaleTailHex, 0, id);
    for (const side of [-1, 1]) {
      kit.rolledBox(side * 0.24, ridgeY + H * 1.48, 0, 0.42, 0.15, 0.10, side * 0.46, whaleTailHex, 0, id);
      kit.rolledBox(side * 0.44, ridgeY + H * 1.66, 0, 0.22, 0.11, 0.08, side * 0.72, oceanBright, 0, id);
    }

    // Stone-rimmed miniature crystal-blue pond positioned at world house.pond via inverse rotation!
    if (house.pond) {
      const dx = house.pond.x - house.x;
      const dz = house.pond.z - house.z;
      const cosR = Math.cos(house.rotation);
      const sinR = Math.sin(house.rotation);
      const localX = dx * cosR - dz * sinR;
      const localZ = dx * sinR + dz * cosR;
      // Deep aqua basin + glowing crystal-blue translucent water surface ready for bubble particles.
      kit.cylinder(localX, H * 0.16, localZ, 1.08, H * 0.26, '#2a8fb3', id);
      kit.box(localX, H * 0.26, localZ, 0.92, H * 0.26, 0.82, pondGlow, 0, id, true);
      // Natural cobblestone rim ring surrounding the pond.
      const rimColors = [C.roadLight, C.road, C.sand];
      const rimCount = 12;
      for (let i = 0; i < rimCount; i++) {
        const angle = (i / rimCount) * Math.PI * 2;
        const rx = localX + Math.cos(angle) * 0.56;
        const rz = localZ + Math.sin(angle) * 0.50;
        kit.box(rx, H * 0.28, rz, 0.24, H * 0.52, 0.20, rimColors[i % rimColors.length], -angle, id);
      }
      // Tiny lily pad + coral lotus accent on the pond edge.
      kit.cylinder(localX + 0.22, H * 0.44, localZ - 0.14, 0.22, 0.04, C.leaf, id);
      kit.cylinder(localX + 0.24, H * 0.50, localZ - 0.14, 0.09, 0.07, coralTrim, id);
    }

    anchorY = ridgeY + H * 2.4;
  }

  const meshes = kit.flush(`companion-house:${house.id}`);
  const glowMeshes: CompanionGlowEntry[] = [];
  for (const mesh of meshes) {
    mesh.metadata = { ...mesh.metadata, postId: undefined, companionId: house.id };
    const hex = mesh.metadata.baseColor as string | undefined;
    const spec = hex && mesh.metadata.glass ? glowSpecMap.get(hex) : undefined;
    if (spec) {
      mesh.metadata.companionGlowHex = spec.hex;
      const mat = mesh.material as PBRMaterial | null;
      if (mat) {
        mat.emissiveColor = Color3.FromHexString(spec.hex);
        mat.emissiveIntensity = spec.dayBase;
      }
      glowMeshes.push({ mesh, baseHex: spec.hex, dayBase: spec.dayBase, nightBase: spec.nightBase });
    }
  }
  return { root, meshes, house, anchorY, glowMeshes };
}

function buildWindmill(scene: Scene, feature: TownFeature, mobile = false) {
  const root = new TransformNode(`feature:${feature.id}`, scene);
  root.position.set(feature.x, GROUND_Y, feature.z);
  root.scaling.setAll(.62);
  const kit = new BrickKit(scene, root, 'plastic', !mobile);
  const id = feature.id;
  const nx = Math.max(6, Math.round(feature.width / S));
  const nz = Math.max(6, Math.round(feature.depth / S));
  const w = nx * S;
  const d = nz * S;
  const baseY = H / 3;
  const coursesPerFloor = Math.round(FLOOR_HEIGHT / H);

  // Two-step plinth keeps the landmark grounded without widening the shaft.
  kit.brick(0, 0, 0, nx, nz, C.roadLight, H / 3, false, id);
  kit.brick(0, baseY, 0, 6, 6, C.sand, H * 0.85, true, id);
  kit.brick(0, baseY + H * 0.85, 0, 5, 5, C.cream, H * 0.85, true, id);
  let y = baseY + H * 1.7;

  for (let floor = 0; floor < SHAFT_WIDTHS.length; floor++) {
    const size = SHAFT_WIDTHS[floor];
    const floorBase = y;

    for (let course = 0; course < coursesPerFloor; course++) {
      const color = floor === 5 ? C.ivory
        : course === 0 && floor === 0 ? C.sand : C.cream;
      kit.brick(0, y, 0, size, size, color, H, course === coursesPerFloor - 1, id);
      y += H;
    }

    // Coral belt courses give the shaft the segmented lighthouse rhythm from
    // the reference while keeping the footprint compact.
    if (RING_FLOORS.has(floor)) {
      kit.brick(0, floorBase + H * 0.1, 0, size + 1, size + 1, C.coral, H * 0.42, true, id);
    }

    if (floor > 0 && size >= 2) {
      addShaftWindow(kit, id, size, floorBase);
    }
  }

  // Two-course-tall lantern room so the glass stays readable behind the sails.
  const lanternBaseY = y;
  const lanternCourses = coursesPerFloor * 2;
  for (let course = 0; course < lanternCourses; course++) {
    kit.brick(0, y, 0, LANTERN_WIDTH, LANTERN_WIDTH, C.cream, H, course === lanternCourses - 1, id);
    y += H;
  }
  addLanternWindows(kit, id, LANTERN_WIDTH, lanternBaseY, lanternCourses);

  // Balcony ring and railing under the lantern.
  kit.brick(0, lanternBaseY - H * 0.1, 0, LANTERN_WIDTH + 1, LANTERN_WIDTH + 1, C.coral, H * 0.45, true, id);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      kit.box(sx * S * 2.05, lanternBaseY + H * 1.15, sz * S * 2.05, 0.075, H * 1.4, 0.075, C.navy, 0, id);
    }
  }
  for (const side of [-1, 1]) {
    kit.box(0, lanternBaseY + H * 1.82, side * S * 2.05, S * 4.1, 0.055, 0.06, C.navy, 0, id);
    kit.box(side * S * 2.05, lanternBaseY + H * 1.82, 0, 0.06, 0.055, S * 4.1, C.navy, 0, id);
  }

  // Stepped cap and beacon.
  kit.brick(0, y, 0, 5, 5, C.coral, H * 0.55, true, id);
  y += H * 0.55;
  kit.brick(0, y, 0, 4, 4, C.red, H * 0.75, true, id);
  y += H * 0.75;
  kit.brick(0, y, 0, 3, 3, C.red, H * 0.7, true, id);
  y += H * 0.7;
  kit.brick(0, y, 0, 1, 1, C.navy, H * 0.8, false, id);
  y += H * 0.8;
  kit.box(0, y + H * 0.42, 0, 0.2, H * 0.85, 0.2, C.yellow, 0, id, true);
  y += H * 1.1;

  // Arched entrance at the base.
  const doorZ = 5 * S / 2 + 0.02;
  const doorY = H * 1.75;
  kit.box(0, doorY, doorZ, S * 1.3, H * 3.4, 0.06, C.brown, 0, id);
  kit.box(0, doorY + H * 0.55, doorZ + 0.04, S * 0.8, H * 1.5, 0.035, '#5e97a4', 0, id, true);
  kit.box(0, doorY + H * 1.52, doorZ + 0.08, S * 0.48, H * 0.24, 0.04, C.yellow, 0, id);
  for (let step = 0; step < 3; step++) {
    kit.box(0, H * 0.11 + step * H * 0.2, doorZ + 0.3 - step * 0.12, S * 1.7 + step * 0.22, H * 0.22, 0.22, C.sand, 0, id);
  }

  const { rotor, meshes: rotorMeshes } = addRotor(scene, root, kit, id, lanternBaseY, coursesPerFloor, mobile);

  const signX = -w * 0.4;
  const signZ = d / 2 + 0.2;
  for (const post of [-1, 1]) kit.box(signX + post * 0.26, 0.73, signZ, 0.08, 1.3, 0.08, C.brown, 0, id);
  kit.box(signX, 1.35, signZ, 0.94, 0.56, 0.07, C.cream, 0, id);
  kit.box(signX, 1.35, signZ - 0.05, 0.68, 0.1, 0.025, C.red, 0, id);
  kit.box(signX, 1.51, signZ - 0.05, 0.42, 0.08, 0.025, C.yellow, 0, id);

  const meshes = [...kit.flush(`feature:${feature.id}`), ...rotorMeshes];
  for (const mesh of meshes) {
    mesh.metadata = { ...mesh.metadata, postId: undefined, featureId: feature.id };
  }
  return { root, rotor, meshes, feature, anchorY: (lanternBaseY + H * 2.5) * .62 };
}

function addShaftWindow(kit: BrickKit, id: string, size: number, floorBase: number) {
  const face = size * S / 2;
  const paneY = floorBase + H * 3.6;
  const paneWidth = size >= 4 ? S * 0.74 : S * 0.62;
  const paneHeight = H * 2.5;
  const offset = size >= 4 ? S * 0.5 : 0;

  for (const side of [-1, 1]) {
    kit.box(offset, paneY, side * (face + 0.012), paneWidth, paneHeight, 0.04, '#5e97a4', 0, id, true);
    kit.box(offset, paneY - paneHeight * 0.62, side * (face + 0.04), paneWidth + 0.1, 0.07, 0.08, C.ivory, 0, id);
    kit.box(offset, paneY, side * (face + 0.045), 0.025, paneHeight, 0.06, C.ivory, 0, id);
    kit.box(side * (face + 0.012), paneY, offset, 0.04, paneHeight, paneWidth, '#5e97a4', 0, id, true);
    kit.box(side * (face + 0.04), paneY - paneHeight * 0.62, offset, 0.08, 0.07, paneWidth + 0.1, C.ivory, 0, id);
    kit.box(side * (face + 0.045), paneY, offset, 0.06, paneHeight, 0.025, C.ivory, 0, id);
  }
}

function addLanternWindows(kit: BrickKit, id: string, size: number, floorBase: number, courses: number) {
  const face = size * S / 2;
  const paneHeight = H * (courses - 1.6);
  const paneY = floorBase + H * (courses / 2 + 0.1);
  const paneWidth = S * 1.02;

  for (const side of [-1, 1]) {
    for (const offset of [-S * 0.52, S * 0.52]) {
      kit.box(offset, paneY, side * (face + 0.012), paneWidth, paneHeight, 0.04, C.yellow, 0, id, true);
      kit.box(side * (face + 0.012), paneY, offset, 0.04, paneHeight, paneWidth, C.yellow, 0, id, true);
    }
    for (const level of [-0.5, 0, 0.5]) {
      kit.box(0, paneY + paneHeight * level, side * (face + 0.04), S * 2.3, 0.055, 0.06, C.navy, 0, id);
      kit.box(side * (face + 0.04), paneY + paneHeight * level, 0, 0.06, 0.055, S * 2.3, C.navy, 0, id);
    }
    for (const offset of [-S * 1.02, -S * 0.34, S * 0.34, S * 1.02]) {
      kit.box(offset, paneY, side * (face + 0.045), 0.055, paneHeight, 0.06, C.navy, 0, id);
      kit.box(side * (face + 0.045), paneY, offset, 0.06, paneHeight, 0.055, C.navy, 0, id);
    }
    kit.box(0, paneY - paneHeight * 0.52, side * (face + 0.06), S * 2.5, 0.08, 0.1, C.coral, 0, id);
    kit.box(side * (face + 0.06), paneY - paneHeight * 0.52, 0, 0.1, 0.08, S * 2.5, C.coral, 0, id);
  }
}

function addRotor(scene: Scene, root: TransformNode, towerKit: BrickKit, id: string, lanternBaseY: number, coursesPerFloor: number, mobile: boolean) {
  const hubY = lanternBaseY + H * (coursesPerFloor * 1.1);
  const hubOut = LANTERN_WIDTH * S / 2 + 0.35;
  // Keep the axle fixed; the sails turn in the facade plane around its tip.
  towerKit.box(0, hubY, hubOut * 0.55, 0.22, 0.22, hubOut * 0.95, C.brown, 0, id);
  const rotor = new TransformNode(`windmill-rotor:${id}`, scene);
  rotor.parent = root;
  rotor.position.set(0, hubY, hubOut);
  const kit = new BrickKit(scene, rotor, 'plastic', !mobile);
  kit.box(0, 0, 0, 0.44, 0.44, 0.26, C.brown, 0, id);
  kit.box(0.07, 0, 0.15, 0.22, 0.22, 0.12, C.yellow, 0, id);

  // Pixel-stepped sail: three bands along the arm, the middle one kicked out
  // sideways so the outline breaks into a hard stair instead of a curve.
  const trailing = -0.30;
  const border = 0.15;
  const bands = [
    { start: 0.52, end: 1.46, leading: 0.34 },
    { start: 1.46, end: 2.56, leading: 0.78 },
    { start: 2.56, end: 3.56, leading: 0.34 },
  ];

  for (let quadrant = 0; quadrant < 4; quadrant++) {
    const roll = Math.PI / 4 + quadrant * Math.PI / 2;
    const sa = Math.sin(roll);
    const ca = Math.cos(roll);
    const point = (distance: number, lateral: number) => ({
      u: ca * distance - sa * lateral,
      v: sa * distance + ca * lateral,
    });

    for (const band of bands) {
      const length = band.end - band.start;
      const width = band.leading - trailing;
      const center = point((band.start + band.end) / 2, (band.leading + trailing) / 2);

      // Thick red frame, then the ivory sail cloth inset inside it.
      kit.rolledBox(center.u, center.v, 0.05, length + 0.02, width + border * 2, 0.11, roll, C.coral, 0, id);
      kit.rolledBox(center.u, center.v, 0.095, length - 0.03, width, 0.05, roll, C.ivory, 0, id);

      // Thin dark spar keeps the sail readable without overpowering the frame.
      const spar = point((band.start + band.end) / 2, trailing + border + 0.035);
      kit.rolledBox(spar.u, spar.v, 0.14, length + 0.02, 0.045, 0.03, roll, C.navy, 0, id);
    }

    // Blunt red cap closes the outer end of the arm.
    const tip = point(3.62, (0.34 + trailing) / 2);
    kit.rolledBox(tip.u, tip.v, 0.06, 0.18, 0.34 + border * 2, 0.09, roll, C.red, 0, id);
  }
  return { rotor, meshes: kit.flush(`windmill-rotor:${id}`) };
}
