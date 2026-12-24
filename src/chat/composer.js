import { attachQrSlot } from './qr-slot.js';
import { mountComposerViewport } from './composer-viewport.js';
import { attachImePin } from '../host/tauritavern.js';

// Owns busy/draft state, mobile native menu measurement, QR slot, viewport, and IME pin.
export function mountComposer({ doc, win, root, chat, port, lane, go, scrollEpoch, mountCompanion }) {
  const { form, textarea } = port.nodes();
  const life = new AbortController(), signal = life.signal, owned = new Set();
  const listen = (node, event, fn, options = {}) => node.addEventListener(event, fn, { ...options, signal });

  function paintComposer() {
    form.toggleAttribute('data-cwn-busy', port.isBusy());
    form.toggleAttribute('data-cwn-draft', !!textarea.value.trim());
  }

  const offline = doc.createElement('button');
  offline.className = 'c109-offline';
  offline.textContent = 'API';
  offline.type = 'button';
  offline.title = '未连接，打开 API 连接';
  offline.setAttribute('aria-label', offline.title);
  listen(offline, 'click', () => go('api'));
  form.querySelector('#rightSendForm').append(offline);
  owned.add(offline);

  listen(textarea, 'input', () => lane.request('composer', paintComposer));

  const releaseCompanion = mountCompanion({ form, textarea, listen, owned, signal });
  const releaseQr = attachQrSlot({ win, doc, form, lane });
  const releaseViewport = mountComposerViewport({ doc, win, area: textarea, shell: chat.parentElement, root, lane, listen });
  attachImePin({ doc, win, root, chat, port, lane, area: textarea, listen, signal, epoch: scrollEpoch });

  const menus = [doc.getElementById('options'), doc.getElementById('extensionsMenu')];
  // Native controls keep their own open/close/selection semantics. Measure
  // only when either real mobile menu is requested, never while the user types.
  listen(form, 'click', event => {
    if (root.dataset.cwnMode !== 'mobile') return;
    const trigger = event.target.closest('#extensionsMenuButton,#options_button');
    if (!trigger) return;
    const button = form.querySelector('#extensionsMenuButton');
    const menu = menus[trigger === button ? 1 : 0];
    const left = button.getBoundingClientRect(), source = trigger.getBoundingClientRect();
    const room = Math.max(120, Math.floor(source.top - win.visualViewport.offsetTop - 26));
    menu.style.setProperty('--cwn-native-menu-cap', room + 'px');
    if (trigger !== button) menu.style.setProperty('--cwn-native-menu-x', Math.round(left.left - source.left) + 'px');
  }, { capture: true });

  const offGen = port.subscribe(['GENERATION_STARTED', 'GENERATION_ENDED', 'GENERATION_STOPPED'], () => lane.request('composer', paintComposer));
  paintComposer();

  return {
    current: () => ({ form, textarea, nativePlaceholder: textarea.getAttribute('connected_text') }),
    dispose() {
      offGen();
      life.abort();
      releaseCompanion();
      releaseViewport();
      releaseQr();
      for (const menu of menus) {
        menu.style.removeProperty('--cwn-native-menu-cap');
        menu.style.removeProperty('--cwn-native-menu-x');
      }
      for (const node of owned) node.remove();
      for (const mark of ['data-cwn-busy', 'data-cwn-draft']) form.removeAttribute(mark);
      textarea.placeholder = textarea.getAttribute(form.classList.contains('no-connection') ? 'no_connection_text' : 'connected_text');
    },
  };
}
