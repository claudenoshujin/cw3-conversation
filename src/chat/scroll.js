import { createTailLease } from './tail-lease.js';
import { mountFloorNavigation } from './floor-navigation.js';

const DOWN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

// Owns scroll intent epoch, bottom-jump affordance, floor navigation, and tail leasing.
export function mountChatScroll({ doc, win, root, chat, anchor, port, lane, signal, onSample }) {
  let inputScrollGeneration = 0;
  let nativeFollow = null;
  let observedTop = chat.scrollTop;
  let observedHeight = chat.scrollHeight;
  let observedGap = observedHeight - chat.clientHeight - observedTop;

  const listen = (node, type, fn, cfg = {}) => node.addEventListener(type, fn, { ...cfg, signal });
  const off = [];

  const jump = doc.createElement('button');
  jump.type = 'button';
  jump.className = 'cwn-bottom-jump';
  jump.setAttribute('aria-label', '回到底部');
  jump.hidden = true;
  const icon = doc.createElement('span');
  icon.className = 'cwn-svg';
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = DOWN_SVG;
  jump.append(icon);
  listen(jump, 'click', toBottom);
  anchor?.before(jump);

  const epoch = () => inputScrollGeneration;

  function userMoved() {
    inputScrollGeneration++;
    tail.stop();
  }

  function toBottom() {
    const intent = ++inputScrollGeneration;
    const current = port.info().file;
    const pin = () => {
      if (port.info().file === current && inputScrollGeneration === intent) {
        chat.scrollTo({ top: chat.scrollHeight, behavior: 'instant' });
      }
    };
    pin();
    lane.request('explicit-return-bottom', pin);
    if (!port.isBusy()) tail.hold(port.atLast(), true);
  }

  // Own only the affordance; the host's scroll policy and its reads stay in the host.
  function sample() {
    const top = chat.scrollTop, height = chat.scrollHeight, gap = height - chat.clientHeight - top;
    if (nativeFollow && !tail.isSettling() && top < observedTop - 8 && gap > 32 && Math.abs(height - observedHeight) < 3) {
      nativeFollow = null;
      inputScrollGeneration++;
    }
    const previousTop = observedTop;
    const moved = top !== previousTop;
    observedTop = top;
    observedGap = gap;
    observedHeight = height;
    tail.notice(top, gap, height);
    const away = gap > 90;
    if (jump.hidden === away) jump.hidden = !away;
    onSample?.({ top, previousTop, away, moved });
  }

  const requestSample = () => lane.request('scroll-affordance', sample);

  const tail = createTailLease({ win, chat, port, lane, epoch, paintScroll: sample });
  off.push(tail.stop);

  if (anchor) {
    off.push(mountFloorNavigation({ doc, win, chat, anchor, jump, port, onIntent: userMoved }));
  }

  listen(chat, 'scroll', requestSample, { passive: true });
  for (const type of ['wheel', 'touchmove', 'pointerdown']) listen(chat, type, userMoved, { passive: true });
  listen(chat, 'keydown', e => {
    if (['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) userMoved();
  }, { passive: true });

  off.push(port.subscribe(['CHAT_CHANGED'], () => {
    tail.stop();
    nativeFollow = null;
    requestSample();
    const mark = inputScrollGeneration;
    const token = port.chatToken();
    if (!port.autoScroll().enabled) return;
    // ST schedules a further scroll when moving between profiles. Check once, only
    // on desktop when still near the end and with the same chat and no user intent.
    if (root.dataset.cwnMode === 'desktop') {
      const file = port.info().file;
      win.setTimeout(() => {
        if (signal.aborted || mark !== inputScrollGeneration || port.isBusy() || !chat.isConnected || file !== port.info().file) return;
        const gap = chat.scrollHeight - chat.scrollTop - chat.clientHeight;
        if (gap > 0 && gap <= 88 && port.atLast()?.isConnected) chat.scrollTo({ top: chat.scrollHeight, behavior: 'instant' });
      }, 280);
    }
    // Align only after ST has opened a chat at the tail. Leave jump targets and manual scroll alone.
    lane.request('chat-entry-tail', () => {
      const row = port.atLast();
      if (!row?.isConnected || port.isBusy() || port.chatToken() !== token || inputScrollGeneration !== mark) return;
      if (chat.scrollHeight - chat.scrollTop - chat.clientHeight > Math.min(230, chat.clientHeight * .36)) return;
      tail.hold(row, true, true);
      lane.request('chat-entry-after-frame', () => {
        if (!signal.aborted && inputScrollGeneration === mark && row.isConnected && port.atLast() === row
          && port.chatToken() === token && !port.isBusy()
          && chat.scrollHeight - chat.scrollTop - chat.clientHeight < 190) {
          chat.scrollTo({ top: chat.scrollHeight, behavior: 'instant' });
        }
      });
    });
  }));

  off.push(port.subscribe(['GENERATION_STARTED'], (type, _, dry) => {
    if (dry === true || ['quiet', 'impersonate'].includes(type)) return;
    tail.stop();
    nativeFollow = { epoch: inputScrollGeneration, chat: port.chatToken(), wasNear: observedGap <= 90, beganAtBottom: observedGap <= 6 };
  }));

  function follow(row, decorate) {
    if (!row) { sample(); return; }
    const pinned = chat.scrollHeight - chat.scrollTop - chat.clientHeight <= 6
      || (nativeFollow?.wasNear && nativeFollow.epoch === inputScrollGeneration && nativeFollow.chat === port.chatToken());
    const guard = inputScrollGeneration;
    const current = port.chatToken();
    const grew = Boolean(decorate?.(row));
    if (pinned && grew) {
      lane.request('terminal-scroll', () => {
        if (guard === inputScrollGeneration && row.isConnected && current === port.chatToken()) {
          chat.scrollTop = chat.scrollHeight;
        }
        sample();
      });
    } else sample();
    if (!port.isBusy()) {
      const ownsTerminal = root.dataset.cwnMode === 'mobile' && nativeFollow?.beganAtBottom
        && nativeFollow.epoch === guard && nativeFollow.chat === current;
      tail.hold(row, pinned, ownsTerminal);
    }
  }

  function followHistory(target, prior, intent) {
    const auto = port.autoScroll();
    if (!target || prior === target || !auto.enabled || auto.waifuMode) return;
    lane.request('open-record-tail', () => {
      if (signal.aborted || intent !== inputScrollGeneration || port.activeRecent(true) !== target || port.isBusy()) return;
      const row = port.atLast();
      if (!row?.isConnected) return;
      chat.scrollTo({ top: chat.scrollHeight, behavior: 'instant' });
      tail.hold(row, true, true);
      sample();
    });
  }

  function dispose() {
    off.forEach(fn => fn());
    jump.remove();
  }

  return { epoch, userMoved, toBottom, follow, followHistory, sample, requestSample, jump, dispose };
}
