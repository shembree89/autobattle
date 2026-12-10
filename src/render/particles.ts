import * as THREE from 'three';

export class AtmosphericParticles {
  public readonly group = new THREE.Group();

  private readonly dustPoints: THREE.Points;
  private readonly dustPos: Float32Array;
  private readonly emberPoints: THREE.Points;
  private readonly emberPos: Float32Array;
  private readonly emberOrigin: Array<{ x: number; z: number }>;

  constructor(
    emberAnchors: Array<{ x: number; z: number }>,
    emberColor = 0xff8c24,
    dustColor = 0xf7efd8,
  ) {
    this.emberOrigin = emberAnchors;

    // 120 drifting pale pixel dust motes
    const dustCount = 120;
    this.dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      this.dustPos[i * 3] = (Math.random() - 0.5) * 120;
      this.dustPos[i * 3 + 1] = 1 + Math.random() * 18;
      this.dustPos[i * 3 + 2] = (Math.random() - 0.5) * 62;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3));
    this.dustPoints = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: dustColor,
        size: 0.35,
        transparent: true,
        opacity: 0.42,
      }),
    );
    this.group.add(this.dustPoints);

    // 60 rising additive embers/sparks near torches or arena features
    const emberCount = 60;
    this.emberPos = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      this.resetEmber(i, true);
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(this.emberPos, 3));
    this.emberPoints = new THREE.Points(
      emberGeo,
      new THREE.PointsMaterial({
        color: emberColor,
        size: 0.45,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.group.add(this.emberPoints);
  }

  private resetEmber(idx: number, randomHeight = false): void {
    const anchor = this.emberOrigin[idx % this.emberOrigin.length] ?? { x: 0, z: 0 };
    this.emberPos[idx * 3] = anchor.x + (Math.random() - 0.5) * 3;
    this.emberPos[idx * 3 + 1] = randomHeight ? 5 + Math.random() * 14 : 6.2;
    this.emberPos[idx * 3 + 2] = anchor.z + (Math.random() - 0.5) * 3;
  }

  public update(dt: number): void {
    const dCount = this.dustPos.length / 3;
    for (let i = 0; i < dCount; i++) {
      this.dustPos[i * 3] += Math.sin(i + this.dustPos[i * 3 + 1]) * dt * 0.6;
      this.dustPos[i * 3 + 1] += dt * 0.28;
      if (this.dustPos[i * 3 + 1] > 20) {
        this.dustPos[i * 3 + 1] = 1;
      }
    }
    this.dustPoints.geometry.attributes.position.needsUpdate = true;

    const eCount = this.emberPos.length / 3;
    for (let i = 0; i < eCount; i++) {
      this.emberPos[i * 3] += (Math.random() - 0.5) * dt * 2.2;
      this.emberPos[i * 3 + 1] += dt * (3.2 + (i % 4) * 0.6);
      if (this.emberPos[i * 3 + 1] > 21) {
        this.resetEmber(i, false);
      }
    }
    this.emberPoints.geometry.attributes.position.needsUpdate = true;
  }

  public dispose(): void {
    this.dustPoints.geometry.dispose();
    (this.dustPoints.material as THREE.Material).dispose();
    this.emberPoints.geometry.dispose();
    (this.emberPoints.material as THREE.Material).dispose();
  }
}
