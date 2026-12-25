import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { TownDiaryBoard, TownDiaryMonthMarker } from '../../data/town-layout';
import { BrickKit, COLORS as C, COURSE as H } from './kit';
import { GROUND_Y } from './buildings';

export function buildDiaryBoard(scene: Scene, board: TownDiaryBoard, mobile = false) {
  const root = new TransformNode(`diary-board:${board.id}`, scene);
  root.position.set(board.x, GROUND_Y, board.z);
  root.rotation.set(board.tilt, board.rotation, 0);
  const kit = new BrickKit(scene, root, 'plastic', !mobile);
  const id = `diary-board:${board.id}`;
  const scale = Math.max(1, Math.round((board.width / 1.1) * 10) / 10);
  root.scaling.setAll(scale);
  const aged = board.state === 'old';
  const archived = board.state === 'archived';

  kit.brick(0, 0, 0, 3, 2, aged ? C.tan : C.roadLight, H / 3, false, id);
  kit.brick(0, H / 3, 0, 2, 1, aged ? C.brown : C.sand, H * 0.6, true, id);
  const postTop = H / 3 + H * 0.6;

  let anchorY = 0;
  if (archived) anchorY = drawArchived(kit, id, postTop);
  else if (board.state === 'old') anchorY = drawAged(kit, id, postTop);
  else if (board.state === 'mid') anchorY = drawMid(kit, id, postTop, board);
  else anchorY = drawFresh(kit, id, postTop, board);

  const weeds = board.state === 'new' ? 0 : archived ? 2 : board.state === 'mid' ? 4 : 6;
  for (let index = 0; index < weeds; index += 1) {
    const angle = (index / Math.max(1, weeds)) * Math.PI * 2 + (archived ? 0.6 : 0);
    const radius = archived ? 0.56 : 0.34 + (index % 2) * 0.06;
    kit.cylinder(Math.cos(angle) * radius, H / 3 + 0.09 + (index % 2) * 0.04, Math.sin(angle) * radius, 0.10, 0.10, index % 2 ? C.moss : C.leaf, id);
  }
  if (board.state === 'new' || board.state === 'mid') {
    for (const side of [-1, 1]) {
      kit.brick(side * 0.60, H / 3, 0.14, 1, 1, C.brown, H * 0.5, false, id);
      kit.cylinder(side * 0.60, H / 3 + H * 0.5 + 0.06, 0.14, 0.13, 0.10, C.leaf, id);
      if (board.state === 'new') {
        for (const offset of [-0.05, 0.05]) kit.cylinder(side * 0.60 + offset, H / 3 + H * 0.5 + 0.18, 0.14, 0.07, 0.06, offset < 0 ? C.coral : C.yellow, id);
      } else {
        kit.cylinder(side * 0.60, H / 3 + H * 0.5 + 0.18, 0.14, 0.07, 0.06, C.coral, id);
      }
    }
  }

  if (!archived) {
    const lampLit = board.state === 'new' || board.state === 'mid';
    kit.box(0, postTop + 2.02, 0.10, 0.10, 0.10, 0.14, C.black, 0, id);
    kit.box(0, postTop + 1.90, 0.15, 0.14, 0.16, 0.14, lampLit ? C.yellow : '#3a3a30', 0, id, lampLit);
  }

  const meshes = kit.flush(`diary-board:${board.id}`);
  for (const mesh of meshes) mesh.metadata = { ...mesh.metadata, diaryId: board.id };
  return { root, meshes, board, anchorY: anchorY * scale };
}

function drawFresh(kit: BrickKit, id: string, postTop: number, board: TownDiaryBoard): number {
  const paints = [C.coral, C.teal, C.yellow, C.blue];
  const paint = paints[board.accent % paints.length];
  for (const side of [-1, 1]) {
    kit.box(side * 0.44, postTop + 0.90, 0, 0.11, 1.86, 0.11, C.brown, 0, id);
    kit.box(side * 0.44, postTop + 1.86, 0, 0.15, 0.07, 0.15, paint, 0, id);
  }
  kit.box(0, postTop + 1.34, 0, 1.10, 0.70, 0.08, paint, 0, id);
  kit.box(0, postTop + 1.34, 0.05, 1.02, 0.62, 0.03, C.ivory, 0, id);
  kit.box(0, postTop + 1.70, 0, 1.14, 0.04, 0.06, C.ivory, 0, id);
  pinnedNotes(kit, id, postTop + 1.34, [
    { x: -0.27, y: 0.12, roll: -0.05, w: 0.30, h: 0.22, color: C.yellow },
    { x: 0.06, y: 0.15, roll: 0.03, w: 0.26, h: 0.26, color: C.ivory },
    { x: 0.30, y: 0.02, roll: -0.02, w: 0.24, h: 0.20, color: C.coral },
    { x: -0.02, y: -0.13, roll: 0.02, w: 0.34, h: 0.16, color: C.teal },
  ]);
  kit.box(0, postTop + 1.74, 0, 1.22, 0.06, 0.24, paint, 0, id);
  return postTop + 2.05;
}

function drawMid(kit: BrickKit, id: string, postTop: number, board: TownDiaryBoard): number {
  const faded = [C.sand, C.tan, C.cream, C.sand][board.accent % 4];
  for (const side of [-1, 1]) {
    kit.box(side * 0.44, postTop + 0.88, 0, 0.12, 1.82, 0.12, C.brown, 0, id);
    for (let band = 0; band < 3; band += 1) {
      kit.box(side * 0.44, postTop + 0.24 + band * 0.22, 0, 0.13, 0.16, 0.13, band % 2 ? C.moss : C.sand, 0, id);
    }
    kit.box(side * 0.44, postTop + 1.84, 0, 0.16, 0.07, 0.16, faded, 0, id);
  }
  kit.box(0, postTop + 1.78, 0, 1.02, 0.03, 0.06, C.brown, 0, id);
  kit.box(0, postTop + 1.32, 0, 1.10, 0.70, 0.08, faded, 0, id);
  kit.box(0, postTop + 1.10, 0.045, 1.11, 0.26, 0.085, C.ivory, 0, id);
  kit.box(0, postTop + 1.32, 0.05, 1.02, 0.62, 0.03, C.cream, 0, id);
  kit.box(-0.46, postTop + 1.58, 0.055, 0.18, 0.20, 0.04, C.brown, 0, id);
  pinnedNotes(kit, id, postTop + 1.32, [
    { x: -0.26, y: 0.12, roll: -0.03, w: 0.28, h: 0.22, color: C.yellow },
    { x: 0.08, y: 0.14, roll: 0.18, w: 0.24, h: 0.24, color: C.ivory },
    { x: 0.28, y: -0.06, roll: -0.14, w: 0.22, h: 0.18, color: C.cream },
  ]);
  return postTop + 2.02;
}

function drawAged(kit: BrickKit, id: string, postTop: number): number {
  for (const side of [-1, 1]) {
    kit.box(side * 0.44, postTop + 0.88, 0, 0.12, 1.82, 0.12, C.brown, 0, id);
    kit.box(side * 0.44, postTop + 1.84, 0, 0.16, 0.07, 0.16, C.tan, 0, id);
  }
  kit.box(0, postTop + 1.32, 0, 1.10, 0.70, 0.09, C.brown, 0, id);
  kit.box(0, postTop + 1.32, 0.055, 1.04, 0.64, 0.03, '#d8c6a2', 0, id);
  for (const x of [-0.30, 0.02, 0.32]) kit.box(x, postTop + 1.32, 0.078, 0.018, 0.64, 0.015, '#b09a74', 0, id);
  pinnedNotes(kit, id, postTop + 1.32, [
    { x: -0.16, y: 0.10, roll: -0.19, w: 0.30, h: 0.23, color: C.ivory },
    { x: 0.20, y: -0.10, roll: 0.14, w: 0.26, h: 0.20, color: C.cream },
  ]);
  kit.box(-0.10, postTop + 1.70, 0, 0.92, 0.05, 0.22, C.tan, 0.04, id);
  return postTop + 2.0;
}

function drawArchived(kit: BrickKit, id: string, postTop: number): number {
  // Miniature vintage archive kiosk / reading booth: tidy sand & ivory framed
  // display case, pitched teal/navy awning roof, warm lantern, and parchment notes.
  for (const side of [-1, 1]) {
    kit.box(side * 0.48, postTop + 0.10, 0.04, 0.16, 0.20, 0.24, C.tan, 0, id);
    kit.box(side * 0.48, postTop + 0.96, 0.04, 0.11, 1.66, 0.12, C.sand, 0, id);
    // Shallow booth side walls frame the archive display cleanly.
    kit.box(side * 0.50, postTop + 1.24, 0.08, 0.06, 0.78, 0.26, C.ivory, 0, id);
  }
  // Framed display cabinet facing forward (+z).
  kit.box(0, postTop + 1.26, -0.02, 1.12, 0.78, 0.08, C.sand, 0, id);
  kit.box(0, postTop + 1.26, 0.03, 1.00, 0.66, 0.03, C.ivory, 0, id);
  kit.box(0, postTop + 1.26, 0.055, 0.90, 0.56, 0.02, '#efe4cc', 0, id);
  // Small reading ledge with a miniature archive ledger folio.
  kit.box(0, postTop + 0.86, 0.14, 1.06, 0.07, 0.24, C.tan, 0, id);
  kit.box(-0.28, postTop + 0.92, 0.16, 0.24, 0.05, 0.16, C.navy, 0.08, id);
  kit.box(-0.28, postTop + 0.96, 0.16, 0.21, 0.035, 0.14, C.cream, -0.04, id);
  // Neatly pinned vintage parchment notes.
  pinnedNotes(kit, id, postTop + 1.26, [
    { x: -0.25, y: 0.10, roll: -0.04, w: 0.26, h: 0.22, color: C.ivory },
    { x: 0.04, y: 0.12, roll: 0.02, w: 0.24, h: 0.24, color: C.cream },
    { x: 0.28, y: 0.02, roll: -0.03, w: 0.22, h: 0.20, color: C.ivory },
    { x: -0.04, y: -0.14, roll: 0.03, w: 0.34, h: 0.15, color: '#e9d8b4' },
  ]);
  // Pitched teal & navy awning roof overhanging to shelter the reading booth.
  kit.box(0, postTop + 1.84, -0.04, 1.24, 0.11, 0.22, C.navy, 0, id);
  for (let stripe = 0; stripe < 5; stripe += 1) {
    const sx = (stripe - 2) * 0.24;
    const stripeColor = stripe % 2 === 0 ? C.teal : C.navy;
    kit.box(sx, postTop + 1.77, 0.11, 0.23, 0.08, 0.20, stripeColor, 0, id);
    kit.box(sx, postTop + 1.69, 0.24, 0.23, 0.07, 0.16, stripeColor, 0, id);
  }
  kit.box(0, postTop + 1.92, -0.04, 1.18, 0.05, 0.10, C.ivory, 0, id);
  // Warm amber reading lantern tucked beneath the front awning eave.
  kit.box(0, postTop + 1.66, 0.19, 0.09, 0.07, 0.09, C.black, 0, id);
  kit.box(0, postTop + 1.56, 0.19, 0.12, 0.14, 0.12, C.yellow, 0, id, true);
  return postTop + 2.08;
}

function pinnedNotes(kit: BrickKit, id: string, centerY: number, notes: { x: number; y: number; roll: number; w: number; h: number; color: string }[]): void {
  for (const note of notes) {
    kit.rolledBox(note.x, centerY + note.y, 0.08, note.w, note.h, 0.012, note.roll, note.color, 0, id);
    kit.box(note.x, centerY + note.y + note.h / 2 - 0.025, 0.09, 0.05, 0.05, 0.02, C.red, 0, id);
  }
}

const MONTH_LEAF: Record<number, string> = {
  1: '#8fa58c', 2: '#8fa58c', 3: '#e7b3c4', 4: '#e7b3c4', 5: '#e7b3c4',
  6: '#739546', 7: '#739546', 8: '#739546', 9: '#d08a3e', 10: '#c4692f',
  11: '#b06a3a', 12: '#9aa79b',
};

export function buildDiaryMonthMarker(scene: Scene, marker: TownDiaryMonthMarker, mobile = false) {
  const root = new TransformNode(`diary-month:${marker.key}`, scene);
  root.position.set(marker.x, GROUND_Y, marker.z);
  root.rotation.y = marker.rotation;
  const kit = new BrickKit(scene, root, 'plastic', !mobile);
  const id = `diary-month:${marker.key}`;
  const leaf = MONTH_LEAF[Math.max(1, Math.min(12, marker.month))] ?? C.leaf;
  const bare = marker.month === 12 || marker.month === 1 || marker.month === 2;

  kit.brick(0, 0, 0, 2, 2, C.roadLight, H / 3, false, id);
  kit.brick(0, H / 3, 0, 2, 2, C.moss, H * 0.35, false, id);
  const baseY = H / 3 + H * 0.35;
  const trunk = Math.min(4, Math.max(2, Math.ceil(marker.month / 4)));
  for (let index = 0; index < trunk; index += 1) kit.brick(0, baseY + index * H * 0.85, 0, 1, 1, C.brown, H * 0.85, false, id);
  const crownY = baseY + trunk * H * 0.85;
  if (bare) {
    for (const [dx, dz] of [[-0.2, 0], [0.2, 0], [0, -0.2], [0, 0.2]]) kit.brick(dx, crownY, dz, 1, 1, C.brown, H * 0.8, false, id);
    kit.brick(0, crownY + H * 0.8, 0, 1, 1, '#c3c9b8', H * 0.45, true, id);
  } else {
    for (let dx = -1; dx <= 1; dx += 1) for (let dz = -1; dz <= 1; dz += 1) {
      kit.brick(dx * 0.24, crownY, dz * 0.24, 1, 1, leaf, H * 1.15, true, id);
    }
    for (let dx = -1; dx <= 1; dx += 1) for (let dz = -1; dz <= 1; dz += 1) {
      if (Math.abs(dx) === 1 && Math.abs(dz) === 1) continue;
      kit.brick(dx * 0.18, crownY + H * 1.15, dz * 0.18, 1, 1, leaf, H * 1.0, true, id);
    }
    kit.brick(0, crownY + H * 2.15, 0, 1, 1, leaf, H * 0.6, true, id);
  }
  const meshes = kit.flush(`diary-month:${marker.key}`);
  for (const mesh of meshes) mesh.metadata = { ...mesh.metadata, diaryMonth: marker.key };
  return { root, meshes, marker, anchorY: crownY + H * 2.4 };
}
