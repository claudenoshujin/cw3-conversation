import test from 'node:test';
import './clawd-lifecycle.test.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { createPrefs, COLOR_LIST } from '../src/core/prefs.js';
import { createNativePort } from '../src/host/native-port.js';
import { mountChatScroll } from '../src/chat/scroll.js';
import { mountMessageActions } from '../src/chat/message-actions.js';
import { createPageKit } from '../src/drawers/pages/page-kit.js';
import { mountCharacter } from '../src/drawers/pages/character.js';
import { mountPreferences } from '../src/drawers/pages/preferences.js';
import { isChristmasSeason, mountNoel } from '../src/themes/noel/noel-v95.js';
import * as routes from '../src/drawers/routes.js';
import { bindRhythm } from '../src/clawd/clawd-rhythm.js';
import { beginBallistic, advanceBallistic, sampleThrow, releaseThrow, dragTilt } from '../src/clawd/clawd-kinetics.js';
import { installClawdPointer } from '../src/clawd/clawd-pointer.js';
import { createClawdEmotion } from '../src/clawd/clawd-emotion.js';
import { createClawdGaze } from '../src/clawd/clawd-gaze.js';
import { createAmbient } from '../src/clawd/clawd-ambient.js';
import { mountClawdPile } from '../src/clawd/clawd-pile.js';
import { createClawdScroll, pauseIdleArt } from '../src/clawd/clawd-scroll.js';
import { align, dropPile, loadPile, unseat } from '../src/clawd/pile-layout.js';
import { pileArt } from '../src/clawd/pile-sprites.js';
import { halloweenPileCells } from '../src/clawd/pile-costume-art.js';
import { christmasPileCells } from '../src/themes/noel/noel-pile-art.js';
import { mountRailOrdering } from '../src/shell/rail-order.js';
import { mountRecents } from '../src/shell/recents.js';
import { attachCapabilities } from '../src/shell/account.js';
import { mountSelectMenu, optionRows } from '../src/shell/select-menu.js';
import { matchOptions, mountSuggestList } from '../src/shell/suggest-list.js';
import { hexToHsv, hsvToHex, hsvToRgba, mountColorPanel, parseHex } from '../src/shell/color-panel.js';
import { isDeletePrompt } from '../src/shell/delete-confirm.js';
import { mountOutsideClose } from '../src/shell/outside-close.js';
import { mountFloorNavigation } from '../src/chat/floor-navigation.js';
import { mountCompactMenus } from '../src/shell/compact-menus.js';
import { ROUTE_FILES, routeIcon } from '../src/core/route-icons.js';
import { icons } from '../src/core/ui-icons.js';
import { fold, leave, slideMark } from '../src/core/motion.js';

// ---------------------------------------------------------------------------
// Minimal zero-dependency DOM & Storage harness (real event/selector behavior)
// ---------------------------------------------------------------------------

function createStorage(initial = {}) {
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
      const name = raw.slice(0, eq).trim();
      const val = raw.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (node.getAttribute(name) !== val) return false;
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
    this.style = new Proxy({}, {
      get: (_, prop) => {
        if (prop === 'setProperty') return (k, v) => styleMap.set(k, String(v));
        if (prop === 'removeProperty') return k => styleMap.delete(k);
        if (prop === 'getPropertyValue') return k => styleMap.get(k) ?? '';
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

function createFakeDom({ mode = 'desktop', storage = createStorage() } = {}) {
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

function createImmediateLane() {
  return {
    request(_name, fn) { fn(); },
  };
}

// ---------------------------------------------------------------------------
// 1. src/core/prefs.js
// ---------------------------------------------------------------------------

test('prefs: cw3:* persistence, normalization, subscribe/unsubscribe', () => {
  const storage = createStorage();
  const prefs = createPrefs({ localStorage: storage });

  const events = [];
  const unsubKey = prefs.subscribe('theme', (k, v) => events.push(['key', k, v]));
  const unsubAll = prefs.subscribe('*', (k, v) => events.push(['all', k, v]));

  assert.equal(prefs.get('theme'), 'day');
  assert.equal(prefs.hasStored('theme'), false);

  assert.equal(prefs.set('theme', 'night'), true);
  assert.equal(prefs.get('theme'), 'night');
  assert.equal(storage.getItem('cw3:theme'), 'night');
  assert.equal(prefs.hasStored('theme'), true);
  assert.deepEqual(events, [['key', 'theme', 'night'], ['all', 'theme', 'night']]);

  // Setting same value is a no-op and does not fire subscribers
  assert.equal(prefs.set('theme', 'night'), false);
  assert.equal(events.length, 2);

  // Boolean serialization ('on'/'off') & numeric clamping
  assert.equal(prefs.set('genTimer', true), true);
  assert.equal(storage.getItem('cw3:genTimer'), 'on');
  assert.equal(prefs.set('lines', 99), true);
  assert.equal(prefs.get('lines'), '8');
  assert.equal(storage.getItem('cw3:lines'), '8');

  // Unsubscribe stops further notifications
  unsubKey();
  unsubAll();
  const before = events.length;
  assert.equal(prefs.set('theme', 'auto'), true);
  assert.equal(events.length, before);
});

test('prefs: legacy claude-web:* fallback reads and cw3:* precedence', () => {
  const storage = createStorage({
    'claude-web:theme-auto': 'auto',
    'claude-web:composer-lines': '5',
    'claude-web:bg-transparent': 'on',
    'cw3:lines': '3',
  });
  const prefs = createPrefs({ localStorage: storage });
  assert.equal(prefs.get('theme'), 'auto');
  assert.equal(prefs.get('transparent'), true);
  // cw3:lines takes precedence over claude-web:composer-lines
  assert.equal(prefs.get('lines'), '3');

  const nightLegacy = createPrefs({ localStorage: createStorage({ 'claude-web:variant': 'night' }) });
  assert.equal(nightLegacy.get('theme'), 'night');
});

test('prefs: registerGroup / unregisterGroup and resetColors', () => {
  const storage = createStorage();
  const prefs = createPrefs({ localStorage: storage });

  const unreg = prefs.registerGroup('custom-test', {
    label: '测试分组',
    order: 5,
    fields: [['customFlag', '开关', true]],
  });
  assert.equal(prefs.get('customFlag'), true);
  assert.equal(prefs.groups()[0].id, 'custom-test');
  assert.equal(prefs.set('customFlag', false), true);
  assert.equal(storage.getItem('cw3:customFlag'), 'off');

  unreg();
  assert.equal(prefs.groups().some(g => g.id === 'custom-test'), false);

  // resetColors clears all COLOR_LIST tint-* entries
  prefs.set('tint-bg', '#112233');
  prefs.set('tint-accent', '#abcdef');
  assert.equal(prefs.get('tint-bg'), '#112233');
  assert.equal(prefs.get('tint-accent'), '#abcdef');
  // Invalid hex color normalizes to ''
  prefs.set('tint-ink', 'not-a-color');
  assert.equal(prefs.get('tint-ink'), '');

  prefs.resetColors();
  for (const [k] of COLOR_LIST) {
    assert.equal(prefs.get('tint-' + k), '');
  }
});

// ---------------------------------------------------------------------------
// 2. src/host/native-port.js (Bug 2, Bug 9a, Bug 14, warnMissing)
// ---------------------------------------------------------------------------

test('native-port Bug 2: cw3:pinnedChats overlay protects CW pins across ST rename/cache flush and handles unpinning native pins', async () => {
  const { doc, win } = createFakeDom();
  const accountStorage = createStorage();
  const stNativeCache = {
    'char_Alice.png_N.jsonl': { group: '', avatar: 'Alice.png', file_name: 'N.jsonl' },
  };
  accountStorage.setItem('pinnedChats', JSON.stringify(stNativeCache));

  const ctxObj = {
    groupId: null,
    characterId: 0,
    chatId: 'N',
    characters: [{ name: 'Alice', avatar: 'Alice.png' }, { name: 'Bob', avatar: 'Bob.png' }],
    groups: [],
    accountStorage,
    getRequestHeaders: () => ({}),
  };
  const port = createNativePort(doc, () => ctxObj);

  const recN = { group: '', avatar: 'Alice.png', file: 'N' };
  const recA = { group: '', avatar: 'Alice.png', file: 'A' };
  const recB = { group: '', avatar: 'Bob.png', file: 'B' };

  assert.equal(port.isPinned(recN), true);
  assert.equal(port.togglePinned(recA), true);
  assert.equal(port.togglePinned(recB), true);
  assert.equal(port.isPinned(recA), true);
  assert.equal(port.isPinned(recB), true);
  // ST's 'pinnedChats' MUST remain untouched
  assert.deepEqual(JSON.parse(accountStorage.getItem('pinnedChats')), stNativeCache);

  // Simulate ST renaming N -> N2 from its in-memory cache (which only knows N)
  delete stNativeCache['char_Alice.png_N.jsonl'];
  stNativeCache['char_Alice.png_N2.jsonl'] = { group: '', avatar: 'Alice.png', file_name: 'N2.jsonl' };
  accountStorage.setItem('pinnedChats', JSON.stringify(stNativeCache));
  port.syncPinnedRename('N', 'N2');

  const recN2 = { group: '', avatar: 'Alice.png', file: 'N2' };
  assert.equal(port.isPinned(recN2), true);
  assert.equal(port.isPinned(recA), true, 'CW pin A survives ST native rename');
  assert.equal(port.isPinned(recB), true, 'CW pin B survives ST native rename');

  // Verify readRecents forwards merged pinned list (N2, A, B)
  let sentBody = null;
  win.fetch = async (_url, init) => {
    sentBody = JSON.parse(init.body);
    return { ok: true, json: async () => [] };
  };
  await port.readRecents(new AbortController().signal, []);
  const pinnedFiles = sentBody.pinned.map(p => p.file_name).sort();
  assert.deepEqual(pinnedFiles, ['A.jsonl', 'B.jsonl', 'N2.jsonl']);

  // Unpinning ST-native pin N2 creates a tombstone without mutating ST 'pinnedChats'
  assert.equal(port.togglePinned(recN2), true);
  assert.equal(port.isPinned(recN2), false);
  assert.ok(JSON.parse(accountStorage.getItem('pinnedChats'))['char_Alice.png_N2.jsonl']);
  // Even after another ST cache flush, N2 stays unpinned
  accountStorage.setItem('pinnedChats', JSON.stringify(stNativeCache));
  assert.equal(port.isPinned(recN2), false);
  // Re-pinning N2 clears tombstone
  assert.equal(port.togglePinned(recN2), true);
  assert.equal(port.isPinned(recN2), true);

  // Renaming and deleting CW-pinned chat A -> A2 keeps B intact
  assert.equal(port.syncPinnedRename('A.jsonl', 'A2.jsonl'), true);
  assert.equal(port.isPinned(recA), false);
  assert.equal(port.isPinned({ group: '', avatar: 'Alice.png', file: 'A2' }), true);
  assert.equal(port.isPinned(recB), true);

  // 酒馆改名事件带 avatarId：改的是别的角色的聊天时，不能记到当前角色上
  assert.equal(port.syncPinnedRename({ avatarId: 'Bob.png', oldFileName: 'B.jsonl', newFileName: 'B2.jsonl' }), true);
  assert.equal(port.isPinned({ group: '', avatar: 'Bob.png', file: 'B2' }), true);
  assert.equal(port.syncPinnedRename({ avatarId: 'Bob.png', oldFileName: 'B2.jsonl', newFileName: 'B.jsonl' }), true);

  assert.equal(port.syncPinnedDelete('A2.jsonl', false), true);
  assert.equal(port.isPinned({ group: '', avatar: 'Alice.png', file: 'A2' }), false);
  assert.equal(port.isPinned(recB), true);
});

test('native-port Bug 9a: searchLibrary throws without headers, surfaces non-OK failures, ignores AbortError', async () => {
  const { doc, win } = createFakeDom();
  let ctx = { characters: [], groups: [] };
  const port = createNativePort(doc, () => ctx);

  await assert.rejects(
    () => port.searchLibrary('hello', new AbortController().signal, () => {}),
    /搜索服务未就绪/
  );

  ctx = {
    characters: [{ name: 'Alice', avatar: 'a.png' }, { name: 'Bob', avatar: 'b.png' }],
    groups: [],
    getRequestHeaders: () => ({}),
  };
  let call = 0;
  win.fetch = async (url) => {
    const href = String(url);
    if (href.includes('api/chats/search')) {
      call++;
      if (call === 1) return { ok: false, status: 503, json: async () => [] };
      return { ok: true, json: async () => [{ file_name: 'chat1.jsonl', preview_message: 'hello world', last_mes: '2026-01-01' }] };
    }
    return { ok: true, json: async () => [{ mes: 'hello world snippet' }] };
  };
  const states = [], rows = [];
  await port.searchLibrary('hello', new AbortController().signal, (kind, value) => {
    if (kind === 'state') states.push(value);
    if (kind === 'row') rows.push(value);
  });
  const finalState = states.at(-1);
  assert.equal(finalState.done, true);
  assert.equal(finalState.total, 2);
  assert.equal(finalState.checked, 2);
  assert.equal(finalState.failed, 1);
  assert.equal(rows.length, 1);

  // AbortError must not increment failed or emit done:true
  const abortCtrl = new AbortController();
  win.fetch = async () => {
    abortCtrl.abort();
    const err = new Error('aborted');
    err.name = 'AbortError';
    throw err;
  };
  const abortStates = [];
  await port.searchLibrary('hello', abortCtrl.signal, (k, v) => {
    if (k === 'state') abortStates.push(v);
  });
  assert.equal(abortStates.every(s => s.failed === 0 && s.done === false), true);
});

test('native-port Bug 14 & warnMissing: extraDrawers filters native/hidden drawers and warnMissing dedupes', () => {
  const { doc } = createFakeDom();
  const holder = doc.createElement('div');
  holder.id = 'top-settings-holder';
  doc.body.append(holder);

  const addDrawer = ({ id, title, cls = '', hidden = false, display = '', toggleVisibility = '' }) => {
    const d = doc.createElement('div');
    d.className = 'drawer ' + cls;
    if (id) d.id = id;
    d.hidden = hidden;
    if (display) d.style.display = display;
    const toggle = doc.createElement('div');
    toggle.className = 'drawer-toggle';
    if (title) toggle.setAttribute('title', title);
    if (toggleVisibility) toggle.style.visibility = toggleVisibility;
    const panel = doc.createElement('div');
    panel.className = 'drawer-content';
    d.append(toggle, panel);
    holder.append(d);
    return { d, toggle, panel };
  };

  // Native endpoints must be excluded
  for (const nativeId of [
    'rightNavHolder', 'ai-config-button', 'sys-settings-button', 'user-settings-button',
    'extensions-settings-button', 'WI-SP-button', 'advanced-formatting-button',
    'backgrounds-button', 'persona-management-button',
  ]) {
    addDrawer({ id: nativeId, title: 'Native ' + nativeId });
  }
  // Hidden / displayNone / display:none third-party drawers must be skipped
  addDrawer({ id: 'ext-hidden', title: 'Hidden Ext', hidden: true });
  addDrawer({ id: 'ext-display-none-cls', title: 'DisplayNone Class', cls: 'displayNone' });
  addDrawer({ id: 'ext-display-none-style', title: 'DisplayNone Style', display: 'none' });
  // Valid third-party drawer with visibility:hidden on toggle MUST still be returned!
  addDrawer({ id: 'ext-visible', title: '第三方扩展面板', toggleVisibility: 'hidden' });

  const port = createNativePort(doc, () => ({}));
  const extras = port.extraDrawers();
  assert.equal(extras.length, 1);
  assert.equal(extras[0].id, 'ext-visible');
  assert.equal(extras[0].label, '第三方扩展面板');

  // warnMissing dedupes repeated labels
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    port.warnMissing('#missing-btn');
    port.warnMissing('#missing-btn');
    port.invoke(null, '#missing-btn');
    port.warnMissing('#another-missing');
    assert.equal(warnings.length, 2);
    assert.match(warnings[0], /#missing-btn/);
    assert.match(warnings[1], /#another-missing/);
  } finally {
    console.warn = origWarn;
  }
});

// ---------------------------------------------------------------------------
// 3. src/chat/scroll.js
// ---------------------------------------------------------------------------

test('scroll: mountChatScroll encapsulates inputScrollGeneration via epoch/userMoved/toBottom', () => {
  const { doc, win } = createFakeDom();
  const chat = doc.createElement('div');
  chat.id = 'chat';
  chat.scrollHeight = 1200;
  chat.clientHeight = 400;
  chat.scrollTop = 100;
  const anchor = doc.createElement('div');
  doc.body.append(chat, anchor);

  const port = {
    info: () => ({ file: 'chat-1' }),
    isBusy: () => false,
    atLast: () => null,
    autoScroll: () => ({ enabled: true, waifuMode: false }),
    subscribe: () => () => {},
  };
  const life = new AbortController();
  const scroll = mountChatScroll({
    doc, win, root: doc.documentElement, chat, anchor, port,
    lane: createImmediateLane(), signal: life.signal, onSample() {},
  });

  assert.equal(scroll.epoch(), 0);
  scroll.userMoved();
  assert.equal(scroll.epoch(), 1);

  scroll.toBottom();
  assert.equal(scroll.epoch(), 2);
  assert.equal(chat.scrollTop, 1200);

  // User scroll gesture events increment epoch
  chat.dispatchEvent({ type: 'wheel', bubbles: false });
  assert.equal(scroll.epoch(), 3);
  chat.dispatchEvent({ type: 'keydown', key: 'PageUp', bubbles: false });
  assert.equal(scroll.epoch(), 4);
  // Non-scroll keys must not increment epoch
  chat.dispatchEvent({ type: 'keydown', key: 'a', bubbles: false });
  assert.equal(scroll.epoch(), 4);

  assert.equal(scroll.jump.isConnected, true);
  scroll.dispose();
  life.abort();
  assert.equal(scroll.jump.isConnected, false);
});

// ---------------------------------------------------------------------------
// 4. src/chat/message-actions.js (Security Guard)
// ---------------------------------------------------------------------------

test('message-actions security guard: blocks forged roll buttons and allows only mounted controls', () => {
  const { doc } = createFakeDom();
  const chat = doc.createElement('div');
  chat.id = 'chat';
  doc.body.append(chat);

  const row = doc.createElement('div');
  row.className = 'mes last_mes';
  row.setAttribute('is_user', 'false');
  row.setAttribute('is_system', 'false');
  row.setAttribute('mesid', '1');

  const mesBlock = doc.createElement('div');
  mesBlock.className = 'mes_block';
  const chName = doc.createElement('div');
  chName.className = 'ch_name';
  const mesButtons = doc.createElement('div');
  mesButtons.className = 'mes_buttons';
  const extraHint = doc.createElement('div');
  extraHint.className = 'extraMesButtonsHint';
  const extras = doc.createElement('div');
  extras.className = 'extraMesButtons';
  for (const cls of ['mes_copy', 'mes_narrate']) {
    const native = doc.createElement('div');
    native.className = cls;
    extras.append(native);
  }
  mesButtons.append(extraHint, extras);
  chName.append(mesButtons);

  const mesText = doc.createElement('div');
  mesText.className = 'mes_text';
  const forgedInText = doc.createElement('button');
  forgedInText.className = 'cwn-row-roll';
  mesText.append(forgedInText);

  const forgedInButtons = doc.createElement('button');
  forgedInButtons.className = 'cwn-row-roll';
  mesButtons.append(forgedInButtons);

  mesBlock.append(chName, mesText);
  row.append(mesBlock);
  chat.append(row);

  let regenCalls = 0, swipeCalls = 0;
  const port = {
    atLast: () => row,
    swipeProjection: () => ({ count: 2, current: 0 }),
    swipeAvailable: () => true,
    isBusy: () => false,
    regenerate: target => { if (target === row) regenCalls++; return true; },
    swipe: async () => { swipeCalls++; return true; },
    subscribe: () => () => {},
  };

  const dispose = mountMessageActions({ doc, chat, lane: createImmediateLane(), port });

  // Forged button inside .mes_text must be rejected
  forgedInText.click();
  assert.equal(regenCalls, 0);
  assert.equal(swipeCalls, 0);

  // Forged button even inside .mes_buttons (not the button CW created) must be rejected
  forgedInButtons.click();
  assert.equal(regenCalls, 0);

  // Genuine CW-mounted roll button MUST trigger regenerate
  const realRoll = mesButtons.querySelectorAll('button.cwn-row-roll').find(node => node !== forgedInButtons);
  assert.ok(realRoll, 'CW roll button should be mounted');
  realRoll.click();
  assert.equal(regenCalls, 1);

  dispose();
  assert.equal(realRoll.isConnected, false);
  assert.deepEqual(extras.children.map(node => node.className), ['mes_copy', 'mes_narrate'], 'native buttons go home in order');
});

// ---------------------------------------------------------------------------
// 5. src/drawers/pages/character.js (Bug 4 & Bug 15)
// ---------------------------------------------------------------------------

test('character page Bug 4 & Bug 15: borrows/restores #tagList and enforces spoiler-free masking on desktop and mobile', () => {
  function runCase({ phone, spoilerSetting = false }) {
    const { doc, win } = createFakeDom({ mode: phone ? 'mobile' : 'desktop' });
    const panel = doc.createElement('div');
    panel.id = 'right-nav-panel';

    // Put a group block BEFORE character block to ensure .tags_view does not bind to group's button
    const groupBlock = doc.createElement('div');
    groupBlock.id = 'rm_group_chats_block';
    const groupTagsView = doc.createElement('button');
    groupTagsView.className = 'tags_view';
    groupBlock.append(groupTagsView);

    const chBlock = doc.createElement('div');
    chBlock.id = 'rm_ch_create_block';
    const form = doc.createElement('form');
    form.id = 'form_create';
    form.setAttribute('actiontype', 'editcharacter');
    const pole = doc.createElement('input');
    pole.id = 'avatar_url_pole';
    pole.value = 'alice.png';

    const descWrap = doc.createElement('div');
    descWrap.id = 'descriptionWrapper';
    const expand1 = doc.createElement('button');
    expand1.className = 'editor_maximize';
    const desc = doc.createElement('textarea');
    desc.id = 'description_textarea';
    desc.value = 'TOP SECRET DESCRIPTION';
    descWrap.append(expand1, desc);

    const firstWrap = doc.createElement('div');
    firstWrap.id = 'firstMessageWrapper';
    const first = doc.createElement('textarea');
    first.id = 'firstmessage_textarea';
    first.value = 'TOP SECRET FIRST MESSAGE';
    const expand2 = doc.createElement('button');
    expand2.className = 'editor_maximize';
    firstWrap.append(expand2, first);

    const counters = ['description_textarea', 'firstmessage_textarea'].map(id => {
      const counter = doc.createElement('span');
      counter.setAttribute('data-token-counter', id);
      return counter;
    });
    const favorite = doc.createElement('div');
    favorite.id = 'favorite_button';

    const tagInput = doc.createElement('input');
    tagInput.id = 'tagInput';
    const charTagsView = doc.createElement('button');
    charTagsView.className = 'tags_view';
    const tagList = doc.createElement('div');
    tagList.id = 'tagList';

    form.append(pole, favorite, descWrap, firstWrap, ...counters);
    chBlock.append(form, tagInput, charTagsView, tagList);
    panel.append(groupBlock, chBlock);
    doc.body.append(panel);

    const root = doc.createElement('div');
    panel.append(root);
    const ctx = {
      characterId: 0,
      groupId: null,
      characters: [{ name: 'Alice', avatar: 'alice.png', data: {} }],
      chatMetadata: {},
      powerUserSettings: { spoiler_free_mode: spoilerSetting },
    };
    const kit = createPageKit({
      doc, win, panel, phone, root,
      port: { avatarUrl: () => '', context: () => ctx },
      menu: { close() {} },
    });

    mountCharacter(kit);
    return { kit, root, chBlock, groupBlock, tagList, charTagsView, groupTagsView, desc, first };
  }

  // Desktop with spoiler_free_mode = true
  {
    const s = runCase({ phone: false, spoilerSetting: true });
    // Bug 4: #tagList borrowed and character's .tags_view chosen (not group's)
    assert.equal(s.root.contains(s.tagList), true);
    assert.equal(s.root.contains(s.charTagsView), true);
    assert.equal(s.groupBlock.contains(s.groupTagsView), true);

    // Bug 15 desktop masking
    assert.equal(s.desc.hidden, true);
    assert.equal(s.first.hidden, true);
    const reveals = s.root.querySelectorAll('.c87-excerpt');
    assert.equal(reveals.length, 2);
    assert.equal(reveals[0].textContent, '已开启无剧透模式 · 点击显示');

    // Expand button is hidden until revealed
    const expandBtn = s.root.querySelector('.c125-simple-action');
    assert.ok(expandBtn);
    assert.equal(expandBtn.hidden, true);

    reveals[0].click();
    assert.equal(s.desc.hidden, false);
    assert.equal(reveals[0].hidden, true);
    assert.equal(expandBtn.hidden, false);
    assert.equal(s.desc._focused, true);

    s.kit.reset();
    assert.equal(s.desc.hidden, false);
    assert.equal(s.first.hidden, false);
    assert.equal(s.chBlock.contains(s.tagList), true);
  }

  // Mobile with spoiler_free_mode = true masks preview text without leaking n.value
  {
    const s = runCase({ phone: true, spoilerSetting: true });
    assert.equal(s.desc.hidden, true);
    const previews = s.root.querySelectorAll('.c87-excerpt');
    assert.equal(previews[0].textContent, '已隐藏 · 点击显示');
    assert.equal(previews[0].textContent.includes('TOP SECRET'), false);
    previews[0].click();
    assert.equal(s.desc.hidden, false);
    s.kit.reset();
    assert.equal(s.desc.hidden, false);
  }

  // Desktop with spoiler_free_mode = false leaves textareas directly visible
  {
    const s = runCase({ phone: false, spoilerSetting: false });
    assert.equal(s.desc.hidden, false);
    assert.equal(s.first.hidden, false);
    assert.equal(s.root.querySelectorAll('.c87-excerpt').length, 0);
    s.kit.reset();
  }
});

test('preferences page: every registered field gets a control, including ones added later', () => {
  const ALL_CATEGORIES = ['外观', '界面', 'Clawd', '角色处理', '聊天', '生成与流式', '高级', '账户和语言'];
  const buildStock = doc => {
    const ids = [
      'themes', 'color-picker-block', 'ui_preset_import_button', 'ui_preset_export_button',
      'ui-preset-update-button', 'ui-preset-save-button', 'ui-preset-delete-button',
      'smooth_streaming_control', 'smooth_streaming_no_think_control', 'smooth_streaming_speed_control',
      'UI-language-block', 'account_controls', 'version_display',
    ];
    const nodes = ids.map(id => { const n = doc.createElement('div'); n.id = id; return n; });
    const names = ['themeToggles', 'AvatarAndChatDisplay', 'FontBlurChatWidthBlock', 'CharacterHandlingToggles', 'ChatMessageHandlingToggles', 'MiscellaneousToggles', 'STscriptToggles', 'AutoCompleteToggle'];
    for (const nm of names) {
      const box = doc.createElement('div');
      box.setAttribute('name', nm);
      const item = doc.createElement('label');
      item.textContent = nm;
      box.append(item);
      nodes.push(box);
    }
    const fpsWrap = doc.createElement('div');
    const fps = doc.createElement('input'); fps.id = 'streaming_fps';
    fpsWrap.append(fps);
    nodes.push(fpsWrap);
    return nodes;
  };

  for (const phone of [false, true]) {
    const { doc, win } = createFakeDom({ mode: phone ? 'mobile' : 'desktop' });
    win.getComputedStyle = () => ({ getPropertyValue: () => '#112233' });
    const prefs = createPrefs(win);
    const coreGroups = prefs.groups();

    const extend = (id, row, deps = {}) => {
      const group = prefs.groups().find(g => g.id === id);
      const fields = group.fields.map(f => [f.key, f.label, f.default, f.type, f]);
      prefs.registerGroup(id, { ...group, fields: [...fields, row], deps: { ...group.deps, ...deps } });
    };
    extend('appearance', ['tmpLook', '临时外观项', false], { tmpLook: s => s.theme === 'night' });
    extend('components', ['tmpFlag', '临时组件开关', false], { tmpFlag: s => s.genTimer });
    extend('components', ['tmpSize', '临时组件选项', 'a', [['a', '甲'], ['b', '乙']]]);
    prefs.registerGroup('tmp-group', {
      label: '临时分组', order: 90,
      fields: [['tmpOn', '临时分组开关', true], ['tmpText', '临时分组文本', '', 'text']],
      deps: { tmpText: s => s.tmpOn },
    });
    prefs.registerGroup('tmp-theme', {
      label: '临时主题', order: 80,
      theme: [{ key: 'tmpTheme', label: '雪夜' }],
      fields: [['tmpTheme', '雪夜主题', false], ['tmpSnow', '启用雪花', true], ['tmpGlow', '微光', false]],
      deps: { tmpGlow: s => s.tmpSnow },
    });

    const panel = doc.createElement('div');
    const nav = doc.createElement('nav');
    const navItem = doc.createElement('button');
    navItem.dataset.path = 'preferences';
    nav.append(navItem);
    const root = doc.createElement('div');
    panel.append(nav, root, ...buildStock(doc));
    doc.body.append(panel);

    const writes = [];
    const kit = createPageKit({ doc, win, panel, nav, root, phone, prefs, changePref: key => writes.push(key), menu: { close() {} } });
    mountPreferences(kit);

    const openPage = name => {
      if (!phone) {
        const btn = nav.querySelectorAll('.r6subnav button').find(b => b.textContent === name);
        assert.ok(btn, `desktop nav has ${name}`);
        btn.click();
      } else {
        const sel = root.querySelector('.r6prefsel select');
        assert.ok(sel, `mobile select present before switching to ${name}`);
        const opt = sel.querySelectorAll('option').find(o => o.textContent === name);
        assert.ok(opt, `mobile select has ${name}`);
        if (sel.value !== opt.value) {
          sel.value = opt.value;
          sel.dispatchEvent({ type: 'change' });
        }
      }
      assert.equal(root.querySelector('.c113-pref-title')?.textContent, name, `${phone ? 'mobile' : 'desktop'} title is ${name}`);
    };

    // 遍历全部 8 个分类，统计每个设置项实际被绘制的次数（既不能漏画，也不能画两次）。
    const totalCounts = new Map();
    const pages = {};
    for (const name of ALL_CATEGORIES) {
      openPage(name);
      writes.length = 0;
      for (const node of root.querySelectorAll('.r6cols input, .r6cols select')) {
        if (node.type !== 'file') node.dispatchEvent({ type: 'change' });
      }
      if (phone) {
        for (const sw of root.querySelectorAll('.r6cols button.c173-quote-switch')) {
          sw.click();
          sw.click(); // 恢复初始 aria-checked，仅记作 1 个控件
          writes.pop();
        }
      }
      const pageCounts = new Map();
      for (const key of writes) {
        pageCounts.set(key, (pageCounts.get(key) || 0) + 1);
        totalCounts.set(key, (totalCounts.get(key) || 0) + 1);
      }
      pages[name] = pageCounts;
    }

    const modeTag = phone ? 'mobile' : 'desktop';
    for (const group of coreGroups) {
      for (const { key } of group.fields) {
        const expected = group.id === 'background' ? 0 : 1;
        assert.equal(totalCounts.get(key) || 0, expected, `${modeTag} ${group.id}.${key} rendered count`);
      }
    }
    for (const key of ['tmpLook', 'tmpTheme', 'tmpSnow', 'tmpGlow']) {
      assert.equal(pages['外观'].get(key) || 0, 1, `${modeTag} 外观.${key} once`);
      assert.equal(totalCounts.get(key) || 0, 1, `${modeTag} total.${key} once`);
    }
    for (const key of ['tmpFlag', 'tmpSize', 'tmpOn', 'tmpText']) {
      assert.equal(pages['界面'].get(key) || 0, 1, `${modeTag} 界面.${key} once`);
      assert.equal(totalCounts.get(key) || 0, 1, `${modeTag} total.${key} once`);
    }

    const control = label => root.querySelectorAll('input, select, button[role=switch]').find(n => n.getAttribute('aria-label') === label);
    openPage('外观');
    // 主题自带选项与依赖显隐 + 从别处改动时的反向同步
    const themeSel = control('主题');
    assert.ok(themeSel.querySelectorAll('option').some(o => o.value === 'tmpTheme' && o.textContent === '雪夜'), `${modeTag} theme pack option`);
    const snowRow = control('启用雪花').closest('.r6row');
    const glowRow = control('微光').closest('.r6row');
    assert.equal(snowRow.hidden, true, `${modeTag} theme field hidden when pack off`);
    assert.equal(glowRow.hidden, true, `${modeTag} nested theme dep hidden when pack off`);
    prefs.set('tmpTheme', true);
    assert.equal(themeSel.value, 'tmpTheme', `${modeTag} reverse sync theme select`);
    assert.equal(snowRow.hidden, false, `${modeTag} theme field visible when pack on`);
    assert.equal(glowRow.hidden, false, `${modeTag} nested theme dep visible when pack & snow on`);
    prefs.set('tmpSnow', false);
    assert.equal(control('启用雪花').checked, false, `${modeTag} reverse sync theme checkbox`);
    assert.equal(glowRow.hidden, true, `${modeTag} nested theme dep reacts to snow off`);
    prefs.set('tmpTheme', false);
    assert.equal(snowRow.hidden, true, `${modeTag} theme field hides again`);

    const look = control('临时外观项').closest('.r6row');
    assert.equal(look.hidden, true);
    prefs.set('theme', 'night');
    assert.equal(look.hidden, false, `${modeTag} appearance deps`);

    prefs.set('reading-face', 'serif');
    assert.equal(control('正文字体').value, 'serif', `${modeTag} reverse sync reading-face`);
    prefs.set('reading-weight', '600');
    assert.equal(control('文字粗细').value, '600', `${modeTag} reverse sync reading-weight`);
    prefs.set('weightScope', 'all');
    assert.equal(control('作用范围').value, 'all', `${modeTag} reverse sync weightScope`);
    const quoteCtl = control('引号内文字变色');
    const nextQuote = !prefs.get('quote-tone');
    prefs.set('quote-tone', nextQuote);
    if (phone) {
      assert.equal(quoteCtl.classList.contains('c173-quote-switch'), true, 'mobile quote uses button switch');
      assert.equal(quoteCtl.getAttribute('aria-checked'), String(nextQuote), 'mobile reverse sync quote-tone');
    } else {
      assert.equal(quoteCtl.checked, nextQuote, 'desktop reverse sync quote-tone');
    }

    openPage('界面');
    assert.ok(root.querySelectorAll('h3').some(n => n.textContent === '临时分组'), `${modeTag} unknown group has its own card`);
    const flag = control('临时组件开关').closest('label');
    assert.equal(flag.hidden, true);
    prefs.set('genTimer', true);
    assert.equal(flag.hidden, false, `${modeTag} components deps`);
    prefs.set('tmpFlag', true);
    assert.equal(control('临时组件开关').checked, true, `${modeTag} reverse sync tmpFlag`);
    prefs.set('tmpSize', 'b');
    assert.equal(control('临时组件选项').value, 'b', `${modeTag} reverse sync tmpSize`);
    const text = control('临时分组文本').closest('.r6row');
    assert.equal(text.hidden, false);
    prefs.set('tmpOn', false);
    assert.equal(text.hidden, true, `${modeTag} unknown group deps`);

    openPage('Clawd');
    const nextClawd = !prefs.get('clawd');
    prefs.set('clawd', nextClawd);
    assert.equal(control('显示 Clawd').checked, nextClawd, `${modeTag} reverse sync clawd`);

    const search = control('搜索偏好设置');
    const hits = value => {
      search.value = value;
      search.dispatchEvent({ type: 'input' });
      return root.querySelectorAll('.c129-pref-result button').map(b => b.textContent);
    };
    assert.deepEqual(hits('临时外观项'), ['外观']);
    assert.deepEqual(hits('雪夜'), ['外观']);
    assert.deepEqual(hits('启用雪花'), ['外观']);
    for (const word of ['临时组件选项', '临时分组', '临时分组文本']) assert.deepEqual(hits(word), ['界面'], `${modeTag} ${word}`);
    kit.reset();
  }
});

// ---------------------------------------------------------------------------
// 6. src/themes/noel/noel-v95.js (Bug 18 seasonal default + clean dispose)
// ---------------------------------------------------------------------------

test('noel Bug 18: seasonal default Dec 20-26, explicit localStorage override, and clean dispose()', () => {
  // Exact boundary checks for isChristmasSeason
  assert.equal(isChristmasSeason(new Date(2026, 11, 19)), false);
  assert.equal(isChristmasSeason(new Date(2026, 11, 20)), true);
  assert.equal(isChristmasSeason(new Date(2026, 11, 24)), true);
  assert.equal(isChristmasSeason(new Date(2026, 11, 26)), true);
  assert.equal(isChristmasSeason(new Date(2026, 11, 27)), false);
  assert.equal(isChristmasSeason(new Date(2026, 0, 1)), false);
  assert.equal(isChristmasSeason(new Date(2026, 6, 15)), false);

  // Unsaved localStorage uses live isChristmasSeason() default via mountNoel -> prefs.registerGroup
  {
    const { doc, win } = createFakeDom({ storage: createStorage() });
    const header = doc.createElement('header'); header.className = 'cwn-header';
    const sheld = doc.createElement('div'); sheld.id = 'sheld';
    const chat = doc.createElement('div'); chat.id = 'chat';
    doc.body.append(header, sheld, chat);
    const prefs = createPrefs(win);
    const dispose = mountNoel({ doc, port: { subscribe: () => () => {} }, lane: createImmediateLane(), prefs, welcome: { onPaint: () => () => {} }, dressPile() {} });
    assert.equal(prefs.hasStored('noel'), false);
    assert.equal(prefs.get('noel'), isChristmasSeason());
    assert.deepEqual(prefs.groups().flatMap(g => g.theme || []), [{ key: 'noel', label: '圣诞' }], 'theme packs are listed for the preferences page');
    dispose();
  }

  // Explicit localStorage override wins over seasonal default (test 'off' and 'on')
  for (const [saved, expected] of [['off', false], ['on', true]]) {
    const { doc, win } = createFakeDom({ storage: createStorage({ 'cw3:noel': saved }) });
    const header = doc.createElement('header'); header.className = 'cwn-header';
    const sheld = doc.createElement('div'); sheld.id = 'sheld';
    const chat = doc.createElement('div'); chat.id = 'chat';
    doc.body.append(header, sheld, chat);
    const prefs = createPrefs(win);
    const dispose = mountNoel({ doc, port: { subscribe: () => () => {} }, lane: createImmediateLane(), prefs, welcome: { onPaint: () => () => {} }, dressPile() {} });
    assert.equal(prefs.get('noel'), expected);
    dispose();
  }

  // Full mount + load + welcome paint + folio + dispose cleanup
  const { doc, win } = createFakeDom({ storage: createStorage({ 'cw3:noel': 'on' }) });
  const header = doc.createElement('header'); header.className = 'cwn-header';
  const sheld = doc.createElement('div'); sheld.id = 'sheld';
  const chat = doc.createElement('div'); chat.id = 'chat';
  const msg = doc.createElement('div');
  msg.className = 'mes';
  msg.setAttribute('is_user', 'false');
  msg.setAttribute('is_system', 'false');
  chat.append(msg);
  const hero = doc.createElement('div');
  hero.className = 'cwn-welcome-hero';
  doc.body.append(header, sheld, chat, hero);

  const prefs = createPrefs(win);
  let welcomeListener = null;
  const welcome = {
    onPaint: fn => {
      welcomeListener = fn;
      fn({ hero, show: true, person: '哥哥' });
      return () => { welcomeListener = null; };
    },
  };
  let dress = null;
  const dispose = mountNoel({
    doc,
    port: { subscribe: () => () => {} },
    lane: createImmediateLane(),
    prefs,
    welcome,
    dressPile: load => { dress = load; },
  });

  // Trigger stylesheet load event to mount Noel DOM
  const link = doc.head.querySelector('link');
  assert.ok(link, 'noel stylesheet link should be appended');
  link.dispatchEvent({ type: 'load', bubbles: false });

  assert.equal(doc.documentElement.dataset.cwNoel, 'r9i');
  assert.equal(msg.hasAttribute('data-n179-letter'), true);
  assert.ok(hero.querySelector('.nv95-cover-issue'));
  assert.ok(hero.querySelector('.nv95-cover-greeting').textContent.includes('哥哥'));
  assert.ok(header.querySelector('.nv95-led-host'));
  assert.equal(header.querySelector('.nv95-home-garland'),null);
  assert.ok(sheld.querySelector('.nv95-snow'));

  // 小 Clawd 跟着主题换装，选了不换装、关了装饰或关了主题就脱掉。
  assert.equal(typeof dress, 'function');
  for (const [key, off, on] of [['noelClawd', 'off', 'santa'], ['decorations', false, true], ['noel', false, true]]) {
    prefs.set(key, off);
    assert.equal(dress, null, key + ' 关掉后要脱掉');
    prefs.set(key, on);
    if (key === 'noel') doc.head.querySelector('link').dispatchEvent({ type: 'load', bubbles: false });
    assert.equal(typeof dress, 'function', key + ' 打开后要穿回');
  }

  dispose();
  assert.equal(dress, null);
  assert.equal(doc.head.querySelector('link'), null, 'dispose removes stylesheet link');
  assert.equal(hero.querySelector('.nv95-cover-issue'), null, 'dispose removes welcome nodes');
  assert.equal(header.querySelector('.nv95-led-host'), null);
  assert.equal(sheld.querySelector('.nv95-snow'), null);
  assert.equal(msg.hasAttribute('data-n179-letter'), false, 'dispose removes data-n179-letter');
  assert.equal(doc.documentElement.dataset.cwNoel, undefined);
  assert.equal(prefs.groups().some(g => g.id === 'noel'), false, 'dispose unregisters noel prefs group');
  assert.equal(welcomeListener, null);
});

// ---------------------------------------------------------------------------
// 7. src/drawers/routes.js
// ---------------------------------------------------------------------------

test('routes: exports only hostActions returning { scope, reveal } without dead code', () => {
  assert.equal('mountHostCommands' in routes, false);
  assert.deepEqual(Object.keys(routes), ['hostActions']);

  let wentTo = null;
  const { doc, win } = createFakeDom();
  const actions = routes.hostActions({
    doc, win,
    port: { context: () => ({ groupId: 'g-1' }) },
    panel: doc.createElement('div'),
    go: dest => { wentTo = dest; },
  });
  assert.deepEqual(Object.keys(actions).sort(), ['reveal', 'scope']);
  actions.scope('character');
  assert.equal(wentTo, 'characters');
});

test('rail-order: saved order drops retired entries and keeps the rest', async () => {
  const saved = [
    { key: 'extensions', section: 'main' },
    { key: 'world', section: 'main' },
    { key: 'preferences', section: 'more' },
    { key: 'api', section: 'hidden' },
  ];
  const { doc, win } = createFakeDom({ storage: createStorage({ 'cw3:rail-order:me': JSON.stringify(saved) }) });
  const [primary, secondary] = ['div', 'div'].map(tag => doc.createElement(tag));
  const actionNodes = new Map(['presets', 'api', 'world'].map(key => {
    const node = doc.createElement('button'); node.id = key;
    return [key, node];
  }));
  const order = mountRailOrdering({
    doc, win, primary, secondary, actionNodes,
    port: { currentAccount: async () => 'me' },
    defaults: [['presets', '预设', 'main'], ['api', 'API 连接', 'main'], ['world', '世界书', 'main']],
  });
  order.show(true);
  await new Promise(resolve => setTimeout(resolve));
  assert.deepEqual(primary.children.map(node => node.id), ['world', 'presets']);
  assert.equal(secondary.children.length, 0);
  order.dispose();
});

test('rail-order: dragging, the handle menu and reset all apply to the sidebar and are saved at once', async () => {
  const { doc, win, storage } = createFakeDom();
  win.innerHeight = 600; win.addEventListener = () => {};
  win.visualViewport = { offsetLeft: 0, offsetTop: 0, width: 800, height: 600, addEventListener() {} };
  win.getComputedStyle = () => ({ getPropertyValue: () => '0' });
  const [primary, secondary, box] = ['div', 'div', 'div'].map(tag => doc.createElement(tag));
  doc.body.append(primary, secondary, box);
  const keys = ['presets', 'api', 'world'];
  const actionNodes = new Map(keys.map(key => { const node = doc.createElement('button'); node.id = key; return [key, node]; }));
  const order = mountRailOrdering({
    doc, win, primary, secondary, actionNodes, port: { currentAccount: async () => 'me' },
    defaults: [['presets', '预设', 'main'], ['api', 'API 连接', 'main'], ['world', '世界书', 'main']],
  });
  await order.edit(box);
  const list = box.querySelector('.cwn-rail-sort'), captured = [];
  list.setPointerCapture = id => captured.push(id);
  // 迷你 DOM 没有布局：每个标题和每一行都按 20px 高从上往下排。
  const flow = () => list.children.flatMap(group => group.children);
  for (const node of [...list.children, ...flow()]) {
    node.getBoundingClientRect = () => ({ top: flow().indexOf(node.dataset.cwnRailSection ? node.children[0] : node) * 20, height: 20 });
  }
  const row = key => list.querySelector(`[data-cwn-rail-name=${key}]`), grip = key => row(key).querySelector('button');
  const centre = node => node.getBoundingClientRect().top + 10;
  const pointer = (type, target, clientY, extra) => target.dispatchEvent({ type, target, clientY, pointerId: 1, button: 0, buttons: 1, ...extra });
  const shown = () => primary.children.map(node => node.id);
  const saved = () => Object.fromEntries(JSON.parse(storage.getItem('cw3:rail-order:me')).map(x => [x.key, x.section]));

  // 拖到第二行下半边：换到它后面，松手才保存。
  pointer('pointerdown', grip('presets'), centre(row('presets')));
  pointer('pointermove', list, centre(row('presets')) + 2);
  assert.deepEqual(captured, [], 'a tiny movement is still a click');
  pointer('pointermove', list, centre(row('api')) + 5);
  assert.deepEqual(captured, [1]);
  assert.deepEqual(shown(), keys, 'the sidebar waits for the drop');
  pointer('pointerup', list, 0);
  assert.deepEqual(shown(), ['api', 'presets', 'world']);
  grip('presets').dispatchEvent({ type: 'click', detail: 1 });
  assert.equal(doc.querySelector('.cwn-compact'), null, 'the click after a drop does not open the menu');

  // 拖进空的“已隐藏”；取消的拖动要还原。
  pointer('pointerdown', grip('world'), centre(row('world')));
  pointer('pointermove', list, 1000);
  pointer('pointerup', list, 1000);
  assert.deepEqual(shown(), ['api', 'presets']);
  assert.equal(saved().world, 'hidden');
  pointer('pointerdown', grip('api'), centre(row('api')));
  pointer('pointermove', list, 1000);
  pointer('pointercancel', list, 1000);
  assert.deepEqual(shown(), ['api', 'presets']);
  assert.equal(row('api').parentElement.dataset.cwnRailSection, 'main');

  // 把手菜单能完成同样的调整。
  const pick = label => doc.querySelector('.cwn-compact').querySelectorAll('button').find(b => b.children[1].textContent === label);
  grip('presets').click();
  assert.ok(pick('下移').disabled && !pick('上移').disabled);
  pick('上移').click();
  assert.deepEqual(shown(), ['presets', 'api']);
  assert.ok(pick('上移').disabled, 'the menu stays open and follows the new position');
  pick('更多').click();
  assert.deepEqual([shown(), secondary.children.map(node => node.id)], [['api'], ['presets']]);
  assert.equal(doc.querySelector('.cwn-compact'), null);

  box.querySelector('.cwn-rail-sort-reset').click();
  assert.deepEqual(shown(), keys);
  assert.deepEqual(saved(), { presets: 'main', api: 'main', world: 'main' });
  order.dispose();
});

test('route-icons: every route icon file exists and routes without a file fall back to a glyph', () => {
  const { doc } = createFakeDom();
  for (const key of Object.keys(ROUTE_FILES)) {
    const icon = routeIcon(doc, key);
    assert.equal(icon.dataset.cwnRoute, key);
    assert.ok(fs.existsSync(new URL(icon.src)), key);
  }
  assert.match(routeIcon(doc, 'persona').innerHTML, /^<svg/);
});

test('ui-icons: every referenced UI icon name exists', () => {
  const used = [];
  const walk = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) {
        const src = fs.readFileSync(full, 'utf8');
        if (!src.includes('ui-icons.js')) continue;
        for (const m of src.matchAll(/(?<![-/\w])icons\.(\w+)/g)) if (m[1] !== 'js') used.push(m[1]);
        for (const m of src.matchAll(/\bcard\(\w+,'[^']+','(\w+)'/g)) used.push(m[1]);
      }
    }
  };
  walk(fileURLToPath(new URL('../src', import.meta.url)));
  assert.ok(used.length);
  assert.deepEqual(used.filter(key => !icons[key]), []);
});

// 类名是拼出来的，清理样式时直接搜搜不到，曾经被当成死规则删掉。
test('message-actions: every generated button class still has a style rule', () => {
  const source = fs.readFileSync(new URL('../src/chat/message-actions.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../styles/base-shell.css', import.meta.url), 'utf8');
  const names = [...source.matchAll(/\bicon\('[^']+','(\w+)'\)/g)].map(m => m[1]);
  assert.ok(names.includes('roll'));
  // 左右翻页按钮在 .cwn-row-variants 里统一定样式。
  for (const name of names.filter(name => !['left', 'right'].includes(name))) assert.ok(css.includes('.cwn-row-' + name), name);
});

test('motion: leave and slideMark respect the shared duration and never strand a node', async () => {
  const make = (duration) => {
    const calls = [];
    let finish;
    const node = {
      calls,
      removed: 0,
      finish: () => finish(),
      remove() { this.removed++; },
      getBoundingClientRect: () => ({ left: 10, top: 0, width: 20, height: 10 }),
      ownerDocument: { defaultView: { getComputedStyle: () => ({ getPropertyValue: (k) => ({ '--cwn-dur': duration, '--cwn-dur-fast': duration === '0ms' ? '0ms' : '120ms' }[k] ?? 'ease') }) } },
      animate(frames, options) {
        calls.push(options);
        return { finished: new Promise((resolve) => { finish = resolve; }) };
      },
    };
    return node;
  };

  const moving = make('200ms');
  leave(moving);
  assert.equal(moving.inert, true, '淡出期间不能再响应点击');
  assert.equal(moving.removed, 0);
  assert.equal(moving.calls[0].duration, 200);
  moving.finish();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(moving.removed, 1);

  const reduced = make('0ms');
  leave(reduced);
  assert.equal(reduced.calls.length, 0, '减弱动态效果时不播放');
  assert.equal(reduced.removed, 1);

  const tab = make('200ms');
  slideMark(undefined, tab);
  slideMark(tab, tab);
  assert.equal(tab.calls.length, 0, '首次显示和点当前项不播放');
  slideMark(make('200ms'), tab);
  assert.equal(tab.calls[0].pseudoElement, '::before');
  assert.equal(tab.calls[0].duration, 120, '切换选中项用快档');
});

test('motion: fold switches state at once, resumes from the current height and cleans up', async () => {
  const make = (duration) => {
    const styles = { rowGap: '2px', getPropertyValue: (k) => (k === '--cwn-dur' ? duration : 'ease') };
    const attrs = new Set();
    let live = null;
    return {
      calls: [], attrs, hidden: true, parentElement: {},
      ownerDocument: { defaultView: { getComputedStyle: () => styles } },
      get offsetHeight() { return live ? live.height : this.hidden ? 0 : 80; },
      toggleAttribute: (name, on) => (on ? attrs.add(name) : attrs.delete(name)),
      removeAttribute: (name) => attrs.delete(name),
      getAnimations: () => (live ? [live] : []),
      animate(frames) {
        this.calls.push(frames);
        const run = { height: parseFloat(frames[0].height) };
        run.finished = new Promise((resolve, reject) => {
          run.cancel = () => { live = null; reject(new Error('cancelled')); };
          run.finish = () => { live = null; resolve(); };
        });
        live = run;
        return run;
      },
    };
  };
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  const list = make('200ms');
  fold(list, true);
  assert.equal(list.hidden, false);
  assert.deepEqual(list.calls[0].map((f) => [f.height, f.marginTop, f.opacity]), [['0px', '-2px', 0], ['80px', '0px', 1]]);

  list.getAnimations()[0].height = 20;
  fold(list, false);
  await settle();
  assert.equal(list.hidden, true, '状态立即切换，不等动画');
  assert.deepEqual(list.calls[1].map((f) => [f.height, f.marginTop, f.opacity]), [['20px', '-1.5px', 0.25], ['0px', '-2px', 0]], '中途反向从当前高度接着走');
  assert.ok(list.attrs.has('data-cwn-folding'), '被打断的那段动画不能提前收尾');
  list.getAnimations()[0].finish();
  await settle();
  assert.equal(list.attrs.size, 0, '收完后清掉标记');
  assert.equal(list.hidden, true, '收完后仍然隐藏');

  const reduced = make('0ms');
  fold(reduced, true);
  assert.equal(reduced.hidden, false);
  assert.equal(reduced.calls.length + reduced.attrs.size, 0, '减弱动态效果时直接到位');
});

test('recents: favorites follow chat rename and delete even before the rail is opened', async () => {
  const key = 'cw3:chat-tools:me:favorites';
  const star = (avatar, file) => ({ group: '', avatar, file_name: file + '.jsonl' });
  const { doc, win, storage } = createFakeDom({
    storage: createStorage({ [key]: JSON.stringify([star('Alice.png', 'A'), star('Bob.png', 'A')]) }),
  });
  const handlers = {};
  const context = () => ({ characterId: 0, characters: [{ name: 'Alice', avatar: 'Alice.png' }], chatId: 'A' });
  const native = createNativePort(doc, context);
  const recents = mountRecents({
    doc, win, container: doc.createElement('div'), onNativeChoice() {},
    port: {
      ...native,
      currentAccount: async () => 'me',
      subscribe(types, fn) { for (const type of types) handlers[type] = fn; return () => {}; },
    },
  });
  const settle = () => new Promise(resolve => setTimeout(resolve));
  const saved = () => JSON.parse(storage.getItem(key));

  handlers.CHAT_RENAMED({ avatarId: 'Bob.png', oldFileName: 'A.jsonl', newFileName: 'B.jsonl' });
  await settle();
  assert.deepEqual(saved(), [star('Alice.png', 'A'), star('Bob.png', 'B')], '只改对应角色的收藏');

  handlers.CHAT_DELETED('A');
  await settle();
  assert.deepEqual(saved(), [star('Bob.png', 'B')]);
  recents.dispose();
});

test('native-port: an updated extension runs its own update hook, and a broken hook does not fail the update', async () => {
  const { doc } = createFakeDom();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw3-hook-'));
  const home = path.join(dir, 'scripts/extensions/third-party/demo');
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  fs.writeFileSync(path.join(home, 'index.js'), 'export const migrate=async()=>{globalThis.__hookRuns++};export const broken=()=>{throw Error("boom")};');
  doc.baseURI = pathToFileURL(dir + '/').href;
  globalThis.__hookRuns = 0;
  const port = createNativePort(doc, () => ({}));
  const run = manifest => port.runExtensionUpdateHook('third-party/demo', manifest);

  await run({ js: 'index.js' });
  await run(undefined);
  assert.equal(globalThis.__hookRuns, 0, '没有升级步骤就什么都不做');
  await run({ js: 'index.js', hooks: { update: 'migrate' } });
  assert.equal(globalThis.__hookRuns, 1);

  const warn = console.warn;
  let warned = 0;
  console.warn = () => warned++;
  try {
    await run({ js: 'index.js', hooks: { update: 'broken' } });
    await run({ js: 'index.js', hooks: { update: 'missing' } });
  } finally { console.warn = warn; }
  assert.equal(warned, 2);
});

test('account menu: personas open beside the menu, and replace it only when there is no room', async () => {
  for (const { width, beside } of [{ width: 1280, beside: true }, { width: 375, beside: false }]) {
    const { doc, win, storage } = createFakeDom();
    win.innerWidth = width; win.innerHeight = 800; win.addEventListener = () => {};
    win.getComputedStyle = () => ({ getPropertyValue: () => '0' });
    const rail = doc.createElement('aside'), persona = doc.createElement('button'), input = doc.createElement('textarea');
    input.id = 'send_textarea';
    rail.append(persona); doc.body.append(rail, input);
    const create = doc.createElement;
    doc.createElement = tag => {
      const node = create(tag);
      if (tag === 'div') node.getBoundingClientRect = () => ({ top: 0, left: 8, right: 256, bottom: 300, width: 248, height: 300 });
      return node;
    };
    const picked = [], went = [], life = new AbortController();
    const api = { user_avatar: 'b.png', getUserAvatars: async () => ['a.png', 'b.png'], getUserAvatar: x => x, setUserAvatar: x => picked.push(x) };
    const account = attachCapabilities({
      doc, win, root: doc.documentElement, rail, chat: null, persona, editRail() {}, prefs: createPrefs({ localStorage: storage }),
      port: { info: () => ({ persona: '我' }), context: () => ({ powerUserSettings: { personas: { 'a.png': '甲', 'b.png': '乙' } } }), importHostModule: async () => api },
      go: key => went.push(key), setRail() {}, appearance() {}, refreshClawd() {}, signal: life.signal,
    });
    const menu = () => rail.querySelector('.c87-account'), side = () => rail.querySelector('.c87-side');
    const rows = box => box.querySelectorAll('.c87-opt'), names = box => rows(box).map(n => n.textContent);
    const settle = () => new Promise(resolve => setTimeout(resolve, 0));
    const escape = () => doc.documentElement.dispatchEvent({ type: 'keydown', key: 'Escape' });

    persona.click();
    const switcher = rows(menu())[0];
    switcher.click();
    await settle();
    if (beside) {
      assert.equal(names(menu())[0], '切换用户角色', 'the menu stays visible');
      assert.deepEqual(names(side()), ['甲', '乙']);
      assert.equal(side().style.left, '260px');
      assert.equal(switcher.getAttribute('aria-expanded'), 'true');
      assert.ok(rows(side())[1]._focused, 'the current persona takes focus');
      escape();
      assert.ok(menu() && !side(), 'Escape closes one level at a time');
      assert.equal(switcher.getAttribute('aria-expanded'), 'false');
      switcher.click();
      await settle();
      rows(side())[0].dispatchEvent({ type: 'pointerdown' });
      assert.ok(side(), 'pressing inside the side panel keeps it open');
      rows(side())[0].click();
    } else {
      assert.equal(side(), null);
      assert.deepEqual(names(menu()), ['‹  切换用户角色', '甲', '乙', '管理用户角色']);
      rows(menu())[1].click();
    }
    assert.deepEqual(picked, ['a.png']);
    assert.equal(menu(), null, 'choosing a persona closes everything');
    account.dispose(); life.abort();
  }
});

test('native-port: any recent chat can be renamed, exported or deleted without disturbing the open chat or other owners', async () => {
  const { doc, win } = createFakeDom();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw3-delete-'));
  fs.mkdirSync(path.join(dir, 'scripts'));
  const files = {
    'package.json': '{"type":"module"}',
    'script.js': 'const h=globalThis.__del;export const isChatSaving=false,is_send_press=false;export const doNewChat=async()=>h.open("新对话");export const deleteCharacterChatByName=(i,f)=>h.remove(i,f);export const renameChat=async(a,b)=>{h.note(`native rename ${a} ${b}`)};export const updateRemoteChatName=async(i,f)=>{h.note(`remote ${i} ${f}`)};export const saveChatConditional=async()=>{h.note("save")};',
    'scripts/group-chats.js': 'const h=globalThis.__del;export const is_group_generating=false;export const deleteGroupChat=(g,f)=>h.removeGroup("open",g,f);export const deleteGroupChatByName=(g,f)=>h.removeGroup("other",g,f);export const renameGroupChat=async(g,a,b)=>{h.note(`group ${g} ${a} ${b}`)};',
    'scripts/popup.js': 'export const POPUP_RESULT={AFFIRMATIVE:1};export const Popup={show:{confirm:async(t,x)=>globalThis.__del.ask(x)}};export const POPUP_TYPE={INPUT:3};export const callGenericPopup=async()=>globalThis.__del.newName;',
    'scripts/utils.js': 'export const escapeHtml=s=>s.replaceAll("<","&lt;");export const download=(text,name)=>globalThis.__del.note(`download ${name} ${text}`);',
    'scripts/templates.js': 'export const renderTemplateAsync=async()=>"";',
  };
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  doc.baseURI = pathToFileURL(dir + '/').href;
  for (const id of ['send_textarea', 'file_form_input']) {
    const node = doc.createElement('input');
    node.id = id; node.value = ''; node.files = [];
    doc.body.append(node);
  }

  const handlers = {}, log = [], accountStorage = createStorage();
  const fire = (type, name) => (handlers[type] ?? []).forEach(fn => fn(name));
  let answer = 1, works = true;
  const ctx = {
    characterId: 0, chatId: 'A', chat: [], groups: [{ id: 'g', name: '群', chats: ['G1', 'G2'] }],
    characters: [{ name: 'Alice', avatar: 'Alice.png' }, { name: 'Bob', avatar: 'Bob.png' }],
    accountStorage, getRequestHeaders: () => ({}),
    eventTypes: { CHAT_DELETED: 'CHAT_DELETED', GROUP_CHAT_DELETED: 'GROUP_CHAT_DELETED', CHAT_RENAMED: 'CHAT_RENAMED' },
    eventSource: {
      emit: async (type, data) => fire(type, data),
      on: (type, fn) => (handlers[type] ??= []).push(fn),
      removeListener: (type, fn) => { handlers[type] = handlers[type].filter(x => x !== fn); },
    },
    openCharacterChat: async file => globalThis.__del.open(file),
  };
  globalThis.__del = {
    note: text => log.push(text),
    ask: text => { log.push('ask ' + text); return answer; },
    open: file => { log.push('open ' + file); ctx.chatId = file; },
    remove: async (index, file) => { log.push(`remove ${index} ${file}`); if (works) fire('CHAT_DELETED', file); },
    removeGroup: async (kind, group, file) => { log.push(`remove ${kind} ${group} ${file}`); fire('GROUP_CHAT_DELETED', file); },
  };
  let chats = [];
  win.fetch = async () => ({ ok: true, json: async () => chats });
  const toasts = [];
  win.toastr = { info: text => toasts.push(text), error: text => toasts.push(text), success() {} };
  const port = createNativePort(doc, () => ctx);
  port.subscribe(['CHAT_DELETED'], name => port.syncPinnedDelete(name, false));
  const item = (avatar, file, label = file) => ({ key: JSON.stringify(['character', avatar, file]), group: '', avatar, file, label });
  const steps = () => log.splice(0).filter(line => !line.startsWith('ask'));

  answer = 0;
  assert.equal(await port.deleteRecent(item('Bob.png', 'A', '<b>')), false);
  assert.deepEqual(log.splice(0), ['ask 「&lt;b>」会被永久删除，无法撤销。'], '取消后什么都不删，名字不当成 HTML');

  answer = 1;
  port.togglePinned(item('Alice.png', 'A'));
  port.togglePinned(item('Bob.png', 'A'));
  assert.equal(await port.deleteRecent(item('Bob.png', 'A')), true);
  assert.deepEqual(steps(), ['remove 1 A'], '删别人的对话不动当前对话');
  assert.equal(port.isPinned(item('Bob.png', 'A')), false);
  assert.equal(port.isPinned(item('Alice.png', 'A')), true, '当前角色的同名对话保留置顶');

  doc.getElementById('send_textarea').value = '草稿';
  assert.equal(await port.deleteRecent(item('Alice.png', 'A')), false);
  assert.deepEqual(log, [], '有草稿时不删当前对话');
  doc.getElementById('send_textarea').value = '';

  chats = [{ file_name: 'A.jsonl', last_mes: 9 }, { file_name: 'B.jsonl', last_mes: 1 }, { file_name: 'C.jsonl', last_mes: 5 }];
  assert.equal(await port.deleteRecent(item('Alice.png', 'A')), true);
  assert.deepEqual(steps(), ['open C', 'remove 0 A'], '先切到最近的另一条，再删');
  chats = [{ file_name: 'C.jsonl', last_mes: 5 }];
  assert.equal(await port.deleteRecent(item('Alice.png', 'C')), true);
  assert.deepEqual(steps(), ['open 新对话', 'remove 0 C'], '没有别的对话就新建一条');

  works = false;
  toasts.length = 0;
  const error = console.error;
  console.error = () => {};
  try { assert.equal(await port.deleteRecent(item('Bob.png', 'B')), false); } finally { console.error = error; }
  assert.equal(toasts.length, 1, '酒馆没删成时要告诉用户');
  steps();

  const chat = file => ({ key: JSON.stringify(['group', 'g', file]), group: 'g', avatar: '', file, label: file });
  assert.equal(await port.deleteRecent(chat('G1')), true);
  ctx.groupId = 'g'; ctx.chatId = 'G2';
  assert.equal(await port.deleteRecent(chat('G2')), true);
  assert.deepEqual(steps(), ['remove other g G1', 'remove open g G2']);

  // 改名和导出：对任意对话都直接生效，不切换当前对话
  ctx.groupId = undefined; ctx.chatId = 'C';
  ctx.characters[1].chat = 'B';
  port.subscribe(['CHAT_RENAMED'], event => port.syncPinnedRename(event));
  const sent = [];
  win.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    sent.push([url, body]);
    return { ok: true, json: async () => url.endsWith('rename') ? { ok: true, sanitizedFileName: '新名' } : { result: '正文' } };
  };
  globalThis.__del.newName = null;
  assert.equal(await port.renameRecent(item('Bob.png', 'B')), false);
  assert.deepEqual([sent.length, log.length], [0, 0], '取消改名什么都不做');

  globalThis.__del.newName = ' 新:名 ';
  port.togglePinned(item('Bob.png', 'B'));
  assert.equal(await port.renameRecent(item('Bob.png', 'B')), true);
  assert.deepEqual(sent.pop(), ['api/chats/rename', { is_group: false, avatar_url: 'Bob.png', original_file: 'B.jsonl', renamed_file: '新:名.jsonl' }]);
  assert.deepEqual(steps(), ['remote 1 新名'], '角色记着的对话跟着改名，当前对话不重载');
  assert.equal(port.isPinned(item('Bob.png', '新名')), true, '置顶跟着酒馆清理过的文件名走');
  assert.equal(await port.renameRecent(item('Bob.png', '旧的')), true);
  assert.deepEqual(steps(), [], '不是角色记着的那条就不动角色');
  assert.equal(await port.renameRecent(chat('G1')), true);
  assert.deepEqual(steps(), ['group g G1 新名']);
  assert.equal(await port.renameRecent(item('Alice.png', 'C')), true);
  assert.deepEqual(steps(), ['native rename C 新:名'], '当前对话交给酒馆改');

  assert.equal(await port.exportRecent(item('Bob.png', 'B')), true);
  assert.equal(sent.pop()[1].avatar_url, 'Bob.png');
  assert.deepEqual(steps(), ['download B.txt 正文']);
  assert.equal(await port.exportRecent(item('Alice.png', 'C')), true);
  assert.deepEqual(steps(), ['save', 'download C.txt 正文'], '导出当前对话前先保存');
  delete globalThis.__del;
});

test('native-port: leaving a temporary chat asks first once anything has been said', async () => {
  const { doc } = createFakeDom();
  let answer = 0, asked = 0, closed = 0;
  globalThis.__tempAsk = () => { asked++; return answer; };
  const popup = 'export const POPUP_RESULT={AFFIRMATIVE:1};export const Popup={show:{confirm:async()=>globalThis.__tempAsk()}};';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw3-popup-'));
  fs.mkdirSync(path.join(dir, 'scripts'));
  fs.writeFileSync(path.join(dir, 'scripts/popup.js'), popup);
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  doc.baseURI = pathToFileURL(dir + '/').href;
  const close = doc.createElement('a');
  close.id = 'option_close_chat';
  close.addEventListener('click', () => closed++);
  doc.body.append(close);

  const ctx = { name2: 'Assistant', chat: [{ extra: { type: 'assistant_note' } }] };
  const port = createNativePort(doc, () => ctx);
  assert.equal(port.inTemporary(), true);
  await port.leaveTemporary();
  assert.deepEqual([asked, closed], [0, 1], '没聊过就直接退出');

  ctx.chat.push({ is_user: false });
  await port.leaveTemporary();
  assert.deepEqual([asked, closed], [1, 1], '取消后留在原处');
  answer = 1;
  await port.leaveTemporary();
  assert.deepEqual([asked, closed], [2, 2]);

  ctx.characterId = 0;
  assert.equal(port.inTemporary(), false, '选了角色就不是临时聊天');
  delete globalThis.__tempAsk;
  fs.rmSync(dir, { recursive: true });
});

/** 迷你 DOM 没有下拉框的行为，这里用普通对象拼一个：两项直属，一个有名字的分组和一个没名字的分组，一项被酒馆藏起来。 */
function fakeSelect(extra = {}) {
  const view = { getComputedStyle: n => ({ display: n.gone ? 'none' : 'block' }), Event: class { constructor(type) { this.type = type; } } };
  const fired = [];
  const select = {
    tagName: 'SELECT', multiple: false, size: 0, ownerDocument: { defaultView: view }, fired,
    matches: () => false, closest: () => null, focus() {}, dispatchEvent: e => fired.push(e.type), ...extra,
  };
  const group = { label: '分组', disabled: true };
  select.options = [
    { label: '甲', parentElement: select, selected: true },
    { label: '乙', parentElement: select, selected: false },
    { label: '隐藏', parentElement: select, selected: false, gone: true },
    { label: '丙', parentElement: group, selected: false },
    { label: '丁', parentElement: { label: '' }, selected: false },
  ];
  return select;
}

test('select-menu: rows follow option state, groups become headings, hidden options are skipped', () => {
  const select = fakeSelect();
  const rows = optionRows(select, () => {});
  assert.deepEqual(rows.map(r => r ? (r.heading ? '#' + r.heading : r.label) : '—'), ['甲', '乙', '#分组', '丙', '—', '丁']);
  assert.equal(rows[0].checked, true);
  assert.equal(rows[3].disabled, true, '分组停用时组内选项也停用');
  select.options = [{ label: '🔵', title: '永久', parentElement: select }, { label: '甲', title: '说明', parentElement: select }];
  assert.deepEqual(optionRows(select, () => {}).map(r => r.label), ['🔵 永久', '甲'], '只有图标的选项补上提示文字');
  select.options = [];
  assert.deepEqual(optionRows(select, () => {}), [{ label: '没有可选项', disabled: true }]);
});

test('select-menu: takes over dropdowns only, and leaves card content and list boxes alone', () => {
  const { doc } = createFakeDom();
  const handlers = {};
  doc.addEventListener = (type, fn) => { handlers[type] = fn; };
  mountSelectMenu({ doc, signal: new AbortController().signal });
  // 菜单本身需要真实布局，在酒馆里测；这里拦下默认动作就算接管。
  const taken = Symbol('taken');
  const press = target => {
    try {
      handlers.mousedown({ button: 0, target, preventDefault() { throw taken; } });
      return false;
    } catch (reason) {
      if (reason === taken) return true;
      throw reason;
    }
  };
  const labelled = { getAttribute: () => '名称' };
  assert.equal(press(fakeSelect(labelled)), true);
  assert.equal(press(fakeSelect({ ...labelled, multiple: true })), false, '摊开的多选列表不接管');
  assert.equal(press(fakeSelect({ ...labelled, closest: s => s === '.mes_text' })), false, '角色卡正文不接管');
  assert.equal(press(fakeSelect({ ...labelled, matches: () => true })), false, '停用的不接管');
  assert.equal(press({ tagName: 'INPUT' }), false);
});

test('color-panel: hex codes survive the round trip, loose input is tidied up, junk is refused', () => {
  for (const hex of ['#000000', '#ffffff', '#fafcfe', '#d97757', '#ff0000', '#00ff00', '#0000ff', '#123456', '#ff0080']) assert.equal(hsvToHex(hexToHsv(hex)), hex);
  assert.equal(hsvToHex({ h: 360, s: 1, v: 1 }), '#ff0000', '色相滑块拉到头仍是红色');
  assert.equal(hsvToRgba({ ...hexToHsv('#2d2d2d'), a: .5 }), 'rgba(45, 45, 45, 0.5)', '酒馆的颜色带着透明度写回');
  assert.equal(parseHex(' D97757 '), '#d97757');
  assert.equal(parseHex('#abc'), '#aabbcc');
  for (const bad of ['', '#12', '#12345', 'red', '#gggggg']) assert.equal(parseHex(bad), null);
});

test('color-panel: takes over colour inputs only, and leaves card content alone', () => {
  const { doc } = createFakeDom();
  let click;
  doc.addEventListener = (type, fn) => { click = fn; };
  mountColorPanel({ doc, signal: new AbortController().signal });
  // 面板本身需要真实布局，在酒馆里测；这里拦下默认动作就算接管。
  const taken = Symbol('taken');
  const press = over => {
    const target = { tagName: 'INPUT', type: 'color', matches: () => false, closest: () => null, ...over };
    try {
      click({ target, preventDefault() { throw taken; } });
      return false;
    } catch (reason) {
      if (reason === taken) return true;
      throw reason;
    }
  };
  assert.equal(press({}), true);
  assert.equal(press({ type: 'text' }), false);
  assert.equal(press({ matches: () => true }), false, '停用的不接管');
  assert.equal(press({ closest: s => s === '.mes_text' }), false, '角色卡正文不接管');
  assert.equal(press({ tagName: 'TOOLCOOL-COLOR-PICKER', type: undefined }), true, '酒馆自带的取色组件也接管');
  assert.equal(press({ tagName: 'TOOLCOOL-COLOR-PICKER', closest: s => s === '.mes_text' }), false);
});

test('Clawd reacts once per IME commit, skips deletion and reads the last pasted mark', () => {
  const textarea = { value: '' }, events = {}, clips = [];
  const rhythm = bindRhythm({
    textarea, flex: {}, win: { performance, clearTimeout() {} }, port: { subscribe: () => () => {} },
    active: () => true, writing: () => false,
    listen: (_, name, fn) => { events[name] = fn; },
    compose: clip => { clips.push(clip); },
  });
  events.compositionstart();
  textarea.value = 'ni';
  events.input({ inputType: 'insertCompositionText', isComposing: true });
  textarea.value = '你？';
  events.compositionend({ data: '你？' });
  events.input({ inputType: 'insertText', data: '你？' });
  textarea.value = '你';
  events.input({ inputType: 'deleteContentBackward' });
  textarea.value = '你?好！';
  textarea.selectionStart = 4;
  events.input({ inputType: 'insertFromPaste' });
  assert.deepEqual(clips, ['tilt', 'wow']);
  rhythm.dispose();
});

test('Clawd cancels a pending idle clip when an interaction takes over', async () => {
  let run;
  const idle = createAmbient({
    win: { setTimeout(fn) { run = fn; }, clearTimeout() {} },
    riders: () => true, allowed: () => true, load: async () => true,
    play: () => assert.fail('stale idle animation'),
  });
  idle.schedule();
  const loading = run();
  idle.cancel();
  await loading;
});

test('Clawd keeps its planned idle time when scrolling reschedules it', () => {
  const waits = [], realNow = Date.now;
  let now = 1000;
  Date.now = () => now;
  try {
    const idle = createAmbient({
      win: { setTimeout(fn, ms) { waits.push(ms); }, clearTimeout() {} },
      riders: () => false, allowed: () => true, load: async () => true, play() {},
    });
    idle.schedule();
    now += 3000;
    idle.schedule();
    now += 60000;
    idle.schedule();
  } finally { Date.now = realNow; }
  assert.equal(waits[1], waits[0] - 3000);
  assert.ok(waits[2] > 0 && waits[2] < waits[0]);
});

test('clawd costumes: each companion gets its own art per costume', () => {
  for (const id of ['cowboy', 'wizard', 'shades']) {
    const looks = [null, halloweenPileCells, christmasPileCells].map(costume => pileArt(id, { eyes: 'open', pose: 'stand' }, costume));
    assert.equal(new Set(looks).size, 3, id + ' 的三种样子不能共用缓存');
    assert.ok(looks.every(look => !look.includes('undefined')), id + ' 用到了没有定义的颜色');
  }
});


test('Clawd reading history pauses idle motion without hiding either pet group', () => {
  const listeners=new Map(),timers=new Map(),notices=[];let id=0;
  const win={setTimeout:fn=>{timers.set(++id,fn);return id;},clearTimeout:key=>timers.delete(key)};
  for(const clip of ['', 'sleep', 'drowsy'])assert.equal(pauseIdleArt(true,clip),true);
  for(const clip of ['press','grab','drag','fly','land','pet','wake','write','stopped','done'])assert.equal(pauseIdleArt(true,clip),false);
  assert.equal(pauseIdleArt(false,''),false);
  const scroll=createClawdScroll({win,chat:{},listen:(_,event,fn)=>listeners.set(event,fn),willPause:()=>true,notify:(...values)=>notices.push(values)});
  scroll.sample(true,true);
  assert.deepEqual(scroll.state(),{paused:true});
  assert.deepEqual(notices,[[true]]);
  scroll.sample(true,false);assert.deepEqual(notices,[[true]]);
  scroll.sample(false,true);assert.deepEqual(scroll.state(),{paused:false});
  listeners.get('wheel')({isTrusted:true,deltaX:0,deltaY:-100,target:{closest:()=>null}});
  assert.deepEqual(scroll.state(),{paused:true});
  for(const fn of [...timers.values()])fn();
  assert.deepEqual(scroll.state(),{paused:false});
  assert.deepEqual(notices,[[true],[false],[true],[false]]);
  scroll.dispose();
});

test('Clawd emotions: random non-repeat, lazy decay, hover/hold pet, generation exemption and throw lock', () => {
  let t=0;
  const e=createClawdEmotion(()=>t,()=>0);
  assert.equal(e.poke(true),'poke1Shy');
  assert.equal(e.poke(true),'poke2');
  for(let i=0;i<8;i++)assert.ok(!['rage','sulk'].includes(e.poke(true)));
  const picks=Array.from({length:4},()=>e.poke(false));
  assert.ok(picks.every((p,i)=>i===0||p!==picks[i-1]));
  assert.equal(e.poke(false),'sulk');assert.ok(e.locked());
  assert.equal(e.poke(false),null);assert.equal(e.pet(),false);
  t+=3400;assert.equal(e.locked(),false);
  for(let i=0;i<4;i++)e.poke(false);
  t+=2200;assert.ok(!['rage','sulk'].includes(e.poke(false)));
  assert.equal(e.pet(),true);assert.equal(e.pet(),false);
  for(let i=0;i<4;i++)assert.ok(!['sulk','rage'].includes(e.poke(false)));
  assert.equal(e.poke(false),'sulk');t+=3401;
  e.thrown();e.thrown();assert.equal(e.landed(),null);
  e.thrown();assert.equal(e.landed(),'stomp');
  e.thrown();e.thrown();assert.equal(e.landed(),'sulk');
  assert.equal(e.locked(),true);e.cancel();assert.equal(e.locked(),false);
  t+=16000;assert.equal(e.landed(),null);
});

test('Clawd gaze: hysteresis, cardinal direction, cached geometry, idle glance and no hidden writes', () => {
  let t=0,id=0,rectReads=0,allowed=true,observed=0,disconnect=0;
  const handlers=new Map(),attrs=new Map(),timers=new Map();
  const button={setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k),
    getBoundingClientRect(){rectReads++;return {left:0,top:0,width:50,height:50};}};
  const win={performance:{now:()=>t},ResizeObserver:class{constructor(fn){this.fn=fn;}observe(){observed++;}disconnect(){disconnect++;}},
    setTimeout(fn,ms){timers.set(++id,{at:t+ms,fn});return id;},clearTimeout:key=>timers.delete(key)};
  const gaze=createClawdGaze({win,button,form:{},allowed:()=>allowed,listen:(_,n,f)=>handlers.set(n,f),rand:()=>0});
  const move=(x,y,buttons=0)=>handlers.get('pointermove')({clientX:x,clientY:y,pointerType:'mouse',buttons});
  const state=()=>attrs.get('data-cwn-look')||'';
  move(120,25);assert.equal(state(),'r');
  move(85,25);assert.equal(state(),'r');move(60,25);assert.equal(state(),'');
  move(25,-80);assert.equal(state(),'u');move(-80,25);assert.equal(state(),'l');
  move(25,130);assert.equal(state(),'d');move(300,25,1);assert.equal(state(),'d');
  assert.equal(rectReads,1);gaze.invalidate();move(25,25);assert.equal(rectReads,2);
  assert.equal(state(),'');move(25,130);assert.equal(state(),'d');move(25,25);assert.equal(state(),'');
  t=8000;for(const [key,v] of [...timers])if(v.at<=t&&timers.delete(key))v.fn();assert.equal(state(),'l');
  t=8900;for(const [key,v] of [...timers])if(v.at<=t&&timers.delete(key))v.fn();assert.equal(state(),'');
  allowed=false;gaze.sync();move(400,25);assert.equal(state(),'');assert.equal(rectReads,2);
  assert.equal(observed,1);assert.equal(timers.size,0);gaze.dispose();assert.equal(disconnect,1);
});

test('big Clawd ballistic: legacy reference trajectories at 60Hz', () => {
  const box={minX:-1500,maxX:1500,minY:-1500,ground:[[-1500,1500]]};
  function run(y,vx,vy,hz=60){
    const p=beginBallistic({x:0,y},{x:vx,y:vy});
    let ms=0,first=null,min=y,lastBounce=0,previous=0,squash=false;
    for(let i=0;i<1200&&!p.done;i++){
      advanceBallistic(p,1000/hz,box);
      ms+=1000/hz;min=Math.min(min,p.y);
      if(p.landed&&!first)first={t:ms,x:p.x,rise:y-min};
      if(p.bounces!==previous){
        const speed=Math.abs(p.vy);assert.ok(!previous||speed<lastBounce);
        lastBounce=speed;previous=p.bounces;
      }
      if(p.squash>0)squash=true;
      assert.ok(p.y<=0&&p.y>=box.minY);
    }
    assert.ok(p.done);assert.equal(p.y,0);assert.equal(p.vx,0);assert.equal(p.vy,0);
    assert.equal(p.rot,0);assert.equal(p.squash,0);assert.ok(p.bounces<=6);
    return {first,squash};
  }
  const cases=[[-200,0,0,667,0,0],[-200,0,1,267,0,0],[-200,0,-1,1500,0,179],
    [-200,.8,0,667,298,0],[-50,.8,0,317,163,0]];
  for(const [y,vx,vy,t,x,rise] of cases){
    const {first,squash}=run(y,vx,vy);
    assert.ok(Math.abs(first.t-t)<2,JSON.stringify(first));
    assert.ok(Math.abs(first.x-x)<1,JSON.stringify(first));
    assert.ok(Math.abs(first.rise-rise)<1.5,JSON.stringify(first));assert.ok(squash);
    for(const hz of [30,120]){
      const {first:other}=run(y,vx,vy,hz);
      assert.ok(Math.abs(first.t-other.t)<=40,JSON.stringify({hz,first,other}));
    }
  }
});

test('big Clawd ballistic: walls, ceiling, raw motion and live support', () => {
  const box={minX:-20,maxX:20,minY:-120,ground:[[-20,20]]};
  let p=beginBallistic({x:19,y:-70},{x:1,y:0});
  advanceBallistic(p,1000/60,box);assert.equal(p.x,20);assert.ok(p.vx<0);
  p=beginBallistic({x:0,y:-119},{x:0,y:-1});
  advanceBallistic(p,1000/60,box);assert.equal(p.y,-120);assert.ok(p.vy>0);
  let sample={at:0,x:0,y:0,vx:0,vy:0};
  sample=sampleThrow(sample,{at:16,x:16,y:0});
  assert.equal(sample.vx,.55);
  sample=sampleThrow(sample,{at:32,x:0,y:0});
  assert.ok(sample.vx<0);assert.ok(dragTilt(sample.vx)>0);
  assert.deepEqual(releaseThrow(sample,118),{x:0,y:0});
  const seat={id:'wizard',x:0,y:-25};
  let active=true,crossings=0;
  const contact=(x,from,to)=>active&&from<=seat.y&&to>=seat.y&&(crossings++,seat);
  p=beginBallistic({x:0,y:-90},{x:0,y:0});
  while(!p.landed)advanceBallistic(p,1000/60,box,contact);
  assert.equal(p.y,seat.y);assert.ok(p.bounces>0);assert.equal(p.done,false);
  active=false; // the small Clawd is picked up during the bounce
  for(let i=0;i<400&&!p.done;i++)advanceBallistic(p,1000/60,box,contact);
  assert.equal(p.y,0);assert.equal(p.seat,null);assert.equal(crossings,1);
  active=true;p=beginBallistic({x:0,y:-90},{x:0,y:0});
  for(let i=0;i<400&&!p.done;i++)advanceBallistic(p,1000/60,box,contact);
  assert.equal(p.done,true);assert.equal(p.seat,seat);assert.equal(p.y,-25);
});


test('big Clawd gesture lease: regrab, quiet release, cancel, support loss, resize and land before anger', () => {
  let t=0,next=1,capture=null,clip='',clipTimer=0,off=false,width=700,support=false,finishId=null;
  const frames=new Map(),timers=new Map(),handlers=new Map(),attrs=new Set(),properties=new Map(),clips=[];
  const style={setProperty:(k,v)=>properties.set(k,v),removeProperty:k=>properties.delete(k)};
  const rig={style:{transform:'',removeProperty(){this.transform='';}}};
  const button={style,querySelector:()=>rig,setAttribute:k=>attrs.add(k),removeAttribute:k=>attrs.delete(k),
    toggleAttribute(k,v){v?attrs.add(k):attrs.delete(k);},setPointerCapture:id=>capture=id,
    hasPointerCapture:id=>capture===id,releasePointerCapture:()=>capture=null};
  const form={},win={performance:{now:()=>t},visualViewport:{},ResizeObserver:class{observe(){}disconnect(){}},
    requestAnimationFrame(fn){const id=next++;frames.set(id,fn);return id;},cancelAnimationFrame:id=>frames.delete(id),
    setTimeout(fn,ms){const id=next++;timers.set(id,{at:t+ms,fn});return id;},clearTimeout:id=>timers.delete(id)};
  const listen=(el,event,fn)=>{if(el===button)handlers.set(event,fn);};
  const play=(name,ms=0,end=()=>play(''))=>{
    if(name!==clip){clips.push([t,name]);clip=name;}
    timers.delete(clipTimer);if(ms)clipTimer=win.setTimeout(end,ms);
  };
  const resume=()=>play('');
  function advance(ms){
    const end=t+ms;
    while(t<end-1e-6){
      t=Math.min(end,t+1000/60);
      for(const [id,info] of [...timers])if(info.at<=t&&timers.delete(id))info.fn();
      for(const [id,fn] of [...frames])if(frames.delete(id))fn(t);
    }
  }
  const point=()=>({x:parseFloat(properties.get('--cwn-clawd-x'))||0,y:parseFloat(properties.get('--cwn-clawd-y'))||0});
  function send(type,x,y){handlers.get(type)({pointerId:1,isPrimary:true,button:0,clientX:x,clientY:y,timeStamp:t});}
  const rect=(left,top,w,h)=>({left,top,right:left+w,bottom:top+h,width:w,height:h});
  const seat={id:'wizard',x:0,y:-40};
  const api=installClawdPointer({button,form,win,listen,play,resume,isMotionOff:()=>off,prepare(){},
    measure:p=>({body:rect(100+p.x,500+p.y,42,34),frame:rect(0,0,width,550),
      form:rect(20,534,width-40,80),viewport:rect(0,0,width,620),header:rect(0,0,width,40)}),
    ride:{capture(){},move(){},start(){},riders:()=>0,contact:(x,from,to)=>support&&Math.abs(x)<=16&&from<=seat.y&&to>=seat.y?seat:null,
      finish(x,y,id){finishId=id;}}});
  function lift(x=0){send('pointerdown',200,500);advance(16);send('pointermove',200+x,300);advance(100);}
  lift();send('pointerup',200,300);advance(200);
  const mid=point();assert.ok(mid.y<0);assert.equal(clip,'fly');
  send('pointerdown',200,300);advance(100);assert.deepEqual(point(),mid);
  send('pointerup',200,300);advance(3000);
  assert.equal(point().y,0);assert.equal(point().x,0);assert.equal(frames.size,0);
  assert.equal(clips.filter(([,c])=>c==='land').length,1);
  assert.equal(rig.style.transform,'');
  lift();send('pointercancel',200,300);advance(3000);
  assert.equal(point().y,0);assert.equal(frames.size,0);
  // Support is live and its removal after parking starts another fall.
  support=true;lift();send('pointerup',200,300);advance(3500);
  assert.equal(finishId,'wizard');assert.equal(point().y,-40);
  support=false;api.supportLost();advance(2500);
  assert.equal(finishId,null);assert.equal(point().y,0);
  // Re-frame while flying, then reduced motion cancels all remaining work.
  lift();send('pointerup',200,300);advance(100);width=210;api.reframe();advance(35);
  assert.ok(point().y<0);off=true;api.reduce();assert.equal(point().y,0);assert.equal(frames.size,0);
  off=false;width=700;
  // Pet is not a throw, and its timeout is cancelled on a new press.
  send('pointerdown',200,500);advance(700);assert.equal(clip,'pet');send('pointerup',200,500);advance(2500);
  advance(16000); // Isolate the next three throws from earlier intentional drops.
  for(let i=0;i<3;i++){
    send('pointerdown',200,500);advance(16);send('pointermove',250,300);advance(16);send('pointermove',270,300);
    send('pointerup',270,300);
    let landed;for(let j=0;j<300&&api.busy();j++)advance(16);
    assert.equal(point().y,0);assert.equal(clip,'land');landed=t;
    advance(800);assert.equal(clip,'land');
    advance(100);
    if(i===2){
      assert.ok(clip==='stomp'||clip==='stompSlap');
      const anger=clips.at(-1);assert.ok(anger[0]-landed>=800);
    }
    advance(900);
  }
  advance(16000);
  const hover=x=>handlers.get('pointermove')({pointerType:'mouse',buttons:0,clientX:x,clientY:20});
  for(const x of [200,210,198,210,198]){hover(x);advance(100);}
  assert.equal(clip,'pet');advance(2300);
  // Five rapid pokes build the shared irritability, then locked pet/drag is ignored.
  for(let i=0;i<5;i++){send('pointerdown',200,500);send('pointerup',200,500);advance(80);}
  assert.ok(clip==='sulk'||clip==='rage');const lockedClip=clip;
  send('pointerdown',200,500);advance(50);send('pointermove',260,300);assert.equal(clip,lockedClip);
  assert.equal(api.busy(),false);advance(3500);
  assert.equal(frames.size,0);api.dispose();assert.equal(rig.style.transform,'');
});

test('clawd-pile: a released piece and the piece it was holding fall instead of jumping', () => {
  const setup = motion => {
    const { doc, win } = createFakeDom({ storage: createStorage() });
    win.matchMedia = () => ({ matches: false, addEventListener() {} });
    win.addEventListener = () => {};
    win.performance = { now: () => 0 };
    win.setTimeout = () => 1;
    win.clearTimeout = () => {};
    const falls = [], impacts = [];
    const create = doc.createElement.bind(doc);
    doc.createElement = tag => {
      const node = create(tag);
      if (tag === 'div') node.getBoundingClientRect = () => ({ left: 0, top: 0, right: 600, bottom: 0, width: 600, height: 0 });
      if (tag === 'span') node.animate = (frames, options) => {
        const flight = { id: node.dataset.clawdId, frames, options, playState: 'finished', cancel() { this.playState = 'idle'; } };
        falls.push(flight);
        return flight;
      };
      if(tag==='img')node.animate=(frames,options)=>{
        const fx={frames,options,playState:'running',cancel(){this.playState='idle';}};
        impacts.push(fx);return fx;
      };
      return node;
    };
    const form = doc.createElement('form');
    doc.body.append(form);
    const pile = mountClawdPile({ doc, win, form, lane: createImmediateLane(), large: null, motion });
    const grip = id => [...form.querySelectorAll('.cwn-pile-piece')].find(n => n.dataset.clawdId === id).querySelector('button');
    const send = (id, type, x, y, timeStamp) => grip(id).dispatchEvent({ type, bubbles: false, button: 0, pointerId: 1, clientX: x, clientY: y, timeStamp });
    return { win, pile, falls, impacts, send, form };
  };

  const { win, pile, falls, impacts, send, form } = setup(true);
  // 默认布局里 wizard 坐在另外两只身上，两只都被拿走才会掉下来。
  send('cowboy', 'pointerdown', 500, 0);
  send('cowboy', 'pointermove', 300, -100);
  assert.deepEqual(falls.map(f => [f.id, f.frames[0].translate, f.frames.at(-1).translate]), [['wizard', '-16px 0px', '0px 0px']], 'the rider slides over the piece still under it');
  falls.length = 0;
  send('cowboy', 'pointerup', 300, -100);
  assert.deepEqual(falls.map(f => [f.id, f.frames[0].translate, f.frames.at(-1).translate]), [['cowboy', '0px -100px', '0px 0px']]);
  assert.ok(falls[0].options.duration >= 135 && falls[0].options.duration <= 580);
  falls.length = 0;
  send('shades', 'pointerdown', 550, 0);
  send('shades', 'pointermove', 450, -60);
  assert.deepEqual(falls.map(f => [f.id, f.frames[0].translate]), [['wizard', '0px -14px']], 'losing its last support drops the rider');
  send('shades', 'pointerup', 450, -60);
  falls.length = 0;
  // 向左甩：速度 1 像素/毫秒，应当比松手点再飘出 110 像素；停住再松手就不飘。
  const flick = releaseAt => {
    send('cowboy', 'pointerdown', 300, 0, 0);
    for (let i = 1; i <= 5; i++) send('cowboy', 'pointermove', 300 - i * 20, -i * 10, i * 20);
    send('cowboy', 'pointerup', 200, -50, releaseAt);
    return parseFloat(falls.at(-1).frames[0].translate);
  };
  assert.equal(flick(110), 110, 'a flick carries the piece on in the throw direction');
  assert.ok(falls.at(-1).frames.some(f => parseFloat(f.translate.split(' ')[1]) < -50), 'an upward flick arcs above the hand');
  assert.equal(flick(400), 0, 'pausing before release drops it straight down');

  // 飞到半空时抓住：原来的飞行停下，不移动就松手，从抓住的高度落下。
  const flight = falls.at(-1);
  flight.playState = 'running';
  win.getComputedStyle = () => ({ translate: '222px -40px' });
  falls.length = 0;
  send('cowboy', 'pointerdown', 222, -40, 500);
  assert.equal(flight.playState, 'idle', 'catching it stops the flight');
  send('cowboy', 'pointerup', 222, -40, 900);
  assert.deepEqual(falls.map(f => [f.id, f.frames[0].translate]), [['cowboy', '0px -40px']], 'it falls again from where it was caught');
  falls[0].onfinish();
  assert.equal(impacts.at(-1).options.duration,320,'landing squash owns the costume artwork');
  assert.equal(impacts.at(-1).frames[1].scale,'1.12 .86');
  const cowboy=[...form.querySelectorAll('.cwn-pile-piece')].find(n=>n.dataset.clawdId==='cowboy');
  assert.equal(cowboy.dataset.pose,'sit','landing recovers to an awake crouch');
  send('cowboy','pointerdown',222,0,950);
  assert.equal(impacts.at(-1).playState,'idle','a new grab cancels impact art');
  pile.dispose();

  const still = setup(false);
  still.send('cowboy', 'pointerdown', 500, 0);
  still.send('cowboy', 'pointermove', 300, -100);
  still.send('cowboy', 'pointerup', 300, -100);
  assert.equal(still.falls.length, 0, 'motion off places it directly');
  still.pile.dispose();
});

test('clawd-pile: a piece released near another snaps right above it', () => {
  const spread = () => ({ cowboy: { x: 100, on: [] }, shades: { x: 300, on: [] }, wizard: { x: 500, on: [] } });
  for (const [x, expected] of [[100, 100], [132, 100], [68, 100], [134, 134]]) {
    const state = spread();
    dropPile(state, 'wizard', x, 40, 600);
    assert.deepEqual(state.wizard, { x: expected, on: expected === 100 ? ['cowboy'] : [] }, `released at ${x}`);
  }
  const pair = { ...spread(), shades: { x: 134, on: [] } };
  dropPile(pair, 'wizard', 110, 40, 600);
  assert.deepEqual(pair.wizard, { x: 118, on: ['cowboy', 'shades'] }, 'two neighbours share the rider');

  const tower = spread();
  dropPile(tower, 'wizard', 110, 40, 600);
  dropPile(tower, 'shades', 90, 60, 600);
  assert.deepEqual([tower.shades.x, tower.shades.on], [100, ['wizard']], 'the highest piece catches it');
  unseat(tower, 'wizard', 600);
  assert.deepEqual([tower.shades.x, tower.shades.on], [100, ['cowboy']], 'pulling the middle out lowers the top one');

  const onBig = spread();
  dropPile(onBig, 'wizard', 230, 40, 600, { big: 200 });
  assert.deepEqual(onBig.wizard, { x: 200, on: ['big'] });
  align(onBig, 600, 20);
  assert.equal(onBig.wizard.x, 20, 'a rider follows the big one after a reload');
});

test('clawd-pile: pieces pushed to the same edge by a narrow window never share a spot', () => {
  const saved = { cowboy: { dx: 339, on: [] }, shades: { dx: 373, on: [] }, wizard: { dx: 339, on: ['cowboy'] } };
  for (const width of [838, 772, 320, 140]) {
    const state = loadPile(saved, width);
    assert.ok(Math.abs(state.cowboy.x - state.shades.x) >= 34, `width ${width}`);
    assert.equal(state.wizard.x, state.cowboy.x, 'the rider stays on its base');
  }
});

test('suggest-list: filters by label or value, and hands the native list attribute back on leave', () => {
  const options = [
    { value: '', label: 'None' },
    { value: 'gpt-4o', label: 'gpt-4o' },
    { value: 'a1b2', label: '备用密钥' },
    { value: 'gpt-old', label: 'gpt-old', disabled: true },
  ];
  assert.deepEqual(matchOptions(options, '').map(o => o.value), ['gpt-4o', 'a1b2'], '没有值的占位项和停用项不列');
  assert.deepEqual(matchOptions(options, ' GPT ').map(o => o.value), ['gpt-4o']);
  assert.deepEqual(matchOptions(options, '备用').map(o => o.value), ['a1b2']);

  const { doc } = createFakeDom();
  const handlers = {};
  doc.addEventListener = (type, fn) => { handlers[type] = fn; };
  const life = new AbortController();
  mountSuggestList({ doc, signal: life.signal });
  const field = type => {
    const node = doc.createElement('input');
    node.type = type;
    node.setAttribute('list', 'models');
    return node;
  };
  const text = field('text');
  handlers.focusin({ target: text });
  assert.equal(text.hasAttribute('list'), false, '聚焦时摘掉，浏览器不弹自己的列表');
  handlers.focusout({ target: text });
  assert.equal(text.getAttribute('list'), 'models');
  assert.equal(text.hasAttribute('role'), false);

  handlers.focusin({ target: text });
  life.abort();
  assert.equal(text.getAttribute('list'), 'models', '停用扩展时也要还原');

  const range = field('range');
  handlers.focusin({ target: range });
  assert.equal(range.getAttribute('list'), 'models', '滑块的刻度不接管');
});

test('outside-close: a press outside cancels a popup, but never one that was typed in, is loading or has a list open', () => {
  const { doc, win } = createFakeDom();
  const controller = new AbortController();
  const { signal } = controller;
  const origAdd = doc.addEventListener.bind(doc);
  doc.addEventListener = (type, fn, options) => {
    assert.deepEqual(options, { capture: true, passive: true, signal }, '监听跟着 signal 一起卸载');
    origAdd(type, fn, options);
  };
  mountOutsideClose({ doc, win, signal });

  let cancelled = 0;
  const popup = ({ transparent = false, closing = false, list = '' } = {}) => {
    const node = doc.createElement('dialog');
    node.matches = sel => sel === 'dialog' || !(transparent && sel.includes('.transparent_dialogue_popup')) && !(closing && sel.includes('[closing]'));
    node.list = list; // '' 没有列表，'open' 开着，'leaving' 正在淡出
    node.querySelector = sel => node.list === 'open' || node.list === 'leaving' && !sel.includes('.cwn-compact:not([inert])') ? {} : null;
    node.getBoundingClientRect = () => ({ left: 100, top: 100, right: 300, bottom: 200 });
    node.addEventListener('cancel', () => cancelled++);
    return node;
  };
  const press = (target, from, to = from) => {
    doc.documentElement.dispatchEvent({ type: 'pointerdown', target, clientX: from, clientY: 150 });
    doc.documentElement.dispatchEvent({ type: 'click', target, clientX: to, clientY: 150 });
  };
  const type = (target, kind) => doc.documentElement.dispatchEvent({
    type: 'input',
    target: { closest: () => target, matches: sel => kind !== 'textarea' && sel.includes(`[type=${kind}]`) },
  });

  const plain = popup();
  press(plain, 150);
  press(plain, 150, 20);
  assert.equal(cancelled, 0, '点内边距，或从里面拖到外面，都不关');
  type(plain, 'checkbox');
  press(plain, 20);
  assert.equal(cancelled, 1, '只拨过开关，点外面照常关');

  const searched = popup();
  type(searched, 'search');
  press(searched, 20);
  assert.equal(cancelled, 2, '搜索框里打字不算打过字，点外面照常关');

  const typed = popup();
  type(typed, 'text');
  press(typed, 20);
  const textareaPopup = popup();
  type(textareaPopup, 'textarea');
  press(textareaPopup, 20);
  press(popup({ transparent: true }), 20);
  press(popup({ closing: true }), 20);
  const listed = popup({ list: 'open' });
  press(listed, 20);
  assert.equal(cancelled, 2, '文本框/多行文本框打过字、加载中、正在关闭、下拉列表开着时都不关');
  listed.list = 'leaving';
  press(listed, 20);
  assert.equal(cancelled, 3, '第一下收起列表，紧接着的第二下就能关弹窗');

  let closed = 0;
  const cross = doc.createElement('div'); cross.id = 'select_chat_cross'; doc.body.append(cross);
  cross.addEventListener('click', () => closed++);
  const history = doc.createElement('div'); history.id = 'shadow_select_chat_popup';
  press(doc.createElement('div'), 20);
  assert.equal(closed, 0, '点历史对话窗口里面不关');
  press(history, 20);
  assert.equal(closed, 1, '历史对话窗口也能点外面关');

  controller.abort();
  press(popup(), 20);
  press(history, 20);
  assert.equal(cancelled, 3, 'abort 后不再响应弹窗点外关闭');
  assert.equal(closed, 1, 'abort 后不再响应历史窗口点外关闭');
});

test('delete-confirm: only real deletions are flagged, judged by the title unless the title says nothing', () => {
  const yes = [['删除角色？', '此操作无法撤销'], ['解散群聊？', ''], ['', '你确定要删除这个正则吗？'], ['你确定吗？', '将永久删除文件。'],
    ['Delete the World/Lorebook: "a"?', ''], ['', 'Are you sure you want to delete this prompt?'], ['Are you sure?', 'This will permanently delete the file.']];
  const no = [['开始新聊天？', '同时删除当前聊天文件'], ['', 'Preset name already exists. Overwrite?'], ['OpenRouter API key already exists', 'Your existing key will not be deleted.'],
    ['Are you sure you want to restore the group avatar?', 'Your custom image will be deleted'], ['你确定吗？', '重置提示词顺序']];
  for (const args of yes) assert.equal(isDeletePrompt(...args), true, args.join(' | '));
  for (const args of no) assert.equal(isDeletePrompt(...args), false, args.join(' | '));
});

test('background prefs & composer menus: reading veil defaults on, single floor button, composer buttons open native menus directly', () => {
  const { doc, win } = createFakeDom();
  win.visualViewport = { offsetLeft: 0, offsetTop: 0, width: 800, height: 600, addEventListener() {} };
  Object.assign(win, { addEventListener() {}, removeEventListener() {}, getComputedStyle: () => ({ getPropertyValue: () => '0' }) });
  const prefs = createPrefs(win);
  assert.equal(prefs.get('blur'), true, '半透明阅读层默认开启，避免透传背景时正文不可读');
  assert.equal(prefs.get('opacity'), '72');

  const sheld = doc.createElement('div'); sheld.id = 'sheld';
  const chat = doc.createElement('div'); chat.id = 'chat';
  const formSheld = doc.createElement('div'); formSheld.id = 'form_sheld';
  const extBtn = doc.createElement('button'); extBtn.id = 'extensionsMenuButton';
  const optBtn = doc.createElement('button'); optBtn.id = 'options_button';
  const jump = doc.createElement('button'); jump.className = 'cwn-bottom-jump';
  const sendForm = doc.createElement('form'); sendForm.id = 'send_form';
  formSheld.append(extBtn, optBtn, sendForm);
  sheld.append(chat, formSheld);
  doc.body.append(sheld);

  const port = {
    floorEnd: () => 6,
    isBusy: () => false,
    canTemporary: () => false,
    nativeHistory: () => {},
    subscribe: () => () => {},
    messageIdentity: () => null,
    userFloors: () => ({ items: [], before: 0 }),
  };
  const unmountFloor = mountFloorNavigation({ doc, win, chat, anchor: formSheld, jump, port, onIntent: () => {} });
  const nav = sheld.querySelector('.cwn-floor-nav');
  assert.equal(nav.querySelectorAll('.cwn-floor-previous').length, 0, '底部只保留一个楼层按钮，避免出现两个楼层入口');
  assert.equal(nav.querySelectorAll('.c90-floor').length, 1);
  assert.equal(nav.querySelectorAll('.cwn-bottom-jump').length, 1);

  const menus = mountCompactMenus({
    doc, win, port, chat,
    people: { open: () => {} },
    go: () => {},
    openNewChat: () => {},
    temp: doc.createElement('button'),
  });
  let nativeClicks = 0;
  for (const button of [extBtn, optBtn]) {
    button.addEventListener('click', () => { nativeClicks++; });
    button.click();
    assert.equal(button.getAttribute('aria-expanded'), null, button.id + ' 不再被折叠为紧凑子菜单');
  }
  assert.equal(nativeClicks, 2, '点击 + 与 ≡ 直接透传给酒馆原生菜单');

  menus.dispose();
  unmountFloor();
});

test('surface theme & exact calendar-day headings, without relative date groups', async () => {
  const { doc, win } = createFakeDom();
  win.localStorage.setItem('cw3:surface', 'plain');
  const prefs = createPrefs(win);
  assert.equal(prefs.get('surface'), 'classic', 'legacy plain surface falls back to classic');

  const container = doc.createElement('div');
  doc.body.append(container);
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  const ago = days => now.getTime() - days * 86400000;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const heading = ms => {
    const d = new Date(ms);
    return MONTHS[d.getMonth()]+' '+d.getDate()+(d.getFullYear()!==now.getFullYear()?', '+d.getFullYear():'');
  };
  const previousYear=new Date(now);previousYear.setFullYear(now.getFullYear()-1);

  const port = {
    recentReady: () => true,
    currentAccount: async () => 'default',
    pinnedSnapshot: () => item => item.file === 'pinned',
    isPinned: item => item.file === 'pinned',
    activeRecent: () => null,
    subscribe: () => () => {},
    readRecents: async () => [
      { key: 'k0', avatar: 'a.png', file: 'pinned', label: 'A', date: ago(20), preview: '' },
      { key: 'k1', avatar: 'a.png', file: 't0', label: 'A', date: ago(0), preview: '' },
      { key: 'k2', avatar: 'a.png', file: 't1', label: 'A', date: ago(1), preview: '' },
      { key: 'k3', avatar: 'a.png', file: 't3', label: 'A', date: ago(3), preview: '' },
      { key: 'k4', avatar: 'a.png', file: 't14', label: 'A', date: ago(14), preview: '' },
      { key: 'k5', avatar: 'a.png', file: 't14b', label: 'A', date: ago(14)-60000, preview: '' },
      { key: 'k6', avatar: 'a.png', file: 'year', label: 'A', date: previousYear.getTime(), preview: '' },
    ],
  };
  const recents = mountRecents({ doc, win, container, port, onNativeChoice: () => {} });
  recents.show(true);
  await Promise.resolve();
  await Promise.resolve();
  const headings = [...container.querySelectorAll('.cwn-recent-group')].map(el => el.textContent);
  assert.deepEqual(headings, ['Pinned', heading(ago(0)), heading(ago(1)), heading(ago(3)), heading(ago(14)),heading(previousYear.getTime())]);
  recents.dispose();
});
