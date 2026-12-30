import { mountDrawerSurface } from '../drawers/drawers.js';
import { mountLocalSettings } from '../drawers/local-settings.js';
import { mountPresetPane } from '../drawers/preset-pane.js';
import { FAST, leave, motion } from '../core/motion.js';
import { icons } from '../core/ui-icons.js';

// Coordinates opening/closing native ST drawers, CW drawer surfaces, preset overlay,
// local extension settings lease, and third-party topbar extension drawers.
export function createDrawerHost({ doc, win, root, holder, header, getRail, port, prefs, clawdActions, closeRail, onPanelChange }) {
  let panelKey = null, panelWatch = null, releasePanel = null;
  let extraWatch = null, extraClose = null;
  let finishClosing = null, closingKey = null, activeFades = [];
  let opener = null;
  // 用户一打开面板就停手，免得把他要看的收回去。
  const stopHoldingPinned = port.holdPinnedDrawers();

  function cancelFades() {
    for (const fade of activeFades.splice(0)) fade.cancel();
    holder.removeAttribute('data-cwn-modal-fading');
  }

  // The preset overlay changes only its host/header/rail. Avoid marking the body or chat subtree.
  function paintPresetSurface(open) {
    for (const node of [header, holder, getRail()]) node.toggleAttribute('data-cwn-preset-overlay', open);
  }

  function clearExtra() {
    extraWatch?.disconnect(); extraWatch = null;
    extraClose?.remove(); extraClose = null;
    if (!panelKey) {
      holder.removeAttribute('data-cwn-native-open');
      root.removeAttribute('data-cwn-native-open');
    }
  }

  function addClose(panel, label, action) {
    const button = doc.createElement('button');
    button.className = 'cwn-native-drawer-close';
    button.innerHTML = icons.close;
    button.type = 'button';
    button.addEventListener('click', action);
    button.setAttribute('aria-label', label);
    panel.prepend(button);
    return button;
  }

  function leaseExtensions(panel) {
    const lease = new AbortController(), releaseSettings = mountLocalSettings({ doc, panel, prefs, go });
    function nativeAdvancedPreset(e) {
      if (e.defaultPrevented || (e.type === 'keydown' && e.key !== 'Enter')) return;
      const node = e.target.closest('#advanced_preset_settings .menu_button[role="button"]');
      const target = port.drawerPanel('presets');
      if (!node?.querySelector('.fa-layer-group') || !target.querySelector(':scope>ap-panel') || target.classList.contains('openDrawer')) return;
      go('presets');
    }
    for (const type of ['click', 'keydown']) panel.addEventListener(type, nativeAdvancedPreset, { capture: true, signal: lease.signal });
    return () => { lease.abort(); releaseSettings(); };
  }

  /** 给已打开的原生面板换上 CW 外观，返回还原函数。 */
  function dressPanel(panel, key, initialPlugin, from) {
    if (key === 'presets') {
      const release = mountPresetPane({ doc, panel, port, from, onClose: () => go('presets'), onRoute: go });
      paintPresetSurface(true);
      return () => { release(); paintPresetSurface(false); };
    }
    const releaseExtensions = key === 'extensions' ? leaseExtensions(panel) : null;
    const close = addClose(panel, '关闭当前设置面板', () => go(key));
    const releaseSurface = mountDrawerSurface({ doc, win, port, panel, key, go, prefs, changePref: prefs.set, clawdActions, initialPlugin, from });
    return () => { releaseSurface(); close.remove(); releaseExtensions?.(); };
  }

  // 弹窗由原生面板、左侧导航和遮罩三块拼成，一起淡入淡出才像一个整体。
  function fadeDialog(panel, direction, options) {
    const parts = [panel, ...doc.querySelectorAll('body>.cwn-preset-sidebar,#completion_prompt_manager_popup[data-cwn-inline-editor].openDrawer')];
    const small = { opacity: 0, scale: '.985' }, full = { opacity: 1, scale: '1' };
    const frames = direction === 'in' ? [small, full] : [full, small];
    const backdrop = doc.querySelector('body>.cwn-preset-backdrop');
    return [
      ...parts.map(node => motion(node, frames, options)),
      backdrop && motion(backdrop, frames.map(({ opacity }) => ({ opacity })), options),
    ].filter(Boolean);
  }

  function go(key, initialPlugin = '') {
    if (finishClosing) {
      const repeated = closingKey === key;
      finishClosing();
      if (repeated) return;
    }
    if (panelKey === key && !initialPlugin) {
      cancelFades();
      const fades = fadeDialog(port.drawerPanel(key), 'out', { fill: 'forwards' });
      if (fades.length) {
        closingKey = key;
        holder.setAttribute('data-cwn-modal-fading', '');
        finishClosing = () => {
          finishClosing = null;
          holder.removeAttribute('data-cwn-modal-fading');
          // 淡出期间酒馆可能已经自己关掉面板，再切换一次反而会重新打开。
          if (panelKey === key) route(key);
          for (const fade of fades) fade.cancel();
        };
        const close = finishClosing;
        fades[0].finished.then(() => { if (finishClosing === close) close(); }, () => {});
        return;
      }
    }
    route(key, initialPlugin);
  }

  // 关闭设置后把键盘焦点还给打开它的按钮；用户已经点到别处就不抢。手机上还焦点可能弹出键盘，所以跳过。
  function returnFocus(panel) {
    const lost = doc.activeElement === doc.body || panel.contains(doc.activeElement);
    if (lost && root.dataset.cwnMode !== 'mobile') opener?.focus({ preventScroll: true });
    opener = null;
  }

  function route(key, initialPlugin = '') {
    stopHoldingPinned();
    const from = panelKey, panel = port.drawerPanel(key);
    if (!from) opener = doc.activeElement;
    // 导航会整个重建，离开偏好设置时把旧的二级列表带到新导航里淡出。
    let outgoing = key === from ? null : doc.querySelector('body>.cwn-preset-sidebar>.r6subnav');
    cancelFades();
    panelWatch?.disconnect();
    releasePanel?.(); releasePanel = null;
    clearExtra();
    port.closeOtherDrawers(key);
    if (!initialPlugin || from !== key) port.drawer(key);

    function reflect() {
      const open = panel.classList.contains('openDrawer');
      panelKey = open ? key : null;
      holder.toggleAttribute('data-cwn-native-open', open);
      holder.toggleAttribute('data-cwn-modal-open', open);
      root.toggleAttribute('data-cwn-native-open', open);
      onPanelChange(panelKey);
      if (open && !releasePanel) {
        releasePanel = dressPanel(panel, key, initialPlugin, from);
        if (!from) {
          const fades = fadeDialog(panel, 'in');
          if (fades.length) {
            activeFades = fades;
            holder.setAttribute('data-cwn-modal-fading', '');
            fades[0].finished.then(() => {
              if (activeFades === fades) { activeFades = []; holder.removeAttribute('data-cwn-modal-fading'); }
            }, () => {});
          }
        }
        const nav = outgoing && doc.querySelector('body>.cwn-preset-sidebar');
        if (nav) { nav.append(outgoing); leave(outgoing, FAST); }
        outgoing = null;
      }
      if (!open) { cancelFades(); releasePanel?.(); releasePanel = null; returnFocus(panel); }
    }

    panelWatch = new win.MutationObserver(reflect);
    panelWatch.observe(panel, { attributes: true, attributeFilter: ['class'] });
    reflect();
    closeRail();
  }

  function openExtra({ id, toggle, panel }) {
    stopHoldingPinned();
    port.closeOtherDrawers(id);
    clearExtra();
    toggle.click();
    // 有的第三方顶栏入口只是按钮，没有面板。
    if (panel) {
      const reflectExtra = () => {
        const open = panel.classList.contains('openDrawer');
        const active = open || !!panelKey;
        holder.toggleAttribute('data-cwn-native-open', active);
        root.toggleAttribute('data-cwn-native-open', active);
        if (!open) clearExtra();
        else extraClose ??= addClose(panel, '关闭当前扩展面板', () => toggle.click());
      };
      extraWatch = new win.MutationObserver(reflectExtra);
      extraWatch.observe(panel, { attributes: true, attributeFilter: ['class'] });
      reflectExtra();
    }
    closeRail();
  }

  function dispose() {
    stopHoldingPinned();
    finishClosing?.();
    cancelFades();
    panelWatch?.disconnect();
    releasePanel?.();
    clearExtra();
    holder.removeAttribute('data-cwn-native-open');
    holder.removeAttribute('data-cwn-modal-open');
    root.removeAttribute('data-cwn-native-open');
  }

  return { go, openExtra, currentKey: () => panelKey, dispose };
}
