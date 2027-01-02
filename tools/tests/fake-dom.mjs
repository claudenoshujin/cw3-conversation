// 测试共用的迷你 DOM 和存储：零依赖，只实现测试用到的事件和选择器行为，没有布局和样式。

export function createStorage(initial = {}) {
  const map = new Map(Object.entries(initial).map(([k, v]) => [k, String(v)]));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: k => { map.delete(k); },
    _map: map,
  };
}

function camelToDataAttr(prop) {
  return 'data-' + String(prop).replace(/[A-Z]/g, m => '-' + m.toLowerCase());
}

function matchSimple(node, simple) {
  if (!node || node.nodeType !== 1) return false;
  let rest = simple.trim();
  if (!rest || rest === '*') return true;

  // Attribute selectors: [name], [name=val], [name="val"]
  const attrs = [];
  rest = rest.replace(/\[([^\]]+)\]/g, (_, inner) => {
    attrs.push(inner.trim());
    return '';
  });

  // ID selector
  let idReq = null;
  rest = rest.replace(/#([a-zA-Z0-9_-]+)/g, (_, id) => {
    idReq = id;
    return '';
  });

  // Class selectors
  const classes = [];
  rest = rest.replace(/\.([a-zA-Z0-9_-]+)/g, (_, cls) => {
    classes.push(cls);
    return '';
  });

  const tagReq = rest.trim().toUpperCase();
  if (tagReq && node.tagName !== tagReq) return false;
  if (idReq !== null && node.id !== idReq) return false;
  for (const cls of classes) if (!node._classes.has(cls)) return false;

  for (const raw of attrs) {
    const eq = raw.indexOf('=');
    if (eq < 0) {
      if (!node.hasAttribute(raw)) return false;
    } else {
      const prefix = raw[eq - 1] === '^';
      const name = raw.slice(0, prefix ? eq - 1 : eq).trim();
      const val = raw.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      const actual = node.getAttribute(name);
      if (actual === null || (prefix ? !actual.startsWith(val) : actual !== val)) return false;
    }
  }
  return true;
}

function matchChain(node, selector, scopeNode) {
  let sel = selector.trim();
  let anchoredToScope = false;
  if (sel.startsWith(':scope')) {
    anchoredToScope = true;
    sel = sel.slice(':scope'.length).trim();
  }
  // Tokenize into alternating [combinator, simple] pairs from left to right.
  const tokens = [];
  let i = 0;
  while (i < sel.length) {
    while (i < sel.length && /\s/.test(sel[i])) i++;
    if (i >= sel.length) break;
    let comb = ' ';
    if (sel[i] === '>') {
      comb = '>';
      i++;
      while (i < sel.length && /\s/.test(sel[i])) i++;
    }
    let start = i, bracket = 0;
    while (i < sel.length) {
      const ch = sel[i];
      if (ch === '[') bracket++;
      else if (ch === ']') bracket = Math.max(0, bracket - 1);
      else if (bracket === 0 && (ch === '>' || /\s/.test(ch))) break;
      i++;
    }
    const part = sel.slice(start, i).trim();
    if (part) tokens.push({ comb, part });
  }
  if (!tokens.length) return false;

  // Match right-to-left recursively
  function step(cur, idx) {
    const { comb, part } = tokens[idx];
    if (!matchSimple(cur, part)) return false;
    if (idx === 0) {
      if (!anchoredToScope) return true;
      if (comb === '>') return cur.parentElement === scopeNode;
      let p = cur.parentElement;
      while (p) { if (p === scopeNode) return true; p = p.parentElement; }
      return false;
    }
    if (comb === '>') return Boolean(cur.parentElement && step(cur.parentElement, idx - 1));
    let p = cur.parentElement;
    while (p) {
      if (step(p, idx - 1)) return true;
      p = p.parentElement;
    }
    return false;
  }
  return step(node, tokens.length - 1);
}

function splitTopLevelCommas(sel) {
  const parts = [];
  let cur = '', bracket = 0;
  for (const ch of sel) {
    if (ch === '[') bracket++;
    else if (ch === ']') bracket = Math.max(0, bracket - 1);
    if (ch === ',' && bracket === 0) { parts.push(cur); cur = ''; }
    else cur += ch;
  }
  if (cur) parts.push(cur);
  return parts;
}

class FakeNode {
  constructor(tag, { id = '', doc = null, nodeType = 1 } = {}) {
    this.nodeType = nodeType;
    this.tagName = nodeType === 1 ? tag.toUpperCase() : tag;
    this.ownerDocument = doc;
    this.children = [];
    this.parentNode = null;
    this.parentElement = null;
    this.attributes = new Map();
    this._classes = new Set();
    this._listeners = [];
    this.hidden = false;
    this.disabled = false;
    this.checked = false;
    this.value = '';
    this.textContent = '';
    this.innerHTML = '';
    this.scrollTop = 0;
    this.scrollHeight = 400;
    this.clientHeight = 200;
    this.clientWidth = 800;
    this._styleMap = new Map();
    const styleMap = this._styleMap;
    const priorityMap = new Map();
    this.style = new Proxy({}, {
      get: (_, prop) => {
        if (prop === 'setProperty') return (k, v, p = '') => { styleMap.set(k, String(v)); if (p) priorityMap.set(k, String(p)); else priorityMap.delete(k); };
        if (prop === 'removeProperty') return k => { styleMap.delete(k); priorityMap.delete(k); };
        if (prop === 'getPropertyValue') return k => styleMap.get(k) ?? '';
        if (prop === 'getPropertyPriority') return k => priorityMap.get(k) ?? '';
        return styleMap.get(prop) ?? '';
      },
      set: (_, prop, val) => { styleMap.set(prop, String(val)); return true; },
    });
    this.classList = {
      add: (...cs) => cs.flatMap(c => String(c).split(/\s+/).filter(Boolean)).forEach(c => this._classes.add(c)),
      remove: (...cs) => cs.forEach(c => this._classes.delete(c)),
      toggle: (c, force) => {
        const on = force === undefined ? !this._classes.has(c) : Boolean(force);
        if (on) this._classes.add(c); else this._classes.delete(c);
        return on;
      },
      contains: c => this._classes.has(c),
    };
    this.dataset = new Proxy({}, {
      get: (_, prop) => {
        const key = camelToDataAttr(prop);
        return this.attributes.has(key) ? this.attributes.get(key) : undefined;
      },
      set: (_, prop, val) => { this.setAttribute(camelToDataAttr(prop), String(val)); return true; },
      deleteProperty: (_, prop) => { this.removeAttribute(camelToDataAttr(prop)); return true; },
    });
    if (id) this.id = id;
  }

  get id() { return this.attributes.get('id') || ''; }
  set id(v) {
    const old = this.attributes.get('id');
    if (old && this.ownerDocument) this.ownerDocument._unregisterId(old, this);
    if (v) {
      this.attributes.set('id', String(v));
      if (this.ownerDocument && this.isConnected) this.ownerDocument._registerId(String(v), this);
    } else {
      this.attributes.delete('id');
    }
  }

  get className() { return [...this._classes].join(' '); }
  set className(v) { this._classes = new Set(String(v).split(/\s+/).filter(Boolean)); }

  get isConnected() {
    let cur = this;
    while (cur) {
      if (cur._isDocRoot) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  get childNodes() { return this.children; }
  get firstElementChild() { return this.children.find(c => c.nodeType === 1) || null; }
  get previousElementSibling() {
    if (!this.parentNode) return null;
    const elems = this.parentNode.children.filter(c => c.nodeType === 1);
    const idx = elems.indexOf(this);
    return idx > 0 ? elems[idx - 1] : null;
  }
  get nextElementSibling() {
    if (!this.parentNode) return null;
    const elems = this.parentNode.children.filter(c => c.nodeType === 1);
    const idx = elems.indexOf(this);
    return idx >= 0 && idx < elems.length - 1 ? elems[idx + 1] : null;
  }

  _walkSubtree(fn) {
    fn(this);
    for (const c of this.children) c._walkSubtree(fn);
  }
  _syncIdIndex(connected) {
    if (!this.ownerDocument) return;
    this._walkSubtree(n => {
      if (n.id) {
        if (connected) this.ownerDocument._registerId(n.id, n);
        else this.ownerDocument._unregisterId(n.id, n);
      }
    });
  }
  _detach() {
    if (!this.parentNode) return;
    const wasConnected = this.isConnected;
    const idx = this.parentNode.children.indexOf(this);
    if (idx >= 0) this.parentNode.children.splice(idx, 1);
    this.parentNode = null;
    this.parentElement = null;
    if (wasConnected) this._syncIdIndex(false);
  }
  _insertAt(idx, node) {
    node._detach();
    node.parentNode = this;
    node.parentElement = this.nodeType === 1 ? this : null;
    this.children.splice(idx, 0, node);
    if (this.isConnected) node._syncIdIndex(true);
  }

  append(...nodes) {
    for (const n of nodes) {
      if (n?.nodeType === 11) this.append(...n.children);
      else if (n instanceof FakeNode) this._insertAt(this.children.length, n);
    }
  }
  prepend(...nodes) {
    let i = 0;
    for (const n of nodes) if (n instanceof FakeNode) this._insertAt(i++, n);
  }
  insertBefore(node, ref) {
    if (!ref) { this.append(node); return node; }
    if (node !== ref) node._detach();
    const idx = this.children.indexOf(ref);
    this._insertAt(idx < 0 ? this.children.length : idx, node);
    return node;
  }
  before(...nodes) {
    if (!this.parentNode) return;
    const p = this.parentNode;
    for (const n of nodes) {
      if (!(n instanceof FakeNode)) continue;
      const idx = p.children.indexOf(this);
      p._insertAt(idx, n);
    }
  }
  after(...nodes) {
    const next = this.parentNode?.children[this.parentNode.children.indexOf(this) + 1];
    for (const n of nodes) this.parentNode?.insertBefore(n, next);
  }
  replaceWith(node) {
    if (!this.parentNode) return;
    const p = this.parentNode;
    const idx = p.children.indexOf(this);
    this._detach();
    if (node instanceof FakeNode) p._insertAt(idx, node);
  }
  remove() { this._detach(); }
  replaceChildren(...nodes) {
    for (const c of [...this.children]) c._detach();
    this.append(...nodes);
  }
  contains(node) {
    let cur = node;
    while (cur) { if (cur === this) return true; cur = cur.parentNode; }
    return false;
  }

  setAttribute(k, v) {
    if (k === 'id') { this.id = v; return; }
    if (k === 'class') { this.className = v; return; }
    this.attributes.set(k, String(v));
  }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
  hasAttribute(k) { return this.attributes.has(k); }
  removeAttribute(k) {
    if (k === 'id') { this.id = ''; return; }
    this.attributes.delete(k);
  }
  toggleAttribute(k, force) {
    const on = force === undefined ? !this.hasAttribute(k) : Boolean(force);
    if (on) this.setAttribute(k, ''); else this.removeAttribute(k);
    return on;
  }

  matches(sel, scopeNode = null) {
    return splitTopLevelCommas(sel).some(part => matchChain(this, part, scopeNode));
  }
  closest(sel) {
    let cur = this;
    while (cur && cur.nodeType === 1) {
      if (cur.matches(sel)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = n => {
      for (const c of n.children) {
        if (c.nodeType === 1 && c.matches(sel, this)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  insertAdjacentHTML() {}
  getBoundingClientRect() { return { top: 0, left: 0, bottom: 20, right: 20, width: 20, height: 20 }; }
  getClientRects() { return this.hidden ? [] : [{ width: 20, height: 20 }]; }
  scrollTo(opts) {
    if (typeof opts === 'object' && opts && typeof opts.top === 'number') this.scrollTop = opts.top;
    this._scrolledTo = opts;
  }
  focus() { this._focused = true; }

  addEventListener(type, fn, opts = {}) {
    if (opts?.signal?.aborted) return;
    const rec = { type, fn, once: Boolean(opts?.once) };
    this._listeners.push(rec);
    opts?.signal?.addEventListener('abort', () => {
      const idx = this._listeners.indexOf(rec);
      if (idx >= 0) this._listeners.splice(idx, 1);
    }, { once: true });
  }
  dispatchEvent(ev) {
    const event = {
      type: ev.type,
      key: ev.key ?? '',
      target: ev.target ?? this,
      bubbles: ev.bubbles ?? true,
      defaultPrevented: false,
      _stopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this._stopped = true; },
      stopImmediatePropagation() { this._stopped = true; },
      ...ev,
    };
    let cur = this;
    while (cur) {
      for (const rec of [...cur._listeners]) {
        if (rec.type !== event.type) continue;
        if (rec.once) {
          const idx = cur._listeners.indexOf(rec);
          if (idx >= 0) cur._listeners.splice(idx, 1);
        }
        rec.fn(event);
        if (event._stopped) return !event.defaultPrevented;
      }
      if (!event.bubbles) break;
      cur = cur.parentElement;
    }
    return !event.defaultPrevented;
  }
  click() {
    this._clicked = (this._clicked || 0) + 1;
    this.dispatchEvent({ type: 'click', target: this, bubbles: true });
  }
}

export function createFakeDom({ mode = 'desktop', storage = createStorage() } = {}) {
  const idIndex = new Map();
  const doc = {
    baseURI: 'http://localhost:8000/',
    location: { origin: 'http://localhost:8000' },
    _registerId(id, node) { idIndex.set(id, node); },
    _unregisterId(id, node) { if (idIndex.get(id) === node) idIndex.delete(id); },
    getElementById(id) { return idIndex.get(id) || null; },
    createElement(tag) { return new FakeNode(tag, { doc }); },
    createComment(text = '') { const n = new FakeNode('#comment', { doc, nodeType: 8 }); n.textContent = text; return n; },
    createDocumentFragment() { return new FakeNode('#fragment', { doc, nodeType: 11 }); },
    createTextNode(text = '') { const n = new FakeNode('#text', { doc, nodeType: 3 }); n.textContent = text; return n; },
    querySelector(sel) { return doc.documentElement.querySelector(sel); },
    querySelectorAll(sel) { return doc.documentElement.querySelectorAll(sel); },
    addEventListener(t, fn, o) { doc.documentElement.addEventListener(t, fn, o); },
  };
  const html = new FakeNode('html', { doc });
  html._isDocRoot = true;
  html.dataset.cwnMode = mode;
  const head = new FakeNode('head', { doc });
  const body = new FakeNode('body', { doc });
  html.append(head, body);
  doc.documentElement = html;
  doc.head = head;
  doc.body = body;

  const win = {
    document: doc,
    localStorage: storage,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: fn => setTimeout(fn, 0),
    cancelAnimationFrame: id => clearTimeout(id),
    performance: { now: () => Date.now() },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    Event: class { constructor(type, init = {}) { this.type = type; this.bubbles = Boolean(init.bubbles); } },
    CustomEvent: class { constructor(type, init = {}) { this.type = type; this.bubbles = Boolean(init.bubbles); this.detail = init.detail; } },
    fetch: async () => ({ ok: true, json: async () => [] }),
  };
  doc.defaultView = win;
  return { doc, win, storage };
}

export function createImmediateLane() {
  return {
    request(_name, fn) { fn(); },
  };
}
