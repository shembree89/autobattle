export const PAPER_SHEET_URL = './assets/sprites/interface/character_sheet/character_sheet.jpg';
export const PAPER_SHEET_BG = `url('${PAPER_SHEET_URL}')`;
export const MAP_SCROLL_URL = './assets/sprites/interface/map/map.png';
export const MAP_SCROLL_BG = `url('${MAP_SCROLL_URL}')`;

const PAPER_SELECTOR = [
  '.parchment',
  '.retro-panel',
  '.paper-surface',
  '.fantasy-wood-frame',
  '.kw-tooltip',
  '.retro-toast',
  '.dossier-card',
  '.tutorial-guide-card',
  '.roll-init-cta',
  '.tut-mini-btn',
  '.log-dock > .retro-btn',
].join(',');

export function applyPaperSurface(el: HTMLElement): void {
  if (el.dataset.noPaperBg === '1' || el.classList.contains('map-scroll-board') || el.classList.contains('is-minimized')) {
    return;
  }
  if (!el.style.backgroundImage || el.style.backgroundImage === 'none') {
    el.style.backgroundImage = PAPER_SHEET_BG;
    el.style.backgroundSize = '100% 100%';
    el.style.backgroundPosition = 'center';
    el.style.backgroundRepeat = 'no-repeat';
  }
}

export function applyMapScrollSurface(el: HTMLElement): void {
  el.dataset.noPaperBg = '1';
  el.style.backgroundImage = MAP_SCROLL_BG;
  el.style.backgroundSize = '100% 100%';
  el.style.backgroundPosition = 'center';
  el.style.backgroundRepeat = 'no-repeat';
}

function hydrateSubtree(node: Node): void {
  if (!(node instanceof HTMLElement)) return;
  if (node.matches(PAPER_SELECTOR)) {
    applyPaperSurface(node);
  }
  const descendants = node.querySelectorAll<HTMLElement>(PAPER_SELECTOR);
  descendants.forEach((el) => applyPaperSurface(el));
}

/**
 * Ensures every interface menu, card, modal, panel, tooltip, and toast mounted under #ui
 * uses the character_sheet.jpg sprite inline (avoiding Vite dist/assets/ CSS relative path issues).
 */
export function installPaperThemeObserver(uiRoot: HTMLElement): MutationObserver {
  hydrateSubtree(uiRoot);
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'childList') {
        m.addedNodes.forEach((n) => hydrateSubtree(n));
      } else if (m.type === 'attributes' && m.target instanceof HTMLElement) {
        if (m.target.matches(PAPER_SELECTOR)) {
          applyPaperSurface(m.target);
        }
      }
    }
  });
  observer.observe(uiRoot, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class'],
  });
  return observer;
}
