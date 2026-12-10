import * as THREE from 'three';
import type { CombatEngine } from '../sim/combatEngine.ts';
import type { SimEvent, Unit, VisualKind } from '../sim/types.ts';
import { getSpriteSet } from './spriteFactory.ts';
import { UnitView } from './unitView.ts';

interface ProjectileVfx {
  mesh: THREE.Object3D;
  from: THREE.Vector3;
  to: THREE.Vector3;
  age: number;
  duration: number;
  kind: string;
  aoeRadius?: number;
  arcHeight?: number;
  lateralArc?: number;
  delay?: number;
  onImpact?: () => void;
}

interface BurstVfx {
  mesh: THREE.Mesh;
  age: number;
  duration: number;
  startScale: number;
  endScale: number;
  rise?: number;
}

interface TelegraphVfx {
  id: string;
  group: THREE.Group;
  fillMesh: THREE.Mesh;
  startAt: number;
  resolveAt: number;
  radius: number;
  angleRad: number;
}

export class VfxManager {
  public readonly unitViews = new Map<string, UnitView>();
  public readonly unitGroups = new Map<string, THREE.Group>();

  private readonly webMeshes = new Map<string, THREE.Group>();
  private readonly summonMeshes = new Map<string, THREE.Mesh>();
  private readonly telegraphs = new Map<string, TelegraphVfx>();
  private readonly projectiles: ProjectileVfx[] = [];
  private readonly bursts: BurstVfx[] = [];

  private stagingGroup: THREE.Group | null = null;
  private tetherGroup: THREE.Group | null = null;
  private benchDragGroup: THREE.Group | null = null;
  private benchDragSpriteMat: THREE.MeshBasicMaterial | null = null;
  private benchDragRingMat: THREE.MeshBasicMaterial | null = null;
  private benchDragTargetRing: THREE.Mesh | null = null;
  private benchDragVisualKind: VisualKind | null = null;
  private celebrate = false;
  private elapsed = 0;

  constructor(private readonly scene: THREE.Scene) {}

  public setCelebrate(active: boolean): void {
    this.celebrate = active;
  }

  public syncUnits(engine: CombatEngine, dt: number): void {
    this.elapsed += dt;
    const isStaging = engine.phase === 'staging';

    for (const u of engine.units) {
      let view = this.unitViews.get(u.id);
      if (!view) {
        view = new UnitView(this.scene, u);
        this.unitViews.set(u.id, view);
        this.unitGroups.set(u.id, view.group);
      }
      view.sync(u, dt, isStaging, this.celebrate);
    }

    // Web zones
    const zoneIds = new Set(engine.zones.map((z) => z.id));
    for (const [id, mesh] of this.webMeshes) {
      if (!zoneIds.has(id)) {
        this.disposeObject(mesh);
        this.scene.remove(mesh);
        this.webMeshes.delete(id);
      }
    }
    for (const z of engine.zones) {
      if (!this.webMeshes.has(z.id)) {
        const g = new THREE.Group();
        const disc = new THREE.Mesh(
          new THREE.CircleGeometry(z.radius, 24),
          new THREE.MeshBasicMaterial({
            color: 0xe2e8f0,
            transparent: true,
            opacity: 0.28,
            side: THREE.DoubleSide,
          }),
        );
        disc.rotation.x = -Math.PI / 2;
        g.add(disc);
        for (let k = 0; k < 6; k++) {
          const line = new THREE.Mesh(
            new THREE.PlaneGeometry(z.radius * 2, 0.22),
            new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, side: THREE.DoubleSide }),
          );
          line.rotation.x = -Math.PI / 2;
          line.rotation.z = (k * Math.PI) / 3;
          line.position.y = 0.02;
          g.add(line);
        }
        g.position.set(z.pos.x, 0.09, z.pos.y);
        this.scene.add(g);
        this.webMeshes.set(z.id, g);
      }
    }

    // Spiritual Weapon 16x16 sprite plane
    const summonIds = new Set(engine.summons.map((s) => s.id));
    for (const [id, mesh] of this.summonMeshes) {
      if (!summonIds.has(id)) {
        this.disposeObject(mesh);
        this.scene.remove(mesh);
        this.summonMeshes.delete(id);
      }
    }
    for (const s of engine.summons) {
      let mesh = this.summonMeshes.get(s.id);
      if (!mesh) {
        const set = getSpriteSet('spiritual_weapon');
        const geo = new THREE.PlaneGeometry(set.w * 0.32, set.h * 0.32);
        const mat = new THREE.MeshBasicMaterial({
          map: set.frames.left.idle0,
          transparent: true,
          alphaTest: 0.4,
          side: THREE.DoubleSide,
        });
        mesh = new THREE.Mesh(geo, mat);
        this.scene.add(mesh);
        this.summonMeshes.set(s.id, mesh);
      }
      mesh.position.x = THREE.MathUtils.lerp(mesh.position.x, s.pos.x, Math.min(1, dt * 10));
      mesh.position.z = THREE.MathUtils.lerp(mesh.position.z, s.pos.y, Math.min(1, dt * 10));
      mesh.position.y = 3.2 + Math.sin(this.elapsed * 5.5) * 0.55;
    }

    // Telegraphs
    const tgIds = new Set(engine.telegraphs.map((t) => t.id));
    for (const [id, tg] of this.telegraphs) {
      if (!tgIds.has(id)) {
        this.disposeObject(tg.group);
        this.scene.remove(tg.group);
        this.telegraphs.delete(id);
      }
    }
    for (const tg of this.telegraphs.values()) {
      const progress = THREE.MathUtils.clamp(
        (engine.time - tg.startAt) / Math.max(0.1, tg.resolveAt - tg.startAt),
        0.02,
        1,
      );
      tg.fillMesh.scale.set(progress, progress, 1);
    }

    // Projectiles (physical arrows/daggers + spell projectiles & sky-drops)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      if (p.delay && p.age < p.delay) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.visible = true;
      const activeAge = p.age - (p.delay ?? 0);
      const frac = Math.min(1, activeAge / p.duration);
      p.mesh.position.lerpVectors(p.from, p.to, frac);
      const arc = p.arcHeight ?? 1.4;
      if (arc !== 0) {
        p.mesh.position.y += Math.sin(frac * Math.PI) * arc;
      }
      if (p.lateralArc) {
        const dx = p.to.x - p.from.x;
        const dz = p.to.z - p.from.z;
        const len = Math.hypot(dx, dz) || 1;
        const px = -dz / len;
        const pz = dx / len;
        const side = Math.sin(frac * Math.PI) * p.lateralArc;
        p.mesh.position.x += px * side;
        p.mesh.position.z += pz * side;
      }
      if (frac >= 1) {
        if (p.onImpact) {
          p.onImpact();
        } else if (p.kind === 'fireball') {
          this.spawnFireballExplosion(p.to, p.aoeRadius ?? 15);
        }
        this.disposeObject(p.mesh);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Bursts
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.age += dt;
      const frac = Math.min(1, b.age / b.duration);
      const scale = THREE.MathUtils.lerp(b.startScale, b.endScale, frac);
      b.mesh.scale.setScalar(scale);
      if (b.rise) {
        b.mesh.position.y += b.rise * dt;
      }
      const m = b.mesh.material as THREE.MeshBasicMaterial;
      m.opacity = (1 - frac) * 0.78;
      if (frac >= 1) {
        this.disposeObject(b.mesh);
        this.scene.remove(b.mesh);
        this.bursts.splice(i, 1);
      }
    }
  }

  public onConcentrationBroken(unitId: string): void {
    this.unitViews.get(unitId)?.shatterConcentration();
  }

  public handleEvent(ev: SimEvent): void {
    switch (ev.type) {
      case 'ATTACK_ROLLED': {
        this.unitViews.get(ev.attackerId)?.triggerAttack();
        break;
      }
      case 'DAMAGE_DEALT': {
        this.unitViews.get(ev.targetId)?.triggerHit();
        break;
      }
      case 'CONCENTRATION_BROKEN': {
        this.onConcentrationBroken(ev.unitId);
        break;
      }
      case 'HEALED': {
        const view = this.unitViews.get(ev.targetId);
        if (view) {
          for (let i = 0; i < 4; i++) {
            const sparkle = new THREE.Mesh(
              new THREE.PlaneGeometry(0.6, 0.6),
              new THREE.MeshBasicMaterial({ color: 0x4cd97b, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
            );
            sparkle.position.set(
              view.group.position.x + (Math.random() - 0.5) * 2.5,
              1.0 + i * 0.4,
              view.group.position.z + (Math.random() - 0.5) * 2.5,
            );
            this.scene.add(sparkle);
            this.bursts.push({
              mesh: sparkle,
              age: 0,
              duration: 0.75,
              startScale: 1,
              endScale: 0.25,
              rise: 3.5,
            });
          }
        }
        break;
      }
      case 'SPELL_CAST': {
        this.playSpellAnimation(ev.abilityId, ev.unitId, ev.targetId, ev.point, ev.aoeRadius);
        break;
      }
      case 'PROJECTILE': {
        // Spell projectiles are animated directly via SPELL_CAST for bespoke visuals per spell
        if (ev.kind === 'fireball' || ev.kind === 'firebolt' || ev.kind === 'sacred_flame') {
          break;
        }
        const from = new THREE.Vector3(ev.from.x, 2.5, ev.from.y);
        const to = new THREE.Vector3(ev.to.x, 2.2, ev.to.y);
        const mesh = new THREE.Mesh(
          new THREE.ConeGeometry(0.22, 1.4, 4),
          new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }),
        );
        mesh.rotation.z = -Math.PI / 2;
        mesh.position.copy(from);
        this.scene.add(mesh);
        this.projectiles.push({
          mesh,
          from,
          to,
          age: 0,
          duration: 0.24,
          kind: ev.kind,
          aoeRadius: ev.aoeRadius,
          arcHeight: 1.3,
        });
        break;
      }
      case 'TELEGRAPH_START': {
        const tg = ev.telegraph;
        const group = new THREE.Group();
        const angleRad = (tg.angleDeg * Math.PI) / 180;
        const half = angleRad / 2;

        const outlineMesh = new THREE.Mesh(
          new THREE.CircleGeometry(tg.radius, 24, -half, angleRad),
          new THREE.MeshBasicMaterial({
            color: 0xff3b3b,
            transparent: true,
            opacity: 0.26,
            side: THREE.DoubleSide,
          }),
        );
        outlineMesh.rotation.x = -Math.PI / 2;

        const fillMesh = new THREE.Mesh(
          new THREE.CircleGeometry(tg.radius, 24, -half, angleRad),
          new THREE.MeshBasicMaterial({
            color: 0xff1e1e,
            transparent: true,
            opacity: 0.52,
            side: THREE.DoubleSide,
          }),
        );
        fillMesh.rotation.x = -Math.PI / 2;
        fillMesh.position.y = 0.02;
        fillMesh.scale.set(0.05, 0.05, 1);

        group.add(outlineMesh, fillMesh);
        group.position.set(tg.origin.x, 0.1, tg.origin.y);
        group.rotation.y = -Math.atan2(tg.dir.y, tg.dir.x);
        this.scene.add(group);

        this.telegraphs.set(tg.id, {
          id: tg.id,
          group,
          fillMesh,
          startAt: tg.startAt,
          resolveAt: tg.resolveAt,
          radius: tg.radius,
          angleRad,
        });
        break;
      }
      case 'TELEGRAPH_RESOLVE': {
        const tg = this.telegraphs.get(ev.telegraphId);
        if (tg) {
          const flash = new THREE.Mesh(
            new THREE.CircleGeometry(tg.radius, 20, -tg.angleRad / 2, tg.angleRad),
            new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
          );
          flash.rotation.x = -Math.PI / 2;
          flash.position.copy(tg.group.position);
          flash.rotation.y = tg.group.rotation.y;
          this.scene.add(flash);
          this.bursts.push({ mesh: flash, age: 0, duration: 0.3, startScale: 1, endScale: 1.08 });

          this.disposeObject(tg.group);
          this.scene.remove(tg.group);
          this.telegraphs.delete(ev.telegraphId);
        }
        break;
      }
    }
  }

  private spawnFireballExplosion(at: THREE.Vector3, radius: number): void {
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(1, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xff6b21, transparent: true, opacity: 0.82 }),
    );
    sphere.position.set(at.x, 1.0, at.z);
    this.scene.add(sphere);
    this.bursts.push({
      mesh: sphere,
      age: 0,
      duration: 0.45,
      startScale: 1,
      endScale: radius * 0.75,
    });

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.88, radius, 28),
      new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.88, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(at.x, 0.14, at.z);
    this.scene.add(ring);
    this.bursts.push({
      mesh: ring,
      age: 0,
      duration: 0.55,
      startScale: 0.4,
      endScale: 1.05,
    });
  }

  private spawnRingBurst(
    at: THREE.Vector3,
    radius: number,
    color: number,
    duration = 0.5,
    rise = 0,
    startScale = 0.35,
    endScale = 1.05,
  ): void {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(0.2, radius * 0.72), radius, 24),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(at.x, Math.max(0.16, at.y), at.z);
    this.scene.add(ring);
    this.bursts.push({ mesh: ring, age: 0, duration, startScale, endScale, rise });
  }

  private spawnSphereBurst(
    at: THREE.Vector3,
    color: number,
    startScale: number,
    endScale: number,
    duration = 0.42,
    rise = 0,
  ): void {
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(1, 10, 8),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.76 }),
    );
    sphere.position.set(at.x, Math.max(0.8, at.y), at.z);
    this.scene.add(sphere);
    this.bursts.push({ mesh: sphere, age: 0, duration, startScale, endScale, rise });
  }

  private spawnSkyPillar(at: THREE.Vector3, color: number, radius = 1.6, duration = 0.52): void {
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.85, radius * 1.15, 18, 12),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.78 }),
    );
    pillar.position.set(at.x, 9, at.z);
    this.scene.add(pillar);
    this.bursts.push({ mesh: pillar, age: 0, duration, startScale: 1.05, endScale: 0.25 });
    this.spawnRingBurst(new THREE.Vector3(at.x, 0.16, at.z), radius * 2.2, color, duration);
  }

  private spawnBeam(from: THREE.Vector3, to: THREE.Vector3, color: number, thickness = 0.32, duration = 0.32): void {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = Math.max(0.5, dir.length());
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(thickness, thickness, len, 8),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88 }),
    );
    const mid = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5);
    beam.position.copy(mid);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    this.scene.add(beam);
    this.bursts.push({ mesh: beam, age: 0, duration, startScale: 1, endScale: 0.2 });
    this.spawnSphereBurst(to, color, 0.4, 1.8, duration);
  }

  private spawnConeWave(from: THREE.Vector3, to: THREE.Vector3, radius: number, color: number, duration = 0.5): void {
    const angle = Math.PI / 2.6;
    const wave = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 20, -angle / 2, angle),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    );
    wave.rotation.x = -Math.PI / 2;
    wave.position.set(from.x, 0.35, from.z);
    wave.rotation.z = -Math.atan2(to.z - from.z, to.x - from.x);
    this.scene.add(wave);
    this.bursts.push({ mesh: wave, age: 0, duration, startScale: 0.15, endScale: 1.05 });
  }

  private spawnOrbProjectile(
    from: THREE.Vector3,
    to: THREE.Vector3,
    color: number,
    size = 0.52,
    duration = 0.24,
    opts?: { arcHeight?: number; lateralArc?: number; delay?: number; impactRadius?: number },
  ): void {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(size, 8, 6),
      new THREE.MeshBasicMaterial({ color }),
    );
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      from: from.clone(),
      to: to.clone(),
      age: 0,
      duration,
      kind: 'spell_orb',
      arcHeight: opts?.arcHeight ?? 1.2,
      lateralArc: opts?.lateralArc,
      delay: opts?.delay,
      onImpact: () => {
        this.spawnSphereBurst(to, color, size, (opts?.impactRadius ?? 2.2), 0.28);
        this.spawnRingBurst(new THREE.Vector3(to.x, 0.18, to.z), opts?.impactRadius ?? 2.6, color, 0.32);
      },
    });
  }

  private spawnSkyDrop(
    to: THREE.Vector3,
    color: number,
    size: number,
    duration: number,
    onImpact: () => void,
    delay = 0,
    offsetX = 0,
    offsetZ = 0,
  ): void {
    const start = new THREE.Vector3(to.x + offsetX * 0.4, 22, to.z + offsetZ * 0.4);
    const land = new THREE.Vector3(to.x + offsetX, 0.7, to.z + offsetZ);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(size, 10, 8),
      new THREE.MeshBasicMaterial({ color }),
    );
    mesh.position.copy(start);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      from: start,
      to: land,
      age: 0,
      duration,
      kind: 'sky_drop',
      arcHeight: 0,
      delay,
      onImpact,
    });
  }

  private playSpellAnimation(
    abilityId: string,
    casterId: string,
    targetId?: string,
    point?: { x: number; y: number },
    aoeRadius?: number,
  ): void {
    const casterView = this.unitViews.get(casterId);
    const targetView = targetId ? this.unitViews.get(targetId) : undefined;
    const from = casterView
      ? new THREE.Vector3(casterView.group.position.x, 2.5, casterView.group.position.z)
      : new THREE.Vector3(0, 2.5, 0);
    const to = point
      ? new THREE.Vector3(point.x, 2.0, point.y)
      : targetView
        ? new THREE.Vector3(targetView.group.position.x, 2.2, targetView.group.position.z)
        : from.clone();
    const groundTo = new THREE.Vector3(to.x, 0.18, to.z);
    const r = aoeRadius ?? 10;

    switch (abilityId) {
      // === FIRE SPELLS ===
      case 'fire_bolt':
        this.spawnOrbProjectile(from, to, 0xff7b29, 0.55, 0.22, { arcHeight: 0.9, impactRadius: 2.4 });
        break;
      case 'fireball':
        // Giant blazing ball of fire falls from the sky and detonates!
        this.spawnSkyDrop(to, 0xff5a1f, 1.35, 0.34, () => {
          this.spawnFireballExplosion(to, aoeRadius ?? 15);
        });
        break;
      case 'scorching_ray':
        for (let i = 0; i < 3; i++) {
          this.spawnOrbProjectile(from, to, i === 1 ? 0xffaa33 : 0xff5722, 0.42, 0.2, {
            arcHeight: 0.8 + i * 0.35,
            lateralArc: (i - 1) * 1.4,
            delay: i * 0.06,
            impactRadius: 2.0,
          });
        }
        break;
      case 'wall_of_fire':
        for (let i = -2; i <= 2; i++) {
          const p = new THREE.Vector3(to.x + i * 2.4, 0.18, to.z + (i % 2) * 0.8);
          this.spawnSkyPillar(p, i % 2 === 0 ? 0xff5722 : 0xff9800, 1.15, 0.85);
        }
        break;

      // === RADIANT & HOLY SPELLS ===
      case 'sacred_flame':
      case 'shaman_sacred_flame':
        this.spawnSkyPillar(to, 0xffe47a, 1.4, 0.48);
        break;
      case 'guiding_bolt':
        this.spawnOrbProjectile(from, to, 0xfff099, 0.65, 0.24, { arcHeight: 0.7, impactRadius: 3.4 });
        break;
      case 'moonbeam':
        this.spawnSkyPillar(to, 0xbbeeff, 2.2, 0.7);
        this.spawnRingBurst(groundTo, r * 0.8, 0x93c5fd, 0.7);
        break;
      case 'spirit_guardians':
        this.spawnRingBurst(new THREE.Vector3(from.x, 1.2, from.z), r * 0.85, 0xfde047, 0.75, 1.2, 0.4, 1.1);
        this.spawnRingBurst(new THREE.Vector3(from.x, 2.2, from.z), r * 0.6, 0xfffbeb, 0.65, 0.8, 0.5, 1.15);
        break;
      case 'spiritual_weapon':
        this.spawnSkyPillar(to, 0xfacc15, 1.1, 0.42);
        break;

      // === ARCANE FORCE, BOLTS & BEAMS ===
      case 'eldritch_blast':
        for (let i = 0; i < 2; i++) {
          this.spawnOrbProjectile(from, to, 0xc026d3, 0.46, 0.2, {
            arcHeight: 0.5,
            lateralArc: i === 0 ? -1.1 : 1.1,
            delay: i * 0.07,
            impactRadius: 2.2,
          });
        }
        break;
      case 'magic_missile':
        for (let i = 0; i < 3; i++) {
          this.spawnOrbProjectile(from, to, 0x67e8f9, 0.34, 0.26, {
            arcHeight: 1.5 + i * 0.3,
            lateralArc: (i - 1) * 2.6,
            delay: i * 0.05,
            impactRadius: 1.6,
          });
        }
        break;
      case 'chromatic_orb':
        this.spawnOrbProjectile(from, to, 0xe879f9, 0.62, 0.25, { arcHeight: 1.3, impactRadius: 3.0 });
        this.spawnRingBurst(groundTo, 3.4, 0x38bdf8, 0.45);
        break;
      case 'disintegrate':
        this.spawnBeam(from, to, 0x22c55e, 0.44, 0.42);
        this.spawnRingBurst(groundTo, 3.8, 0x86efac, 0.48);
        break;

      // === LIGHTNING & THUNDER ===
      case 'lightning_bolt':
        this.spawnBeam(from, to, 0x38bdf8, 0.46, 0.36);
        this.spawnBeam(from, to, 0xe0f2fe, 0.2, 0.28);
        break;
      case 'chain_lightning':
        this.spawnBeam(from, to, 0x0ea5e9, 0.48, 0.4);
        this.spawnRingBurst(groundTo, Math.min(12, r), 0x7dd3fc, 0.52);
        break;
      case 'shocking_grasp':
        this.spawnBeam(from, to, 0x38bdf8, 0.26, 0.24);
        break;
      case 'thunderwave':
        this.spawnConeWave(from, to, aoeRadius ?? 12, 0x7dd3fc, 0.48);
        this.spawnRingBurst(new THREE.Vector3(from.x, 0.3, from.z), (aoeRadius ?? 12) * 0.7, 0xe0f2fe, 0.42);
        break;
      case 'shatter':
        this.spawnSphereBurst(to, 0xbae6fd, 0.6, (aoeRadius ?? 10) * 0.65, 0.42);
        this.spawnRingBurst(groundTo, aoeRadius ?? 10, 0x38bdf8, 0.5);
        break;
      case 'booming_blade':
        this.spawnRingBurst(new THREE.Vector3(to.x, 1.4, to.z), 3.2, 0x38bdf8, 0.45, 0.6);
        this.spawnSphereBurst(to, 0x7dd3fc, 0.4, 2.2, 0.3);
        break;

      // === COLD & ICE ===
      case 'ray_of_frost':
        this.spawnBeam(from, to, 0x7dd3fc, 0.28, 0.28);
        break;
      case 'cone_of_cold':
        this.spawnConeWave(from, to, aoeRadius ?? 16, 0x67e8f9, 0.56);
        break;
      case 'ice_storm':
        // Hail of jagged ice shards falling from the sky!
        for (let i = 0; i < 5; i++) {
          const ang = (i / 5) * Math.PI * 2;
          const ox = i === 0 ? 0 : Math.cos(ang) * 4.2;
          const oz = i === 0 ? 0 : Math.sin(ang) * 4.2;
          this.spawnSkyDrop(
            to,
            i % 2 === 0 ? 0xbae6fd : 0x38bdf8,
            0.75,
            0.3,
            () => {
              this.spawnRingBurst(
                new THREE.Vector3(to.x + ox, 0.16, to.z + oz),
                i === 0 ? (aoeRadius ?? 14) : 3.2,
                0x7dd3fc,
                0.45,
              );
            },
            i * 0.05,
            ox,
            oz,
          );
        }
        break;

      // === NECROTIC, SHADOW & CURSES ===
      case 'chill_touch':
        this.spawnOrbProjectile(from, to, 0x94a3b8, 0.48, 0.24, { arcHeight: 0.8, impactRadius: 2.4 });
        break;
      case 'toll_the_dead':
        this.spawnRingBurst(new THREE.Vector3(to.x, 2.8, to.z), 3.6, 0x475569, 0.55, -2.0, 1.1, 0.35);
        this.spawnRingBurst(groundTo, 3.8, 0x9333ea, 0.5);
        break;
      case 'blight':
        this.spawnSphereBurst(to, 0x166534, 0.6, 3.6, 0.52, 0.8);
        this.spawnRingBurst(groundTo, 4.2, 0x14532d, 0.55);
        break;
      case 'hex':
        this.spawnRingBurst(new THREE.Vector3(to.x, 2.8, to.z), 2.8, 0xbe123c, 0.55, -1.2);
        break;
      case 'hunters_mark':
        this.spawnRingBurst(new THREE.Vector3(to.x, 3.0, to.z), 2.5, 0x22c55e, 0.5, -1.0);
        break;
      case 'vicious_mockery':
        this.spawnOrbProjectile(from, to, 0xa855f7, 0.4, 0.24, { arcHeight: 1.6, impactRadius: 2.5 });
        break;
      case 'blindness_deafness':
        this.spawnSphereBurst(new THREE.Vector3(to.x, 2.6, to.z), 0x1e1b4b, 1.8, 0.4, 0.5);
        break;

      // === CONTROL, NATURE & ILLUSION ===
      case 'thorn_whip':
        this.spawnBeam(from, to, 0x16a34a, 0.24, 0.26);
        break;
      case 'entangle':
        this.spawnRingBurst(groundTo, aoeRadius ?? 12, 0x15803d, 0.65);
        this.spawnSphereBurst(to, 0x22c55e, 0.5, 3.5, 0.5, 1.0);
        break;
      case 'web':
        this.spawnRingBurst(groundTo, aoeRadius ?? 12, 0xe2e8f0, 0.6);
        break;
      case 'faerie_fire':
        this.spawnRingBurst(groundTo, aoeRadius ?? 12, 0xe879f9, 0.65, 1.5);
        this.spawnRingBurst(groundTo, (aoeRadius ?? 12) * 0.7, 0xfde047, 0.55, 2.2);
        break;
      case 'hypnotic_pattern':
        this.spawnRingBurst(new THREE.Vector3(to.x, 1.5, to.z), aoeRadius ?? 12, 0xc084fc, 0.7, 1.2);
        this.spawnRingBurst(new THREE.Vector3(to.x, 2.3, to.z), (aoeRadius ?? 12) * 0.65, 0x38bdf8, 0.65, -0.6);
        break;
      case 'slow':
        this.spawnRingBurst(new THREE.Vector3(to.x, 2.4, to.z), aoeRadius ?? 12, 0xd97706, 0.7, -1.8);
        break;
      case 'hold_person':
      case 'hold_monster':
        this.spawnRingBurst(new THREE.Vector3(to.x, 1.6, to.z), 2.8, abilityId === 'hold_monster' ? 0xa855f7 : 0xf59e0b, 0.6, 0, 1.3, 0.55);
        this.spawnRingBurst(new THREE.Vector3(to.x, 2.6, to.z), 2.4, 0xfef08a, 0.6, 0, 1.2, 0.55);
        break;
      case 'banishment':
        this.spawnSkyPillar(to, 0x7e22ce, 1.8, 0.65);
        break;
      case 'minor_illusion':
        this.spawnRingBurst(new THREE.Vector3(to.x, 1.2, to.z), 2.6, 0x22d3ee, 0.55, 1.4);
        break;
      case 'counterspell':
        this.spawnSphereBurst(to, 0x6366f1, 2.6, 0.3, 0.42);
        this.spawnRingBurst(new THREE.Vector3(to.x, 2.0, to.z), 3.6, 0x818cf8, 0.42);
        break;

      // === HEALING, BUFFS & UTILITY ===
      case 'healing_word':
      case 'shaman_healing_word':
      case 'cure_wounds':
      case 'heal':
        this.spawnRingBurst(new THREE.Vector3(to.x, 0.4, to.z), abilityId === 'heal' ? 4.2 : 2.8, 0x4ade80, 0.6, 3.2);
        if (abilityId === 'heal') this.spawnSkyPillar(to, 0x86efac, 1.6, 0.55);
        break;
      case 'mass_cure_wounds':
        this.spawnRingBurst(groundTo, aoeRadius ?? 15, 0x4ade80, 0.7, 2.2);
        this.spawnRingBurst(new THREE.Vector3(to.x, 1.0, to.z), (aoeRadius ?? 15) * 0.65, 0xfef08a, 0.65, 2.8);
        break;
      case 'revivify':
        this.spawnSkyPillar(to, 0xfef08a, 2.0, 0.75);
        this.spawnRingBurst(groundTo, 4.5, 0x4ade80, 0.7, 2.5);
        break;
      case 'bless':
      case 'shaman_bless':
        this.spawnRingBurst(new THREE.Vector3(from.x, 0.5, from.z), 10, 0xfacc15, 0.65, 2.5);
        break;
      case 'guidance':
        this.spawnRingBurst(new THREE.Vector3(to.x, 2.6, to.z), 2.2, 0xfde047, 0.55, 1.6);
        break;
      case 'haste':
        this.spawnRingBurst(new THREE.Vector3(to.x, 0.4, to.z), 2.6, 0xf59e0b, 0.5, 4.5);
        this.spawnRingBurst(new THREE.Vector3(to.x, 1.2, to.z), 2.2, 0xfef08a, 0.45, 5.0);
        break;
      case 'shield':
        this.spawnSphereBurst(from, 0x38bdf8, 0.8, 2.8, 0.45);
        break;
      case 'mirror_image':
        for (let i = 0; i < 3; i++) {
          const ang = (i / 3) * Math.PI * 2;
          this.spawnRingBurst(
            new THREE.Vector3(from.x + Math.cos(ang) * 2.2, 1.4, from.z + Math.sin(ang) * 2.2),
            1.6,
            0x67e8f9,
            0.6,
            1.2,
          );
        }
        break;
      case 'greater_invisibility':
        this.spawnSphereBurst(to, 0xc4b5fd, 2.4, 0.4, 0.55, 1.0);
        break;
      case 'misty_step':
        this.spawnSphereBurst(from, 0x99f6e4, 0.6, 3.0, 0.42, 1.4);
        this.spawnRingBurst(new THREE.Vector3(to.x, 0.4, to.z), 3.2, 0x5eead4, 0.45, 2.0);
        break;
      default:
        // Fallback arcane burst for any future spell
        this.spawnOrbProjectile(from, to, 0x818cf8, 0.48, 0.24, { arcHeight: 1.2, impactRadius: 2.4 });
        break;
    }
  }

  public showStagingRings(unit: Unit | null): void {
    if (this.stagingGroup) {
      this.disposeObject(this.stagingGroup);
      this.scene.remove(this.stagingGroup);
      this.stagingGroup = null;
    }
    if (!unit) return;

    const g = new THREE.Group();
    g.position.set(unit.pos.x, 0.08, unit.pos.y);

    const maxReach = Math.max(5, ...unit.abilities.map((a) => a.reachFt));
    const maxRange = Math.max(maxReach, ...unit.abilities.map((a) => a.rangeFt));
    const hasTouchHeal = unit.abilities.some((a) => a.targeting === 'ally' && a.rangeFt <= 5);

    const addBand = (r: number, color: number, fillOpacity = 0) => {
      const band = new THREE.Mesh(
        new THREE.RingGeometry(Math.max(0.5, r - 0.6), r, 48),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
        }),
      );
      band.rotation.x = -Math.PI / 2;
      g.add(band);

      if (fillOpacity > 0) {
        const fill = new THREE.Mesh(
          new THREE.CircleGeometry(r, 48),
          new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: fillOpacity,
            side: THREE.DoubleSide,
          }),
        );
        fill.rotation.x = -Math.PI / 2;
        fill.position.y = -0.01;
        g.add(fill);
      }
    };

    // Melee amber ring
    addBand(unit.radius + maxReach, 0xf59e0b, 0.06);

    // Touch green ring (slightly inside amber if unit has <= 5ft ally spell)
    if (hasTouchHeal) {
      addBand(unit.radius + 4.7, 0x22c55e, 0);
    }

    // Ranged/Spell cyan ring
    if (maxRange > maxReach) {
      addBand(unit.radius + maxRange, 0x22d3ee, 0.03);
    }

    this.scene.add(g);
    this.stagingGroup = g;
  }

  public showIntentTether(enemy: Unit | null, targetHero: Unit | null): void {
    if (this.tetherGroup) {
      this.disposeObject(this.tetherGroup);
      this.scene.remove(this.tetherGroup);
      this.tetherGroup = null;
    }
    if (!enemy || !targetHero) return;

    const g = new THREE.Group();
    const pts = [
      new THREE.Vector3(enemy.pos.x, 0.35, enemy.pos.y),
      new THREE.Vector3(targetHero.pos.x, 0.35, targetHero.pos.y),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(
      geo,
      new THREE.LineDashedMaterial({
        color: 0xff4747,
        dashSize: 2.0,
        gapSize: 1.2,
        transparent: true,
        opacity: 0.9,
      }),
    );
    line.computeLineDistances();
    g.add(line);

    const marker = new THREE.Mesh(
      new THREE.RingGeometry(targetHero.radius * 1.15, targetHero.radius * 1.45, 24),
      new THREE.MeshBasicMaterial({
        color: 0xff4747,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      }),
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(targetHero.pos.x, 0.12, targetHero.pos.y);
    g.add(marker);

    this.scene.add(g);
    this.tetherGroup = g;
  }

  public getUnitScreenAnchor(unitId: string): THREE.Vector3 | null {
    const view = this.unitViews.get(unitId);
    if (!view) return null;
    return new THREE.Vector3(
      view.group.position.x,
      view.height + 0.6,
      view.group.position.z,
    );
  }

  public showBenchDragPreview(
    visualKind: VisualKind | null,
    pos: { x: number; y: number } | null,
    valid: boolean,
    swapTarget: Unit | null = null,
  ): void {
    if (!visualKind || !pos) {
      this.clearBenchDragPreview();
      return;
    }

    if (!this.benchDragGroup || this.benchDragVisualKind !== visualKind) {
      this.clearBenchDragPreview();
      const set = getSpriteSet(visualKind);
      const worldW = set.w * 0.32;
      const worldH = set.h * 0.32;

      const g = new THREE.Group();
      const geo = new THREE.PlaneGeometry(worldW, worldH);
      geo.translate(0, worldH * 0.5, 0);

      const spriteMat = new THREE.MeshBasicMaterial({
        map: set.frames.left.idle0,
        color: valid ? 0x4ade80 : 0xff4d4d,
        transparent: true,
        opacity: 0.9,
        alphaTest: 0.4,
        side: THREE.DoubleSide,
      });
      const spriteMesh = new THREE.Mesh(geo, spriteMat);
      spriteMesh.position.y = 0.25;
      g.add(spriteMesh);

      const ringMat = new THREE.MeshBasicMaterial({
        color: valid ? 0x22c55e : 0xef4444,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.3, 3.05, 28), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.14;
      g.add(ring);

      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(2.3, 28),
        new THREE.MeshBasicMaterial({
          color: valid ? 0x22c55e : 0xef4444,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
        }),
      );
      disc.name = 'drag-disc';
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.12;
      g.add(disc);

      this.scene.add(g);
      this.benchDragGroup = g;
      this.benchDragSpriteMat = spriteMat;
      this.benchDragRingMat = ringMat;
      this.benchDragVisualKind = visualKind;
    }

    const colorHex = valid ? 0x4ade80 : 0xff4d4d;
    const ringHex = valid ? 0x22c55e : 0xef4444;
    if (this.benchDragSpriteMat) this.benchDragSpriteMat.color.setHex(colorHex);
    if (this.benchDragRingMat) this.benchDragRingMat.color.setHex(ringHex);
    const discMesh = this.benchDragGroup.getObjectByName('drag-disc') as THREE.Mesh | undefined;
    if (discMesh) {
      (discMesh.material as THREE.MeshBasicMaterial).color.setHex(ringHex);
    }

    // If hovering a swap target, offset slightly above/in front so both heroes are clearly legible
    const drawX = swapTarget ? swapTarget.pos.x + 1.8 : pos.x;
    const drawZ = swapTarget ? swapTarget.pos.y + 0.8 : pos.y;
    this.benchDragGroup.position.set(drawX, 0, drawZ);

    // Highlight the battlefield hero being swapped with a glowing emerald target ring
    if (swapTarget) {
      if (!this.benchDragTargetRing) {
        this.benchDragTargetRing = new THREE.Mesh(
          new THREE.RingGeometry(2.6, 3.55, 28),
          new THREE.MeshBasicMaterial({
            color: 0x22c55e,
            transparent: true,
            opacity: 0.92,
            side: THREE.DoubleSide,
          }),
        );
        this.benchDragTargetRing.rotation.x = -Math.PI / 2;
        this.scene.add(this.benchDragTargetRing);
      }
      this.benchDragTargetRing.position.set(swapTarget.pos.x, 0.16, swapTarget.pos.y);
      this.benchDragTargetRing.visible = true;
    } else if (this.benchDragTargetRing) {
      this.benchDragTargetRing.visible = false;
    }
  }

  public clearBenchDragPreview(): void {
    if (this.benchDragGroup) {
      this.disposeObject(this.benchDragGroup);
      this.scene.remove(this.benchDragGroup);
      this.benchDragGroup = null;
      this.benchDragSpriteMat = null;
      this.benchDragRingMat = null;
      this.benchDragVisualKind = null;
    }
    if (this.benchDragTargetRing) {
      this.disposeObject(this.benchDragTargetRing);
      this.scene.remove(this.benchDragTargetRing);
      this.benchDragTargetRing = null;
    }
  }

  public clearAll(): void {
    this.celebrate = false;
    this.showStagingRings(null);
    this.showIntentTether(null, null);
    this.clearBenchDragPreview();

    for (const v of this.unitViews.values()) {
      v.dispose();
    }
    this.unitViews.clear();
    this.unitGroups.clear();

    for (const w of this.webMeshes.values()) {
      this.disposeObject(w);
      this.scene.remove(w);
    }
    this.webMeshes.clear();

    for (const s of this.summonMeshes.values()) {
      this.disposeObject(s);
      this.scene.remove(s);
    }
    this.summonMeshes.clear();

    for (const tg of this.telegraphs.values()) {
      this.disposeObject(tg.group);
      this.scene.remove(tg.group);
    }
    this.telegraphs.clear();

    for (const p of this.projectiles) {
      this.disposeObject(p.mesh);
      this.scene.remove(p.mesh);
    }
    this.projectiles.length = 0;

    for (const b of this.bursts) {
      this.disposeObject(b.mesh);
      this.scene.remove(b.mesh);
    }
    this.bursts.length = 0;
  }

  private disposeObject(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (Array.isArray(m.material)) {
        m.material.forEach((mat) => mat.dispose());
      } else if (m.material) {
        m.material.dispose();
      }
    });
  }
}
