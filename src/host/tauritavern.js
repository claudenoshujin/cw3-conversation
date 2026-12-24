// TauriTavern-only runtime adaptations (iframe soft-parking & mobile IME pin).
export function isTauriTavern(win) {
  return Boolean(win?.__TAURITAVERN_EMBEDDED_RUNTIME__ || win?.location?.hostname === 'tauri.localhost');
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
