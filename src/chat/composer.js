import { attachQrSlot } from './qr-slot.js';
import { mountComposerViewport } from './composer-viewport.js';
import { attachImePin } from '../host/tauritavern.js';

// Owns composer rebinding, busy/draft state, mobile native menu measurement, QR slot, viewport, and IME pin.
export function mountComposer({ doc, win, root, chat, port, lane, prefs, go, scrollEpoch, onRebind, mountCompanion }) {
  const initial = port.nodes();
  let form = initial.form;
  let textarea = initial.textarea;
  let nativePlaceholder = initial.textarea?.getAttribute('placeholder') ?? null;
  const mountOriginal = new WeakMap(initial.textarea ? [[initial.textarea, nativePlaceholder]] : []);
  const composerShell = doc.getElementById('form_sheld');
  const qrState = { choice: null, open: false };
  let releaseComposer = null, observedForm = null, observedRow = null, activeArea = null;

  function paintComposer() {
    if (!form || !textarea) return;
    form.toggleAttribute('data-cwn-busy', port.isBusy());
    form.toggleAttribute('data-cwn-draft', !!textarea.value.trim());
  }

  function refreshComposer() {
    const next = port.nodes();
    const nextForm = composerShell?.contains(next.form) ? next.form : null;
    const row = nextForm?.querySelector(':scope>#nonQRFormItems') ?? null;
    const area = nextForm?.contains(next.textarea) ? next.textarea : null;
    if (nextForm === observedForm && row === observedRow && activeArea === area) return;
    releaseComposer?.();
    releaseComposer = null;
    form = observedForm = nextForm;
    observedRow = row;
    textarea = activeArea = area;
    composerWatch.disconnect();
    if (composerShell) composerWatch.observe(composerShell, { childList: true });
    if (nextForm) composerWatch.observe(nextForm, { childList: true });
    if (row) composerWatch.observe(row, { childList: true });
    if (!nextForm || !area) return;
    if (!mountOriginal.has(area)) mountOriginal.set(area, area.getAttribute('placeholder'));
    nativePlaceholder = mountOriginal.get(area);
    const lastPlaceholder = nativePlaceholder;
    const composerLife = new AbortController(), composerOwned = new Set();
    const composerListen = (node, event, fn, options = {}) => node.addEventListener(event, fn, { ...options, signal: composerLife.signal });

    const offline = doc.createElement('button');
    offline.className = 'c109-offline';
    offline.textContent = 'API';
    offline.type = 'button';
    offline.title = '未连接，打开 API 连接';
    offline.setAttribute('aria-label', offline.title);
    composerListen(offline, 'click', () => go('api'));
    nextForm.querySelector('#rightSendForm')?.append(offline);
    composerOwned.add(offline);

    composerListen(area, 'input', () => lane.request('composer', paintComposer));
    area.classList.toggle('c87-lines', Number(prefs.get('lines')) > 1);

    const releaseCompanion = mountCompanion?.({ form: nextForm, textarea: area, listen: composerListen, owned: composerOwned, signal: composerLife.signal });
    const releaseQr = attachQrSlot({ win, doc, form: nextForm, lane, state: qrState });
    const releaseViewport = mountComposerViewport({ doc, win, area, shell: chat.parentElement, root, lane });
    attachImePin({ doc, win, root, chat, port, lane, area, listen: composerListen, signal: composerLife.signal, epoch: scrollEpoch });

    const menuMarks = new Set();
    // Native controls keep their own open/close/selection semantics. Measure
    // only when either real mobile menu is requested, never while the user types.
    composerListen(nextForm, 'click', event => {
      if (root.dataset.cwnMode !== 'mobile') return;
      const trigger = event.target.closest?.('#extensionsMenuButton,#options_button');
      if (!trigger || !nextForm.contains(trigger)) return;
      const button = nextForm.querySelector('#extensionsMenuButton');
      const menu = doc.getElementById(trigger.id === 'options_button' ? 'options' : 'extensionsMenu');
      if (!button || !menu) return;
      const left = button.getBoundingClientRect(), source = trigger === button ? left : trigger.getBoundingClientRect();
      const visualTop = win.visualViewport?.offsetTop ?? 0;
      const room = Math.max(120, Math.floor(source.top - visualTop - 26));
      menu.style.setProperty('--cwn-native-menu-cap', room + 'px');
      if (trigger !== button) menu.style.setProperty('--cwn-native-menu-x', Math.round(left.left - source.left) + 'px');
      menuMarks.add(menu);
    }, { capture: true });

    releaseComposer = () => {
      composerLife.abort();
      releaseCompanion?.();
      releaseViewport();
      releaseQr();
      for (const menu of menuMarks) {
        menu.style.removeProperty('--cwn-native-menu-cap');
        menu.style.removeProperty('--cwn-native-menu-x');
      }
      menuMarks.clear();
      for (const node of composerOwned) node.remove();
      composerOwned.clear();
      for (const mark of ['data-cwn-busy', 'data-cwn-draft']) nextForm.removeAttribute(mark);
      if (lastPlaceholder == null) area.removeAttribute('placeholder');
      else area.setAttribute('placeholder', lastPlaceholder);
    };
    paintComposer();
    onRebind?.();
  }

  const composerWatch = new win.MutationObserver(() => lane.request('composer-rebind', refreshComposer));
  const offGen = port.subscribe(['GENERATION_STARTED', 'GENERATION_ENDED', 'GENERATION_STOPPED'], () => lane.request('composer', paintComposer));
  refreshComposer();

  return {
    rebind: refreshComposer,
    paint: paintComposer,
    current: () => ({ form, textarea, nativePlaceholder }),
    dispose() {
      offGen();
      composerWatch.disconnect();
      releaseComposer?.();
      releaseComposer = null;
    },
  };
}
