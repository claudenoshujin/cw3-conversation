import { icons as menuGlyphs } from '../core/ui-icons.js';
import { routeIcon } from '../core/route-icons.js';
import { mountRailSearch } from './rail-search.js';
import { mountRailOrdering } from './rail-order.js';
import { mountRecents } from './recents.js';
import { createRailMotion } from './rail-motion.js';
import { fold } from '../core/motion.js';

const SVG_ICONS = {
  panel: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M9 5v14"/>',
  plus: '<path d="M6 12h12m-6-6v12"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
};

const MAIN_ROUTES = [
  ['presets', '预设'],
  ['api', 'API 连接'],
  ['world', '世界书'],
  ['characters', '角色卡'],
];

// Owns sidebar rail DOM, navigation, third-party topbar extension entries, search, recents, and footer.
export function mountRail({
  doc, win, root, holder, header, chatShell, toggle, small, port, lane, signal,
  go, openExtra, openNewChat, prefs, onChooseHistory, onCloseAccountMenu,
}) {
  const listen = (node, type, fn, cfg = {}) => node.addEventListener(type, fn, { ...cfg, signal });
  const make = (tag, cls, value) => { const el = doc.createElement(tag); el.className = cls; if (value != null) el.textContent = value; return el; };
  const svg = code => {
    const node = make('span', 'cwn-svg');
    node.setAttribute('aria-hidden', 'true');
    node.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + SVG_ICONS[code] + '</svg>';
    return node;
  };
  const button = (label, cls, action, icon) => {
    const el = make('button', cls, label);
    el.type = 'button';
    if (icon) el.prepend(svg(icon));
    listen(el, 'click', action);
    return el;
  };

  const rail = make('aside', 'cwn-rail');
  rail.setAttribute('aria-label', '侧栏');
  rail.id = 'cwn-rail';
  toggle.setAttribute('aria-controls', rail.id);

  const veil = button('', 'cwn-veil', () => setRail(false));
  veil.setAttribute('aria-label', '关闭侧栏');
  veil.hidden = true;

  const brand = make('div', 'cwn-brand');
  const focusRail = (target, from, open) => {
    lane.request('rail-focus', () => {
      if (root.dataset.cwnMode !== 'desktop' || rail.hidden === open) return;
      const focused = doc.activeElement;
      if (focused === from || focused === doc.body) target.focus({ preventScroll: true });
    });
  };
  const railClose = button('', 'cwn-rail-close', () => { setRail(false); focusRail(toggle, railClose, false); }, 'panel');
  railClose.setAttribute('aria-label', '关闭侧栏');
  railClose.setAttribute('aria-controls', rail.id);
  const brandLabel = make('span', 'cwn-brand-label', 'Claude');
  brand.append(railClose, brandLabel);
  // The same close/open action remains available after the desktop control moves.
  listen(toggle, 'click', () => { if (!rail.hidden && root.dataset.cwnMode === 'desktop') focusRail(railClose, toggle, true); });

  const search = mountRailSearch({ doc, win, port, rail, brand, lane, onChoose: onChooseHistory });
  const railHotkey = e => {
    if (!e.defaultPrevented && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey
      && (e.key === 'k' || e.key === 'K')
      && ![...doc.querySelectorAll('.openDrawer,.cwn-compact,.c87-account,[role=dialog]')].some(n => !n.inert && n.checkVisibility())
      && (!e.target.closest('input,textarea,[contenteditable=true]') || e.target.id === 'send_textarea')) {
      e.preventDefault();
      if (rail.hidden) setRail(true);
      brand.querySelector('.cwn-search').click();
    }
  };
  listen(doc, 'keydown', railHotkey);

  const nav = make('nav', 'cwn-nav');
  const visibleActions = make('div', 'cwn-main-list');
  const extra = make('div', 'cwn-more-list'); extra.hidden = true;
  const extraBuiltins = make('div', 'cwn-more-list');
  const extraDrawersHost = make('div', 'cwn-more-list'); extraDrawersHost.hidden = true;
  extra.append(extraBuiltins, extraDrawersHost);

  const actionNodes = new Map();
  for (const [key, label] of MAIN_ROUTES) {
    const item = button(label, 'cwn-navitem', () => go(key));
    item.dataset.cwnAction = key;
    item.prepend(routeIcon(doc, key));
    actionNodes.set(key, item);
  }

  function syncExtraDrawers() {
    const items = port.extraDrawers();
    const frag = doc.createDocumentFragment();
    for (const entry of items) {
      const b = make('button', 'cwn-navitem', entry.label);
      b.type = 'button';
      b.dataset.cwnExtraDrawer = entry.id;
      const ico = make('span', 'cwn-svg');
      ico.setAttribute('aria-hidden', 'true');
      ico.innerHTML = menuGlyphs.plug;
      b.prepend(ico);
      listen(b, 'click', () => openExtra(entry));
      frag.append(b);
    }
    extraDrawersHost.replaceChildren(frag);
    extraDrawersHost.hidden = !items.length;
  }
  syncExtraDrawers();
  const extraObs = new win.MutationObserver(() => lane.request('extra-drawers', syncExtraDrawers));
  extraObs.observe(holder, { childList: true });

  const sub = button('更多', 'cwn-navitem cwn-more', () => {
    fold(extra, extra.hidden);
    sub.setAttribute('aria-expanded', String(!extra.hidden));
  }, 'down');
  const orderBar = make('div', 'cwn-order-bar');
  orderBar.append(sub);
  sub.setAttribute('aria-expanded', 'false');
  nav.append(visibleActions, orderBar, extra);

  const order = mountRailOrdering({
    doc, win, primary: visibleActions, secondary: extraBuiltins, port, actionNodes,
    defaults: MAIN_ROUTES.map(([k, label]) => [k, label, 'main']),
  });

  const history = button('最近对话', 'cwn-history', () => {
    port.nativeHistory();
    if (root.dataset.cwnMode === 'mobile') setRail(false);
  });

  const bottom = make('footer', 'cwn-footer');
  // 点击和朗读名称由 account.js 接上。
  const persona = make('button', 'cwn-persona');
  persona.type = 'button';
  const personaAvatar = make('img', 'cwn-persona-avatar');
  const personaLabel = make('span', 'cwn-persona-label');
  personaAvatar.alt = '';
  personaAvatar.hidden = true;
  persona.append(personaAvatar, personaLabel);

  let personaDirty = true;
  async function showPersona() {
    if (rail.hidden || !personaDirty) return;
    personaDirty = false;
    personaAvatar.src = await port.personaImage();
    personaAvatar.hidden = false;
  }

  const newChat = button('新建对话', 'cwn-foot-new', () => {
    if (openNewChat() && root.dataset.cwnMode === 'mobile') setRail(false);
  }, 'plus');

  const recentHost = make('section', 'cwn-recents');
  const recent = mountRecents({ doc, win, container: recentHost, port, prefs, onNativeChoice: onChooseHistory });

  const themeShortcut = button('', 'c88-theme', () => prefs.set('theme', root.dataset.cwnTheme === 'night' ? 'day' : 'night'));
  themeShortcut.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path/></svg>';

  bottom.append(persona, themeShortcut);
  rail.append(brand, nav, history, recentHost, bottom);

  const play = createRailMotion({ root, rail, header, chatShell });
  function setRail(open, animate = true) {
    play(open, () => applyRail(open), animate && rail.hidden === open);
  }
  function applyRail(open) {
    if (!open) onCloseAccountMenu();
    rail.hidden = !open;
    order.show(open);
    if (!open) { order.close(); search.close(); }
    recent.show(open);
    if (open) void showPersona();
    toggle.setAttribute('aria-expanded', String(open));
    railClose.setAttribute('aria-expanded', String(open));
    const mobile = root.dataset.cwnMode === 'mobile';
    // Keep the desktop partition contract. Mobile only shifts the two visible siblings.
    root.toggleAttribute('data-cwn-rail', open && !mobile);
    root.toggleAttribute('data-cwn-rail-mobile', open && mobile);
    header.toggleAttribute('data-cwn-rail-shift', open && mobile);
    chatShell.toggleAttribute('data-cwn-rail-shift', open && mobile);
    veil.hidden = !(open && mobile);
  }

  nav.prepend(newChat);
  setRail(root.dataset.cwnMode === 'desktop', false);

  let lastRailMode = root.dataset.cwnMode;
  function syncMode() {
    const next = root.dataset.cwnMode;
    if (next === lastRailMode) return;
    lastRailMode = next;
    setRail(next === 'desktop', false);
  }
  listen(small, 'change', syncMode);
  listen(rail, 'keydown', e => {
    if (e.key === 'Escape' && root.dataset.cwnMode === 'mobile') {
      e.stopPropagation();
      setRail(false);
      toggle.focus();
    }
  });

  return {
    rail,
    veil,
    persona,
    themeShortcut,
    setRail,
    isOpen: () => !rail.hidden,
    syncMode,
    closeSearch: () => search.close(),
    editOrder: order.edit,
    refreshPersona() { personaDirty = true; void showPersona(); },
    syncPersonaLabel(name) { if (personaLabel.textContent !== name) personaLabel.textContent = name; },
    dispose() {
      extraObs.disconnect();
      search.close();
      order.dispose();
      recent.dispose();
      port.closeArchiveHint();
      chatShell.removeAttribute('data-cwn-rail-shift');
      root.removeAttribute('data-cwn-rail-mobile');
      rail.remove();
      veil.remove();
    },
  };
}
