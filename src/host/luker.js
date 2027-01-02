// Luker-specific host detection, theme luminance sync, and control/overlay helpers.

export const LUKER_LIST_SELECTOR = '.luker-select-panel,.luker-gpselect-panel,.luker-select-ctx-menu';
export const LUKER_OVERLAY_SELECTOR = `${LUKER_LIST_SELECTOR},.wbench:has(> .wb-win:not([hidden])),.dw-layer`;

export function isLuker(win) {
  return Boolean(
    win?.Luker
    || win?.lukerContext
    || win?.document?.getElementById('user-settings-block-content')?.classList?.contains('luker-us-shell')
  );
}

export function isLukerSelectNative(node) {
  return Boolean(node?.tagName === 'SELECT' && node.classList?.contains('luker-select-native'));
}

// Luker 在键盘伸缩时更新根节点的 --doc-height。先量出每楼实际高度，
// 再允许浏览器跳过屏外内容，避免用估算高度改变聊天滚动位置。
export function trackLukerRows(win, chat) {
  if (!isLuker(win) || !win.CSS?.supports('contain-intrinsic-block-size', 'auto 1px')) return () => {};
  const sizes = new win.ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      if (contentRect.height > 0 && target.parentElement === chat) {
        target.style.setProperty('--cwn-row-height', contentRect.height + 'px');
      }
    }
  });
  function release(row) {
    sizes.unobserve(row);
    row.style.removeProperty('--cwn-row-height');
  }
  const changes = new win.MutationObserver(records => {
    for (const { addedNodes, removedNodes } of records) {
      for (const row of removedNodes) if (row.matches?.('.mes')) release(row);
      for (const row of addedNodes) if (row.matches?.('.mes')) sizes.observe(row);
    }
  });
  for (const row of chat.querySelectorAll(':scope > .mes')) sizes.observe(row);
  changes.observe(chat, { childList: true });
  return () => {
    changes.disconnect();
    sizes.disconnect();
    for (const row of chat.querySelectorAll(':scope > .mes')) row.style.removeProperty('--cwn-row-height');
  };
}

export function lukerSelectCarrier(node) {
  if (isLukerSelectNative(node) && node.parentElement?.classList?.contains('luker-select')) {
    return node.parentElement;
  }
  return node;
}

// Luker's built-in components (Lens modals, code editors, .luker-select) read
// html[data-theme-luminance] ("light" | "dark"), while floating surfaces
// (.wbench, .lw-surface, .mlens, .olens, .rpdock) read their own data-theme.
// Keep both synchronized with CW's active day/night theme and restore on dispose.
const SURFACE_SELECTOR = '.lw-surface,.wbench,.mlens,.olens,.rpdock';

export function attachLukerThemeSync({ win, root }) {
  if (!root || (!isLuker(win) && !root.hasAttribute('data-theme-luminance'))) return () => {};
  const doc = root.ownerDocument || win.document;
  const hadAttr = root.hasAttribute('data-theme-luminance');
  const initialValue = root.getAttribute('data-theme-luminance');
  const trackedSurfaces = new Map();
  let closed = false;
  let lastCwnTheme = root.dataset.cwnTheme;

  const targetTone = () => (root.dataset.cwnTheme === 'night' ? 'dark' : 'light');

  const syncSurface = (el) => {
    if (!el || el.nodeType !== 1) return;
    if (!el.matches?.(SURFACE_SELECTOR)) return;
    if (!trackedSurfaces.has(el)) {
      trackedSurfaces.set(el, el.hasAttribute('data-theme') ? el.getAttribute('data-theme') : null);
    }
    const want = targetTone();
    if (el.dataset.theme !== want) el.dataset.theme = want;
  };

  const syncAllSurfaces = (container = doc) => {
    if (!container) return;
    if (container.nodeType === 1 && container.matches?.(SURFACE_SELECTOR)) syncSurface(container);
    for (const el of container.querySelectorAll?.(SURFACE_SELECTOR) || []) syncSurface(el);
  };

  const sync = () => {
    if (closed) return;
    const want = targetTone();
    if (root.dataset.themeLuminance !== want) root.dataset.themeLuminance = want;
    if (root.dataset.cwnTheme !== lastCwnTheme) {
      lastCwnTheme = root.dataset.cwnTheme;
      syncAllSurfaces();
    }
  };

  sync();
  syncAllSurfaces();
  const rootObserver = win.MutationObserver ? new win.MutationObserver(sync) : null;
  rootObserver?.observe(root, { attributes: true, attributeFilter: ['data-cwn-theme', 'data-theme-luminance'] });

  const bodyObserver = win.MutationObserver && doc?.body ? new win.MutationObserver(records => {
    if (closed) return;
    for (const rec of records) {
      for (const node of rec.addedNodes || []) {
        if (node.nodeType === 1) syncAllSurfaces(node);
      }
    }
  }) : null;
  bodyObserver?.observe(doc.body, { childList: true });

  return () => {
    closed = true;
    rootObserver?.disconnect();
    bodyObserver?.disconnect();
    if (hadAttr) root.setAttribute('data-theme-luminance', initialValue);
    else root.removeAttribute('data-theme-luminance');
    for (const [el, prev] of trackedSurfaces) {
      if (!el.isConnected) continue;
      if (prev === null) el.removeAttribute('data-theme');
      else el.setAttribute('data-theme', prev);
    }
    trackedSurfaces.clear();
  };
}
