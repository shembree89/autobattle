import * as THREE from 'three';
import { hasStatus } from '../sim/rules5e.ts';
import type { Unit, VisualKind } from '../sim/types.ts';
import { getSpriteSet, type Pose, type SpriteSet } from './spriteFactory.ts';

interface ShardQuad {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
}

function classRingColor(unit: Unit): number {
  if (unit.team === 'enemy') {
    return unit.isBoss ? 0xf59e0b : 0xef4444;
  }
  const map: Partial<Record<VisualKind, number>> = {
    barbarian: 0xf97316,
    bard: 0xf472b6,
    cleric: 0xfbbf24,
    druid: 0x4ade80,
    fighter: 0x60a5fa,
    monk: 0xf59e0b,
    paladin: 0xfef08a,
    ranger: 0x16a34a,
    rogue: 0x34d399,
    sorcerer: 0xef4444,
    warlock: 0xc026d3,
    wizard: 0xa78bfa,
  };
  return map[unit.visualKind] ?? 0x60a5fa;
}

export class UnitView {
  public readonly group: THREE.Group;
  public readonly spriteMesh: THREE.Mesh;
  public readonly height: number;

  private readonly sprites: SpriteSet;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly depthMaterial: THREE.MeshDepthMaterial;
  private readonly teamRing: THREE.Mesh;
  private readonly concHalo: THREE.Group;
  private readonly reactionPip: THREE.Mesh;
  private readonly reactionMat: THREE.MeshStandardMaterial;
  private readonly castRing: THREE.Mesh;
  private readonly auraRing: THREE.Mesh;
  private readonly bossSigilGroup: THREE.Group | null = null;
  private readonly shards: ShardQuad[] = [];

  private facingDir: 'left' | 'right';
  private attackTimer = 0;
  private hitFlash = 0;
  private lunge = 0;
  private deadFade = 0;
  private isTransparent = false;
  private phase = Math.random() * 6;
  private elapsed = 0;
  private currentTex: THREE.CanvasTexture | null = null;

  constructor(private readonly scene: THREE.Scene, unit: Unit) {
    this.sprites = getSpriteSet(unit.visualKind);
    this.facingDir = unit.team === 'hero' ? 'left' : 'right';

    const bossScale = unit.isBoss ? 1.15 : 1.0;
    const worldW = this.sprites.w * 0.3 * bossScale;
    const worldH = this.sprites.h * 0.3 * bossScale;
    this.height = worldH;

    this.group = new THREE.Group();
    this.group.userData.unitId = unit.id;

    const geo = new THREE.PlaneGeometry(worldW, worldH);
    geo.translate(0, worldH * 0.5, 0);

    const initTex = this.sprites.frames[this.facingDir].idle0;
    this.currentTex = initTex;

    this.material = new THREE.MeshStandardMaterial({
      map: initTex,
      alphaTest: 0.5,
      roughness: 0.95,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    this.depthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: initTex,
      alphaTest: 0.5,
    });

    this.spriteMesh = new THREE.Mesh(geo, this.material);
    this.spriteMesh.castShadow = true;
    this.spriteMesh.receiveShadow = false;
    this.spriteMesh.customDepthMaterial = this.depthMaterial;
    this.spriteMesh.userData.unitId = unit.id;
    this.group.add(this.spriteMesh);

    // Diegetic ground class/team ring
    this.teamRing = new THREE.Mesh(
      new THREE.RingGeometry(unit.radius * 0.85, unit.radius * 1.06, 24),
      new THREE.MeshBasicMaterial({
        color: classRingColor(unit),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    );
    this.teamRing.rotation.x = -Math.PI / 2;
    this.teamRing.position.y = 0.06;
    this.teamRing.userData.unitId = unit.id;
    this.group.add(this.teamRing);

    // Unique Rotating Boss Runic Pedestal & Crown Sigil
    if (unit.isBoss) {
      const bossColor =
        unit.bossKind === 'dreadlord'
          ? 0x34d399
          : unit.bossKind === 'archwarlord'
            ? 0xf97316
            : 0xf59e0b;
      const bossTrim =
        unit.bossKind === 'dreadlord'
          ? 0x7c3aed
          : unit.bossKind === 'archwarlord'
            ? 0xdc2626
            : 0xb91c1c;
      const sigil = new THREE.Group();
      sigil.position.y = 0.07;

      const outerRing = new THREE.Mesh(
        new THREE.RingGeometry(unit.radius * 1.24, unit.radius * 1.42, 32),
        new THREE.MeshBasicMaterial({
          color: bossColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78,
        }),
      );
      outerRing.rotation.x = -Math.PI / 2;
      sigil.add(outerRing);

      const spikeMat = new THREE.MeshBasicMaterial({
        color: bossTrim,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const arc = new THREE.Mesh(
          new THREE.RingGeometry(unit.radius * 1.42, unit.radius * 1.66, 4, 1, a, Math.PI / 10),
          spikeMat,
        );
        arc.rotation.x = -Math.PI / 2;
        sigil.add(arc);
      }
      this.group.add(sigil);
      this.bossSigilGroup = sigil;
    }

    // Reaction Diamond Pip (front-right of ring)
    this.reactionMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.4,
    });
    this.reactionPip = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), this.reactionMat);
    this.reactionPip.rotation.x = -Math.PI / 2;
    this.reactionPip.rotation.z = Math.PI / 4;
    this.reactionPip.position.set(unit.radius * 0.9, 0.09, unit.radius * 0.7);
    this.group.add(this.reactionPip);

    // Spinning purple Concentration halo (6 floating arc segments)
    this.concHalo = new THREE.Group();
    this.concHalo.position.y = 0.22;
    const segMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const seg = new THREE.Mesh(
        new THREE.RingGeometry(unit.radius * 1.15, unit.radius * 1.32, 6, 1, a, Math.PI / 5),
        segMat,
      );
      seg.rotation.x = -Math.PI / 2;
      this.concHalo.add(seg);
    }
    this.concHalo.visible = false;
    this.group.add(this.concHalo);

    // Cast windup ring
    this.castRing = new THREE.Mesh(
      new THREE.TorusGeometry(unit.radius * 1.18, 0.18, 6, 24),
      new THREE.MeshBasicMaterial({
        color: unit.team === 'hero' ? 0xfde047 : 0xff5252,
        transparent: true,
        opacity: 0,
      }),
    );
    this.castRing.rotation.x = Math.PI / 2;
    this.castRing.position.y = 0.14;
    this.group.add(this.castRing);

    // Status aura ring
    this.auraRing = new THREE.Mesh(
      new THREE.RingGeometry(unit.radius * 1.08, unit.radius * 1.34, 24),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      }),
    );
    this.auraRing.rotation.x = -Math.PI / 2;
    this.auraRing.position.y = 0.05;
    this.group.add(this.auraRing);

    this.group.position.set(unit.pos.x, 0, unit.pos.y);
    this.scene.add(this.group);
  }

  public triggerAttack(): void {
    this.attackTimer = 0.26;
    this.lunge = 1;
  }

  public triggerHit(): void {
    this.hitFlash = 1;
  }

  public shatterConcentration(): void {
    const origin = this.group.position;
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + Math.random() * 0.3;
      const quad = new THREE.Mesh(
        new THREE.PlaneGeometry(0.75, 0.75),
        new THREE.MeshBasicMaterial({ color: 0xd8b4fe, side: THREE.DoubleSide, transparent: true, opacity: 1 }),
      );
      quad.position.set(origin.x + Math.cos(angle) * 2.2, 1.4, origin.z + Math.sin(angle) * 2.2);
      this.scene.add(quad);
      this.shards.push({
        mesh: quad,
        vx: Math.cos(angle) * (8 + Math.random() * 5),
        vy: 5 + Math.random() * 5,
        vz: Math.sin(angle) * (8 + Math.random() * 5),
        age: 0,
      });
    }
  }

  public sync(unit: Unit, dt: number, isStaging: boolean, celebrate: boolean): void {
    this.elapsed += dt;
    const lerp = isStaging ? 1 : Math.min(1, dt * 16);
    this.group.position.x = THREE.MathUtils.lerp(this.group.position.x, unit.pos.x, lerp);
    this.group.position.z = THREE.MathUtils.lerp(this.group.position.z, unit.pos.y, lerp);

    // Facing via mirrored texture, never negative scale
    const cosF = Math.cos(unit.facing);
    if (cosF < -0.1) this.facingDir = 'left';
    else if (cosF > 0.1) this.facingDir = 'right';

    if (this.attackTimer > 0) this.attackTimer = Math.max(0, this.attackTimer - dt);

    // Determine Pose
    let pose: Pose = 'idle0';
    if (unit.state === 'downed' || unit.state === 'stable' || unit.state === 'dead') {
      pose = 'downed';
    } else if (unit.state === 'casting') {
      pose = 'cast';
    } else if (this.attackTimer > 0) {
      pose = 'attack';
    } else if (unit.state === 'moving') {
      pose = Math.floor((this.elapsed + this.phase) / 0.18) % 2 === 0 ? 'idle0' : 'idle1';
    } else {
      pose = Math.floor((this.elapsed + this.phase) / 0.5) % 2 === 0 ? 'idle0' : 'idle1';
    }

    const nextTex = this.sprites.frames[this.facingDir][pose];
    if (nextTex !== this.currentTex) {
      this.currentTex = nextTex;
      this.material.map = nextTex;
      this.depthMaterial.map = nextTex;
      this.material.needsUpdate = true;
    }

    // Bob, celebrate hop, and lunge
    let yOff = 0;
    if (celebrate && unit.team === 'hero' && unit.state !== 'downed' && unit.state !== 'dead') {
      yOff = Math.abs(Math.sin(this.elapsed * 7 + this.phase)) * 1.2;
    } else if (unit.state === 'moving') {
      yOff = Math.abs(Math.sin((this.elapsed + this.phase) * 14)) * 0.3;
    }

    if (this.lunge > 0) {
      this.lunge = Math.max(0, this.lunge - dt * 5);
      const amt = Math.sin(this.lunge * Math.PI) * 1.3;
      this.spriteMesh.position.x = Math.cos(unit.facing) * amt;
      this.spriteMesh.position.z = Math.sin(unit.facing) * amt;
    } else {
      this.spriteMesh.position.x = 0;
      this.spriteMesh.position.z = 0;
    }

    // Hit flash (white -> red decay)
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 4);
      this.material.emissive.setHex(this.hitFlash > 0.65 ? 0xffffff : 0xff2a2a);
      this.material.emissiveIntensity = this.hitFlash * 0.85;
    } else {
      this.material.emissiveIntensity = 0;
    }

    // Dead enemy sink & fade over 1.5s
    if (unit.state === 'dead' && unit.team === 'enemy') {
      if (!this.isTransparent) {
        this.isTransparent = true;
        this.material.transparent = true;
        this.material.needsUpdate = true;
      }
      this.deadFade = Math.min(1, this.deadFade + dt / 1.5);
      this.material.opacity = 1 - this.deadFade;
      this.spriteMesh.position.y = -this.deadFade * 1.5;
      this.group.visible = this.deadFade < 0.98;
    } else {
      this.spriteMesh.position.y = yOff;
      this.group.visible = true;
    }

    // Ground Indicators
    const alive = unit.state !== 'dead' && unit.state !== 'downed' && unit.state !== 'stable';
    if (this.bossSigilGroup) {
      this.bossSigilGroup.visible = alive;
      if (alive) {
        const isP2 = Boolean(unit.legendary?.phase2Triggered);
        this.bossSigilGroup.rotation.y += dt * (isP2 ? 1.85 : 0.75);
        const pulse = isP2 ? 1 + 0.08 * Math.sin(this.elapsed * 7) : 1 + 0.03 * Math.sin(this.elapsed * 3);
        this.bossSigilGroup.scale.setScalar(pulse);
      }
    }
    this.concHalo.visible = Boolean(unit.concentration && alive);
    if (this.concHalo.visible) {
      this.concHalo.rotation.y += dt * 2.2;
    }

    this.reactionPip.visible = alive;
    if (unit.reactionAvailable) {
      this.reactionMat.color.setHex(0xfbbf24);
      this.reactionMat.emissive.setHex(0xf59e0b);
      this.reactionMat.emissiveIntensity = 0.9;
    } else {
      this.reactionMat.color.setHex(0x374151);
      this.reactionMat.emissiveIntensity = 0;
    }

    const castMat = this.castRing.material as THREE.MeshBasicMaterial;
    if (unit.state === 'casting') {
      const pulse = 0.55 + 0.45 * Math.sin(this.elapsed * 16);
      castMat.opacity = 0.88;
      this.castRing.scale.setScalar(1 + pulse * 0.16);
    } else {
      castMat.opacity = 0;
    }

    const auraMat = this.auraRing.material as THREE.MeshBasicMaterial;
    if (hasStatus(unit, 'hasted')) {
      auraMat.color.setHex(0x38bdf8);
      auraMat.opacity = 0.6;
    } else if (hasStatus(unit, 'shielded')) {
      auraMat.color.setHex(0x60a5fa);
      auraMat.opacity = 0.72;
    } else if (hasStatus(unit, 'blessed') || hasStatus(unit, 'leadership')) {
      auraMat.color.setHex(0xfbbf24);
      auraMat.opacity = 0.45;
    } else if (hasStatus(unit, 'enraged')) {
      auraMat.color.setHex(0xff4500);
      auraMat.opacity = 0.65;
    } else {
      auraMat.opacity = 0;
    }

    // Step Concentration shatter shards
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.age += dt;
      const frac = s.age / 0.5;
      if (frac >= 1) {
        s.mesh.geometry.dispose();
        (s.mesh.material as THREE.Material).dispose();
        this.scene.remove(s.mesh);
        this.shards.splice(i, 1);
      } else {
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.vy -= 18 * dt;
        s.mesh.rotation.z += dt * 8;
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - frac;
      }
    }
  }

  public dispose(): void {
    this.scene.remove(this.group);
    for (const s of this.shards) {
      s.mesh.geometry.dispose();
      (s.mesh.material as THREE.Material).dispose();
      this.scene.remove(s.mesh);
    }
    this.shards.length = 0;
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
      else if (m.material) m.material.dispose();
    });
    this.depthMaterial.dispose();
  }
}
