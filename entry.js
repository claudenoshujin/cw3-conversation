import { formalOwnsInterface, explainFormalPriority } from './src/host/version-gate.js';
import { mountRegions } from './src/shell/regions.js';
import { mountNoel } from './src/themes/noel/noel-v95.js';
import { mountNewYear } from './src/themes/newyear/newyear.js';
import { createNativePort, guardDetachedAutocomplete } from './src/host/native-port.js';
import { createLane } from './src/core/lane.js';
import { createPrefs } from './src/core/prefs.js';

const DEFERRED_FALLBACK_MS = 2500;
const doc = document;
if (!window.__cwClean) {
  const prefs = createPrefs(window);
  const disabled = !prefs.get('enabled');
  if (formalOwnsInterface()) {
    if (!disabled) explainFormalPriority(doc);
  } else if (disabled) {
    import('./src/drawers/local-settings.js').then(({ disabledEntry }) => disabledEntry(doc, prefs));
  } else {
    const port = createNativePort(doc, () => window.SillyTavern.getContext());
    const lane = createLane(window);
    const app = mountRegions({ doc, window, port, lane, prefs });
    const noel = mountNoel({ doc, port, lane, prefs, welcome: app.welcome, dressPile: app.dressPile });
    const newYear = mountNewYear({ doc, lane, prefs, welcome: app.welcome, dressPile: app.dressPile, teachClawd: app.teachClawd });

    // 次级弹窗修饰与脱离编辑框防护均非首屏阅读必需，延后到 APP_READY 后的空闲帧挂载。
    let stopped = false, kicked = false, bootTimer = 0, idleId = 0;
    let releaseAutocomplete = null, secondaryUI = null, extensionManager = null;
    const cancelIdle = window.cancelIdleCallback
      ? () => { if (idleId) { window.cancelIdleCallback(idleId); idleId = 0; } }
      : () => { if (idleId) { window.clearTimeout(idleId); idleId = 0; } };
    const scheduleIdle = fn => {
      if (window.requestIdleCallback) idleId = window.requestIdleCallback(fn, { timeout: 2000 });
      else idleId = window.setTimeout(fn, 120);
    };
    function kickDeferred() {
      if (kicked || stopped) return;
      kicked = true;
      offReady();
      window.clearTimeout(bootTimer);
      bootTimer = 0;
      scheduleIdle(() => {
        idleId = 0;
        if (stopped) return;
        if (doc.querySelector('[data-macros]')) releaseAutocomplete = guardDetachedAutocomplete(port);
        import('./src/drawers/extension-manager.js').then(({ mountExtensionManager }) => {
          if (!stopped) extensionManager = mountExtensionManager(doc);
        }).catch(err => console.error('[cw3] extension-manager load failed', err));
        import('./src/drawers/secondary-ui.js').then(({ mountSecondaryUI }) => {
          if (!stopped) secondaryUI = mountSecondaryUI(doc);
        }).catch(err => console.error('[cw3] secondary-ui load failed', err));
      });
    }
    const offReady = port.subscribe(['APP_READY'], kickDeferred);
    bootTimer = window.setTimeout(kickDeferred, DEFERRED_FALLBACK_MS);

    window.__cwClean = {
      stop() {
        stopped = true;
        offReady();
        window.clearTimeout(bootTimer);
        cancelIdle();
        releaseAutocomplete?.();
        secondaryUI?.();
        extensionManager?.();
        newYear();
        noel();
        app.dispose();
        delete window.__cwClean;
      },
    };
  }
}
