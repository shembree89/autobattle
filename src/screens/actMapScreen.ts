import type { Router, Screen } from '../app/router.ts';
import type { ScreenId } from '../app/stateMachine.ts';
import type { IAudioManager } from '../audio/audioManager.ts';
import type { SceneManager } from '../render/sceneManager.ts';
import type { RunState } from '../sim/economy.ts';
import {
  ACT_NAMES,
  getMapNode,
  getReachableNodeIds,
  type MapNode,
  type MapNodeType,
} from '../sim/mapGen.ts';
import { applyMapScrollSurface } from '../ui/paperTheme.ts';
import type { ToastUI } from '../ui/toast.ts';
import { TopBarUI } from '../ui/topBar.ts';

const NODE_SVG: Record<MapNodeType, string> = {
  combat: `<svg viewBox="0 0 24 24" class="map-landmark-svg"><path d="M4 20l6-6m-4-4l12 12M20 4l-6 6m4 4L6 2M3 17l4 4m14-4l-4 4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>`,
  elite: `<svg viewBox="0 0 24 24" class="map-landmark-svg"><path d="M5 6C3 4 3 2 5 2c1 2 2 3 3 4m11 0c2-2 2-4 0-4-1 2-2 3-3 4M6 12a6 6 0 1112 0c0 2.5-1 4-2 5v2H8v-2c-1-1-2-2.5-2-5z" stroke="currentColor" stroke-width="1.9" fill="none"/><circle cx="9.5" cy="12" r="1.4" fill="currentColor"/><circle cx="14.5" cy="12" r="1.4" fill="currentColor"/><path d="M10 19v-2m4 2v-2" stroke="currentColor" stroke-width="1.6"/></svg>`,
  event: `<svg viewBox="0 0 24 24" class="map-landmark-svg"><path d="M9.5 8.5a2.8 2.8 0 114.9 1.8c-1 1-2.4 1.6-2.4 3.1m0 3.4v.5" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" fill="none"/></svg>`,
  outpost: `<svg viewBox="0 0 24 24" class="map-landmark-svg"><path d="M3 11l9-7 9 7M6 10v10h12V10M10 20v-6h4v6" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none"/></svg>`,
  campfire: `<svg viewBox="0 0 24 24" class="map-landmark-svg"><path d="M12 3c2 3.2 4.5 5.4 4.5 9a4.5 4.5 0 11-9 0c0-1.9.9-3.6 2.1-5 .3 1.4 1.1 2.1 2.1 2.3C11.1 6.8 11.4 4.8 12 3z" fill="currentColor"/><path d="M5 19l14-2M5 17l14 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  boss: `<svg viewBox="0 0 24 24" class="map-landmark-svg"><path d="M4 18l-1-9 5 4 4-7 4 7 5-4-1 9H4zm0 2h16" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none"/></svg>`,
};

const NODE_TAG: Record<MapNodeType, string> = {
  combat: 'Skirmish',
  elite: 'Elite',
  event: 'Event',
  outpost: 'Town',
  campfire: 'Town',
  boss: 'Act Boss',
};

function nodeCoords(node: MapNode, maxRank: number): { xPct: number; yPct: number } {
  const span = Math.max(1, maxRank - 1);
  // Keep nodes cleanly inside the unrolled scroll margins of map.png (10%..90%)
  const xPct = 10 + ((node.rank - 1) / span) * 80;
  const yPct = node.lane === 0 ? 27 : node.lane === 1 ? 53 : 78;
  return { xPct, yPct };
}

export class ActMapScreen implements Screen {
  private root: HTMLElement | null = null;
  private topBar: TopBarUI | null = null;

  constructor(
    private readonly uiRoot: HTMLElement,
    private readonly router: Router,
    private readonly sceneManager: SceneManager,
    private readonly audio: IAudioManager,
    private readonly toast: ToastUI,
    private readonly getRunState: () => RunState,
  ) {}

  public enter(_id: ScreenId): void {
    this.sceneManager.setDiorama('courtyard');
    this.audio.startAmbient('fire');
    this.audio.playMusic('music:map');

    this.topBar = new TopBarUI(this.uiRoot, this.toast, {
      onMenu: () => this.router.openOverlay('PAUSE_MODAL'),
      onOpenRoster: () => this.router.openOverlay('ROSTER_DRAWER'),
    });

    this.root = document.createElement('div');
    this.root.className = 'map-fullscreen-stage map-scroll-board';
    applyMapScrollSurface(this.root);
    this.uiRoot.appendChild(this.root);
    this.render();
  }

  private selectNode(node: MapNode): void {
    const run = this.getRunState();
    const reachable = getReachableNodeIds(run.actMap);
    if (!reachable.includes(node.id)) {
      this.toast.show('Follow a drawn charcoal trail connected to your current node.');
      return;
    }

    run.activeNodeId = node.id;
    this.audio.play('confirm');

    if (node.type === 'campfire' || node.type === 'outpost') {
      run.waystation = null;
      this.router.goTo('CAMPFIRE', { nodeId: node.id });
    } else if (node.type === 'event') {
      this.router.goTo('EVENT', { eventId: node.eventId, nodeId: node.id });
    } else {
      this.router.goTo('STAGING', {
        encounterId: node.encounterId ?? 'wave1',
        nodeId: node.id,
      });
    }
  }

  private render(): void {
    if (!this.root) return;
    const run = this.getRunState();
    const map = run.actMap;
    const isTutorial = Boolean(map.isTutorial || run.isTutorial);
    const maxRank = Math.max(...map.nodes.map((n) => n.rank), isTutorial ? 5 : 13);
    const reachable = new Set(getReachableNodeIds(map));
    const visited = new Set(map.visitedNodeIds);

    applyMapScrollSurface(this.root);
    this.topBar?.syncRun(run, false, true, isTutorial ? 'Guided Tutorial Expedition' : ACT_NAMES[map.act]);
    this.root.innerHTML = '';

    // Minimal Act header on the scroll
    const header = document.createElement('div');
    header.className = 'map-scroll-header';
    header.innerHTML = `<span class="map-scroll-title">${isTutorial ? 'Tutorial' : `Act ${map.act}`}</span>`;

    // Main node & trail canvas filling the entire center of map.png
    const board = document.createElement('div');
    board.className = 'map-board map-scroll-board map-fullscreen-canvas';
    board.dataset.noPaperBg = '1';

    const rankLabels = isTutorial
      ? ['I · Skirmish', 'II · Event', 'III · Town', 'IV · Elite', 'V · Boss']
      : [
          'I',
          'II',
          'III',
          'IV · Town',
          'V',
          'VI',
          'VII',
          'VIII · Town',
          'IX',
          'X',
          'XI',
          'XII · Town',
          'XIII · Boss',
        ];
    rankLabels.slice(0, maxRank).forEach((lbl, idx) => {
      const tag = document.createElement('div');
      const isTown = isTutorial ? idx === 2 : idx === 3 || idx === 7 || idx === 11;
      const isBoss = idx === maxRank - 1;
      tag.className = `map-rank-label ${isTown ? 'camp-rank' : isBoss ? 'boss-rank' : ''}`;
      tag.style.left = `${10 + (idx / Math.max(1, maxRank - 1)) * 80}%`;
      tag.textContent = lbl;
      board.appendChild(tag);
    });

    // Hand-sketched curved charcoal trails connecting map nodes (no rigid digital straight lines)
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 1000 500');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.classList.add('map-trails-svg');

    for (const node of map.nodes) {
      const a = nodeCoords(node, maxRank);
      for (const nextId of node.nextIds) {
        const tgt = getMapNode(map, nextId);
        if (!tgt) continue;
        const b = nodeCoords(tgt, maxRank);
        const x1 = a.xPct * 10;
        const y1 = a.yPct * 5;
        const x2 = b.xPct * 10;
        const y2 = b.yPct * 5;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const hash = (node.rank * 31 + node.lane * 17 + tgt.lane * 13) % 7;
        const bend = (hash - 3) * 6.5;

        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${(my + bend).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`);
        path.setAttribute('fill', 'none');

        const isVisitedEdge = visited.has(node.id) && visited.has(tgt.id);
        const isNextEdge = node.id === map.currentNodeId && reachable.has(tgt.id);

        path.setAttribute('stroke', '#1c1713');
        path.setAttribute('stroke-width', isNextEdge ? '3.8' : isVisitedEdge ? '3.2' : '2.2');
        path.setAttribute('stroke-opacity', isNextEdge || isVisitedEdge ? '0.92' : '0.62');
        path.setAttribute('stroke-linecap', 'round');
        if (!isNextEdge && !isVisitedEdge) {
          path.setAttribute('stroke-dasharray', '7 6');
        }
        svg.appendChild(path);
      }
    }
    board.appendChild(svg);

    for (const node of map.nodes) {
      const { xPct, yPct } = nodeCoords(node, maxRank);
      const isReach = reachable.has(node.id);
      const isVis = visited.has(node.id);
      const isCur = map.currentNodeId === node.id;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `map-node node-${node.type} ${isReach ? 'reachable' : ''} ${isVis ? 'visited' : ''} ${isCur ? 'current' : ''}`;
      btn.style.left = `${xPct}%`;
      btn.style.top = `${yPct}%`;
      btn.dataset.nodeId = node.id;
      btn.innerHTML = `
        ${isCur ? '<span class="current-wax-ring" aria-hidden="true"></span>' : ''}
        <span class="map-node-icon">${isVis ? '✓' : NODE_SVG[node.type]}</span>
        <span class="map-node-caption">${NODE_TAG[node.type]}</span>
      `;
      btn.addEventListener('click', () => this.selectNode(node));
      board.appendChild(btn);
    }

    this.root.append(header, board);
  }

  public onKey(): boolean {
    return false;
  }

  public update(): void {}

  public exit(): void {
    this.topBar?.dispose();
    this.topBar = null;
    this.root?.remove();
    this.root = null;
  }
}
