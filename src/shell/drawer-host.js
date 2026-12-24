import { mountDrawerSurface } from '../drawers/drawers.js';
import { mountLocalSettings } from '../drawers/local-settings.js';
import { mountPresetPane } from '../drawers/preset-pane.js';

// Coordinates opening/closing native ST drawers, CW drawer surfaces, preset overlay,
// local extension settings lease, and third-party topbar extension drawers.
export function createDrawerHost({ doc, win, root, holder, header, getRail, port, prefs, changePref, runNative, closeRail, onPanelChange }) {
  let releaseSurface = null, panelKey = null, panelWatch = null, presetOff = null;
  let extensionLease = null, settingsOff = null, nativeClose = null, nativeCloseLife = null;
  let extraWatch = null, extraToggle = null, extraClose = null, extraCloseLife = null;

  // The preset overlay changes only its host/header/rail. Avoid marking the body or chat subtree.
  function paintPresetSurface(open) {
    header.toggleAttribute('data-cwn-preset-overlay', open);
    holder.toggleAttribute('data-cwn-preset-overlay', open);
    getRail?.()?.toggleAttribute('data-cwn-preset-overlay', open);
  }

  function clearExtra() {
    extraWatch?.disconnect(); extraWatch = null;
    extraCloseLife?.abort(); extraCloseLife = null;
    extraClose?.remove(); extraClose = null;
    extraToggle = null;
    if (!panelKey) holder.removeAttribute('data-cwn-native-open');
  }

  function explainExtensionLease(panel) {
    if (extensionLease || !panel) return;
    extensionLease = new AbortController();
    settingsOff = mountLocalSettings({ doc, panel, prefs });
    function nativeAdvancedPreset(e) {
      if (e.defaultPrevented || (e.type === 'keydown' && e.key !== 'Enter')) return;
      const node = e.target.closest?.('#advanced_preset_settings .menu_button[role="button"]');
      const target = port.drawerPanel('presets');
      if (!node?.querySelector('.fa-layer-group') || !target?.querySelector(':scope>ap-panel') || target.classList.contains('openDrawer')) return;
      port.closeOtherDrawers('presets');
      go('presets');
    }
    for (const type of ['click', 'keydown']) panel.addEventListener(type, nativeAdvancedPreset, { capture: true, signal: extensionLease.signal });
  }

  function go(key, initialPlugin = '') {
    if (presetOff && panelKey === 'presets') { presetOff(); presetOff = null; paintPresetSurface(false); }
    clearExtra();
    port.closeOtherDrawers(key);
    if (!(initialPlugin && panelKey === key) && !runNative(() => port.drawer(key))) return;
    const panel = port.drawerPanel(key);
    panelWatch?.disconnect();
    releaseSurface?.(); releaseSurface = null;
    if (presetOff && key !== 'presets') { presetOff(); presetOff = null; paintPresetSurface(false); }
    nativeCloseLife?.abort(); nativeClose?.remove(); nativeClose = null;

    function reflect() {
      panelKey = panel?.classList.contains('openDrawer') ? key : null;
      holder.toggleAttribute('data-cwn-native-open', !!panelKey);
      if (panelKey === 'extensions') explainExtensionLease(panel);
      else { extensionLease?.abort(); extensionLease = null; settingsOff?.(); settingsOff = null; }
      onPanelChange?.(panelKey);
      if (panelKey && panelKey !== 'presets' && !nativeClose) {
        nativeCloseLife = new AbortController();
        nativeClose = doc.createElement('button');
        nativeClose.className = 'cwn-native-drawer-close';
        nativeClose.textContent = '×';
        nativeClose.type = 'button';
        nativeClose.addEventListener('click', () => go(key), { signal: nativeCloseLife.signal });
        nativeClose.setAttribute('aria-label', '关闭当前设置面板');
        panel.prepend(nativeClose);
      }
      if (!panelKey && nativeClose) { nativeCloseLife?.abort(); nativeClose.remove(); nativeClose = null; }
      if (panelKey && key !== 'presets' && !releaseSurface) {
        releaseSurface = mountDrawerSurface({ doc, win, port, panel, key, go, prefs, changePref, initialPlugin });
      }
      if (!panelKey && releaseSurface) { releaseSurface(); releaseSurface = null; }
      if (panelKey === 'presets' && !presetOff) {
        presetOff = mountPresetPane({ doc, panel, onClose: () => go('presets'), onRoute: go });
        paintPresetSurface(!!presetOff);
      }
      if (panelKey !== 'presets' && presetOff) { presetOff(); presetOff = null; paintPresetSurface(false); }
    }

    if (panel) {
      panelWatch = new win.MutationObserver(reflect);
      panelWatch.observe(panel, { attributes: true, attributeFilter: ['class'] });
      reflect();
    }
    if (root.dataset.cwnMode === 'mobile') closeRail?.();
  }

  function openExtra(entry) {
    if (!entry?.toggle?.isConnected) return false;
    const wasOpen = Boolean(entry.panel?.classList.contains('openDrawer'));
    if (presetOff && panelKey === 'presets') { presetOff(); presetOff = null; paintPresetSurface(false); }
    port.closeOtherDrawers(entry.id);
    clearExtra();
    if (!runNative(() => port.invoke(entry.toggle))) return false;
    const panel = entry.panel;
    if (panel) {
      extraToggle = entry.toggle;
      const reflectExtra = () => {
        const open = panel.classList.contains('openDrawer');
        holder.toggleAttribute('data-cwn-native-open', open || !!panelKey);
        if (open && !extraClose) {
          extraCloseLife = new AbortController();
          extraClose = doc.createElement('button');
          extraClose.className = 'cwn-native-drawer-close';
          extraClose.textContent = '×';
          extraClose.type = 'button';
          extraClose.setAttribute('aria-label', '关闭当前扩展面板');
          extraClose.addEventListener('click', () => { if (extraToggle?.isConnected) extraToggle.click(); }, { signal: extraCloseLife.signal });
          panel.prepend(extraClose);
        }
        if (!open) clearExtra();
      };
      extraWatch = new win.MutationObserver(reflectExtra);
      extraWatch.observe(panel, { attributes: true, attributeFilter: ['class'] });
      reflectExtra();
    }
    if (!wasOpen && root.dataset.cwnMode === 'mobile') closeRail?.();
    return true;
  }

  function dispose() {
    clearExtra();
    releaseSurface?.(); releaseSurface = null;
    panelWatch?.disconnect(); panelWatch = null;
    presetOff?.(); presetOff = null;
    extensionLease?.abort(); extensionLease = null;
    settingsOff?.(); settingsOff = null;
    holder.removeAttribute('data-cwn-native-open');
    nativeCloseLife?.abort(); nativeCloseLife = null;
    nativeClose?.remove(); nativeClose = null;
    paintPresetSurface(false);
  }

  return { go, openExtra, currentKey: () => panelKey, paintPresetSurface, dispose };
}
