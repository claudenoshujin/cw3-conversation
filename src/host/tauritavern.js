// TauriTavern-only runtime adaptations (iframe soft-parking, mobile IME pin, and delete-scroll anchor).
export function isTauriTavern(win) {
  return Boolean(
    win.__TAURITAVERN_EMBEDDED_RUNTIME__
    || win.__TAURITAVERN__
    || win.__TAURI_INTERNALS__
    || win.location?.hostname === 'tauri.localhost'
  );
}

// On TT the last IME resize can be followed by a second scroll offset.
// A deliberate scroll, navigation, changed tail or new focus cancels the pin.
export function attachImePin({ doc, win, root, chat, port, lane, area, listen, signal, epoch }) {
  if (!isTauriTavern(win)) return;
  let pin = null;
  function rememberBottom() {
    if (root.dataset.cwnMode !== 'mobile' || (pin?.reduced && pin.epoch === epoch())) return;
    const row = port.atLast();
    pin = row && chat.scrollHeight - chat.scrollTop - chat.clientHeight <= 6
      ? { row, epoch: epoch(), w: win.innerWidth, h: win.innerHeight, reduced: false }
      : null;
  }
  listen(area, 'pointerdown', rememberBottom, { passive: true });
  listen(area, 'focus', rememberBottom);
  listen(area, 'blur', () => { pin = null; });
  listen(win, 'resize', () => {
    const p = pin;
    if (!p) return;
    if (p.epoch !== epoch() || win.innerWidth !== p.w || doc.activeElement !== area) { pin = null; return; }
    if (win.innerHeight < p.h - 86) { p.reduced = true; return; }
    if (!p.reduced || win.innerHeight < p.h - 4) return;
    // Let native resize observers adjust first. Only repair a remaining gap.
    lane.request('tt-ime-return', () => lane.request('tt-ime-settle', () => {
      if (pin !== p || signal.aborted) return;
      pin = null;
      if (p.epoch !== epoch() || win.innerWidth !== p.w || win.innerHeight < p.h - 4
        || doc.activeElement !== area || root.dataset.cwnMode !== 'mobile' || !p.row.isConnected
        || port.atLast() !== p.row || port.isBusy() || doc.querySelector('dialog[open]')) return;
      if (chat.scrollHeight - chat.scrollTop - chat.clientHeight > 6) {
        chat.scrollTo({ top: chat.scrollHeight, behavior: 'instant' });
      }
    }));
  }, { passive: true });
}

// TT 2.5 soft parking uses replaceWith + append. A detached iframe loses
// its browsing context. Only adapt the managed ghost swap, never hard eviction.
export function retainTavernCards(doc, win, chat) {
  const lotId = 'tt-embedded-runtime-iframe-parking-lot';
  const slot = '.TH-render[data-tt-runtime-slot-id^="jsr:"]';
  const card = 'iframe.w-full[id^="TH-message--"]';
  const ghost = '.tt-runtime-ghost[aria-hidden="true"]';
  const native = win.Element.prototype;
  if (typeof native.moveBefore !== 'function' || !win.ResizeObserver || !isTauriTavern(win)) return () => {};
  let closed = false;
  const width = '--cwn-tt-card-width';
  const sheet = doc.createElement('style');
  sheet.textContent = `
    html[data-cwn] #chat ${slot} > ${card}{display:block}
    html[data-cwn] #${lotId} > ${card}[data-cwn-tt-width]{width:var(${width})!important}
  `;
  doc.head.append(sheet);
  function untrack(frame) {
    if (frame.replaceWith !== park && !frame.hasAttribute('data-cwn-tt-width')) return;
    sizes.unobserve(frame);
    release(frame, 'replaceWith', park);
    frame.style.removeProperty(width);
    frame.removeAttribute('data-cwn-tt-width');
  }
  const sizes = new win.ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      if (!target.isConnected) { untrack(target); continue; }
      if (contentRect.width <= 0 || !chat.contains(target) || !target.parentElement?.matches(slot)) continue;
      const value = contentRect.width + 'px';
      if (target.style.getPropertyValue(width) === value) continue;
      target.style.setProperty(width, value);
      target.setAttribute('data-cwn-tt-width', '');
    }
  });
  const free = (node, key) => !Object.hasOwn(node, key) && node[key] === native[key] && Object.isExtensible(node);
  function release(node, key, fn) {
    if (node[key] === fn) delete node[key];
  }
  function restore(...args) {
    const frame = args[0], host = this.parentElement;
    if (!closed && args.length === 1 && this.matches(ghost) && host?.matches(slot) && chat.contains(host)
      && frame?.matches?.(card) && frame.dataset.ttRuntimeManaged === '1'
      && frame.parentElement === doc.getElementById(lotId) && frame.isConnected) {
      try {
        host.moveBefore(frame, this);
        this.remove();
        release(this, 'replaceWith', restore);
        return;
      } catch { /* Let TT use the normal replacement below. */ }
    }
    return native.replaceWith.apply(this, args);
  }
  function park(...args) {
    const frame = this, mark = args[0], host = frame.parentElement, lot = doc.getElementById(lotId);
    if (closed || args.length !== 1 || frame.dataset.ttRuntimeManaged !== '1' || !host?.matches(slot)
      || !chat.contains(host) || !mark?.matches?.(ghost) || mark.parentElement !== host
      || !lot?.inert || !frame.hasAttribute('data-cwn-tt-width') || doc.activeElement === frame
      || !free(mark, 'replaceWith') || !free(lot, 'append')
      || !(win.__TAURITAVERN_EMBEDDED_RUNTIME__?.profileConfig?.maxSoftParkedIframes > 0)) {
      return native.replaceWith.apply(frame, args);
    }
    // The ghost is already in the host. Keep the frame attached until TT's
    // synchronous park call. No changes to Element.prototype or TT budgets.
    let pending = true;
    function append(...nodes) {
      if (this !== lot || nodes.length !== 1 || nodes[0] !== frame) return native.append.apply(this, nodes);
      release(lot, 'append', append);
      pending = false;
      if (!closed && mark.parentElement === host && frame.parentElement === host && frame.isConnected && lot.isConnected) {
        try {
          lot.moveBefore(frame, null);
          Object.defineProperty(mark, 'replaceWith', { configurable: true, writable: true, value: restore });
          return;
        } catch { /* Native append remains available on unsupported documents. */ }
      }
      return native.append.call(lot, frame);
    }
    Object.defineProperty(lot, 'append', { configurable: true, writable: true, value: append });
    // If the host skips parking (for example, a captured blob URL),
    // complete its original detach and leave the placeholder to TT.
    win.queueMicrotask(() => {
      if (!pending) return;
      release(lot, 'append', append);
      if (frame.parentElement === host && mark.parentElement === host) native.replaceWith.call(frame, mark);
    });
  }
  function track(frame) {
    if (!frame.isConnected || !frame.matches(card) || !frame.parentElement?.matches(slot) || !free(frame, 'replaceWith')) return;
    sizes.observe(frame);
    Object.defineProperty(frame, 'replaceWith', { configurable: true, writable: true, value: park });
  }
  chat.querySelectorAll(slot + ' > ' + card).forEach(track);
  const changes = new win.MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (node.nodeType !== 1) continue;
      if (node.nodeName === 'IFRAME') track(node);
      else if (node.classList?.contains('TH-render')) node.querySelectorAll(card).forEach(track);
    }
  });
  changes.observe(chat, { childList: true, subtree: true });
  return () => {
    closed = true; changes.disconnect(); sizes.disconnect(); sheet.remove();
    for (const frame of doc.querySelectorAll(card)) {
      untrack(frame);
    }
    for (const mark of chat.querySelectorAll(ghost)) release(mark, 'replaceWith', restore);
  };
}

// On TauriTavern, deleting a message replaces trailing .mes nodes whose
// content-visibility:auto temporarily collapses chat height and clamps scrollTop.
// Layer 1 pins replaced tail nodes to content-visibility:visible synchronously;
// Layer 2 holds the pre-delete viewport anchor across layout settlement until user input.
export function attachDeleteAnchor({ doc, win, chat, port }) {
  if (!isTauriTavern(win) || !chat) return () => {};
  const RELEASE_MS = 1000, HOLD_MS = 700, LAST_HOLD_MS = 1500, BOTTOM_PX = 80, PIN_TAIL = 20;
  let anchor = null, known = null, holding = false, holdKind = '', userMoved = false;
  let stopAt = 0, captureFrame = 0, holdFrame = 0, releaseTimer = 0, resetTimer = 0, destroyed = false;
  let anchorDirty = true, capturedTop = -1, capturedHeight = -1, capturedCount = -1;
  let pinned = [];
  let frameObserver = null, frameCleanups = [];

  function directMessages() {
    const out = [];
    for (const c of chat.children) if (c.classList?.contains('mes')) out.push(c);
    return out;
  }

  function tailMessages(limit) {
    const out = [], kids = chat.children;
    for (let i = kids.length - 1; i >= 0 && out.length < limit; i--) {
      const c = kids[i];
      if (c.classList?.contains('mes')) out.push(c);
    }
    return out;
  }

  const now = () => win.performance?.now ? win.performance.now() : Date.now();

  function capture() {
    if (destroyed || holding || doc.querySelector('dialog[open]')) return;
    const list = port.context()?.chat;
    if (!Array.isArray(list)) return;
    const scrollTop = chat.scrollTop, scrollHeight = chat.scrollHeight, clientHeight = chat.clientHeight;
    capturedTop = scrollTop;
    capturedHeight = scrollHeight;
    capturedCount = list.length;
    anchorDirty = false;
    const top = chat.getBoundingClientRect().top;
    // Rows follow chat order. Skip offscreen history without measuring every row.
    const rows = directMessages();
    let low = 0, high = rows.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      const rect = rows[mid].getBoundingClientRect();
      if (rect.bottom <= rect.top) { low = 0; break; } // Hidden rows have no ordered position.
      if (rect.bottom <= top + 1) low = mid + 1;
      else high = mid;
    }
    for (let i = low; i < rows.length; i++) {
      const message = rows[i];
      const rect = message.getBoundingClientRect();
      if (rect.bottom <= rect.top || rect.bottom <= top + 1) continue;
      const id = Number(message.getAttribute('mesid'));
      const data = list[id];
      const start = Math.max(0, id - 3);
      const measurePrior = id >= list.length - 1;
      const before = list.slice(start, id).map((entry, idx) => {
        if (!measurePrior) return { data: entry, offset: 0 };
        const targetId = start + idx;
        const guess = rows[i - (id - targetId)];
        const prior = Number(guess?.getAttribute('mesid')) === targetId
          ? guess
          : rows.find(r => Number(r.getAttribute('mesid')) === targetId);
        return { data: entry, offset: prior ? prior.getBoundingClientRect().top - top : 0 };
      }).reverse();
      anchor = data ? {
        data,
        before,
        after: list.slice(id + 1, id + 4),
        offset: rect.top - top,
        count: list.length,
        last: list[list.length - 1],
        beforeLast: list[list.length - 2],
        atBottom: scrollHeight - clientHeight - scrollTop <= BOTTOM_PX,
      } : null;
      return;
    }
    anchor = null;
  }

  function scheduleCapture() {
    anchorDirty = true;
    if (captureFrame) return;
    captureFrame = win.requestAnimationFrame(() => {
      captureFrame = 0;
      capture();
    });
  }

  function release() {
    win.clearTimeout(releaseTimer);
    releaseTimer = 0;
    for (const { message, value, priority } of pinned) {
      if (value) message.style.setProperty('content-visibility', value, priority);
      else message.style.removeProperty('content-visibility');
    }
    pinned = [];
  }

  function stopHolding() {
    win.cancelAnimationFrame(holdFrame);
    holdFrame = 0;
    holding = false;
    holdKind = '';
    frameObserver?.disconnect();
    frameObserver = null;
    for (const cleanup of frameCleanups.splice(0)) cleanup();
  }

  function moved() {
    userMoved = true;
    if (holding) stopHolding();
    if (pinned.length) release();
  }

  function watchFrameInput() {
    const seen = new WeakSet(), options = { capture: true, passive: true };
    const watch = frame => {
      if (seen.has(frame)) return;
      seen.add(frame);
      let unbind = () => {};
      const bind = () => {
        unbind();
        try {
          const child = frame.contentDocument;
          if (!child) return;
          for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown']) child.addEventListener(type, moved, options);
          unbind = () => {
            for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown']) child.removeEventListener(type, moved, options);
          };
          frameObserver?.observe(child, { childList: true, subtree: true });
          scan(child);
        } catch { /* Cross-origin frames yield through host blur below. */ }
      };
      frame.addEventListener('load', bind);
      frameCleanups.push(() => { unbind(); frame.removeEventListener('load', bind); });
      bind();
    };
    const scan = rootNode => {
      if (rootNode.matches?.('iframe')) watch(rootNode);
      for (const frame of rootNode.querySelectorAll?.('iframe') || []) watch(frame);
    };
    if (win.MutationObserver) {
      frameObserver = new win.MutationObserver(records => {
        if (!holding) return;
        for (const record of records) for (const node of record.addedNodes) {
          if (node.nodeType === 1) scan(node);
        }
      });
      frameObserver.observe(chat, { childList: true, subtree: true });
    }
    scan(chat);
  }

  function pinTail(before, all, duration) {
    if (pinned.length) release();
    for (const message of tailMessages(PIN_TAIL)) {
      const value = message.style.getPropertyValue('content-visibility');
      if (value === 'visible' || (!all && (before?.has(message) || value))) continue;
      pinned.push({ message, value, priority: message.style.getPropertyPriority('content-visibility') });
      message.style.setProperty('content-visibility', 'visible');
    }
    if (pinned.length) releaseTimer = win.setTimeout(release, Math.max(RELEASE_MS, duration + 100));
  }

  function startHold(apply, duration, kind) {
    stopHolding();
    holding = true;
    holdKind = kind;
    userMoved = false;
    watchFrameInput();
    stopAt = now() + duration;
    apply();
    const tick = () => {
      holdFrame = 0;
      if (destroyed) return;
      if (userMoved || now() > stopAt) {
        stopHolding();
        release();
        capture();
        return;
      }
      apply();
      holdFrame = win.requestAnimationFrame(tick);
    };
    holdFrame = win.requestAnimationFrame(tick);
  }

  function restore() {
    const saved = anchor, list = port.context()?.chat, before = known;
    known = null;
    if (destroyed || !saved || !Array.isArray(list)) return;
    // Identity checks distinguish a single deletion from multi-delete or chat switch.
    if (list.length !== saved.count - 1) return;
    const lastDeleted = !list.includes(saved.last) && list[list.length - 1] === saved.beforeLast;
    if (!lastDeleted && list[list.length - 1] !== saved.last) return;
    if (lastDeleted && saved.atBottom) {
      pinTail(before, true, LAST_HOLD_MS);
      startHold(() => { chat.scrollTop = chat.scrollHeight; }, LAST_HOLD_MS, 'delete');
      return;
    }
    let id = list.indexOf(saved.data), offset = saved.offset;
    if (id < 0) {
      id = saved.after.map(data => list.indexOf(data)).find(index => index >= 0) ?? -1;
      offset = Math.max(0, offset);
    }
    if (id < 0 && lastDeleted) {
      const prior = saved.before.find(item => list.includes(item.data));
      if (prior) { id = list.indexOf(prior.data); offset = prior.offset; }
    }
    if (id < 0) return;
    const duration = lastDeleted ? LAST_HOLD_MS : HOLD_MS;
    pinTail(before, !before, duration);
    const targetId = String(id);
    const apply = () => {
      let message = null;
      const kids = chat.children;
      for (let i = kids.length - 1; i >= 0; i--) {
        if (kids[i].getAttribute?.('mesid') === targetId && kids[i].classList?.contains('mes')) { message = kids[i]; break; }
      }
      if (!message) return;
      const drift = message.getBoundingClientRect().top - chat.getBoundingClientRect().top - offset;
      if (Math.abs(drift) > 1) chat.scrollTop += drift;
    };
    startHold(apply, duration, 'delete');
  }

  function reset() {
    anchor = null;
    known = null;
    anchorDirty = true;
    if (holding) stopHolding();
    if (pinned.length) release();
    win.clearTimeout(resetTimer);
    resetTimer = win.setTimeout(() => { resetTimer = 0; capture(); }, 300);
  }

  function isPassiveReadingTarget(target) {
    const el = target?.nodeType === 1 ? target : target?.parentElement;
    if (!el?.closest) return false;
    // 普通阅读与滑动点击（正文段落、代码块、状态栏、顶栏、侧栏、楼层导航、宠物）绝不会直接触发删除，零回流放行。
    return Boolean(el.closest('.mes_text,.cwn-header,.cwn-rail,.cwn-floor-nav,.cwn-clawd,.cwn-pile'));
  }

  function onPointerDown(event) {
    userMoved = true;
    if (holding) stopHolding();
    if (pinned.length) release();
    known = new WeakSet(tailMessages(PIN_TAIL));
    if (isPassiveReadingTarget(event?.target)) return;
    const list = port.context()?.chat;
    if (!anchorDirty && anchor && Array.isArray(list) && list.length === capturedCount
      && chat.scrollTop === capturedTop && chat.scrollHeight === capturedHeight) {
      return;
    }
    capture();
  }

  function onHostBlur(event) {
    if (!holding || event.target !== win) return;
    const frame = doc.activeElement;
    if (frame?.tagName !== 'IFRAME' || !chat.contains(frame)) { moved(); return; }
    try { if (!frame.contentDocument) moved(); } catch { moved(); }
  }

  function onScroll(event) {
    if (event.target === chat) scheduleCapture();
  }

  const listeners = [
    [doc, 'scroll', onScroll, { capture: true, passive: true }],
    [doc, 'pointerdown', onPointerDown, { capture: true, passive: true }],
    [win, 'blur', onHostBlur, { passive: true }],
    ...['wheel', 'touchstart', 'keydown'].map(type => [doc, type, moved, { capture: true, passive: true }]),
  ];
  for (const [target, type, fn, options] of listeners) target.addEventListener(type, fn, options);

  const deleteMode = doc.getElementById('dialogue_del_mes');
  const deleteModeActive = () => Boolean(
    deleteMode
    && !deleteMode.hidden
    && (deleteMode.style.display ? deleteMode.style.display !== 'none' : win.getComputedStyle(deleteMode).display !== 'none')
  );
  let modeOpen = deleteModeActive();
  const modeObserver = deleteMode && win.MutationObserver ? new win.MutationObserver(() => {
    const open = deleteModeActive();
    if (open === modeOpen) return;
    modeOpen = open;
    if (!open) {
      if (holdKind === 'mode') { stopHolding(); release(); }
      return;
    }
    const saved = anchor, list = port.context()?.chat;
    if (!saved || !Array.isArray(list) || list.length !== saved.count) return;
    const id = list.indexOf(saved.data);
    if (id < 0) return;
    pinTail(known, saved.atBottom || !known, LAST_HOLD_MS);
    startHold(() => {
      if (saved.atBottom) { chat.scrollTop = chat.scrollHeight; return; }
      const message = chat.querySelector(`:scope > .mes[mesid="${id}"]`);
      if (message) {
        const drift = message.getBoundingClientRect().top - chat.getBoundingClientRect().top - saved.offset;
        if (Math.abs(drift) > 1) chat.scrollTop += drift;
      }
    }, LAST_HOLD_MS, 'mode');
  }) : null;
  modeObserver?.observe(deleteMode, { attributes: true, attributeFilter: ['style', 'hidden'] });

  const unsub = [
    port.subscribe(['MESSAGE_DELETED'], restore),
    port.subscribe(['CHAT_CHANGED', 'MORE_MESSAGES_LOADED'], reset),
  ];
  capture();

  return () => {
    if (destroyed) return;
    destroyed = true;
    modeObserver?.disconnect();
    win.cancelAnimationFrame(captureFrame);
    win.clearTimeout(resetTimer);
    stopHolding();
    release();
    for (const [target, type, fn, options] of listeners) target.removeEventListener(type, fn, options);
    for (const off of unsub) off();
    anchor = null;
    known = null;
  };
}
