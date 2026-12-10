import * as THREE from 'three';
import type { HeroCharacter } from '../../sim/characterGen.ts';
import { AtmosphericParticles } from '../particles.ts';
import { getSpriteSet } from '../spriteFactory.ts';

interface MercSlot {
  group: THREE.Group;
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
  hero: HeroCharacter;
}

export interface WaystationDiorama {
  group: THREE.Group;
  setMercenaries: (heroes: HeroCharacter[]) => void;
  highlightMercenary: (index: number | null) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export function createWaystationDiorama(): WaystationDiorama {
  const group = new THREE.Group();
  const mercContainer = new THREE.Group();
  group.add(mercContainer);

  let slots: MercSlot[] = [];
  let elapsed = 0;

  // Stone & timber guild floor
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(130, 1, 70),
    new THREE.MeshStandardMaterial({ color: 0x2a2422, roughness: 0.9 }),
  );
  floor.position.y = -0.5;
  floor.receiveShadow = true;
  group.add(floor);

  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(128, 24, 3),
    new THREE.MeshStandardMaterial({ color: 0x332b29, roughness: 0.92 }),
  );
  wall.position.set(0, 12, -28);
  wall.receiveShadow = true;
  group.add(wall);

  // Wooden Contract Corkboard (left-back)
  const boardFrame = new THREE.Mesh(
    new THREE.BoxGeometry(26, 13, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x5c361c, roughness: 0.85 }),
  );
  boardFrame.position.set(-24, 10, -25.8);
  group.add(boardFrame);

  const cork = new THREE.Mesh(
    new THREE.PlaneGeometry(23.5, 10.5),
    new THREE.MeshStandardMaterial({ color: 0x8f6239, roughness: 0.95 }),
  );
  cork.position.set(-24, 10, -25.1);
  group.add(cork);

  for (let i = 0; i < 5; i++) {
    const notice = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 4.0),
      new THREE.MeshStandardMaterial({ color: 0xefe2c4, roughness: 0.8 }),
    );
    notice.position.set(-32 + i * 4, 10 + (i % 2 === 0 ? 1.5 : -1.4), -25.0);
    group.add(notice);
  }

  // Guildmaster Counter (right-back)
  const counter = new THREE.Mesh(
    new THREE.BoxGeometry(28, 4.2, 5.5),
    new THREE.MeshStandardMaterial({ color: 0x4f301a, roughness: 0.8 }),
  );
  counter.position.set(26, 2.1, -20);
  counter.castShadow = true;
  group.add(counter);

  // Warm Hearth (center-back)
  const flame = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 4.5),
    new THREE.MeshBasicMaterial({ color: 0xffc45e, side: THREE.DoubleSide }),
  );
  flame.position.set(2, 3.0, -25);
  group.add(flame);

  const hearthLight = new THREE.PointLight(0xff9b3d, 56, 68, 1.2);
  hearthLight.position.set(2, 7, -18);
  group.add(hearthLight);

  const particles = new AtmosphericParticles([{ x: 2, z: -24 }]);
  group.add(particles.group);

  const mercCoords: Array<[number, number]> = [
    [-34, 6],
    [-18, 10],
    [-2, 7],
    [14, 10],
    [30, 7],
  ];

  function clearSlots(): void {
    for (const s of slots) {
      s.group.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else if (m.material) m.material.dispose();
      });
      mercContainer.remove(s.group);
    }
    slots = [];
  }

  return {
    group,
    setMercenaries(heroes: HeroCharacter[]) {
      clearSlots();
      heroes.slice(0, 5).forEach((hero, i) => {
        const set = getSpriteSet(hero.visualKind);
        const g = new THREE.Group();
        const [mx, mz] = mercCoords[i] ?? [0, 8];
        g.position.set(mx, 0, mz);

        const w = set.w * 0.35;
        const h = set.h * 0.35;
        const geo = new THREE.PlaneGeometry(w, h);
        geo.translate(0, h * 0.5, 0);
        const tex = set.frames[mx >= 0 ? 'left' : 'right'].idle0;

        const mat = new THREE.MeshStandardMaterial({
          map: tex,
          alphaTest: 0.5,
          roughness: 0.9,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
          depthPacking: THREE.RGBADepthPacking,
          map: tex,
          alphaTest: 0.5,
        });
        mesh.castShadow = true;
        g.add(mesh);

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(2.5, 3.2, 24),
          new THREE.MeshBasicMaterial({
            color: 0xf7dc88,
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.08;
        ring.visible = false;
        g.add(ring);

        mercContainer.add(g);
        slots.push({ group: g, mesh, ring, hero });
      });
    },
    highlightMercenary(index: number | null) {
      slots.forEach((s, i) => {
        s.ring.visible = i === index;
      });
    },
    update(dt: number) {
      elapsed += dt;
      particles.update(dt);
      const fl = Math.sin(elapsed * 8.5) * 4 + Math.cos(elapsed * 14) * 2.5;
      hearthLight.intensity = 54 + fl;
      flame.scale.set(1, 1 + fl * 0.02, 1);

      slots.forEach((s, i) => {
        const set = getSpriteSet(s.hero.visualKind);
        const dir = s.group.position.x >= 0 ? 'left' : 'right';
        const pose = Math.floor((elapsed + i * 0.35) / 0.5) % 2 === 0 ? 'idle0' : 'idle1';
        const tex = set.frames[dir][pose];
        const mat = s.mesh.material as THREE.MeshStandardMaterial;
        if (mat.map !== tex) {
          mat.map = tex;
          (s.mesh.customDepthMaterial as THREE.MeshDepthMaterial).map = tex;
        }
      });
    },
    dispose() {
      clearSlots();
      particles.dispose();
      group.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else if (m.material) m.material.dispose();
      });
    },
  };
}
