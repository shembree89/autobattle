import * as THREE from 'three';
import type { EncounterId } from '../../sim/types.ts';
import { AtmosphericParticles } from '../particles.ts';

interface TorchItem {
  light: THREE.PointLight;
  flame?: THREE.Mesh;
  baseIntensity: number;
  phase: number;
}

export type ArenaThemeId =
  | 'act1_classic'
  | 'act1_stone_hard'
  | 'act1_lava_boss'
  | 'act2_jungle_easy'
  | 'act2_magic_hard'
  | 'act2_ice_boss'
  | 'act3_poison_easy'
  | 'act3_magic_hard'
  | 'act3_balls_boss';

export const ALL_ARENA_THEMES: ArenaThemeId[] = [
  'act1_classic',
  'act1_stone_hard',
  'act1_lava_boss',
  'act2_jungle_easy',
  'act2_magic_hard',
  'act2_ice_boss',
  'act3_poison_easy',
  'act3_magic_hard',
  'act3_balls_boss',
];

interface IllustratedArenaSpec {
  imagePath: string;
  aspect: number;
  bgColor: number;
  lightColor: number;
  emberColor: number;
  dustColor: number;
  floorShiftUp: number;
  planeWidthAtBg: number;
}

export const ILLUSTRATED_ARENA_SPECS: Record<Exclude<ArenaThemeId, 'act1_classic'>, IllustratedArenaSpec> = {
  act1_stone_hard: {
    imagePath: './assets/sprites/arenas/act_1_Stone_easy.png',
    aspect: 488 / 294,
    bgColor: 0x0e0f14,
    lightColor: 0xffa64d,
    emberColor: 0xff9b36,
    dustColor: 0xf4ead8,
    floorShiftUp: 16.5,
    planeWidthAtBg: 214,
  },
  act1_lava_boss: {
    imagePath: './assets/sprites/arenas/act_1_lava_boss.png',
    aspect: 523 / 299,
    bgColor: 0x0f0f14,
    lightColor: 0xff6b26,
    emberColor: 0xff5a18,
    dustColor: 0xffb380,
    floorShiftUp: 15.5,
    planeWidthAtBg: 218,
  },
  act2_jungle_easy: {
    imagePath: './assets/sprites/arenas/act_2_jungle_easy.png',
    aspect: 493 / 296,
    bgColor: 0x0d0f13,
    lightColor: 0xffc26b,
    emberColor: 0x8be25c,
    dustColor: 0xdff7cb,
    floorShiftUp: 12.0,
    planeWidthAtBg: 214,
  },
  act2_magic_hard: {
    imagePath: './assets/sprites/arenas/act_2_magic_hard.png',
    aspect: 524 / 335,
    bgColor: 0x0f1114,
    lightColor: 0xb67eff,
    emberColor: 0xc084fc,
    dustColor: 0xe6d4ff,
    floorShiftUp: 13.5,
    planeWidthAtBg: 220,
  },
  act2_ice_boss: {
    imagePath: './assets/sprites/arenas/act_2_ice_boss.png',
    aspect: 526 / 301,
    bgColor: 0x0e1015,
    lightColor: 0x7fd4ff,
    emberColor: 0x67e8f9,
    dustColor: 0xe0f6ff,
    floorShiftUp: 13.0,
    planeWidthAtBg: 218,
  },
  act3_poison_easy: {
    imagePath: './assets/sprites/arenas/act_3_poison_easy.png',
    aspect: 525 / 309,
    bgColor: 0x0f1014,
    lightColor: 0x9bff4d,
    emberColor: 0xa3ff2a,
    dustColor: 0xd9ffc2,
    floorShiftUp: 12.5,
    planeWidthAtBg: 218,
  },
  act3_magic_hard: {
    imagePath: './assets/sprites/arenas/act_3_magic_hard.png',
    aspect: 504 / 295,
    bgColor: 0x0f1014,
    lightColor: 0xc97cff,
    emberColor: 0xd946ef,
    dustColor: 0xf0d6ff,
    floorShiftUp: 14.0,
    planeWidthAtBg: 216,
  },
  act3_balls_boss: {
    imagePath: './assets/sprites/arenas/act_3_balls_boss.png',
    aspect: 525 / 293,
    bgColor: 0x0f1014,
    lightColor: 0xff9d4a,
    emberColor: 0xff7b29,
    dustColor: 0xf6dfd0,
    floorShiftUp: 15.0,
    planeWidthAtBg: 218,
  },
};

const ACT1_CLASSIC_OPENERS = new Set<EncounterId>([
  'wave1',
  'goblin_patrol',
  'act1_opener_kobolds',
  'act1_opener_bandits',
  'act1_opener_spiders',
  'act1_opener_undead',
  'act1_opener_gnolls',
]);

/**
 * Selects the arena diorama theme matching the current Act, encounter tier
 * (Easy/Standard, Hard/Elite, Boss), or Endless Wave rotation.
 * Keeps the existing procedural 3D dungeon for Act 1 easy/opener battles,
 * and loads the 8 custom illustrated arenas across Acts 1–3!
 */
export function pickArenaThemeForEncounter(
  encounterId: EncounterId,
  act: 1 | 2 | 3,
  endlessWave = 0,
): ArenaThemeId {
  if (endlessWave > 0) {
    return ALL_ARENA_THEMES[(endlessWave - 1) % ALL_ARENA_THEMES.length];
  }
  if (encounterId === 'miniboss') return 'act1_lava_boss';
  if (encounterId === 'act2_boss') return 'act2_ice_boss';
  if (encounterId === 'act3_boss') return 'act3_balls_boss';

  if (encounterId === 'act3_elite' || encounterId === 'act3_elite_titans') {
    return 'act3_magic_hard';
  }
  if (encounterId.startsWith('act3_') || act === 3) {
    return 'act3_poison_easy';
  }

  if (encounterId === 'act2_elite' || encounterId === 'act2_elite_golem') {
    return 'act2_magic_hard';
  }
  if (encounterId.startsWith('act2_') || act === 2) {
    return 'act2_jungle_easy';
  }

  if (ACT1_CLASSIC_OPENERS.has(encounterId)) {
    return 'act1_classic';
  }
  return 'act1_stone_hard';
}

export interface ArenaDiorama {
  group: THREE.Group;
  theme: ArenaThemeId;
  background: THREE.Color;
  fogDensity: number;
  setStagingVisual: (active: boolean) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

const textureLoader = new THREE.TextureLoader();

function makeFlagstoneTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#252936';
  ctx.fillRect(0, 0, c.width, c.height);

  const cols = 16;
  const rows = 8;
  const cw = c.width / cols;
  const ch = c.height / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const v = 40 + ((r * 11 + col * 17) % 16);
      ctx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 14})`;
      ctx.fillRect(col * cw + 1, r * ch + 1, cw - 2, ch - 2);
      ctx.fillStyle = `rgba(255,255,255,0.05)`;
      ctx.fillRect(col * cw + 1, r * ch + 1, cw - 2, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function makeBrickWallTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b1d28';
  ctx.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < 64; y += 8) {
    const offset = (y / 8) % 2 === 0 ? 0 : 8;
    for (let x = -8; x < 128; x += 16) {
      const shade = 36 + ((x * 5 + y * 9) % 14);
      ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 10})`;
      ctx.fillRect(x + offset + 1, y + 1, 14, 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  return tex;
}

function createIllustratedArenaDiorama(
  theme: Exclude<ArenaThemeId, 'act1_classic'>,
): ArenaDiorama {
  const spec = ILLUSTRATED_ARENA_SPECS[theme];
  const group = new THREE.Group();
  const torches: TorchItem[] = [];
  let elapsed = 0;

  // Camera sits at (0, 48, 92) looking at (0, 0, 2) -> distance 102, pitch -atan2(48, 90)
  const camPos = new THREE.Vector3(0, 48, 92);
  const lookTarget = new THREE.Vector3(0, 0, 2);
  const forward = lookTarget.clone().sub(camPos).normalize();
  const pitch = Math.atan2(48, 90);
  const up = new THREE.Vector3(0, Math.cos(pitch), -Math.sin(pitch));

  const tex = textureLoader.load(spec.imagePath);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;

  const dBg = 158;
  const planeW = spec.planeWidthAtBg;
  const planeH = planeW / spec.aspect;
  const backdropPos = camPos
    .clone()
    .addScaledVector(forward, dBg)
    .addScaledVector(up, spec.floorShiftUp);

  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(planeW, planeH),
    new THREE.MeshBasicMaterial({
      map: tex,
      fog: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  backdrop.position.copy(backdropPos);
  backdrop.rotation.x = -pitch;
  backdrop.renderOrder = -10;
  group.add(backdrop);

  // Transparent shadow-catching floor plane so 2D sprites stay grounded on the illustrated tiles
  const shadowFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(124, 64),
    new THREE.ShadowMaterial({ opacity: 0.36 }),
  );
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.y = 0.01;
  shadowFloor.receiveShadow = true;
  group.add(shadowFloor);

  // Subtle staging overlays (shown during pre-combat Staging, nearly hidden during Combat)
  const centerLine = new THREE.Mesh(
    new THREE.PlaneGeometry(0.45, 34),
    new THREE.MeshBasicMaterial({ color: 0xf4d284, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  centerLine.rotation.x = -Math.PI / 2;
  centerLine.position.y = 0.04;
  group.add(centerLine);

  const heroZone = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 34),
    new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.14, depthWrite: false }),
  );
  heroZone.rotation.x = -Math.PI / 2;
  heroZone.position.set(21, 0.03, 0);
  group.add(heroZone);

  const enemyZone = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 34),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.12, depthWrite: false }),
  );
  enemyZone.rotation.x = -Math.PI / 2;
  enemyZone.position.set(-21, 0.03, 0);
  group.add(enemyZone);

  // Theme-matched ambient point lights & particles so units match the arena mood
  const lightAnchors = [
    { x: -42, y: 12, z: -26 },
    { x: 0, y: 14, z: -26 },
    { x: 42, y: 12, z: -26 },
    { x: -48, y: 8, z: 22 },
    { x: 48, y: 8, z: 22 },
  ];
  const particles = new AtmosphericParticles(
    lightAnchors.map((a) => ({ x: a.x, z: a.z })),
    spec.emberColor,
    spec.dustColor,
  );
  group.add(particles.group);

  lightAnchors.forEach((a, i) => {
    const light = new THREE.PointLight(spec.lightColor, 34, 65, 1.35);
    light.position.set(a.x, a.y, a.z);
    group.add(light);
    torches.push({
      light,
      baseIntensity: 34,
      phase: i * 1.3,
    });
  });

  return {
    group,
    theme,
    background: new THREE.Color(spec.bgColor),
    fogDensity: 0.0018,
    setStagingVisual(active: boolean) {
      heroZone.visible = active;
      enemyZone.visible = active;
      centerLine.visible = active;
      (centerLine.material as THREE.MeshBasicMaterial).opacity = active ? 0.5 : 0;
    },
    update(dt: number) {
      elapsed += dt;
      particles.update(dt);
      for (const t of torches) {
        const f =
          Math.sin(elapsed * 7.5 + t.phase) * 3.2 +
          Math.cos(elapsed * 13.1 + t.phase * 1.5) * 1.8;
        t.light.intensity = t.baseIntensity + f;
      }
    },
    dispose() {
      tex.dispose();
      particles.dispose();
      group.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else if (m.material) m.material.dispose();
      });
    },
  };
}

export function createArenaDiorama(theme: ArenaThemeId = 'act1_classic'): ArenaDiorama {
  if (theme !== 'act1_classic') {
    return createIllustratedArenaDiorama(theme);
  }

  const group = new THREE.Group();
  const torches: TorchItem[] = [];
  let elapsed = 0;

  // Dark tabletop base
  const table = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 180),
    new THREE.MeshStandardMaterial({ color: 0x161114, roughness: 0.95 }),
  );
  table.rotation.x = -Math.PI / 2;
  table.position.y = -1.7;
  group.add(table);

  // Dark plinth
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(126, 1.6, 66),
    new THREE.MeshStandardMaterial({ color: 0x241d1c, roughness: 0.9 }),
  );
  plinth.position.y = -0.85;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Stone floor slab (120 x 60 ft)
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(120, 0.8, 60),
    new THREE.MeshStandardMaterial({
      map: makeFlagstoneTex(),
      roughness: 0.9,
      metalness: 0.05,
    }),
  );
  slab.position.y = -0.4;
  slab.receiveShadow = true;
  group.add(slab);

  // Back stone wall at z = -33 & 5 pillars
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(126, 22, 3),
    new THREE.MeshStandardMaterial({
      map: makeBrickWallTex(),
      roughness: 0.92,
    }),
  );
  wall.position.set(0, 11, -33);
  wall.receiveShadow = true;
  group.add(wall);

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x32374a, roughness: 0.85 });
  for (const px of [-54, -27, 0, 27, 54]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(4, 23, 4), pillarMat);
    pillar.position.set(px, 11.5, -31.2);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);
  }

  // Hero/Enemy divider line & staging tints
  const centerLine = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 59.5),
    new THREE.MeshBasicMaterial({ color: 0xd8b46a, transparent: true, opacity: 0.5 }),
  );
  centerLine.rotation.x = -Math.PI / 2;
  centerLine.position.y = 0.03;
  group.add(centerLine);

  const heroZone = new THREE.Mesh(
    new THREE.PlaneGeometry(58, 58),
    new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.12 }),
  );
  heroZone.rotation.x = -Math.PI / 2;
  heroZone.position.set(30, 0.02, 0);
  group.add(heroZone);

  const enemyZone = new THREE.Mesh(
    new THREE.PlaneGeometry(58, 58),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.1 }),
  );
  enemyZone.rotation.x = -Math.PI / 2;
  enemyZone.position.set(-30, 0.02, 0);
  group.add(enemyZone);

  // 4 wall torches + 2 front-corner braziers (warm front fill for sprites)
  const torchCoords: Array<{ x: number; y: number; z: number; wall: boolean }> = [
    { x: -42, y: 10, z: -30.5, wall: true },
    { x: -14, y: 10, z: -30.5, wall: true },
    { x: 14, y: 10, z: -30.5, wall: true },
    { x: 42, y: 10, z: -30.5, wall: true },
    { x: -56, y: 5.5, z: 28, wall: false },
    { x: 56, y: 5.5, z: 28, wall: false },
  ];

  const emberAnchors = torchCoords.map((t) => ({ x: t.x, z: t.z }));
  const particles = new AtmosphericParticles(emberAnchors);
  group.add(particles.group);

  torchCoords.forEach((tc, i) => {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, tc.wall ? 3.2 : 5.5, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x3d291a, roughness: 0.9 }),
    );
    post.position.set(tc.x, tc.wall ? tc.y - 1.6 : tc.y * 0.5, tc.z);
    group.add(post);

    const flame = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 2.6),
      new THREE.MeshBasicMaterial({ color: 0xffd275, side: THREE.DoubleSide }),
    );
    flame.position.set(tc.x, tc.y + 0.9, tc.z);
    group.add(flame);

    const light = new THREE.PointLight(0xff9b3d, 44, 58, 1.35);
    light.position.set(tc.x, tc.y + 1.8, tc.z + (tc.wall ? 2.5 : -1.5));
    group.add(light);

    torches.push({
      light,
      flame,
      baseIntensity: tc.wall ? 44 : 36,
      phase: i * 1.4,
    });
  });

  return {
    group,
    theme: 'act1_classic',
    background: new THREE.Color(0x0b0f1c),
    fogDensity: 0.0036,
    setStagingVisual(active: boolean) {
      heroZone.visible = active;
      enemyZone.visible = active;
      (centerLine.material as THREE.MeshBasicMaterial).opacity = active ? 0.55 : 0.16;
    },
    update(dt: number) {
      elapsed += dt;
      particles.update(dt);
      for (const t of torches) {
        const f =
          Math.sin(elapsed * 9.5 + t.phase) * 4.5 +
          Math.cos(elapsed * 16.2 + t.phase * 1.7) * 2.5;
        t.light.intensity = t.baseIntensity + f;
        if (t.flame) t.flame.scale.set(1, 1 + f * 0.025, 1);
      }
    },
    dispose() {
      particles.dispose();
      group.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else if (m.material) m.material.dispose();
      });
    },
  };
}
