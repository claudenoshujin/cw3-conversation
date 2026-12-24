import { icons as menuGlyphs } from '../core/ui-icons.js';
import { mountRailSearch } from './rail-search.js';
import { mountRailOrdering } from './rail-order.js';
import { mountRecents } from './recents.js';

const SVG_ICONS = {
  panel: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M9 5v14"/>',
  plus: '<path d="M6 12h12m-6-6v12"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
};

const MAIN_ROUTES = [
  ['presets', '预设', '01-presets.svg'],
  ['api', 'API 连接', '02-api-connections.svg'],
  ['world', '世界书', '04-world-book.svg'],
  ['characters', '角色卡', '08-character-card.svg'],
];

const MORE_ROUTES = [
  ['preferences', '偏好设置', '05-preferences.svg'],
  ['extensions', '扩展', '07-extensions.svg'],
  ['formatting', '格式化', '03-format.svg'],
  ['background', '背景', '06-background.svg'],
];

// Owns sidebar rail DOM, navigation, third-party topbar extension entries, search, recents, and footer.
export function mountRail({
  doc, win, root, holder, header, chatShell, toggle, small, port, lane, signal,
  go, openExtra, openNewChat, changePref, runNative, onChooseHistory, onCloseAccountMenu, onRailToggle,
}) {
  const listen = (node, type, fn, cfg = {}) => node.addEventListener(type, fn, { ...cfg, signal });
  const set = (node, key, value) => { if (node.getAttribute(key) !== value) node.setAttribute(key, value); };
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
  set(toggle, 'aria-controls', rail.id);

  const veil = button('', 'cwn-veil', () => setRail(false));
  set(veil, 'aria-label', '关闭侧栏');
  veil.hidden = true;

  const brand = make('div', 'cwn-brand');
  const focusRail = (target, from, open) => {
    lane.request('rail-focus', () => {
      if (signal.aborted || root.dataset.cwnMode !== 'desktop' || rail.hidden === open || !target?.isConnected) return;
      const focused = doc.activeElement;
      if (focused === from || focused === doc.body || !focused?.isConnected) target.focus({ preventScroll: true });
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
    if (!rail.hidden && !e.defaultPrevented && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey
      && e.key.toLowerCase() === 'k'
      && !doc.querySelector('.openDrawer,.cwn-compact,[role=dialog]:not([hidden])')
      && !e.target.closest?.('input,textarea,[contenteditable=true]')) {
      e.preventDefault();
      brand.querySelector('.cwn-search')?.click();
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
  for (const [key, label, asset] of [...MAIN_ROUTES, ...MORE_ROUTES]) {
    const item = button(label, 'cwn-navitem', () => go(key));
    item.dataset.cwnAction = key;
    const im = make('img', 'cwn-icon');
    im.alt = '';
    im.src = new URL('../../icons/' + asset, import.meta.url);
    item.prepend(im);
    actionNodes.set(key, item);
  }

  let lastExtraSig = '';
  function syncExtraDrawers() {
    if (signal.aborted) return;
    const items = port.extraDrawers();
    const sig = items.map(x => x.id + '\0' + x.label).join('\n');
    if (sig === lastExtraSig) return;
    lastExtraSig = sig;
    const frag = doc.createDocumentFragment();
    for (const entry of items) {
      const b = make('button', 'cwn-navitem', entry.label);
      b.type = 'button';
      b.dataset.cwnExtraDrawer = entry.id;
      const ico = make('span', 'cwn-svg');
      ico.setAttribute('aria-hidden', 'true');
      ico.innerHTML = menuGlyphs.plug || '';
      b.prepend(ico);
      listen(b, 'click', () => openExtra(entry));
      frag.append(b);
    }
    extraDrawersHost.replaceChildren(frag);
    extraDrawersHost.hidden = !items.length;
  }
  syncExtraDrawers();
  const extraObs = holder ? new win.MutationObserver(() => lane.request('extra-drawers', syncExtraDrawers)) : null;
  extraObs?.observe(holder, { childList: true });

  const sub = button('更多', 'cwn-navitem cwn-more', () => {
    extra.hidden = !extra.hidden;
    set(sub, 'aria-expanded', String(!extra.hidden));
  }, 'down');
  const orderBar = make('div', 'cwn-order-bar');
  orderBar.append(sub);
  set(sub, 'aria-expanded', 'false');
  nav.append(visibleActions, orderBar, extra);

  const order = mountRailOrdering({
    doc, win, rail, primary: visibleActions, secondary: extraBuiltins, port, actionNodes,
    defaults: [
      ...MAIN_ROUTES.map(([k, label]) => [k, label, 'main']),
      ...MORE_ROUTES.map(([k, label]) => [k, label, 'more']),
    ],
  });

  const history = button('最近对话', 'cwn-history', () => {
    if (runNative(port.nativeHistory) && root.dataset.cwnMode === 'mobile') setRail(false);
  });

  const bottom = make('footer', 'cwn-footer');
  const persona = button('', 'cwn-persona', () => {});
  set(persona, 'aria-label', '用户角色设置');
  const personaAvatar = make('img', 'cwn-persona-avatar');
  const personaLabel = make('span', 'cwn-persona-label');
  personaAvatar.alt = '';
  personaAvatar.hidden = true;
  persona.append(personaAvatar, personaLabel);

  let personaDirty = true, personaLoading = false;
  async function showPersona() {
    if (rail.hidden || !personaDirty || personaLoading) return;
    personaLoading = true;
    try {
      const url = await port.personaImage();
      if (signal.aborted || rail.hidden || !url) return;
      if (personaAvatar.src !== url) personaAvatar.src = url;
      personaAvatar.hidden = false;
      personaDirty = false;
    } finally {
      personaLoading = false;
    }
  }

  const newChat = button('新建对话', 'cwn-foot-new', () => {
    if (openNewChat() && root.dataset.cwnMode === 'mobile') setRail(false);
  }, 'plus');

  const recentHost = make('section', 'cwn-recents');
  const recent = mountRecents({ doc, win, container: recentHost, port, onNativeChoice: onChooseHistory });

  const themeShortcut = button('', 'c88-theme', () => changePref('theme', root.dataset.cwnTheme === 'night' ? 'day' : 'night'));
  themeShortcut.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path/></svg>';

  const shortcut = button('', 'c89-order', () => order.edit(shortcut));
  shortcut.title = '编辑侧栏';
  shortcut.setAttribute('aria-label', shortcut.title);
  shortcut.setAttribute('aria-haspopup', 'dialog');
  shortcut.innerHTML = menuGlyphs.edit;

  bottom.append(persona, shortcut, themeShortcut);
  rail.append(brand, nav, history, recentHost, bottom);

  function setRail(open) {
    const changed = rail.hidden === open;
    if (changed) onRailToggle?.(open);
    if (!open) onCloseAccountMenu?.();
    rail.hidden = !open;
    order.show(open);
    if (!open) { order.close(false); search.close(); }
    recent.show(open);
    if (open) void showPersona();
    set(toggle, 'aria-expanded', String(open));
    set(railClose, 'aria-expanded', String(open));
    const mobile = root.dataset.cwnMode === 'mobile';
    // Keep the desktop partition contract. Mobile only shifts the two visible siblings.
    root.toggleAttribute('data-cwn-rail', open && !mobile);
    header.toggleAttribute('data-cwn-rail-shift', open && mobile);
    chatShell?.toggleAttribute('data-cwn-rail-shift', open && mobile);
    veil.hidden = !(open && mobile);
  }

  const placeNew = () => { nav.prepend(newChat); };
  placeNew();
  setRail(root.dataset.cwnMode === 'desktop');

  let lastRailMode = root.dataset.cwnMode;
  function syncMode() {
    const next = root.dataset.cwnMode;
    if (next === lastRailMode) return false;
    lastRailMode = next;
    placeNew();
    setRail(next === 'desktop');
    return true;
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
    syncExtraDrawers,
    dispose() {
      extraObs?.disconnect();
      search.dispose();
      order.dispose();
      recent.dispose();
      port.closeArchiveHint();
      chatShell?.removeAttribute('data-cwn-rail-shift');
      rail.remove();
      veil.remove();
    },
  };
}
