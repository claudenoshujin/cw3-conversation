import { formalOwnsInterface, explainFormalPriority } from './version-gate.js';
import { disabledEntry } from './local-settings.js?v=r188';
import { mountRegions } from './regions.js?v=r191e';
import { mountSecondaryUI } from './secondary-ui.js?v=r154';
import { mountExtensionManager } from './extension-manager.js?v=r189';
import { mountScopedDrawerStack } from './drawer-stack-scope.js?v=r134';
import {mountNoel} from './noel-v95.js?v=r190';
import { createNativePort } from './native-port.js?v=r109';
import { createLane } from './lane.js';

const doc = document;
const root = doc.documentElement;
if (!window.__cwClean) {
  let disabled=false;try{disabled=localStorage.getItem('cw3:enabled')==='off'}catch{}
  const port = createNativePort(doc, () => window.SillyTavern?.getContext?.());
  function start() {
    if (!port.ready() || window.__cwClean) return false;
    if(formalOwnsInterface(doc)){if(!disabled)explainFormalPriority(doc);return true;}
    if(disabled)return disabledEntry(doc);
    const lane = createLane(window);
    const app = mountRegions({ doc, window, port, lane });
    const noel=mountNoel(doc,app.noelPreferences);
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
