import { Engine } from '@babylonjs/core/Engines/engine.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import { CreatePolyhedron } from '@babylonjs/core/Meshes/Builders/polyhedronBuilder.js';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { SEASON_PROFILES, type Season } from '../../data/town-seasons';
import { daylightStep } from '../../data/town-daylight';
import type { Point, TownCompanionEnclave } from '../../data/town-layout';
import { FLOOR_HEIGHT, GROUND_Y, type buildHouse } from './buildings';
import { worldEdgeVisibility } from './edge-reveal';
import { BrickKit, COLORS as C, COURSE as H, STUD as S } from './kit';
import { randomFor } from './random';
import type { buildWorld } from './world';

type AtmosphereContext = {
  scene: Scene;
  world: ReturnType<typeof buildWorld>;
  houses: ReturnType<typeof buildHouse>[];
  companions?: TownCompanionEnclave;
  seed: string;
  mobile: boolean;
};

export type AtmosphereArcSpec = {
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
  color: string;
};

export type AtmosphereTickState = {
  season: Season;
  night: number;
  reducedMotion: boolean;
  guardPos?: Point | null;
};

function createRadialGlowTexture(scene: Scene, size = 64) {
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x - half) / half;
      const ny = (y - half) / half;
      const r = Math.min(1, Math.hypot(nx, ny));
      const smooth = 1 - r * r * (3 - 2 * r);
      const falloff = Math.pow(Math.max(0, smooth), 1.85);
      const core = Math.pow(Math.max(0, 1 - r), 2.6);
      const i = (y * size + x) * 4;
      data[i] = Math.round((255 * falloff + 255 * core * 0.25) / 1.25);
      data[i + 1] = Math.round((194 * falloff + 230 * core * 0.35) / 1.35);
      data[i + 2] = Math.round((96 * falloff + 150 * core * 0.35) / 1.35);
      data[i + 3] = Math.round(255 * falloff);
    }
  }
  const tex = RawTexture.CreateRGBATexture(data, size, size, scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
  tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  tex.hasAlpha = true;
  return tex;
}

function buildRowboat(scene: Scene, index: number, x: number, z: number, yaw: number, mobile: boolean) {
  const root = new TransformNode(`atmosphere:boat:${index}`, scene);
  root.position.set(x, -0.02, z);
  root.rotation.set(0, yaw, 0);
  const kit = new BrickKit(scene, root, 'atmosphere-boat', !mobile);
  const hull = index % 2 === 0 ? C.brown : C.tan;
  const trim = index % 2 === 0 ? C.tan : C.sand;
  const accent = index % 2 === 0 ? C.coral : C.teal;
  // Flat hull bottom + raised gunwales + tapered bow/stern prow.
  kit.box(0, 0.03, 0, 0.40, 0.07, 0.84, hull);
  kit.box(0, 0.06, 0.44, 0.26, 0.09, 0.14, hull);
  kit.box(0, 0.06, -0.44, 0.26, 0.09, 0.14, hull);
  for (const side of [-1, 1]) {
    kit.box(side * 0.19, 0.11, 0, 0.06, 0.11, 0.80, trim);
  }
  kit.box(0, 0.12, 0.43, 0.30, 0.09, 0.09, accent);
  kit.box(0, 0.12, -0.43, 0.30, 0.09, 0.09, trim);
  // Central bench seat + miniature resting wooden oars.
  kit.box(0, 0.11, 0.02, 0.34, 0.04, 0.14, C.sand);
  for (const side of [-1, 1]) {
    kit.box(side * 0.12, 0.145, -0.06, 0.035, 0.025, 0.56, C.ivory, side * 0.16);
  }
  kit.box(0, 0.19, 0.42, 0.08, 0.09, 0.08, C.yellow, 0, undefined, true);
  const meshes = kit.flush(`atmosphere:boat:${index}`);
  for (const mesh of meshes) {
    mesh.isPickable = false;
    mesh.receiveShadows = true;
  }
  return { root, meshes, baseX: x, baseZ: z, baseYaw: yaw, phase: index * 2.1 + 0.7 };
}

function buildWaterLily(scene: Scene, index: number, x: number, z: number, yaw: number, hasBlossom: boolean, mobile: boolean) {
  const root = new TransformNode(`atmosphere:lily:${index}`, scene);
  root.position.set(x, 0.012, z);
  root.rotation.set(0, yaw, 0);
  const kit = new BrickKit(scene, root, 'atmosphere-lily', !mobile);
  kit.cylinder(0, 0, 0, 0.34, 0.028, C.leaf);
  kit.cylinder(0.22, -0.002, 0.14, 0.22, 0.024, C.green);
  if (hasBlossom) {
    kit.cylinder(-0.02, 0.032, 0.01, 0.12, 0.045, index % 2 === 0 ? '#f4a4b8' : C.ivory);
    kit.cylinder(-0.02, 0.06, 0.01, 0.055, 0.025, C.yellow);
  }
  const meshes = kit.flush(`atmosphere:lily:${index}`);
  for (const mesh of meshes) {
    mesh.isPickable = false;
    mesh.receiveShadows = true;
  }
  return { root, meshes, baseX: x, baseZ: z, phase: index * 1.45 + 0.5 };
}

function buildSeagull(scene: Scene, index: number, mobile: boolean) {
  const root = new TransformNode(`atmosphere:seagull:${index}`, scene);
  const bodyKit = new BrickKit(scene, root, 'atmosphere-seagull', !mobile);
  bodyKit.box(0, 0, 0, 0.13, 0.10, 0.34, C.ivory);
  bodyKit.box(0, 0.02, 0.21, 0.09, 0.08, 0.11, C.ivory);
  bodyKit.box(0, 0.01, 0.29, 0.045, 0.035, 0.08, C.yellow);
  bodyKit.box(0, 0.01, -0.20, 0.11, 0.04, 0.09, C.black);
  const bodyMeshes = bodyKit.flush(`atmosphere:seagull-body:${index}`);

  const leftWing = new TransformNode(`atmosphere:seagull-lw:${index}`, scene);
  leftWing.parent = root;
  leftWing.position.set(-0.06, 0.03, 0.02);
  const lwKit = new BrickKit(scene, leftWing, 'atmosphere-seagull', !mobile);
  lwKit.box(-0.14, 0, 0, 0.28, 0.035, 0.14, C.ivory);
  lwKit.box(-0.34, -0.015, -0.02, 0.18, 0.03, 0.11, C.roadLight);
  lwKit.box(-0.45, -0.025, -0.03, 0.08, 0.025, 0.08, C.black);
  const lwMeshes = lwKit.flush(`atmosphere:seagull-lw:${index}`);

  const rightWing = new TransformNode(`atmosphere:seagull-rw:${index}`, scene);
  rightWing.parent = root;
  rightWing.position.set(0.06, 0.03, 0.02);
  const rwKit = new BrickKit(scene, rightWing, 'atmosphere-seagull', !mobile);
  rwKit.box(0.14, 0, 0, 0.28, 0.035, 0.14, C.ivory);
  rwKit.box(0.34, -0.015, -0.02, 0.18, 0.03, 0.11, C.roadLight);
  rwKit.box(0.45, -0.025, -0.03, 0.08, 0.025, 0.08, C.black);
  const rwMeshes = rwKit.flush(`atmosphere:seagull-rw:${index}`);

  const meshes = [...bodyMeshes, ...lwMeshes, ...rwMeshes];
  for (const mesh of meshes) {
    mesh.isPickable = false;
    mesh.receiveShadows = false;
  }
  root.setEnabled(false);
  return {
    root,
    leftWing,
    rightWing,
    meshes,
    centerX: index === 0 ? -4.2 : 1.8,
    centerZ: index === 0 ? -0.8 : 2.2,
    radiusX: index === 0 ? 10.2 : 12.6,
    radiusZ: index === 0 ? 8.2 : 9.4,
    altitude: index === 0 ? 8.8 : 10.1,
    speed: index === 0 ? 0.19 : -0.15,
    phase: index * 2.4 + 0.6,
    flapSpeed: index === 0 ? 5.1 : 4.4,
  };
}

export function createTownAtmosphere({ scene, world, houses, companions, seed, mobile }: AtmosphereContext) {
  const rand = randomFor(`${seed}:atmosphere`);
  const boatLampColor = Color3.FromHexString('#ffc266');
  const disposables: Array<{ dispose(): void }> = [];
  const excludeFromGlow: Mesh[] = [];

  // 1. Night Streetlamp & Windmill Warm Ground Light Pools (additive radial discs).
  const poolTexture = createRadialGlowTexture(scene, 64);
  disposables.push(poolTexture);
  const poolMaterial = new StandardMaterial('atmosphere:light-pool', scene);
  poolMaterial.disableLighting = true;
  poolMaterial.emissiveTexture = poolTexture;
  poolMaterial.opacityTexture = poolTexture;
  poolMaterial.emissiveColor = Color3.FromHexString('#ffc76a');
  poolMaterial.alphaMode = Engine.ALPHA_ADD;
  poolMaterial.disableDepthWrite = true;
  poolMaterial.backFaceCulling = false;
  poolMaterial.alpha = 0;
  disposables.push(poolMaterial);

  const poolSpecs = [
    ...world.lampPositions.map((p, idx) => ({ x: p.x, z: p.z, size: 3.15, strength: 0.62, phase: idx * 1.7 })),
    { x: 0, z: 0, size: 6.2, strength: 0.44, phase: 0.4 },
  ];
  const lightPools = poolSpecs.map((spec, index) => {
    const disc = CreatePlane(`atmosphere:pool:${index}`, { size: spec.size }, scene);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(spec.x, GROUND_Y + 0.035, spec.z);
    disc.material = poolMaterial;
    disc.isPickable = false;
    disc.receiveShadows = false;
    disc.setEnabled(false);
    disc.computeWorldMatrix(true);
    disc.freezeWorldMatrix();
    disposables.push(disc);
    excludeFromGlow.push(disc);
    return { mesh: disc, ...spec };
  });

  // 2. Two Miniature Brick Wooden Rowboats gently bobbing on calm river spots.
  const boats = world.boatAnchors.slice(0, 2).map((anchor, index) => {
    const boat = buildRowboat(scene, index, anchor.x, anchor.z, anchor.yaw, mobile);
    for (const mesh of boat.meshes) {
      if (!mesh.metadata?.glass) excludeFromGlow.push(mesh);
      disposables.push(mesh);
    }
    disposables.push(boat.root);
    return boat;
  });

  // 3. Subtle Chimney Smoke Puffs above 4-5 selected house chimneys.
  const smokeMaterial = new StandardMaterial('atmosphere:smoke', scene);
  smokeMaterial.diffuseColor = Color3.FromHexString('#ece8df');
  smokeMaterial.emissiveColor = Color3.FromHexString('#a6a298');
  smokeMaterial.specularColor = Color3.Black();
  smokeMaterial.disableDepthWrite = true;
  smokeMaterial.alpha = 0.52;
  disposables.push(smokeMaterial);

  const maxChimneys = Math.min(houses.length, mobile ? 3 : 5);
  const chimneyStride = maxChimneys > 0 ? Math.max(1, Math.floor(houses.length / maxChimneys)) : 1;
  const selectedHouses = houses.filter((_, idx) => idx % chimneyStride === 0).slice(0, maxChimneys);
  const puffsPerChimney = mobile ? 3 : 4;
  const smokePuffs: Array<{
    mesh: Mesh;
    baseX: number;
    baseY: number;
    baseZ: number;
    offset: number;
    speed: number;
    drift: number;
  }> = [];

  selectedHouses.forEach((house, hIdx) => {
    const nx = Math.round(house.plot.width / S);
    const nz = Math.round(house.plot.depth / S);
    const w = nx * S;
    const d = nz * S;
    const baseX = house.plot.x + w * 0.25;
    const baseY = GROUND_Y + house.roofY + H / 3 + 0.08;
    const baseZ = house.plot.z - d * 0.25;
    for (let pIdx = 0; pIdx < puffsPerChimney; pIdx++) {
      const puff = CreateSphere(`atmosphere:smoke:${hIdx}:${pIdx}`, { segments: 5, diameter: 0.24 }, scene);
      puff.material = smokeMaterial;
      puff.isPickable = false;
      puff.receiveShadows = false;
      puff.setEnabled(false);
      disposables.push(puff);
      excludeFromGlow.push(puff);
      smokePuffs.push({
        mesh: puff,
        baseX,
        baseY,
        baseZ,
        offset: pIdx / puffsPerChimney + hIdx * 0.19,
        speed: 0.20 + (hIdx % 3) * 0.025,
        drift: 0.45 + rand() * 0.25,
      });
    }
  });

  // 4. Warm-Season Night Fireflies drifting near trees and riverbanks.
  const fireflyMaterial = new StandardMaterial('atmosphere:firefly', scene);
  fireflyMaterial.disableLighting = true;
  fireflyMaterial.emissiveColor = Color3.FromHexString('#ffe276');
  fireflyMaterial.alpha = 0.95;
  disposables.push(fireflyMaterial);

  const fireflyCount = mobile ? 12 : 18;
  const candidateAnchors: Array<{ x: number; z: number }> = [
    ...world.trees.filter(t => Math.abs(t.x) < 17 && Math.abs(t.z) < 13.5),
    ...world.waterTiles.filter(w => Math.abs(w.x) < 16 && Math.abs(w.z) < 13),
  ];
  const fireflies: Array<{
    mesh: Mesh;
    anchorX: number;
    anchorZ: number;
    baseY: number;
    radius: number;
    speed: number;
    phase: number;
    blinkSpeed: number;
  }> = [];

  for (let i = 0; i < fireflyCount && candidateAnchors.length > 0; i++) {
    const anchor = candidateAnchors[Math.floor(rand() * candidateAnchors.length)];
    const mote = CreateSphere(`atmosphere:firefly:${i}`, { segments: 4, diameter: 0.095 }, scene);
    mote.material = fireflyMaterial;
    mote.isPickable = false;
    mote.receiveShadows = false;
    mote.setEnabled(false);
    disposables.push(mote);
    fireflies.push({
      mesh: mote,
      anchorX: anchor.x + (rand() - 0.5) * 1.1,
      anchorZ: anchor.z + (rand() - 0.5) * 1.1,
      baseY: 0.65 + rand() * 0.78,
      radius: 0.35 + rand() * 0.55,
      speed: 0.42 + rand() * 0.38,
      phase: rand() * Math.PI * 2,
      blinkSpeed: 1.4 + rand() * 1.6,
    });
  }

  // 5. Night Guard Moving Warm Ground Light Pool.
  const guardPoolMaterial = new StandardMaterial('atmosphere:guard-light-pool', scene);
  guardPoolMaterial.disableLighting = true;
  guardPoolMaterial.emissiveTexture = poolTexture;
  guardPoolMaterial.opacityTexture = poolTexture;
  guardPoolMaterial.emissiveColor = Color3.FromHexString('#ffd075');
  guardPoolMaterial.alphaMode = Engine.ALPHA_ADD;
  guardPoolMaterial.disableDepthWrite = true;
  guardPoolMaterial.backFaceCulling = false;
  guardPoolMaterial.alpha = 0;
  disposables.push(guardPoolMaterial);

  const guardPool = CreatePlane('atmosphere:guard-pool', { size: 3.1 }, scene);
  guardPool.rotation.x = Math.PI / 2;
  guardPool.position.set(0, GROUND_Y + 0.04, 0);
  guardPool.material = guardPoolMaterial;
  guardPool.isPickable = false;
  guardPool.receiveShadows = false;
  guardPool.setEnabled(false);
  disposables.push(guardPool);
  excludeFromGlow.push(guardPool);
  let guardPoolReady = false;
  let guardPoolX = 0;
  let guardPoolZ = 0;

  // 6. Rising translucent bubble particles above dafeiyu's companion pond.
  const dafeiyuPond = companions?.houses.find((house) => house.id === 'dafeiyu')?.pond;
  const bubbleMaterial = new StandardMaterial('atmosphere:pond-bubble', scene);
  bubbleMaterial.diffuseColor = Color3.FromHexString('#eefaff');
  bubbleMaterial.emissiveColor = Color3.FromHexString('#bae6fd');
  bubbleMaterial.specularColor = Color3.FromHexString('#ffffff');
  bubbleMaterial.disableDepthWrite = true;
  bubbleMaterial.alpha = 0.76;
  disposables.push(bubbleMaterial);

  const bubbleCount = mobile ? 6 : 8;
  const pondBubbles: Array<{
    mesh: Mesh;
    ox: number;
    oz: number;
    offset: number;
    speed: number;
    wobble: number;
    baseScale: number;
  }> = [];
  if (dafeiyuPond) {
    for (let i = 0; i < bubbleCount; i++) {
      const bubble = CreateSphere(`atmosphere:pond-bubble:${i}`, { segments: 5, diameter: 0.088 }, scene);
      bubble.material = bubbleMaterial;
      bubble.isPickable = false;
      bubble.receiveShadows = false;
      bubble.setEnabled(false);
      disposables.push(bubble);
      excludeFromGlow.push(bubble);
      const angle = (i * Math.PI * 2) / bubbleCount + rand() * 0.5;
      const dist = 0.08 + rand() * 0.30;
      pondBubbles.push({
        mesh: bubble,
        ox: Math.cos(angle) * dist,
        oz: Math.sin(angle) * dist,
        offset: i / bubbleCount + rand() * 0.08,
        speed: 0.42 + rand() * 0.18,
        wobble: 0.055 + rand() * 0.05,
        baseScale: 0.72 + rand() * 0.48,
      });
    }
  }
  let pondBurst = 0;
  let bubbleClock = 0;

  // 7. Spring/Summer river water lilies (auto-hidden in autumn & winter ice).
  const lilySpots: Point[] = [];
  const maxLilies = mobile ? 4 : 6;
  for (const tile of world.waterTiles) {
    if (lilySpots.length >= maxLilies) break;
    if (Math.abs(tile.x) > 15.5 || Math.abs(tile.z) > 14.5) continue;
    if (world.bridge && Math.hypot(tile.x - world.bridge.x, tile.z - world.bridge.z) < 2.8) continue;
    if (world.boatAnchors.some((boat) => Math.hypot(tile.x - boat.x, tile.z - boat.z) < 2.1)) continue;
    if (lilySpots.some((other) => Math.hypot(tile.x - other.x, tile.z - other.z) < 2.5)) continue;
    if (rand() > 0.24) continue;
    lilySpots.push(tile);
  }
  const waterLilies = lilySpots.map((spot, index) => {
    const lily = buildWaterLily(scene, index, spot.x, spot.z, rand() * Math.PI * 2, index % 3 !== 2, mobile);
    for (const mesh of lily.meshes) {
      excludeFromGlow.push(mesh);
      disposables.push(mesh);
    }
    disposables.push(lily.root);
    return lily;
  });

  // 8. 1-2 circling pixel/brick seagulls soaring over the river & town during daytime.
  const seagullCount = mobile ? 1 : 2;
  const seagulls = Array.from({ length: seagullCount }, (_, index) => {
    const gull = buildSeagull(scene, index, mobile);
    for (const mesh of gull.meshes) {
      excludeFromGlow.push(mesh);
      disposables.push(mesh);
    }
    disposables.push(gull.leftWing, gull.rightWing, gull.root);
    return gull;
  });

  // 9. Dynamic 3D Light-Silk Arcs (knowledge links, friend resonance, tour routes).
  const arcTubeMaterials = new Map<string, StandardMaterial>();
  const arcBeadMaterials = new Map<string, StandardMaterial>();
  const getArcMaterials = (hex: string) => {
    let tubeMat = arcTubeMaterials.get(hex);
    if (!tubeMat) {
      tubeMat = new StandardMaterial(`atmosphere:arc-tube:${hex}`, scene);
      tubeMat.disableLighting = true;
      tubeMat.emissiveColor = Color3.FromHexString(hex);
      tubeMat.alpha = 0.72;
      tubeMat.alphaMode = Engine.ALPHA_ADD;
      tubeMat.disableDepthWrite = true;
      tubeMat.backFaceCulling = false;
      arcTubeMaterials.set(hex, tubeMat);
    }
    let beadMat = arcBeadMaterials.get(hex);
    if (!beadMat) {
      beadMat = new StandardMaterial(`atmosphere:arc-bead:${hex}`, scene);
      beadMat.disableLighting = true;
      beadMat.emissiveColor = Color3.Lerp(Color3.FromHexString(hex), Color3.White(), 0.35);
      beadMat.alpha = 0.96;
      beadMat.alphaMode = Engine.ALPHA_ADD;
      beadMat.disableDepthWrite = true;
      arcBeadMaterials.set(hex, beadMat);
    }
    return { tubeMat, beadMat };
  };

  type LiveArc = {
    tube: Mesh;
    midX: number;
    midZ: number;
    from: { x: number; y: number; z: number };
    to: { x: number; y: number; z: number };
    apexLift: number;
    beads: Array<{ mesh: Mesh; offset: number; speed: number }>;
  };
  let liveArcs: LiveArc[] = [];
  let lastArcSignature = '';

  function clearArcs() {
    for (const arc of liveArcs) {
      arc.tube.dispose();
      for (const bead of arc.beads) bead.mesh.dispose();
    }
    liveArcs = [];
  }

  function setArcs(arcs: readonly AtmosphereArcSpec[]) {
    const signature = arcs.map((a) =>
      `${a.from.x.toFixed(2)},${a.from.y.toFixed(2)},${a.from.z.toFixed(2)}>${a.to.x.toFixed(2)},${a.to.y.toFixed(2)},${a.to.z.toFixed(2)}:${a.color}`,
    ).join('|');
    if (signature === lastArcSignature) return;
    lastArcSignature = signature;
    clearArcs();

    const segments = 18;
    const beadsPerArc = mobile ? 1 : 2;
    arcs.forEach((spec, idx) => {
      const dist = Math.hypot(spec.to.x - spec.from.x, spec.to.z - spec.from.z);
      if (dist < 0.35) return;
      const apexLift = Math.min(5.2, Math.max(1.5, dist * 0.27));
      const path: Vector3[] = [];
      for (let s = 0; s <= segments; s++) {
        const t = s / segments;
        path.push(new Vector3(
          spec.from.x + (spec.to.x - spec.from.x) * t,
          spec.from.y + (spec.to.y - spec.from.y) * t + Math.sin(t * Math.PI) * apexLift,
          spec.from.z + (spec.to.z - spec.from.z) * t,
        ));
      }
      const { tubeMat, beadMat } = getArcMaterials(spec.color);
      const tube = CreateTube(`atmosphere:arc:${idx}`, {
        path,
        radius: 0.042,
        tessellation: mobile ? 6 : 8,
        updatable: false,
      }, scene);
      tube.material = tubeMat;
      tube.isPickable = false;
      tube.receiveShadows = false;
      tube.computeWorldMatrix(true);
      tube.freezeWorldMatrix();

      const beads: LiveArc['beads'] = [];
      for (let b = 0; b < beadsPerArc; b++) {
        const bead = CreateSphere(`atmosphere:arc-bead:${idx}:${b}`, { segments: 5, diameter: 0.16 }, scene);
        bead.material = beadMat;
        bead.isPickable = false;
        bead.receiveShadows = false;
        beads.push({
          mesh: bead,
          offset: b / beadsPerArc + idx * 0.17,
          speed: 0.34 + (idx % 3) * 0.04,
        });
      }
      liveArcs.push({
        tube,
        midX: (spec.from.x + spec.to.x) / 2,
        midZ: (spec.from.z + spec.to.z) / 2,
        from: spec.from,
        to: spec.to,
        apexLift,
        beads,
      });
    });
  }

  // 10. Dynamic Hot Porch String Lights (Traffic Thermometer on up to 5 popular houses).
  const houseByPlotId = new Map(houses.map((house) => [house.plot.id, house]));
  const hotBulbMaterial = new StandardMaterial('atmosphere:hot-bulb', scene);
  hotBulbMaterial.disableLighting = true;
  hotBulbMaterial.emissiveColor = Color3.FromHexString('#ffd466');
  hotBulbMaterial.diffuseColor = Color3.FromHexString('#ffe79a');
  hotBulbMaterial.alpha = 0.94;
  disposables.push(hotBulbMaterial);

  let hotBulbs: Array<{ mesh: Mesh; x: number; z: number; phase: number }> = [];
  let lastHotSignature = '';

  function clearHotPlots() {
    for (const bulb of hotBulbs) bulb.mesh.dispose();
    hotBulbs = [];
  }

  function setHotPlots(plotIds: ReadonlySet<string>) {
    const picked = Array.from(plotIds).filter((id) => houseByPlotId.has(id)).slice(0, 5);
    const signature = [...picked].sort().join(',');
    if (signature === lastHotSignature) return;
    lastHotSignature = signature;
    clearHotPlots();

    picked.forEach((plotId, hIdx) => {
      const house = houseByPlotId.get(plotId)!;
      const eaveY = GROUND_Y + H / 3 + FLOOR_HEIGHT - H * 0.25;
      const frontZ = house.plot.z + house.plot.depth / 2 + 0.06;
      const halfSpan = house.plot.width * 0.36;
      for (let i = 0; i < 4; i++) {
        const u = i / 3; // 0, 1/3, 2/3, 1
        const sag = Math.sin(u * Math.PI) * 0.085;
        const bx = house.plot.x + (u * 2 - 1) * halfSpan;
        const by = eaveY - sag;
        const bulb = CreateSphere(`atmosphere:hot-bulb:${hIdx}:${i}`, { segments: 4, diameter: 0.115 }, scene);
        bulb.position.set(bx, by, frontZ);
        bulb.material = hotBulbMaterial;
        bulb.isPickable = false;
        bulb.receiveShadows = false;
        bulb.computeWorldMatrix(true);
        bulb.freezeWorldMatrix();
        hotBulbs.push({ mesh: bulb, x: house.plot.x, z: house.plot.z, phase: hIdx * 1.4 + i * 0.95 });
      }
    });
  }

  // 11. Local Read Footprints (Refined Floating Mint-Gold Diamond Pin above read buildings).
  const readPinMaterial = new StandardMaterial('atmosphere:read-pin', scene);
  readPinMaterial.disableLighting = true;
  readPinMaterial.emissiveColor = Color3.FromHexString('#7ef2c8');
  readPinMaterial.diffuseColor = Color3.FromHexString('#c6f7e2');
  readPinMaterial.alpha = 0.80;
  disposables.push(readPinMaterial);

  let readPins: Array<{ mesh: Mesh; x: number; baseY: number; z: number; phase: number }> = [];
  let lastReadSignature = '';

  function clearReadPlots() {
    for (const pin of readPins) pin.mesh.dispose();
    readPins = [];
  }

  function setReadPlots(plotIds: ReadonlySet<string>) {
    const picked = Array.from(plotIds).filter((id) => houseByPlotId.has(id)).sort();
    const signature = picked.join(',');
    if (signature === lastReadSignature) return;
    lastReadSignature = signature;
    clearReadPlots();

    picked.forEach((plotId, idx) => {
      const house = houseByPlotId.get(plotId)!;
      const baseY = GROUND_Y + house.roofY + 0.56;
      const pin = CreatePolyhedron(`atmosphere:read-pin:${idx}`, { type: 1, size: 0.13 }, scene);
      pin.scaling.set(0.84, 1.32, 0.84);
      pin.position.set(house.plot.x, baseY, house.plot.z);
      pin.material = readPinMaterial;
      pin.isPickable = false;
      pin.receiveShadows = false;
      readPins.push({ mesh: pin, x: house.plot.x, baseY, z: house.plot.z, phase: idx * 1.15 });
    });
  }

  function burstPondBubbles() {
    pondBurst = 1;
  }

  function tick(dt: number, elapsed: number, state: AtmosphereTickState) {
    const { season, night, reducedMotion, guardPos } = state;
    const frozen = SEASON_PROFILES[season].waterVariant === 'frozen';

    // 1. Light pools
    const poolOn = night > 0.02;
    poolMaterial.alpha = poolOn ? night : 0;
    for (const pool of lightPools) {
      const reveal = worldEdgeVisibility(scene, pool.x, 0, pool.z);
      const visible = poolOn && reveal > 0.02;
      pool.mesh.setEnabled(visible);
      if (visible) {
        const flicker = reducedMotion ? 1 : 0.95 + 0.05 * Math.sin(elapsed * 2.4 + pool.phase);
        pool.mesh.visibility = pool.strength * flicker * reveal;
      }
    }

    // 2. Rowboats
    for (const boat of boats) {
      const reveal = worldEdgeVisibility(scene, boat.baseX, 0, boat.baseZ);
      const showBoat = !frozen && reveal > 0.05;
      boat.root.setEnabled(showBoat);
      if (!showBoat) continue;
      for (const mesh of boat.meshes) {
        mesh.visibility = reveal;
        if (mesh.metadata?.glass) {
          const mat = mesh.material as import('@babylonjs/core/Materials/PBR/pbrMaterial.js').PBRMaterial;
          mat.emissiveColor.copyFrom(boatLampColor);
          mat.emissiveIntensity = night * 1.4;
        }
      }
      if (reducedMotion) {
        boat.root.position.y = -0.02;
        boat.root.rotation.set(0, boat.baseYaw, 0);
      } else {
        boat.root.position.y = -0.02 + Math.sin(elapsed * 1.45 + boat.phase) * 0.022;
        boat.root.rotation.x = Math.sin(elapsed * 1.15 + boat.phase) * 0.035;
        boat.root.rotation.y = boat.baseYaw + Math.sin(elapsed * 0.55 + boat.phase) * 0.04;
        boat.root.rotation.z = Math.cos(elapsed * 1.35 + boat.phase * 1.6) * 0.055;
      }
    }

    // 3. Chimney smoke puffs
    const smokeActive = !reducedMotion && (season === 'autumn' || season === 'winter' || night >= 0.45);
    for (const puff of smokePuffs) {
      const reveal = worldEdgeVisibility(scene, puff.baseX, 0, puff.baseZ);
      const show = smokeActive && reveal > 0.05;
      puff.mesh.setEnabled(show);
      if (!show) continue;
      const u = (elapsed * puff.speed + puff.offset) % 1;
      const fadeIn = Math.min(1, u / 0.16);
      const fadeOut = Math.pow(1 - u, 1.55);
      const scale = 0.45 + u * 0.95;
      puff.mesh.position.set(
        puff.baseX + u * puff.drift + Math.sin(elapsed * 0.9 + puff.offset * 6.2) * 0.08,
        puff.baseY + u * 1.45,
        puff.baseZ - u * 0.24,
      );
      puff.mesh.scaling.setAll(scale);
      puff.mesh.visibility = fadeIn * fadeOut * 0.44 * reveal;
    }

    // 4. Warm-season night fireflies
    const fireflyStrength = daylightStep(0.35, 0.78, night);
    const firefliesActive = !reducedMotion && season !== 'winter' && fireflyStrength > 0.01;
    for (const fly of fireflies) {
      const reveal = worldEdgeVisibility(scene, fly.anchorX, 0, fly.anchorZ);
      const show = firefliesActive && reveal > 0.05;
      fly.mesh.setEnabled(show);
      if (!show) continue;
      const t = elapsed * fly.speed + fly.phase;
      fly.mesh.position.set(
        fly.anchorX + Math.sin(t) * fly.radius,
        fly.baseY + Math.sin(t * 1.65 + 0.8) * 0.24,
        fly.anchorZ + Math.cos(t * 0.82) * fly.radius,
      );
      const pulse = 0.22 + 0.78 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * fly.blinkSpeed + fly.phase * 2.1), 2);
      fly.mesh.visibility = pulse * fireflyStrength * reveal;
    }

    // 5. Night guard moving warm ground light pool
    if (night > 0.04 && guardPos) {
      const blend = reducedMotion || !guardPoolReady ? 1 : 1 - Math.exp(-dt * 10);
      guardPoolX = guardPoolReady ? guardPoolX + (guardPos.x - guardPoolX) * blend : guardPos.x;
      guardPoolZ = guardPoolReady ? guardPoolZ + (guardPos.z - guardPoolZ) * blend : guardPos.z;
      guardPoolReady = true;
      const reveal = worldEdgeVisibility(scene, guardPoolX, 0, guardPoolZ);
      const showGuardPool = reveal > 0.02;
      guardPool.setEnabled(showGuardPool);
      if (showGuardPool) {
        guardPool.position.set(guardPoolX, GROUND_Y + 0.04, guardPoolZ);
        const flicker = reducedMotion ? 1 : 0.94 + 0.06 * Math.sin(elapsed * 3.1);
        guardPoolMaterial.alpha = night * 0.72 * flicker * reveal;
      }
    } else {
      guardPool.setEnabled(false);
      guardPoolMaterial.alpha = 0;
      guardPoolReady = false;
    }

    // 6. Rising translucent bubbles above dafeiyu's companion pond
    if (dafeiyuPond && pondBubbles.length > 0) {
      if (pondBurst > 0) {
        pondBurst = reducedMotion ? 0 : Math.max(0, pondBurst - dt / 1.8);
      }
      const winterPace = frozen ? 0.65 : 1;
      if (!reducedMotion) {
        bubbleClock += dt * winterPace * (1 + pondBurst * 2.1);
      }
      const pondReveal = worldEdgeVisibility(scene, dafeiyuPond.x, 0, dafeiyuPond.z);
      const showBubbles = pondReveal > 0.05;
      bubbleMaterial.alpha = 0.74 + pondBurst * 0.22;
      const glowTint = 0.72 + pondBurst * 0.28;
      bubbleMaterial.emissiveColor.set(0.72 * glowTint, 0.90 * glowTint, 1.0 * glowTint);
      for (let i = 0; i < pondBubbles.length; i++) {
        const b = pondBubbles[i];
        b.mesh.setEnabled(showBubbles);
        if (!showBubbles) continue;
        if (reducedMotion) {
          const u = ((i + 0.35) / pondBubbles.length) % 1;
          b.mesh.position.set(dafeiyuPond.x + b.ox, 0.14 + u * 0.62, dafeiyuPond.z + b.oz);
          b.mesh.scaling.setAll(b.baseScale * (0.75 + u * 0.35));
          b.mesh.visibility = 0.65 * pondReveal;
        } else {
          const u = (bubbleClock * b.speed + b.offset) % 1;
          const fadeIn = Math.min(1, u / 0.14);
          const fadeOut = Math.pow(1 - u, 1.35);
          const scale = b.baseScale * (0.55 + u * 0.68) * (1 + pondBurst * 0.34);
          b.mesh.position.set(
            dafeiyuPond.x + b.ox + Math.sin(elapsed * 2.4 + b.offset * 9.0) * b.wobble,
            0.12 + u * 0.88,
            dafeiyuPond.z + b.oz + Math.cos(elapsed * 2.0 + b.offset * 7.5) * b.wobble,
          );
          b.mesh.scaling.setAll(scale);
          b.mesh.visibility = fadeIn * fadeOut * (0.78 + pondBurst * 0.22) * pondReveal;
        }
      }
    }

    // 7. Spring/Summer water lilies on calm river tiles
    const liliesSeason = (season === 'spring' || season === 'summer') && !frozen;
    for (const lily of waterLilies) {
      const reveal = worldEdgeVisibility(scene, lily.baseX, 0, lily.baseZ);
      const show = liliesSeason && reveal > 0.05;
      lily.root.setEnabled(show);
      if (!show) continue;
      for (const mesh of lily.meshes) mesh.visibility = reveal;
      lily.root.position.y = reducedMotion ? 0.012 : 0.012 + Math.sin(elapsed * 1.2 + lily.phase) * 0.008;
    }

    // 8. Daytime circling pixel/brick seagulls
    const dayFactor = 1 - daylightStep(0.35, 0.75, night);
    const showGulls = dayFactor > 0.02;
    for (const gull of seagulls) {
      gull.root.setEnabled(showGulls);
      if (!showGulls) continue;
      const t = reducedMotion ? gull.phase : elapsed * gull.speed + gull.phase;
      const x = gull.centerX + Math.cos(t) * gull.radiusX;
      const z = gull.centerZ + Math.sin(t) * gull.radiusZ + Math.sin(t * 2) * 1.4;
      const vx = -Math.sin(t) * gull.radiusX * gull.speed;
      const vz = (Math.cos(t) * gull.radiusZ + Math.cos(t * 2) * 2.8) * gull.speed;
      const y = gull.altitude + (reducedMotion ? 0 : Math.sin(elapsed * 0.85 + gull.phase) * 0.35);
      gull.root.position.set(x, y, z);
      gull.root.rotation.set(0, Math.atan2(vx, vz), reducedMotion ? 0 : (gull.speed > 0 ? 0.14 : -0.14));
      const flapCycle = reducedMotion ? 0.12 : Math.sin(elapsed * gull.flapSpeed + gull.phase);
      const glideMod = reducedMotion ? 1 : 0.45 + 0.55 * Math.max(0, Math.sin(elapsed * 0.55 + gull.phase));
      const wingAngle = flapCycle * 0.42 * glideMod;
      gull.leftWing.rotation.z = wingAngle;
      gull.rightWing.rotation.z = -wingAngle;
      const reveal = worldEdgeVisibility(scene, x, 0, z);
      for (const mesh of gull.meshes) mesh.visibility = dayFactor * Math.max(0.25, reveal);
    }

    // 9. Animated 3D light-silk arcs & sliding energy beads
    for (const arc of liveArcs) {
      const reveal = Math.max(
        worldEdgeVisibility(scene, arc.from.x, 0, arc.from.z),
        worldEdgeVisibility(scene, arc.to.x, 0, arc.to.z),
        worldEdgeVisibility(scene, arc.midX, 0, arc.midZ),
      );
      const show = reveal > 0.05;
      arc.tube.setEnabled(show);
      if (show) {
        arc.tube.visibility = (0.72 + night * 0.24) * reveal;
      }
      arc.beads.forEach((bead, bIdx) => {
        bead.mesh.setEnabled(show);
        if (!show) return;
        const t = reducedMotion
          ? (bIdx === 0 ? 0.35 : 0.72)
          : (elapsed * bead.speed + bead.offset) % 1;
        bead.mesh.position.set(
          arc.from.x + (arc.to.x - arc.from.x) * t,
          arc.from.y + (arc.to.y - arc.from.y) * t + Math.sin(t * Math.PI) * arc.apexLift,
          arc.from.z + (arc.to.z - arc.from.z) * t,
        );
        const edgeFade = Math.sin(t * Math.PI);
        bead.mesh.visibility = Math.max(0.25, edgeFade) * reveal;
      });
    }

    // 10. Hot porch string lights gentle twinkle
    for (const bulb of hotBulbs) {
      const reveal = worldEdgeVisibility(scene, bulb.x, 0, bulb.z);
      const show = reveal > 0.05;
      bulb.mesh.setEnabled(show);
      if (!show) continue;
      const twinkle = reducedMotion ? 1 : 0.78 + 0.22 * Math.sin(elapsed * 3.1 + bulb.phase);
      bulb.mesh.visibility = (0.72 + night * 0.28) * twinkle * reveal;
    }

    // 11. Local read footprint floating mint-gold diamond pins
    for (const pin of readPins) {
      const reveal = worldEdgeVisibility(scene, pin.x, 0, pin.z);
      const show = reveal > 0.05;
      pin.mesh.setEnabled(show);
      if (!show) continue;
      if (reducedMotion) {
        pin.mesh.position.y = pin.baseY;
        pin.mesh.rotation.y = pin.phase;
      } else {
        pin.mesh.position.y = pin.baseY + Math.sin(elapsed * 1.9 + pin.phase) * 0.08;
        pin.mesh.rotation.y = elapsed * 0.85 + pin.phase;
      }
      pin.mesh.visibility = (0.74 + night * 0.18) * reveal;
    }
  }

  return {
    excludeFromGlow,
    burstPondBubbles,
    setArcs,
    setHotPlots,
    setReadPlots,
    tick,
    dispose() {
      clearArcs();
      clearHotPlots();
      clearReadPlots();
      for (const mat of arcTubeMaterials.values()) mat.dispose();
      for (const mat of arcBeadMaterials.values()) mat.dispose();
      arcTubeMaterials.clear();
      arcBeadMaterials.clear();
      for (const item of disposables) item.dispose();
    },
  };
}
