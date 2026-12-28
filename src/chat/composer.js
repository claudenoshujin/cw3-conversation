import { attachQrSlot } from './qr-slot.js';
import { mountComposerResize } from './composer-resize.js';
import { mountComposerViewport } from './composer-viewport.js';
import { attachImePin } from '../host/tauritavern.js';

// Owns busy/draft state, mobile native menu measurement, QR slot, edge resizing, viewport, and IME pin.
export function mountComposer({ doc, win, root, chat, port, lane, prefs, scrollEpoch, mountCompanion }) {
  const { form, textarea } = port.nodes();
  const life = new AbortController(), signal = life.signal, owned = new Set();
  const listen = (node, event, fn, options = {}) => node.addEventListener(event, fn, { ...options, signal });

  function paintComposer() {
    form.toggleAttribute('data-cwn-busy', port.isBusy());
    form.toggleAttribute('data-cwn-draft', !!textarea.value.trim());
  }

  listen(textarea, 'input', () => lane.request('composer', paintComposer));

  const releaseCompanion = mountCompanion({ form, textarea, listen, owned, signal });
  const releaseQr = attachQrSlot({ win, doc, form, lane });
  const releaseResize = mountComposerResize({ doc, root, chat, form, textarea, lane, prefs });
  const releaseViewport = mountComposerViewport({ doc, win, area: textarea, shell: chat.parentElement, root, lane, listen });
  attachImePin({ doc, win, root, chat, port, lane, area: textarea, listen, signal, epoch: scrollEpoch });

  // Native controls keep their own open/close/selection semantics. Measure
  // only when either real composer menu is requested, never while the user types.
  // Look up menus dynamically because hosts like Luker create #extensionsMenu lazily.
  const menuNodes = () => [doc.getElementById('options'), doc.getElementById('extensionsMenu')];
  listen(form, 'click', event => {
    const trigger = event.target.closest('#extensionsMenuButton,#options_button');
    if (!trigger) return;
    const button = form.querySelector('#extensionsMenuButton');
    const menu = doc.getElementById(trigger === button ? 'extensionsMenu' : 'options');
    if (!menu) return;
    const source = trigger.getBoundingClientRect();
    const left = (button || trigger).getBoundingClientRect();
    const room = Math.max(120, Math.floor(source.top - (win.visualViewport?.offsetTop || 0) - 26));
    menu.style.setProperty('--cwn-native-menu-cap', room + 'px');
    if (root.dataset.cwnMode === 'mobile' && trigger !== button && button) {
      menu.style.setProperty('--cwn-native-menu-x', Math.round(left.left - source.left) + 'px');
    } else {
      menu.style.removeProperty('--cwn-native-menu-x');
    }
  }, { capture: true });

  const offGen = port.subscribe(['GENERATION_STARTED', 'GENERATION_ENDED', 'GENERATION_STOPPED'], () => lane.request('composer', paintComposer));
  paintComposer();

  return {
    dispose() {
      offGen();
      life.abort();
      releaseCompanion();
      releaseResize();
      releaseViewport();
      releaseQr();
      for (const menu of menuNodes()) {
        if (!menu) continue;
        menu.style.removeProperty('--cwn-native-menu-cap');
        menu.style.removeProperty('--cwn-native-menu-x');
      }
      for (const node of owned) node.remove();
      for (const mark of ['data-cwn-busy', 'data-cwn-draft']) form.removeAttribute(mark);
      textarea.placeholder = textarea.getAttribute(form.classList.contains('no-connection') ? 'no_connection_text' : 'connected_text');
    },
  };
}
