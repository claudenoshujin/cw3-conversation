// Makes ST's native #qr--popout draggable across desktop and mobile regardless of MovingUI,
// clamps it inside the viewport, persists its position, and wires keyboard access for close.
const STORAGE_KEY = 'cw3:qr-popout-pos';
const PAD = 8;
const DRAG_START = 2;

export function createQrPopout({ win, doc, signal }) {
  const root = doc.documentElement;
  const storage = () => win.localStorage;
  let current = null;
  let popLife = null;
  let pos = null;

  function viewport() {
    const vv = win.visualViewport;
    const width = Math.round(vv?.width || win.innerWidth || root.clientWidth || 360);
    const height = Math.round(vv?.height || win.innerHeight || root.clientHeight || 640);
    return { width, height };
  }

  function sizeOf(node) {
    const rect = node.getBoundingClientRect();
    const { width: vw } = viewport();
    return {
      width: rect.width > 0 ? rect.width : Math.min(340, Math.max(240, vw - PAD * 2)),
      height: rect.height > 0 ? rect.height : 180,
    };
  }

  function clamp(x, y, node = current) {
    const { width: vw, height: vh } = viewport();
    const { width: w, height: h } = sizeOf(node);
    const maxX = Math.max(PAD, vw - w - PAD);
    const maxY = Math.max(PAD, vh - h - PAD);
    return {
      x: Math.round(Math.min(maxX, Math.max(PAD, x))),
      y: Math.round(Math.min(maxY, Math.max(PAD, y))),
    };
  }

  function apply(x, y) {
    if (!current) return;
    pos = clamp(x, y, current);
    current.style.setProperty('--cwn-qr-x', pos.x + 'px');
    current.style.setProperty('--cwn-qr-y', pos.y + 'px');
  }

  function readSaved() {
    try {
      const raw = JSON.parse(storage()?.getItem(STORAGE_KEY) ?? 'null');
      if (raw && Number.isFinite(raw.x) && Number.isFinite(raw.y)) return { x: raw.x, y: raw.y };
    } catch {}
    return null;
  }

  function savePos(point) {
    try {
      storage()?.setItem(STORAGE_KEY, JSON.stringify({ x: point.x, y: point.y }));
    } catch {}
  }

  function defaultPos(node) {
    const { width: vw, height: vh } = viewport();
    const { width: w, height: h } = sizeOf(node);
    if (root.dataset.cwnMode === 'mobile' || vw <= 700) {
      return { x: (vw - w) / 2, y: Math.max(64, vh * 0.14) };
    }
    const rail = doc.getElementById('cwn-rail');
    const railRight = rail && !rail.hidden ? Math.max(0, rail.getBoundingClientRect().right) : 0;
    return {
      x: Math.max(railRight + 16, vw - w - 48),
      y: Math.max(68, vh - h - 160),
    };
  }

  function detach() {
    popLife?.abort();
    popLife = null;
    root.removeAttribute('data-cwn-qr-dragging');
    if (current) {
      current.removeAttribute('data-cwn-dragging');
      current.style.removeProperty('--cwn-qr-x');
      current.style.removeProperty('--cwn-qr-y');
      current = null;
    }
    pos = null;
  }

  function sync(node) {
    if (current === node) {
      if (current && pos) apply(pos.x, pos.y);
      return;
    }
    detach();
    if (!node) return;
    current = node;
    popLife = new AbortController();
    const popSignal = popLife.signal;

    const header = node.querySelector(':scope > .qr--header');
    const close = node.querySelector('.qr--close');
    if (close) {
      close.setAttribute('role', 'button');
      close.tabIndex = 0;
      close.title = '关闭并收回输入栏';
      close.setAttribute('aria-label', '关闭并收回输入栏');
      close.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          close.click();
        }
      }, { signal: popSignal });
    }

    const savedInitial = readSaved();
    let userPositioned = Boolean(savedInitial);
    const initial = savedInitial ?? defaultPos(node);
    apply(initial.x, initial.y);

    let drag = null;
    const stopDrag = (commit) => {
      if (!drag) return;
      const done = drag;
      drag = null;
      node.removeAttribute('data-cwn-dragging');
      root.removeAttribute('data-cwn-qr-dragging');
      if (header?.hasPointerCapture?.(done.id)) {
        try { header.releasePointerCapture(done.id); } catch {}
      }
      if (commit && done.moved && pos) {
        userPositioned = true;
        savePos(pos);
      }
    };

    if (header) {
      // Prevent ST's native MovingUI mousedown dragElement handler from fighting pointer drag.
      header.addEventListener('mousedown', event => {
        if (!event.target.closest('.qr--close,button,a,input,select,textarea')) {
          event.stopPropagation();
        }
      }, { capture: true, signal: popSignal });

      header.addEventListener('pointerdown', event => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (event.target.closest('.qr--close,button,a,input,select,textarea')) return;
        event.preventDefault();
        const origin = pos ?? clamp(node.getBoundingClientRect().left, node.getBoundingClientRect().top, node);
        drag = {
          id: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          originX: origin.x,
          originY: origin.y,
          moved: false,
        };
        try { header.setPointerCapture?.(event.pointerId); } catch {}
      }, { signal: popSignal });

      header.addEventListener('lostpointercapture', event => {
        if (drag && drag.id === event.pointerId) stopDrag(true);
      }, { signal: popSignal });
    }

    doc.addEventListener('pointermove', event => {
      if (!drag || drag.id !== event.pointerId) return;
      if (event.pointerType === 'mouse' && event.buttons === 0) {
        stopDrag(true);
        return;
      }
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < DRAG_START) return;
        drag.moved = true;
        node.setAttribute('data-cwn-dragging', '');
        root.setAttribute('data-cwn-qr-dragging', '');
      }
      apply(drag.originX + dx, drag.originY + dy);
    }, { signal: popSignal });

    doc.addEventListener('pointerup', event => {
      if (drag && drag.id === event.pointerId) stopDrag(true);
    }, { signal: popSignal });

    doc.addEventListener('pointercancel', event => {
      if (drag && drag.id === event.pointerId) stopDrag(false);
    }, { signal: popSignal });

    const keepInside = () => {
      if (!current || drag) return;
      const saved = readSaved();
      const target = saved ?? (userPositioned && pos ? pos : defaultPos(current));
      apply(target.x, target.y);
    };
    win.addEventListener?.('resize', keepInside, { passive: true, signal: popSignal });
    win.visualViewport?.addEventListener?.('resize', keepInside, { passive: true, signal: popSignal });
    const ro = typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(keepInside) : null;
    ro?.observe(node);
    popSignal.addEventListener('abort', () => {
      stopDrag(false);
      ro?.disconnect();
    }, { once: true });
  }

  signal?.addEventListener('abort', detach, { once: true });
  return { sync, detach };
}
