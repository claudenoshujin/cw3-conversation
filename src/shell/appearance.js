import { scheduleDay } from './account.js';

const GLYPHS = {
  moon: 'M20.8 14.4A9 9 0 0 1 9.6 3.2a9 9 0 1 0 11.2 11.2Z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5',
};

// Manages root theme/mode/motion/costume attributes and theme shortcut glyph sync.
export function createAppearance({ doc, win, root, prefs, signal }) {
  const dark = win.matchMedia('(prefers-color-scheme:dark)');
  const small = win.matchMedia('(max-width:700px)');
  const isPhone = /Android.+Mobile|iPhone|iPod/i.test(win.navigator.userAgent);
  let costumeLink = null;
  let themeShortcut = null;
  let renderClawdCostume = null;
  let renderClawdMotion = null;
  let renderPile = null;

  root.dataset.cwn = 'on';

  function syncThemeShortcut() {
    if (!themeShortcut) return;
    const night = root.dataset.cwnTheme === 'night';
    const next = night ? '切换日间' : '切换夜间';
    themeShortcut.title = next;
    themeShortcut.setAttribute('aria-label', next);
    themeShortcut.firstElementChild?.firstElementChild?.setAttribute('d', night ? GLYPHS.sun : GLYPHS.moon);
  }

  function apply() {
    const previousTheme = root.dataset.cwnTheme;
    const theme = prefs.get('theme');
    const layout = prefs.get('layout');
    root.dataset.cwnTheme = (theme === 'schedule' ? !scheduleDay(prefs) : theme === 'auto' ? dark.matches : theme === 'night') ? 'night' : 'day';
    root.dataset.cwnMode = layout !== 'auto' ? layout : (small.matches || isPhone ? 'mobile' : 'desktop');
    if (previousTheme !== root.dataset.cwnTheme) {
      syncThemeShortcut();
      if (prefs.get('halloween')) renderPile?.();
    }
  }

  function syncMotion() {
    root.dataset.cwnMotion = prefs.get('motion') && prefs.get('clawd') && (!prefs.get('halloween') || prefs.get('halloweenMotion')) ? 'on' : 'off';
  }

  function paintCostume() {
    if (!prefs.get('halloween')) {
      delete root.dataset.cwnHalloween;
      renderClawdCostume?.(false);
      renderPile?.();
      return;
    }
    if (!costumeLink) {
      costumeLink = doc.createElement('link');
      costumeLink.rel = 'stylesheet';
      costumeLink.href = new URL('../clawd/clawd-halloween-art.css', import.meta.url);
      doc.head.append(costumeLink);
    }
    root.dataset.cwnHalloween = 'on';
    renderClawdCostume?.(true);
    renderPile?.();
  }

  root.dataset.cwnFont = prefs.get('reading-face');
  root.dataset.cwnPaper = prefs.get('surface');
  root.dataset.cwnQuoteTone = prefs.get('quote-tone') ? 'on' : 'off';
  // 550 会被描粗发糊，按 600 显示，和 account.js 一致
  const weight = prefs.get('reading-weight').replace('550', '600');
  if (prefs.hasStored('reading-weight') && /^[3-7][05]0$/.test(weight)) root.style.setProperty('--cwn-weight', weight);
  apply();
  syncMotion();
  paintCostume();

  dark.addEventListener('change', apply, { signal });
  small.addEventListener('change', apply, { signal });

  return {
    small,
    apply,
    syncMotion,
    paintCostume,
    syncThemeShortcut,
    setThemeShortcut(node) {
      themeShortcut = node;
      syncThemeShortcut();
    },
    setClawdHooks({ setCostume = null, setMotion = null, updatePile = null } = {}) {
      renderClawdCostume = setCostume;
      renderClawdMotion = setMotion;
      renderPile = updatePile;
    },
    refreshClawd() {
      renderClawdMotion?.();
      renderPile?.();
    },
    renderPile() {
      renderPile?.();
    },
    dispose() {
      costumeLink?.remove();
      costumeLink = null;
      delete root.dataset.cwnTheme;
      delete root.dataset.cwnMode;
      delete root.dataset.cwn;
      delete root.dataset.cwnRail;
      delete root.dataset.cwnVis;
      delete root.dataset.cwnMotion;
      delete root.dataset.cwnHalloween;
    },
  };
}
