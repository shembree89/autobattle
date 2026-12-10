import * as THREE from 'three';
import type { VisualKind } from '../sim/types.ts';

export type SpriteKind = VisualKind | 'spiritual_weapon';
export type Pose = 'idle0' | 'idle1' | 'attack' | 'cast' | 'downed';

export interface SpriteSet {
  w: number;
  h: number;
  frames: Record<'right' | 'left', Record<Pose, THREE.CanvasTexture>>;
  portrait: HTMLCanvasElement;
}

class PixelGrid {
  public readonly grid: (string | null)[];

  constructor(public readonly w: number, public readonly h: number) {
    this.grid = new Array<string | null>(w * h).fill(null);
  }

  public px(x: number, y: number, color: string): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.h) return;
    this.grid[iy * this.w + ix] = color;
  }

  public rect(x: number, y: number, rw: number, rh: number, color: string): void {
    for (let dy = 0; dy < rh; dy++) {
      for (let dx = 0; dx < rw; dx++) {
        this.px(x + dx, y + dy, color);
      }
    }
  }

  public toCanvas(outlineColor = '#140e0a'): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = this.w;
    canvas.height = this.h;
    const ctx = canvas.getContext('2d')!;

    // 1px dark outline pass on transparent pixels adjacent to opaque ones
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.grid[y * this.w + x] !== null) continue;
        const hasNeighbor =
          (x > 0 && this.grid[y * this.w + (x - 1)] !== null) ||
          (x < this.w - 1 && this.grid[y * this.w + (x + 1)] !== null) ||
          (y > 0 && this.grid[(y - 1) * this.w + x] !== null) ||
          (y < this.h - 1 && this.grid[(y + 1) * this.w + x] !== null);
        if (hasNeighbor) {
          ctx.fillStyle = outlineColor;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const c = this.grid[y * this.w + x];
        if (c) {
          ctx.fillStyle = c;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    return canvas;
  }
}

function paintSprite(kind: SpriteKind, p: PixelGrid, pose: Pose): void {
  const drop = pose === 'idle1' ? 1 : 0;
  const lunge = pose === 'attack' ? 1 : 0;
  const cast = pose === 'cast';

  const skinHero = '#f1c29b';
  const steel = '#b2c4d9';
  const darkSteel = '#5a6b82';
  const gold = '#f5c542';
  const wood = '#7c4d25';
  const boot = '#3b2616';

  switch (kind) {
    case 'fighter': {
      // Legs/Boots
      p.rect(8, 19, 3, 4, boot);
      p.rect(13, 19, 3, 4, boot);
      // Armor Torso & Blue Tabard
      p.rect(7 + lunge, 11 + drop, 10, 8, steel);
      p.rect(10 + lunge, 12 + drop, 4, 7, '#2563eb');
      p.rect(11 + lunge, 14 + drop, 2, 2, gold);
      // Visored Helm
      p.rect(8 + lunge, 4 + drop, 8, 7, steel);
      p.rect(10 + lunge, 3 + drop, 4, 1, '#dc2626'); // plume
      p.rect(10 + lunge, 7 + drop, 5, 2, '#1e293b'); // visor
      // Big Shield (left)
      p.rect(4 + lunge, 11 + drop, 4, 7, '#1d4ed8');
      p.rect(5 + lunge, 13 + drop, 2, 3, gold);
      // Sword (right)
      if (pose === 'attack') {
        p.rect(16, 13, 7, 2, '#e2e8f0');
        p.rect(15, 12, 1, 4, gold);
      } else if (cast) {
        p.rect(16, 5, 2, 8, '#e2e8f0');
        p.rect(15, 11, 4, 1, gold);
      } else {
        p.rect(17, 7 + drop, 2, 9, '#e2e8f0');
        p.rect(16, 14 + drop, 4, 1, gold);
      }
      break;
    }

    case 'cleric': {
      // White/Gold Robe
      p.rect(7 + lunge, 12 + drop, 10, 11, '#eef3ff');
      p.rect(10 + lunge, 12 + drop, 4, 10, gold);
      p.rect(8 + lunge, 21, 8, 2, '#94a3b8');
      // Head & Golden Halo
      p.rect(9 + lunge, 5 + drop, 6, 6, skinHero);
      p.rect(10 + lunge, 7 + drop, 1, 1, '#1e293b');
      p.rect(13 + lunge, 7 + drop, 1, 1, '#1e293b');
      p.rect(8 + lunge, 3 + drop, 8, 1, gold);
      // Holy Staff
      const sx = pose === 'attack' ? 18 : 17;
      p.rect(sx, (cast ? 4 : 7) + drop, 2, 14, wood);
      p.rect(sx - 1, (cast ? 2 : 5) + drop, 4, 3, '#ffe47a');
      if (cast) {
        p.rect(5, 8, 2, 2, '#ffe47a');
        p.rect(17, 2, 3, 2, '#ffffff');
      }
      break;
    }

    case 'rogue': {
      // Boots & dark legs
      p.rect(8, 19, 3, 4, '#1c1917');
      p.rect(13, 19, 3, 4, '#1c1917');
      // Dark Green Cloak & Tunic
      p.rect(7 + lunge, 11 + drop, 9, 8, '#1b4332');
      p.rect(9 + lunge, 12 + drop, 5, 6, '#2d6a4f');
      // Hooded Head
      p.rect(8 + lunge, 4 + drop, 8, 7, '#1b4332');
      p.rect(10 + lunge, 7 + drop, 5, 3, skinHero);
      p.px(13 + lunge, 8 + drop, '#111827');
      // Twin Daggers
      if (pose === 'attack') {
        p.rect(16, 12, 6, 2, '#cbd5e1');
        p.rect(15, 15, 5, 1, '#94a3b8');
      } else {
        p.rect(16 + lunge, 14 + drop, 4, 1, '#cbd5e1');
        p.rect(4 + lunge, 14 + drop, 3, 1, '#cbd5e1');
      }
      if (cast) {
        p.rect(6, 7, 2, 2, '#86efac');
        p.rect(17, 7, 2, 2, '#86efac');
      }
      break;
    }

    case 'wizard': {
      // Purple Robe
      p.rect(7 + lunge, 12 + drop, 10, 11, '#5b21b6');
      p.rect(10 + lunge, 13 + drop, 4, 9, '#7c3aed');
      p.rect(8 + lunge, 16 + drop, 8, 1, gold);
      // Head & Beard
      p.rect(9 + lunge, 7 + drop, 6, 5, skinHero);
      p.rect(10 + lunge, 10 + drop, 4, 3, '#e2e8f0');
      // Tall Pointed Hat
      p.rect(5 + lunge, 6 + drop, 14, 2, '#4c1d95');
      p.rect(8 + lunge, 3 + drop, 8, 3, '#4c1d95');
      p.rect(10 + lunge, 1 + drop, 4, 2, '#6d28d9');
      // Cyan Orb Staff
      const sx = pose === 'attack' ? 18 : 17;
      p.rect(sx, (cast ? 4 : 7) + drop, 1, 14, wood);
      p.rect(sx - 1, (cast ? 2 : 5) + drop, 3, 3, '#38bdf8');
      if (cast) {
        p.rect(5, 8, 2, 2, '#7dd3fc');
        p.rect(sx - 1, 2, 3, 3, '#bae6fd');
      }
      break;
    }

    case 'barbarian': {
      const skinBarb = '#d9956a';
      const furDark = '#6b4423';
      const furLight = '#a16207';
      const iron = '#475569';
      // Sturdy Boots & Fur Kilt
      p.rect(7, 19, 3, 4, boot);
      p.rect(13, 19, 3, 4, boot);
      p.rect(7 + lunge, 17 + drop, 9, 3, furDark);
      p.rect(10 + lunge, 17 + drop, 3, 2, '#d97706'); // bronze buckle
      // Bare Muscular Torso, Fur Mantle & Crimson War-Paint
      p.rect(6 + lunge, 11 + drop, 11, 6, skinBarb);
      p.rect(5 + lunge, 10 + drop, 5, 4, furDark);
      p.rect(6 + lunge, 10 + drop, 3, 2, furLight);
      p.rect(11 + lunge, 12 + drop, 4, 1, '#dc2626');
      p.rect(12 + lunge, 14 + drop, 3, 1, '#dc2626');
      // Head, Wild Beard & Horned Iron Helm
      p.rect(8 + lunge, 5 + drop, 7, 6, skinBarb);
      p.rect(8 + lunge, 4 + drop, 7, 3, iron);
      p.px(11 + lunge, 5 + drop, gold);
      p.rect(6 + lunge, 3 + drop, 2, 2, '#f8fafc'); // left horn
      p.px(5 + lunge, 2 + drop, '#f8fafc');
      p.rect(15 + lunge, 3 + drop, 2, 2, '#f8fafc'); // right horn
      p.px(17 + lunge, 2 + drop, '#f8fafc');
      p.px(13 + lunge, 7 + drop, '#1e293b');
      p.rect(9 + lunge, 9 + drop, 6, 2, '#451a03'); // wild beard
      // Giant Double-Headed Greataxe
      if (pose === 'attack') {
        p.rect(14, 13, 7, 2, wood);
        p.rect(18, 9, 4, 9, '#cbd5e1');
        p.rect(21, 10, 1, 7, '#f8fafc');
        p.px(20, 11, '#ef4444');
      } else if (cast) {
        p.rect(17, 6, 2, 13, wood);
        p.rect(15, 2, 6, 5, '#cbd5e1');
        p.rect(20, 3, 1, 3, '#f8fafc');
        p.rect(4, 7, 2, 2, '#ef4444');
        p.rect(16, 1, 2, 1, '#fca5a5');
      } else {
        p.rect(17, 7 + drop, 2, 14, wood);
        p.rect(15, 6 + drop, 6, 6, '#cbd5e1');
        p.rect(20, 7 + drop, 1, 4, '#f8fafc');
        p.rect(15, 7 + drop, 1, 4, '#94a3b8');
      }
      break;
    }

    case 'paladin': {
      const ivory = '#f1f5f9';
      const goldPlate = '#eab308';
      const radiant = '#fef08a';
      // Silver-Gold Greaves
      p.rect(8, 19, 3, 4, '#cbd5e1');
      p.rect(13, 19, 3, 4, '#cbd5e1');
      p.rect(8, 19, 3, 1, goldPlate);
      p.rect(13, 19, 3, 1, goldPlate);
      // Crimson Cape behind back
      p.rect(5 + lunge, 12 + drop, 3, 9, '#9f1239');
      // Ivory & Gold Plate Torso with Sunburst Crest
      p.rect(7 + lunge, 11 + drop, 10, 8, ivory);
      p.rect(6 + lunge, 11 + drop, 3, 3, goldPlate);
      p.rect(15 + lunge, 11 + drop, 3, 3, goldPlate);
      p.rect(10 + lunge, 12 + drop, 4, 6, goldPlate);
      p.rect(11 + lunge, 13 + drop, 2, 4, radiant);
      // Winged Golden Greathelm
      p.rect(8 + lunge, 4 + drop, 8, 7, goldPlate);
      p.rect(11 + lunge, 3 + drop, 2, 4, '#fef9c3');
      p.rect(6 + lunge, 3 + drop, 2, 3, '#f8fafc'); // left wing fin
      p.px(5 + lunge, 2 + drop, '#f8fafc');
      p.rect(16 + lunge, 3 + drop, 2, 3, '#f8fafc'); // right wing fin
      p.rect(10 + lunge, 7 + drop, 5, 2, '#1e293b');
      p.px(11 + lunge, 7 + drop, radiant);
      p.px(14 + lunge, 7 + drop, radiant);
      // Radiant Sun Shield (left)
      p.rect(3 + lunge, 11 + drop, 4, 8, '#f8fafc');
      p.rect(4 + lunge, 12 + drop, 2, 6, goldPlate);
      p.rect(3 + lunge, 14 + drop, 4, 2, goldPlate);
      // Golden Warhammer (right)
      if (pose === 'attack') {
        p.rect(15, 13, 5, 2, wood);
        p.rect(19, 10, 4, 7, '#facc15');
        p.rect(22, 11, 1, 5, '#ffffff');
      } else if (cast) {
        p.rect(18, 7, 2, 10, wood);
        p.rect(16, 3, 6, 4, radiant);
        p.rect(4, 6, 2, 2, radiant);
        p.rect(18, 1, 2, 2, '#ffffff');
      } else {
        p.rect(18, 8 + drop, 2, 12, wood);
        p.rect(16, 5 + drop, 6, 4, goldPlate);
        p.rect(17, 6 + drop, 4, 1, radiant);
      }
      break;
    }

    case 'bard': {
      const doublet = '#be185d';
      const teal = '#0d9488';
      const tealBright = '#14b8a6';
      // Cuffed Plum Boots
      p.rect(8, 19, 3, 4, '#3b0764');
      p.rect(13, 19, 3, 4, '#3b0764');
      p.rect(8, 19, 3, 1, '#f59e0b');
      p.rect(13, 19, 3, 1, '#f59e0b');
      // Flowing Teal Capelet
      p.rect(4 + lunge, 11 + drop, 4, 8, '#0f766e');
      p.rect(5 + lunge, 12 + drop, 2, 6, tealBright);
      // Magenta Doublet & Ruffled Collar
      p.rect(7 + lunge, 11 + drop, 10, 8, doublet);
      p.rect(9 + lunge, 11 + drop, 6, 2, '#fef3c7');
      p.px(12 + lunge, 14 + drop, gold);
      p.px(12 + lunge, 16 + drop, gold);
      p.rect(7 + lunge, 17 + drop, 10, 1, '#451a03');
      // Head & Jaunty Feathered Cavalier Hat
      p.rect(9 + lunge, 6 + drop, 6, 5, skinHero);
      p.px(11 + lunge, 8 + drop, '#1e293b');
      p.px(14 + lunge, 8 + drop, '#1e293b');
      p.rect(12 + lunge, 10 + drop, 2, 1, '#b45309');
      p.rect(5 + lunge, 5 + drop, 14, 2, teal); // wide brim
      p.rect(7 + lunge, 3 + drop, 9, 2, tealBright); // crown
      p.rect(8 + lunge, 4 + drop, 7, 1, gold); // hatband
      p.rect(4 + lunge, 2 + drop, 4, 2, '#fef3c7'); // sweeping plume
      p.rect(2 + lunge, 1 + drop, 3, 2, '#f9a8d4');
      // Lute & Rapier Flourish
      if (pose === 'attack') {
        p.rect(9, 14, 4, 4, '#d97706');
        p.rect(15, 12, 2, 3, gold);
        p.rect(16, 13, 7, 1, '#f8fafc');
      } else if (cast) {
        p.rect(14, 11 + drop, 5, 5, '#d97706');
        p.px(16, 13 + drop, '#451a03');
        p.rect(18, 7 + drop, 2, 5, '#78350f');
        p.rect(4, 7, 2, 2, '#fde047');
        p.px(5, 5, '#fde047');
        p.rect(19, 3, 2, 2, '#2dd4bf');
        p.px(20, 2, '#2dd4bf');
      } else {
        p.rect(13 + lunge, 13 + drop, 5, 5, '#d97706');
        p.rect(14 + lunge, 14 + drop, 3, 3, '#f59e0b');
        p.px(15 + lunge, 15 + drop, '#451a03');
        p.rect(17 + lunge, 9 + drop, 2, 5, '#78350f');
        p.rect(18 + lunge, 8 + drop, 2, 2, '#fef3c7');
      }
      break;
    }

    case 'druid': {
      const mossDark = '#166534';
      const mossMid = '#15803d';
      const bark = '#713f12';
      const antler = '#d6c7a9';
      // Moss-Green Robes & Leafy Bark Mantle
      p.rect(7 + lunge, 12 + drop, 10, 11, mossDark);
      p.rect(6 + lunge, 11 + drop, 12, 4, bark);
      p.rect(7 + lunge, 14 + drop, 10, 1, '#4ade80');
      p.rect(10 + lunge, 15 + drop, 4, 7, mossMid);
      p.rect(7 + lunge, 21, 10, 2, '#451a03');
      // Head, Leaf Wreath & Branching Stag Antlers
      p.rect(9 + lunge, 6 + drop, 6, 5, skinHero);
      p.px(11 + lunge, 8 + drop, '#14532d');
      p.px(14 + lunge, 8 + drop, '#14532d');
      p.rect(8 + lunge, 5 + drop, 8, 2, mossMid);
      p.px(10 + lunge, 5 + drop, '#4ade80');
      p.px(13 + lunge, 5 + drop, '#4ade80');
      p.rect(6 + lunge, 2 + drop, 2, 4, antler); // left antler
      p.px(5 + lunge, 1 + drop, '#fef3c7');
      p.px(8 + lunge, 2 + drop, '#fef3c7');
      p.rect(16 + lunge, 2 + drop, 2, 4, antler); // right antler
      p.px(18 + lunge, 1 + drop, '#fef3c7');
      p.px(15 + lunge, 2 + drop, '#fef3c7');
      // Gnarled Living-Wood Nature Staff
      const sx = pose === 'attack' ? 18 : 17;
      p.rect(sx, (cast ? 5 : 8) + drop, 2, 13, bark);
      p.px(sx + 2, (cast ? 6 : 9) + drop, bark);
      p.rect(sx - 1, (cast ? 2 : 5) + drop, 4, 3, '#22c55e');
      p.rect(sx, (cast ? 3 : 6) + drop, 2, 2, '#86efac');
      if (pose === 'attack') {
        p.rect(18, 12, 5, 2, '#22c55e');
        p.px(22, 11, '#86efac');
      } else if (cast) {
        p.rect(4, 8, 2, 2, '#4ade80');
        p.rect(17, 1, 3, 2, '#bbf7d0');
        p.px(5, 13, '#f9a8d4');
      }
      break;
    }

    case 'monk': {
      const saffron = '#f97316';
      const saffronShade = '#ea580c';
      const maroon = '#7f1d1d';
      // Wide Martial Stance Legs with Wrapped Shins
      p.rect(6, 18, 3, 5, maroon);
      p.rect(6, 20, 3, 2, '#e2e8f0');
      p.rect(14, 18, 3, 5, maroon);
      p.rect(14, 20, 3, 2, '#e2e8f0');
      p.rect(8, 17 + drop, 7, 3, saffronShade);
      // Saffron Gi, Maroon Sash & Prayer Beads
      p.rect(7 + lunge, 11 + drop, 9, 7, saffron);
      p.rect(11 + lunge, 11 + drop, 3, 5, saffronShade);
      p.rect(7 + lunge, 16 + drop, 9, 2, '#991b1b');
      p.rect(13 + lunge, 18 + drop, 2, 3, '#991b1b');
      p.px(9 + lunge, 11 + drop, '#78350f');
      p.px(11 + lunge, 12 + drop, '#78350f');
      p.px(13 + lunge, 11 + drop, '#78350f');
      // Head, Topknot & Fluttering Crimson Headband
      p.rect(8 + lunge, 5 + drop, 7, 6, skinHero);
      p.rect(9 + lunge, 4 + drop, 5, 2, '#1c1917');
      p.rect(10 + lunge, 2 + drop, 3, 2, '#1c1917');
      p.rect(8 + lunge, 6 + drop, 7, 1, '#dc2626');
      p.rect(5 + lunge, 6 + drop, 3, 1, '#dc2626');
      p.rect(4 + lunge, 7 + drop, 2, 1, '#ef4444');
      p.px(11 + lunge, 8 + drop, '#1e293b');
      p.px(14 + lunge, 8 + drop, '#1e293b');
      // Ki-Charged Martial Fists
      if (pose === 'attack') {
        p.rect(15, 12, 4, 2, skinHero);
        p.rect(18, 11, 2, 3, '#e2e8f0');
        p.rect(20, 10, 3, 5, '#38bdf8');
        p.rect(20, 11, 2, 3, '#fef08a');
      } else if (cast) {
        p.rect(4, 10, 3, 3, '#38bdf8');
        p.px(5, 11, '#ffffff');
        p.rect(17, 10, 3, 3, '#38bdf8');
        p.px(18, 11, '#ffffff');
        p.rect(10, 1, 3, 1, '#fef08a');
      } else {
        p.rect(5 + lunge, 13 + drop, 2, 2, skinHero);
        p.px(4 + lunge, 13 + drop, '#7dd3fc');
        p.rect(16 + lunge, 12 + drop, 3, 2, skinHero);
        p.rect(18 + lunge, 11 + drop, 2, 3, '#38bdf8');
        p.px(18 + lunge, 12 + drop, '#e0f2fe');
      }
      break;
    }

    case 'ranger': {
      const pine = '#15803d';
      const pineDark = '#14532d';
      const leather = '#92400e';
      // Woodland Boots & Buckskin Cuffs
      p.rect(8, 19, 3, 4, '#451a03');
      p.rect(13, 19, 3, 4, '#451a03');
      p.rect(8, 18, 3, 1, '#a8a29e');
      p.rect(13, 18, 3, 1, '#a8a29e');
      // Feathered Arrow Quiver slung on back
      p.rect(4 + lunge, 8 + drop, 3, 8, '#78350f');
      p.px(4 + lunge, 6 + drop, '#fef3c7');
      p.px(6 + lunge, 6 + drop, '#ef4444');
      p.px(5 + lunge, 7 + drop, '#fef3c7');
      // Pine Cloak Shoulders & Russet Leather Jerkin
      p.rect(6 + lunge, 11 + drop, 10, 3, pine);
      p.px(11 + lunge, 12 + drop, gold);
      p.rect(7 + lunge, 13 + drop, 9, 6, leather);
      p.px(9 + lunge, 13 + drop, '#451a03');
      p.px(11 + lunge, 15 + drop, '#451a03');
      p.px(13 + lunge, 17 + drop, '#451a03');
      // Forest-Green Ranger Hood
      p.rect(8 + lunge, 4 + drop, 8, 7, pine);
      p.rect(7 + lunge, 5 + drop, 2, 3, pineDark);
      p.rect(10 + lunge, 7 + drop, 5, 4, skinHero);
      p.px(13 + lunge, 8 + drop, '#1e293b');
      p.rect(9 + lunge, 10 + drop, 6, 1, '#78350f');
      // Recurve Longbow & Nocked Arrow
      p.rect(17 + lunge, 6 + drop, 2, 2, leather);
      p.rect(18 + lunge, 8 + drop, 2, 9, '#b45309');
      p.rect(17 + lunge, 17 + drop, 2, 2, leather);
      p.rect(16 + lunge, 8 + drop, 1, 9, '#e5e7eb');
      if (pose === 'attack') {
        p.rect(15, 12, 8, 1, '#fde68a');
        p.rect(21, 11, 2, 3, '#f8fafc');
      } else if (cast) {
        p.rect(15, 12 + drop, 7, 1, '#4ade80');
        p.rect(5, 5, 2, 2, '#facc15');
        p.rect(19, 4, 2, 2, '#4ade80');
      } else {
        p.rect(15 + lunge, 12 + drop, 6, 1, '#d6d3d1');
        p.px(21 + lunge, 12 + drop, '#f8fafc');
      }
      break;
    }

    case 'sorcerer': {
      const crimsonCoat = '#7f1d1d';
      const crimsonCollar = '#dc2626';
      const obsidian = '#1e1b2e';
      // Flowing Crimson & Obsidian Arcane Coat
      p.rect(7 + lunge, 12 + drop, 10, 11, crimsonCoat);
      p.rect(10 + lunge, 12 + drop, 4, 10, obsidian);
      p.rect(9 + lunge, 12 + drop, 1, 9, '#f59e0b');
      p.rect(14 + lunge, 12 + drop, 1, 9, '#f59e0b');
      // Dramatic High Flared Collar
      p.rect(6 + lunge, 8 + drop, 3, 5, crimsonCollar);
      p.rect(15 + lunge, 8 + drop, 3, 5, crimsonCollar);
      p.px(6 + lunge, 8 + drop, '#fbbf24');
      p.px(17 + lunge, 8 + drop, '#fbbf24');
      // Head, Glowing Amber Eyes & Windswept Flame-Tipped Hair
      p.rect(9 + lunge, 6 + drop, 6, 5, skinHero);
      p.px(10 + lunge, 8 + drop, '#fde047');
      p.px(13 + lunge, 8 + drop, '#fde047');
      p.rect(8 + lunge, 3 + drop, 8, 3, '#f1f5f9');
      p.rect(7 + lunge, 2 + drop, 3, 2, '#fb923c');
      p.rect(11 + lunge, 1 + drop, 3, 2, '#f97316');
      p.rect(14 + lunge, 2 + drop, 3, 2, '#fde047');
      // Bare Innate Fire-Blazing Hands (no staff)
      if (pose === 'attack') {
        p.rect(15, 12, 3, 2, skinHero);
        p.rect(18, 10, 5, 5, '#f97316');
        p.rect(19, 11, 3, 3, '#fef08a');
        p.px(20, 12, '#ffffff');
      } else if (cast) {
        p.rect(3, 6, 3, 5, '#f97316');
        p.rect(4, 7, 1, 3, '#fef08a');
        p.rect(18, 5, 4, 6, '#ef4444');
        p.rect(19, 6, 2, 4, '#fef08a');
        p.rect(11, 0, 2, 2, '#fef08a');
      } else {
        p.rect(4 + lunge, 12 + drop, 3, 3, '#f97316');
        p.px(5 + lunge, 13 + drop, '#fef08a');
        p.rect(17 + lunge, 10 + drop, 4, 4, '#f97316');
        p.rect(18 + lunge, 11 + drop, 2, 2, '#fef08a');
        p.px(18 + lunge, 9 + drop, '#ef4444');
      }
      break;
    }

    case 'warlock': {
      const indigo = '#1e1b4b';
      const abyss = '#0f172a';
      const eldritchPink = '#d946ef';
      const eldritchLime = '#a3e635';
      // Midnight Occultist Robe & Rune Stole
      p.rect(7 + lunge, 12 + drop, 10, 11, indigo);
      p.rect(6 + lunge, 11 + drop, 12, 3, abyss);
      p.rect(10 + lunge, 12 + drop, 4, 10, '#581c87');
      p.px(11 + lunge, 14 + drop, eldritchPink);
      p.px(12 + lunge, 16 + drop, eldritchLime);
      p.px(11 + lunge, 18 + drop, eldritchPink);
      // Horned Shadow Cowl & Glowing Eldritch Eyes
      p.rect(8 + lunge, 4 + drop, 8, 7, abyss);
      p.rect(8 + lunge, 4 + drop, 8, 1, '#7e22ce');
      p.rect(7 + lunge, 2 + drop, 2, 3, '#4c1d95'); // left pact horn
      p.px(6 + lunge, 1 + drop, '#a855f7');
      p.rect(15 + lunge, 2 + drop, 2, 3, '#4c1d95'); // right pact horn
      p.px(17 + lunge, 1 + drop, '#a855f7');
      p.rect(10 + lunge, 7 + drop, 5, 3, '#020617');
      p.px(11 + lunge, 8 + drop, eldritchLime);
      p.px(14 + lunge, 8 + drop, eldritchLime);
      // Levitating Pact Grimoire (left)
      p.rect(3 + lunge, 11 + drop, 4, 4, '#701a75');
      p.rect(4 + lunge, 12 + drop, 2, 2, '#f0abfc');
      p.px(4 + lunge, 16 + drop, eldritchLime);
      // Eldritch Rod & Pact Blast (right)
      if (pose === 'attack') {
        p.rect(16, 12, 2, 6, '#334155');
        p.rect(18, 11, 5, 3, eldritchPink);
        p.rect(19, 12, 4, 1, eldritchLime);
      } else if (cast) {
        p.rect(17, 5, 2, 14, '#1e293b');
        p.rect(16, 2, 4, 4, eldritchPink);
        p.rect(17, 3, 2, 2, eldritchLime);
        p.rect(4, 6, 2, 2, eldritchLime);
        p.rect(19, 8, 2, 2, '#f0abfc');
      } else {
        p.rect(18, 8 + drop, 1, 13, '#334155');
        p.rect(17, 6 + drop, 3, 2, '#581c87');
        p.rect(17, 4 + drop, 3, 3, eldritchPink);
        p.px(18, 5 + drop, eldritchLime);
      }
      break;
    }

    case 'goblin_bruiser': {
      const gob = '#5a9e38';
      p.rect(8, 19, 3, 4, boot);
      p.rect(13, 19, 3, 4, boot);
      p.rect(8 + lunge, 12 + drop, 8, 7, '#6b4423');
      p.rect(8 + lunge, 6 + drop, 8, 6, gob);
      p.rect(5 + lunge, 8 + drop, 3, 2, gob); // left ear
      p.rect(16 + lunge, 8 + drop, 3, 2, gob); // right ear
      p.px(13 + lunge, 8 + drop, '#fde047');
      // Club
      p.rect(16 + lunge, (pose === 'attack' ? 12 : 9) + drop, 5, 3, wood);
      break;
    }

    case 'goblin_archer': {
      const gob = '#62a83e';
      p.rect(8, 19, 3, 4, boot);
      p.rect(13, 19, 3, 4, boot);
      p.rect(8 + lunge, 12 + drop, 8, 7, '#3f5232');
      p.rect(8 + lunge, 6 + drop, 8, 6, gob);
      p.rect(5 + lunge, 8 + drop, 3, 2, gob);
      p.rect(16 + lunge, 8 + drop, 3, 2, gob);
      p.px(13 + lunge, 8 + drop, '#fde047');
      // Bow arc
      p.rect(16 + lunge, 9 + drop, 2, 8, wood);
      p.px(15 + lunge, 10 + drop, wood);
      p.px(15 + lunge, 15 + drop, wood);
      p.rect(14 + lunge, 13 + drop, 5, 1, '#e2e8f0');
      break;
    }

    case 'goblin_shaman': {
      const gob = '#4e8a30';
      p.rect(8 + lunge, 12 + drop, 8, 11, '#4a254f');
      p.rect(8 + lunge, 6 + drop, 8, 6, gob);
      p.rect(5 + lunge, 8 + drop, 3, 2, gob);
      p.rect(16 + lunge, 8 + drop, 3, 2, gob);
      // Feather crown
      p.rect(9 + lunge, 3 + drop, 2, 3, '#ef4444');
      p.rect(13 + lunge, 3 + drop, 2, 3, '#fbbf24');
      // Green skull staff
      p.rect(17, (cast ? 4 : 8) + drop, 1, 13, wood);
      p.rect(16, (cast ? 2 : 6) + drop, 3, 3, '#4ade80');
      break;
    }

    case 'hobgoblin_captain': {
      const skin = '#c2410c';
      p.rect(11, 25, 4, 6, boot);
      p.rect(17, 25, 4, 6, boot);
      // Heavy Plate
      p.rect(10 + lunge, 14 + drop, 12, 11, darkSteel);
      p.rect(12 + lunge, 15 + drop, 8, 5, '#7f1d1d');
      // Helmet + Crimson Plume
      p.rect(11 + lunge, 6 + drop, 10, 8, skin);
      p.rect(10 + lunge, 5 + drop, 12, 4, darkSteel);
      p.rect(12 + lunge, 2 + drop, 6, 3, '#dc2626');
      // Round Shield
      p.rect(6 + lunge, 15 + drop, 5, 8, '#334155');
      p.rect(7 + lunge, 17 + drop, 3, 4, gold);
      // Long Spear
      if (pose === 'attack') {
        p.rect(18, 17, 13, 2, wood);
        p.rect(28, 16, 4, 4, '#e2e8f0');
      } else {
        p.rect(22, 9 + drop, 2, 18, wood);
        p.rect(21, 5 + drop, 4, 4, '#e2e8f0');
      }
      break;
    }

    case 'bugbear_warchief': {
      const fur = '#6e472b';
      const armor = '#3b2b20';
      // Hulking 40x40 frame
      p.rect(12, 31, 6, 8, boot);
      p.rect(22, 31, 6, 8, boot);
      p.rect(9 + lunge, 16 + drop, 22, 16, armor);
      p.rect(11 + lunge, 18 + drop, 18, 6, '#7f1d1d');
      p.rect(12 + lunge, 7 + drop, 16, 10, fur);
      // Horned Helm
      p.rect(11 + lunge, 6 + drop, 18, 5, darkSteel);
      p.rect(7 + lunge, 3 + drop, 4, 5, '#e5e7eb');
      p.rect(29 + lunge, 3 + drop, 4, 5, '#e5e7eb');
      p.rect(20 + lunge, 12 + drop, 3, 2, '#ef4444');
      // Spiked Morningstar
      const mx = pose === 'attack' ? 32 : 30;
      p.rect(mx, (cast ? 8 : 14) + drop, 3, 16, wood);
      p.rect(mx - 2, (cast ? 3 : 8) + drop, 7, 7, steel);
      break;
    }

    case 'dire_wolf': {
      const fur = '#4b5563';
      const dark = '#1f2937';
      // Quadruped 32x32
      p.rect(7, 24, 3, 6, dark);
      p.rect(11, 24, 3, 6, dark);
      p.rect(19, 24, 3, 6, dark);
      p.rect(23, 24, 3, 6, dark);
      p.rect(7 + lunge, 16 + drop, 18, 8, fur);
      p.rect(3 + lunge, 15 + drop, 5, 3, dark); // tail
      // Head & Snout
      p.rect(21 + lunge, 11 + drop, 7, 7, fur);
      p.rect(26 + lunge, 14 + drop, 5, 4, dark);
      p.rect(22 + lunge, 8 + drop, 2, 3, dark); // ear
      p.px(26 + lunge, 13 + drop, '#ef4444'); // eye
      break;
    }

    case 'skeleton_warrior': {
      const bone = '#e5e0d0';
      const rib = '#9ca3af';
      p.rect(9, 19, 2, 4, bone);
      p.rect(13, 19, 2, 4, bone);
      p.rect(8 + lunge, 12 + drop, 8, 7, rib);
      p.rect(10 + lunge, 13 + drop, 4, 5, bone);
      p.rect(9 + lunge, 5 + drop, 6, 6, bone);
      p.px(10 + lunge, 7 + drop, '#111827');
      p.px(13 + lunge, 7 + drop, '#111827');
      p.rect(4 + lunge, 11 + drop, 4, 7, '#64748b'); // rusted shield
      p.rect(16 + lunge, (pose === 'attack' ? 12 : 8) + drop, pose === 'attack' ? 6 : 2, pose === 'attack' ? 2 : 9, '#cbd5e1');
      break;
    }

    case 'skeleton_archer': {
      const bone = '#e5e0d0';
      p.rect(9, 19, 2, 4, bone);
      p.rect(13, 19, 2, 4, bone);
      p.rect(8 + lunge, 11 + drop, 8, 8, '#334155'); // tattered hood/cloak
      p.rect(9 + lunge, 5 + drop, 6, 6, bone);
      p.rect(8 + lunge, 4 + drop, 8, 2, '#1e293b');
      p.px(11 + lunge, 7 + drop, '#38bdf8');
      p.px(13 + lunge, 7 + drop, '#38bdf8');
      p.rect(16 + lunge, 9 + drop, 2, 8, '#d6cfc2'); // bone bow
      p.rect(14 + lunge, 13 + drop, 6, 1, '#93c5fd');
      break;
    }

    case 'bandit_raider': {
      p.rect(8, 19, 3, 4, '#292524');
      p.rect(13, 19, 3, 4, '#292524');
      p.rect(7 + lunge, 11 + drop, 10, 8, '#57534e'); // leather coat
      p.rect(9 + lunge, 12 + drop, 6, 5, '#991b1b'); // crimson scarf/vest
      p.rect(8 + lunge, 5 + drop, 8, 6, '#e2b48d');
      p.rect(8 + lunge, 8 + drop, 8, 3, '#7f1d1d'); // crimson mask
      p.rect(8 + lunge, 4 + drop, 8, 2, '#1c1917'); // cap
      p.px(13 + lunge, 7 + drop, '#111827');
      p.rect(16 + lunge, (pose === 'attack' ? 12 : 9) + drop, pose === 'attack' ? 6 : 2, pose === 'attack' ? 2 : 8, '#d1d5db');
      break;
    }

    case 'cultist_mage': {
      p.rect(7 + lunge, 11 + drop, 10, 12, '#450a0a'); // dark crimson robe
      p.rect(10 + lunge, 12 + drop, 4, 10, '#7f1d1d');
      p.rect(8 + lunge, 4 + drop, 8, 7, '#3b0764'); // hooded cowl
      p.rect(10 + lunge, 7 + drop, 4, 3, '#0f172a');
      p.px(11 + lunge, 8 + drop, '#f43f5e');
      p.px(13 + lunge, 8 + drop, '#f43f5e');
      const sx = pose === 'attack' ? 18 : 17;
      p.rect(sx, (cast ? 4 : 7) + drop, 1, 14, '#1c1917');
      p.rect(sx - 1, (cast ? 2 : 5) + drop, 3, 3, '#c084fc');
      break;
    }

    case 'orc_berserker': {
      const skin = '#4d7c3f';
      p.rect(10, 25, 4, 6, boot);
      p.rect(18, 25, 4, 6, boot);
      p.rect(8 + lunge, 13 + drop, 16, 12, '#57361e');
      p.rect(10 + lunge, 15 + drop, 12, 6, skin);
      p.rect(11 + lunge, 5 + drop, 10, 8, skin);
      p.rect(12 + lunge, 11 + drop, 2, 2, '#fef9c3'); // tusks
      p.rect(18 + lunge, 11 + drop, 2, 2, '#fef9c3');
      p.px(17 + lunge, 8 + drop, '#ef4444');
      // Greataxe
      const ax = pose === 'attack' ? 23 : 22;
      p.rect(ax, 8 + drop, 2, 18, wood);
      p.rect(ax + 1, 7 + drop, 6, 7, '#cbd5e1');
      break;
    }

    case 'gnoll_hunter': {
      const fur = '#a16207';
      const spot = '#451a03';
      p.rect(10, 25, 4, 6, spot);
      p.rect(18, 25, 4, 6, spot);
      p.rect(9 + lunge, 13 + drop, 14, 12, '#713f12');
      p.rect(11 + lunge, 15 + drop, 4, 4, spot);
      p.rect(10 + lunge, 6 + drop, 11, 7, fur); // hyena head
      p.rect(19 + lunge, 9 + drop, 5, 4, spot); // snout
      p.rect(11 + lunge, 3 + drop, 3, 3, fur); // ear
      p.px(18 + lunge, 8 + drop, '#facc15');
      // Jagged Spear
      p.rect(21 + lunge, (pose === 'attack' ? 14 : 9) + drop, pose === 'attack' ? 9 : 2, pose === 'attack' ? 2 : 16, wood);
      p.rect(pose === 'attack' ? 28 : 20, pose === 'attack' ? 13 : 6 + drop, 4, 4, '#d1d5db');
      break;
    }

    case 'giant_spider': {
      const body = '#312e81';
      const dark = '#1e1b4b';
      // 8 Arachnid legs (32x32)
      p.rect(4, 19, 5, 2, dark);
      p.rect(3, 21, 2, 6, dark);
      p.rect(7, 21, 2, 7, dark);
      p.rect(23, 19, 5, 2, dark);
      p.rect(27, 21, 2, 6, dark);
      p.rect(22, 21, 2, 7, dark);
      // Abdomen & Thorax
      p.rect(6 + lunge, 12 + drop, 12, 10, body);
      p.rect(9 + lunge, 14 + drop, 5, 4, '#7c3aed'); // venom mark
      p.rect(17 + lunge, 15 + drop, 9, 8, dark);
      // Glowing red spider eyes & fangs
      p.px(23 + lunge, 17 + drop, '#ef4444');
      p.px(25 + lunge, 17 + drop, '#ef4444');
      p.px(24 + lunge, 19 + drop, '#ef4444');
      p.rect(25 + lunge, 21 + drop, 2, 3, '#4ade80'); // venom fangs
      break;
    }

    case 'undead_knight': {
      const iron = '#334155';
      const trim = '#0f172a';
      p.rect(10, 25, 4, 6, trim);
      p.rect(18, 25, 4, 6, trim);
      p.rect(9 + lunge, 13 + drop, 14, 12, iron);
      p.rect(12 + lunge, 14 + drop, 8, 10, '#1e1b4b');
      p.rect(11 + lunge, 5 + drop, 10, 8, iron);
      p.rect(13 + lunge, 8 + drop, 6, 2, '#22d3ee'); // spectral cyan visor
      p.rect(9 + lunge, 3 + drop, 2, 4, '#cbd5e1'); // helm horns
      p.rect(21 + lunge, 3 + drop, 2, 4, '#cbd5e1');
      // Runeblade
      if (pose === 'attack') {
        p.rect(21, 15, 10, 3, '#94a3b8');
        p.rect(23, 16, 7, 1, '#38bdf8');
      } else {
        p.rect(23, 6 + drop, 3, 17, '#94a3b8');
        p.rect(24, 7 + drop, 1, 13, '#38bdf8');
      }
      break;
    }

    case 'stone_golem': {
      const rock = '#57534e';
      const crack = '#292524';
      const core = '#f59e0b';
      // Hulking 40x40 stone/ogre titan
      p.rect(10, 30, 7, 9, crack);
      p.rect(23, 30, 7, 9, crack);
      p.rect(7 + lunge, 14 + drop, 26, 17, rock);
      p.rect(16 + lunge, 19 + drop, 8, 6, core); // glowing rune core
      p.rect(13 + lunge, 6 + drop, 14, 9, rock);
      p.rect(16 + lunge, 9 + drop, 3, 2, '#fbbf24');
      p.rect(22 + lunge, 9 + drop, 3, 2, '#fbbf24');
      // Massive stone fists
      p.rect(3 + lunge, 16 + drop, 5, 13, crack);
      p.rect(32 + lunge, (pose === 'attack' ? 12 : 16) + drop, 6, 13, crack);
      break;
    }

    case 'fiend_warden': {
      const crimson = '#991b1b';
      const obsidian = '#18181b';
      const flame = '#f97316';
      // Wings (40x40)
      p.rect(2 + lunge, 8 + drop, 8, 15, '#450a0a');
      p.rect(30 + lunge, 8 + drop, 8, 15, '#450a0a');
      p.rect(12, 31, 6, 8, obsidian);
      p.rect(22, 31, 6, 8, obsidian);
      p.rect(10 + lunge, 15 + drop, 20, 16, obsidian);
      p.rect(13 + lunge, 17 + drop, 14, 10, crimson);
      p.rect(13 + lunge, 7 + drop, 14, 9, crimson);
      // Curved Demon Horns
      p.rect(9 + lunge, 2 + drop, 4, 6, '#18181b');
      p.rect(27 + lunge, 2 + drop, 4, 6, '#18181b');
      p.rect(16 + lunge, 11 + drop, 3, 2, '#fde047');
      p.rect(22 + lunge, 11 + drop, 3, 2, '#fde047');
      // Flaming Greatsword
      const fx = pose === 'attack' ? 32 : 31;
      p.rect(fx, (cast ? 4 : 9) + drop, 3, 21, flame);
      p.rect(fx + 1, (cast ? 5 : 10) + drop, 1, 17, '#fef08a');
      break;
    }

    case 'boss_warchief': {
      // Towering 48x48 Act 1 Boss: Krag-Maw, Warband Tyrant with war-banner, wolf-pelt cloak, horned iron helm & giant spiked morningstar
      const fur = '#5c341d';
      const darkFur = '#3b1f10';
      const pelt = '#78716c';
      const iron = '#475569';
      const crimson = '#b91c1c';
      const bone = '#f5f0dc';
      // Crimson War-Banner rising behind shoulders
      p.rect(11 + lunge, 1 + drop, 2, 22, '#78350f');
      p.rect(3 + lunge, 2 + drop, 9, 11, crimson);
      p.rect(5 + lunge, 5 + drop, 5, 4, bone); // banner skull
      // Massive legs & armored boots
      p.rect(13, 35, 7, 11, darkFur);
      p.rect(28, 35, 7, 11, darkFur);
      p.rect(12, 41, 9, 5, iron);
      p.rect(27, 41, 9, 5, iron);
      // Wolf-pelt mantle & broad hulking torso
      p.rect(9 + lunge, 16 + drop, 30, 20, fur);
      p.rect(7 + lunge, 14 + drop, 34, 7, pelt);
      // Skull pauldrons
      p.rect(5 + lunge, 13 + drop, 7, 7, bone);
      p.rect(36 + lunge, 13 + drop, 7, 7, bone);
      // Iron breastplate harness & crimson sash
      p.rect(14 + lunge, 19 + drop, 20, 14, iron);
      p.rect(15 + lunge, 25 + drop, 18, 4, crimson);
      p.rect(21 + lunge, 24 + drop, 6, 6, gold);
      // Horned War-Chief Head
      p.rect(16 + lunge, 6 + drop, 16, 11, fur);
      p.rect(15 + lunge, 5 + drop, 18, 4, iron);
      p.rect(10 + lunge, 2 + drop, 5, 6, bone); // left horn
      p.rect(33 + lunge, 2 + drop, 5, 6, bone); // right horn
      // Glowing crimson war-eyes & tusks
      p.rect(19 + lunge, 10 + drop, 3, 2, '#ef4444');
      p.rect(26 + lunge, 10 + drop, 3, 2, '#ef4444');
      p.rect(19 + lunge, 14 + drop, 2, 3, bone);
      p.rect(27 + lunge, 14 + drop, 2, 3, bone);
      // Giant Spiked Morningstar
      const wx = pose === 'attack' ? 39 : 38;
      const wy = cast ? 3 : 10;
      p.rect(wx, wy + drop, 3, 26, '#78350f');
      p.rect(wx - 4, wy - 2 + drop, 10, 9, '#94a3b8');
      p.rect(wx - 6, wy + 1 + drop, 14, 3, '#e2e8f0');
      p.rect(wx - 1, wy - 4 + drop, 4, 13, '#e2e8f0');
      break;
    }

    case 'boss_dreadlord': {
      // Towering 48x48 Act 2 Boss: Malakor, Ossuary Lich-Sovereign with floating bone crown, spectral violet robe, emerald phylactery & giant soul-scythe
      const cloak = '#2e1065';
      const darkCloak = '#170736';
      const bone = '#e7e5e4';
      const soul = '#34d399';
      const brightSoul = '#a7f3d0';
      const steel = '#64748b';
      // Floating Spectral Crown
      p.rect(17 + lunge, 1 + drop, 14, 3, gold);
      p.rect(17 + lunge, 0 + drop, 2, 3, soul);
      p.rect(23 + lunge, 0 + drop, 2, 3, soul);
      p.rect(29 + lunge, 0 + drop, 2, 3, soul);
      // Flowing Tattered Royal Cloak & Floating Lower Shroud
      p.rect(10 + lunge, 16 + drop, 28, 28, darkCloak);
      p.rect(13 + lunge, 18 + drop, 22, 24, cloak);
      // Spectral misty hem
      p.rect(11 + lunge, 42 + drop, 5, 4, soul);
      p.rect(21 + lunge, 43 + drop, 6, 4, soul);
      p.rect(32 + lunge, 42 + drop, 5, 4, soul);
      // Ribbed Obsidian Plate & Glowing Emerald Phylactery Core
      p.rect(15 + lunge, 18 + drop, 18, 15, '#1e1b4b');
      p.rect(19 + lunge, 20 + drop, 10, 9, soul);
      p.rect(22 + lunge, 22 + drop, 4, 5, brightSoul);
      // Spiked Skeletal Pauldrons
      p.rect(7 + lunge, 14 + drop, 9, 8, steel);
      p.rect(32 + lunge, 14 + drop, 9, 8, steel);
      p.rect(6 + lunge, 11 + drop, 3, 5, bone);
      p.rect(39 + lunge, 11 + drop, 3, 5, bone);
      // Skull Visage with blazing soul eyes
      p.rect(17 + lunge, 6 + drop, 14, 11, bone);
      p.rect(19 + lunge, 9 + drop, 3, 3, soul);
      p.rect(26 + lunge, 9 + drop, 3, 3, soul);
      p.rect(20 + lunge, 14 + drop, 8, 2, '#1e293b');
      // Towering Soulreaver Scythe-Halberd
      const sx = pose === 'attack' ? 39 : 37;
      const sy = cast ? 2 : 7;
      p.rect(sx, sy + drop, 3, 34, '#334155');
      p.rect(sx - 13, sy + drop, 16, 4, soul);
      p.rect(sx - 15, sy + 3 + drop, 10, 4, brightSoul);
      p.rect(sx - 16, sy + 6 + drop, 5, 4, soul);
      break;
    }

    case 'boss_archwarlord': {
      // Colossal 48x48 Act 3 Final Boss: Ignis-Vael, Obsidian Fiend Emperor with sweeping demon wings, molten crown, magma-veined obsidian plate & blazing greatsword
      const obsidian = '#18181b';
      const crimson = '#991b1b';
      const darkWing = '#450a0a';
      const magma = '#f97316';
      const blaze = '#fef08a';
      // Sweeping Abyssal Demon Wings
      p.rect(1 + lunge, 7 + drop, 11, 22, darkWing);
      p.rect(36 + lunge, 7 + drop, 11, 22, darkWing);
      p.rect(2 + lunge, 9 + drop, 3, 17, crimson);
      p.rect(43 + lunge, 9 + drop, 3, 17, crimson);
      // Armored Legs & Obsidian Greaves
      p.rect(14, 34, 7, 12, obsidian);
      p.rect(27, 34, 7, 12, obsidian);
      p.rect(16, 37, 2, 7, magma);
      p.rect(30, 37, 2, 7, magma);
      // Colossal Obsidian & Magma Chestplate
      p.rect(11 + lunge, 16 + drop, 26, 20, obsidian);
      p.rect(14 + lunge, 18 + drop, 20, 14, crimson);
      p.rect(20 + lunge, 20 + drop, 8, 10, magma); // furnace core
      p.rect(22 + lunge, 22 + drop, 4, 6, blaze);
      // Horned Emperor Helm & Blazing Crown
      p.rect(15 + lunge, 6 + drop, 18, 11, crimson);
      p.rect(10 + lunge, 1 + drop, 5, 8, obsidian);
      p.rect(33 + lunge, 1 + drop, 5, 8, obsidian);
      p.rect(18 + lunge, 3 + drop, 12, 3, magma);
      p.rect(19 + lunge, 1 + drop, 2, 3, blaze);
      p.rect(23 + lunge, 0 + drop, 2, 4, blaze);
      p.rect(27 + lunge, 1 + drop, 2, 3, blaze);
      // Blazing Eyes
      p.rect(18 + lunge, 10 + drop, 4, 2, blaze);
      p.rect(26 + lunge, 10 + drop, 4, 2, blaze);
      // Towering Shatterspire Hellfire Greatsword
      const fx = pose === 'attack' ? 39 : 37;
      const fy = cast ? 2 : 8;
      p.rect(fx - 2, fy + 22 + drop, 8, 3, gold); // crossguard
      p.rect(fx + 1, fy + 25 + drop, 2, 7, obsidian); // hilt
      p.rect(fx, fy + drop, 4, 22, magma);
      p.rect(fx + 1, fy + 2 + drop, 2, 18, blaze);
      break;
    }

    case 'spiritual_weapon': {
      // 16x16 floating gold mace
      p.rect(7, 8, 2, 6, gold);
      p.rect(4, 3, 8, 5, '#ffe47a');
      p.rect(6, 2, 4, 7, '#ffffff');
      break;
    }
  }
}

function mirrorCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const dst = document.createElement('canvas');
  dst.width = src.width;
  dst.height = src.height;
  const ctx = dst.getContext('2d')!;
  ctx.translate(src.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  return dst;
}

function makeDownedCanvas(idleCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const dst = document.createElement('canvas');
  dst.width = idleCanvas.width;
  dst.height = idleCanvas.height;
  const ctx = dst.getContext('2d')!;
  ctx.translate(dst.width * 0.5, dst.height - dst.width * 0.28);
  ctx.rotate(-Math.PI / 2);
  ctx.drawImage(idleCanvas, -idleCanvas.width * 0.5, -idleCanvas.height * 0.5);
  return dst;
}

function makeTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makePortrait(idleCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const portrait = document.createElement('canvas');
  portrait.width = 32;
  portrait.height = 32;
  const ctx = portrait.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const s = idleCanvas.width;
  ctx.drawImage(idleCanvas, 2, 1, s - 4, Math.floor(s * 0.72), 0, 0, 32, 32);
  return portrait;
}

const cache = new Map<SpriteKind, SpriteSet>();

export function getSpriteSet(kind: SpriteKind): SpriteSet {
  const existing = cache.get(kind);
  if (existing) return existing;

  let w = 24;
  let h = 24;
  if (
    kind === 'hobgoblin_captain' ||
    kind === 'dire_wolf' ||
    kind === 'orc_berserker' ||
    kind === 'gnoll_hunter' ||
    kind === 'giant_spider' ||
    kind === 'undead_knight'
  ) {
    w = 32;
    h = 32;
  } else if (kind === 'bugbear_warchief' || kind === 'stone_golem' || kind === 'fiend_warden') {
    w = 40;
    h = 40;
  } else if (kind === 'boss_warchief' || kind === 'boss_dreadlord' || kind === 'boss_archwarlord') {
    w = 48;
    h = 48;
  } else if (kind === 'spiritual_weapon') {
    w = 16;
    h = 16;
  }

  const poses: Pose[] = ['idle0', 'idle1', 'attack', 'cast'];
  const rightCanvases = {} as Record<Pose, HTMLCanvasElement>;

  for (const pose of poses) {
    const grid = new PixelGrid(w, h);
    paintSprite(kind, grid, pose);
    rightCanvases[pose] = grid.toCanvas();
  }
  rightCanvases.downed = makeDownedCanvas(rightCanvases.idle0);

  const right = {} as Record<Pose, THREE.CanvasTexture>;
  const left = {} as Record<Pose, THREE.CanvasTexture>;

  for (const pose of ['idle0', 'idle1', 'attack', 'cast', 'downed'] as Pose[]) {
    right[pose] = makeTexture(rightCanvases[pose]);
    left[pose] = makeTexture(mirrorCanvas(rightCanvases[pose]));
  }

  const set: SpriteSet = {
    w,
    h,
    frames: { right, left },
    portrait: makePortrait(rightCanvases.idle0),
  };
  cache.set(kind, set);
  return set;
}
