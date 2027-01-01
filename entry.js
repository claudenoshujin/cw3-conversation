import { formalOwnsInterface, explainFormalPriority } from './src/host/version-gate.js';
import { disabledEntry } from './src/drawers/local-settings.js';
import { mountRegions } from './src/shell/regions.js';
import { mountSecondaryUI } from './src/drawers/secondary-ui.js';
import { mountExtensionManager } from './src/drawers/extension-manager.js';
import { mountNoel } from './src/themes/noel/noel-v95.js';
import { mountNewYear } from './src/themes/newyear/newyear.js';
import { createNativePort, guardDetachedAutocomplete } from './src/host/native-port.js';
import { createLane } from './src/core/lane.js';
import { createPrefs } from './src/core/prefs.js';

const doc = document;
if (!window.__cwClean) {
  const prefs = createPrefs(window);
  const disabled = !prefs.get('enabled');
  if (formalOwnsInterface()) {
    if (!disabled) explainFormalPriority(doc);
  } else if (disabled) disabledEntry(doc, prefs);
  else {
    const port = createNativePort(doc, () => window.SillyTavern.getContext());
    const lane = createLane(window);
    const app = mountRegions({ doc, window, port, lane, prefs });
    const noel = mountNoel({ doc, port, lane, prefs, welcome: app.welcome, dressPile: app.dressPile });
    const newYear = mountNewYear({ doc, lane, prefs, welcome: app.welcome, dressPile: app.dressPile, teachClawd: app.teachClawd });
    const extensionManager = mountExtensionManager(doc);
    const secondaryUI = mountSecondaryUI(doc);
    const releaseAutocomplete = doc.querySelector('[data-macros]') && guardDetachedAutocomplete(port);
    window.__cwClean = {
      stop() { releaseAutocomplete?.(); secondaryUI(); extensionManager(); newYear(); noel(); app.dispose(); delete window.__cwClean; },
    };
  }
}
