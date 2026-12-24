import { formalOwnsInterface, explainFormalPriority } from './src/host/version-gate.js';
import { disabledEntry } from './src/drawers/local-settings.js';
import { mountRegions } from './src/shell/regions.js';
import { mountSecondaryUI } from './src/drawers/secondary-ui.js';
import { mountExtensionManager } from './src/drawers/extension-manager.js';
import { mountScopedDrawerStack } from './src/host/drawer-stack-scope.js';
import { mountNoel } from './src/themes/noel/noel-v95.js';
import { createNativePort } from './src/host/native-port.js';
import { createLane } from './src/core/lane.js';
import { createPrefs } from './src/core/prefs.js';

const doc = document;
const root = doc.documentElement;
if (!window.__cwClean) {
  const prefs = createPrefs(window);
  const disabled = !prefs.get('enabled');
  const port = createNativePort(doc, () => window.SillyTavern?.getContext?.());
  function start() {
    if (!port.ready() || window.__cwClean) return false;
    if(formalOwnsInterface(doc)){if(!disabled)explainFormalPriority(doc);return true;}
    if(disabled)return disabledEntry(doc, prefs);
    const lane = createLane(window);
    const app = mountRegions({ doc, window, port, lane, prefs });
    const noel = mountNoel({ doc, port, lane, prefs, welcome: app.welcome });
    const drawerStack=mountScopedDrawerStack(doc);
    const extensionManager=mountExtensionManager(doc);
    const secondaryUI=mountSecondaryUI(doc);
    window.__cwClean = Object.freeze({
      inspect:()=>({...app.inspect(),drawerStack:drawerStack.inspect()}),
      stop() { secondaryUI(); extensionManager(); drawerStack.dispose(); noel(); app.dispose(); delete window.__cwClean; }
    });
    return true;
  }
  if (!start()) doc.addEventListener('DOMContentLoaded', start, { once: true });
}
