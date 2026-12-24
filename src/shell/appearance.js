import { scheduleDay } from './account.js';

const GLYPHS = {
  moon: 'M20.8 14.4A9 9 0 0 1 9.6 3.2a9 9 0 1 0 11.2 11.2Z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5',
};

// 每套 Clawd 装扮的样式，键名就是设置项和 html 属性的名字。
const COSTUME_ART = {
  halloween: '../clawd/clawd-halloween-art.css',
  christmas: '../clawd/clawd-christmas-art.css',
};

// Manages root theme/mode/motion/costume attributes and theme shortcut glyph sync.
export function createAppearance({ doc, win, root, prefs, signal }) {
  const dark = win.matchMedia('(prefers-color-scheme:dark)');
  const small = win.matchMedia('(max-width:700px)');
  const isPhone = /Android.+Mobile|iPhone|iPod/i.test(win.navigator.userAgent);
  const costumeLinks = {};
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
    themeShortcut.querySelector('path').setAttribute('d', night ? GLYPHS.sun : GLYPHS.moon);
  }

  function apply() {
    const previousTheme = root.dataset.cwnTheme;
    const theme = prefs.get('theme');
    const layout = prefs.get('layout');
    root.dataset.cwnTheme = (theme === 'schedule' ? !scheduleDay(prefs) : theme === 'auto' ? dark.matches : theme === 'night') ? 'night' : 'day';
    root.dataset.cwnMode = layout !== 'auto' ? layout : (small.matches || isPhone ? 'mobile' : 'desktop');
    if (previousTheme !== root.dataset.cwnTheme) {
      syncThemeShortcut();
      if (costume()) renderPile?.();
    }
  }

  const costume = () => Object.keys(COSTUME_ART).find(name => prefs.get(name)) ?? '';

  function paintCostume() {
    const worn = costume();
    for (const name of Object.keys(COSTUME_ART)) {
      if (name === worn) root.setAttribute('data-cwn-' + name, 'on');
      else root.removeAttribute('data-cwn-' + name);
    }
    if (worn && !costumeLinks[worn]) {
      const link = costumeLinks[worn] = doc.createElement('link');
      link.rel = 'stylesheet';
      link.href = new URL(COSTUME_ART[worn], import.meta.url);
      doc.head.append(link);
    }
    renderClawdCostume?.(worn === 'halloween');
    renderPile?.();
  }

  apply();
  paintCostume();

  dark.addEventListener('change', apply, { signal });
  small.addEventListener('change', apply, { signal });

  return {
    small,
    apply,
    costume,
    paintCostume,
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
    dispose() {
      for (const link of Object.values(costumeLinks)) link.remove();
      delete root.dataset.cwnTheme;
      delete root.dataset.cwnMode;
      delete root.dataset.cwn;
      delete root.dataset.cwnRail;
      delete root.dataset.cwnMotion;
      delete root.dataset.cwnHalloween;
      delete root.dataset.cwnChristmas;
    },
  };
}
