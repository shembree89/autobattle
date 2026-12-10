import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { createArenaDiorama, type ArenaDiorama, type ArenaThemeId } from './dioramas/arenaDiorama.ts';
import { createCourtyardDiorama, type CourtyardDiorama } from './dioramas/courtyardDiorama.ts';
import { createTavernDiorama, type TavernDiorama } from './dioramas/tavernDiorama.ts';
import { createWaystationDiorama, type WaystationDiorama } from './dioramas/waystationDiorama.ts';

export type DioramaKind = 'arena' | 'courtyard' | 'tavern' | 'waystation';

export class SceneManager {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;

  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly raycaster = new THREE.Raycaster();
  private readonly baseCamPos = new THREE.Vector3(0, 48, 92);
  private readonly lookTarget = new THREE.Vector3(0, 0, 2);

  private activeDioramaKind: DioramaKind | null = null;
  private activeArenaTheme: ArenaThemeId = 'act1_classic';
  private arena: ArenaDiorama | null = null;
  private courtyard: CourtyardDiorama | null = null;
  private tavern: TavernDiorama | null = null;
  private waystation: WaystationDiorama | null = null;
  private shakeIntensity = 0;

  constructor(private readonly container: HTMLElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0f1c);
    this.scene.fog = new THREE.FogExp2(0x0b0f1c, 0.0038);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    // ~28 deg low-angle HD-2D pitch
    this.camera = new THREE.PerspectiveCamera(40, w / h, 1, 400);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.lookTarget);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.buildLights();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.45, 0.4, 0.85);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    window.addEventListener('resize', this.onResize);
  }

  private buildLights(): void {
    const hemi = new THREE.HemisphereLight(0xffeacc, 0x242c47, 0.95);
    this.scene.add(hemi);

    // Key light on camera side (+z) so sprite fronts are warmly lit and shadows cast behind
    const dir = new THREE.DirectionalLight(0xffd8a0, 1.6);
    dir.position.set(25, 70, 60);
    dir.castShadow = true;
    dir.shadow.mapSize.set(2048, 2048);
    dir.shadow.camera.near = 10;
    dir.shadow.camera.far = 190;
    dir.shadow.camera.left = -70;
    dir.shadow.camera.right = 70;
    dir.shadow.camera.top = 45;
    dir.shadow.camera.bottom = -45;
    dir.shadow.bias = -0.0005;
    this.scene.add(dir);
  }

  public setArenaTheme(theme: ArenaThemeId): void {
    if (this.activeDioramaKind === 'arena' && this.activeArenaTheme === theme && this.arena) {
      return;
    }
    this.activeArenaTheme = theme;
    if (this.activeDioramaKind === 'arena') {
      this.clearDiorama();
      this.arena = createArenaDiorama(theme);
      this.scene.background = this.arena.background;
      this.scene.fog = new THREE.FogExp2(this.arena.background.getHex(), this.arena.fogDensity);
      this.scene.add(this.arena.group);
    }
  }

  public setDiorama(kind: DioramaKind, arenaTheme?: ArenaThemeId): void {
    const nextTheme = arenaTheme ?? this.activeArenaTheme;
    if (
      this.activeDioramaKind === kind &&
      (kind !== 'arena' || (this.activeArenaTheme === nextTheme && this.arena))
    ) {
      return;
    }
    this.clearDiorama();
    this.activeDioramaKind = kind;
    if (arenaTheme) this.activeArenaTheme = arenaTheme;

    if (kind === 'arena') {
      this.arena = createArenaDiorama(this.activeArenaTheme);
      this.scene.background = this.arena.background;
      this.scene.fog = new THREE.FogExp2(this.arena.background.getHex(), this.arena.fogDensity);
      this.scene.add(this.arena.group);
    } else if (kind === 'courtyard') {
      this.courtyard = createCourtyardDiorama();
      this.scene.background = this.courtyard.background;
      this.scene.fog = new THREE.FogExp2(0x2a1834, 0.0052);
      this.scene.add(this.courtyard.group);
    } else if (kind === 'tavern') {
      this.scene.background = new THREE.Color(0x1b120e);
      this.scene.fog = new THREE.FogExp2(0x1b120e, 0.0032);
      this.tavern = createTavernDiorama();
      this.scene.add(this.tavern.group);
    } else {
      this.scene.background = new THREE.Color(0x16141a);
      this.scene.fog = new THREE.FogExp2(0x16141a, 0.0032);
      this.waystation = createWaystationDiorama();
      this.scene.add(this.waystation.group);
    }
  }

  public getTavernDiorama(): TavernDiorama | null {
    return this.tavern;
  }

  public getWaystationDiorama(): WaystationDiorama | null {
    return this.waystation;
  }

  private clearDiorama(): void {
    if (this.arena) {
      this.scene.remove(this.arena.group);
      this.arena.dispose();
      this.arena = null;
    }
    if (this.courtyard) {
      this.scene.remove(this.courtyard.group);
      this.courtyard.dispose();
      this.courtyard = null;
    }
    if (this.tavern) {
      this.scene.remove(this.tavern.group);
      this.tavern.dispose();
      this.tavern = null;
    }
    if (this.waystation) {
      this.scene.remove(this.waystation.group);
      this.waystation.dispose();
      this.waystation = null;
    }
  }

  public setStagingVisual(active: boolean): void {
    this.arena?.setStagingVisual(active);
  }

  public shake(intensity: number, enabled = true): void {
    if (!enabled) return;
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  public update(dt: number): void {
    this.arena?.update(dt);
    this.courtyard?.update(dt);
    this.tavern?.update(dt);
    this.waystation?.update(dt);

    if (this.shakeIntensity > 0.001) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 3.5);
      this.camera.position.set(
        this.baseCamPos.x + (Math.random() - 0.5) * this.shakeIntensity * 2.5,
        this.baseCamPos.y + (Math.random() - 0.5) * this.shakeIntensity * 1.8,
        this.baseCamPos.z,
      );
    } else {
      this.camera.position.copy(this.baseCamPos);
    }
    this.camera.lookAt(this.lookTarget);
  }

  public render(): void {
    this.composer.render();
  }

  public worldToScreen(worldPos: THREE.Vector3): { x: number; y: number; visible: boolean } {
    const v = worldPos.clone().project(this.camera);
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    return {
      x: (v.x * 0.5 + 0.5) * w,
      y: (-v.y * 0.5 + 0.5) * h,
      visible: v.z < 1,
    };
  }

  public clientToNdc(clientX: number, clientY: number): THREE.Vector2 {
    const rect = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
  }

  public raycastFloor(ndc: THREE.Vector2): { x: number; z: number } | null {
    this.raycaster.setFromCamera(ndc, this.camera);
    const target = new THREE.Vector3();
    const hit = this.raycaster.ray.intersectPlane(this.floorPlane, target);
    if (!hit) return null;
    return { x: hit.x, z: hit.z };
  }

  public raycastUnits(ndc: THREE.Vector2, unitGroups: Map<string, THREE.Group>): string | null {
    this.raycaster.setFromCamera(ndc, this.camera);
    const roots = Array.from(unitGroups.values());
    const hits = this.raycaster.intersectObjects(roots, true);
    if (hits.length === 0) return null;

    let obj: THREE.Object3D | null = hits[0].object;
    while (obj) {
      if (typeof obj.userData?.unitId === 'string') {
        return obj.userData.unitId;
      }
      obj = obj.parent;
    }
    return null;
  }

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  };

  public dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.clearDiorama();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
