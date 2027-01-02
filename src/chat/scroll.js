import { createTailLease } from './tail-lease.js';
import { createRowHold } from './row-hold.js';
import { mountFloorNavigation } from './floor-navigation.js';

const DOWN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

const ST_MATE_SETTLE_MS = 150;

// Owns scroll intent epoch, bottom-jump affordance, floor navigation, and tail leasing.
export function mountChatScroll({ doc, win, root, chat, anchor, port, lane, signal, prefs, onSample }) {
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
  jump.title = '回到底部';
  jump.setAttribute('aria-label', jump.title);
  jump.hidden = true;
  const icon = doc.createElement('span');
  icon.className = 'cwn-svg';
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = DOWN_SVG;
  jump.append(icon);
  listen(jump, 'click', toBottom);

  const epoch = () => inputScrollGeneration;

  function userMoved() {
    inputScrollGeneration++;
    tail.stop();
    landing.stop();
  }

  /** 跳到某一楼。补载旧楼层期间贴底可能又被接上，定位前要再断开一次。 */
  function landOn(row, offset) {
    userMoved();
    landing.hold(row, offset);
    if (!doc.body.classList.contains('stm-turbo-active')) return;
    // st-mate 会在跳转后让远处楼层休眠并改写滚动位置，等它做完再对齐一次；这期间用户自己滚过就不管。
    const mark = inputScrollGeneration;
    win.setTimeout(() => {
      if (mark === inputScrollGeneration && !signal.aborted && row.isConnected) landing.hold(row, offset);
    }, ST_MATE_SETTLE_MS);
  }

  function toBottom() {
    userMoved();
    chat.scrollTo({ top: chat.scrollHeight, behavior: 'instant' });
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
    // 一直贴着底部就不算移动：内容长高一两像素、iOS 到底后的回弹都会改变 scrollTop。
    const atBottom = gap <= 6 && observedGap <= 6;
    observedTop = top;
    observedGap = gap;
    observedHeight = height;
    tail.notice(top, gap, height);
    const away = gap > 90;
    if (jump.hidden === away) jump.hidden = !away;
    onSample({ top, previousTop, away, moved: top !== previousTop && !atBottom });
  }

  const requestSample = () => lane.request('scroll-affordance', sample);

  const tail = createTailLease({ win, chat, port, lane, epoch, paintScroll: sample });
  const landing = createRowHold({ win, chat });
  off.push(tail.stop, landing.stop);

  let removeFloors;
  function syncFloors() {
    removeFloors?.();
    removeFloors = prefs.get('floorNavigation')
      ? mountFloorNavigation({ doc, win, chat, anchor, jump, port, lane, onIntent: userMoved, landOn })
      : null;
  }
  syncFloors();
  off.push(prefs.subscribe('floorNavigation', syncFloors), () => removeFloors?.());

  listen(chat, 'scroll', () => {
    landing.notice();
    requestSample();
  }, { passive: true });
  for (const type of ['wheel', 'touchmove', 'pointerdown']) listen(chat, type, userMoved, { passive: true });
  listen(chat, 'keydown', e => {
    if (['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) userMoved();
  }, { passive: true });

  off.push(port.subscribe(['CHAT_CHANGED'], () => {
    tail.stop();
    landing.stop();
    nativeFollow = null;
    requestSample();
    const mark = inputScrollGeneration;
    if (!port.autoScroll().enabled) return;
    // Align only after ST has opened a chat at the tail. Leave jump targets and manual scroll alone.
    lane.request('chat-entry-tail', () => {
      const row = port.atLast();
      if (!row || port.isBusy() || inputScrollGeneration !== mark) return;
      if (chat.scrollHeight - chat.scrollTop - chat.clientHeight > Math.min(230, chat.clientHeight * .36)) return;
      tail.hold(row, true, true);
    });
  }));

  off.push(port.subscribe(['GENERATION_STARTED'], (type, _, dry) => {
    if (dry || ['quiet', 'impersonate'].includes(type)) return;
    tail.stop();
    nativeFollow = { epoch: inputScrollGeneration, wasNear: observedGap <= 90, beganAtBottom: observedGap <= 6 };
  }));

  function follow(row, decorate) {
    if (!row) { sample(); return; }
    const pinned = chat.scrollHeight - chat.scrollTop - chat.clientHeight <= 6
      || (nativeFollow?.wasNear && nativeFollow.epoch === inputScrollGeneration);
    const guard = inputScrollGeneration;
    if (decorate(row) && pinned) {
      lane.request('terminal-scroll', () => {
        if (guard === inputScrollGeneration) chat.scrollTop = chat.scrollHeight;
        sample();
      });
    } else sample();
    if (!port.isBusy()) {
      const ownsTerminal = root.dataset.cwnMode === 'mobile' && nativeFollow?.beganAtBottom && nativeFollow.epoch === guard;
      tail.hold(row, pinned, ownsTerminal);
    }
  }

  function followHistory(target, prior, intent) {
    const auto = port.autoScroll();
    if (!target || prior === target || !auto.enabled || auto.waifuMode) return;
    lane.request('open-record-tail', () => {
      if (intent !== inputScrollGeneration || port.activeRecent(true) !== target || port.isBusy()) return;
      const row = port.atLast();
      if (!row) return;
      chat.scrollTo({ top: chat.scrollHeight, behavior: 'instant' });
      tail.hold(row, true, true);
      sample();
    });
  }

  function dispose() {
    off.forEach(fn => fn());
  }

  return { epoch, userMoved, landOn, toBottom, follow, followHistory, requestSample, jump, dispose };
}
