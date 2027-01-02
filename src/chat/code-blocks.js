import { copyPlainText } from '../core/clipboard.js';

const COPY_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';

// 状态栏源码、变量 JSON 与长思维链多在三千到十几万字之间；酒馆助手接手前或屏幕外先省去全量排版。
const LONG_CODE = 3200, HOLD_MS = 3000, HOLD_RESET_IDLE_MS = 15000, HEAD_CHARS = 512;
const HTML_HOLD_RE = /^(?:<!--[\s\S]*?-->\s*)*<(?:!doctype\s+html|html|head|body)(?:[\s>]|$)/i;
const HTML_DOC_RE = /^(?:<!--[\s\S]*?-->\s*)*<(?:!doctype\s+html|html)(?:[\s>]|$)/i;
const LEAF_TAGS = new Set(['CODE', 'SVG', 'IFRAME', 'STYLE', 'SCRIPT', 'BUTTON', 'IMG', 'BR', 'HR', 'INPUT', 'TEXTAREA']);

// 单趟前置抽样：同时算出是否超长与首个非空白头部，杜绝十几万字代码块重复读取 textContent。
function scanNodePrefix(root) {
  const stopAt = LONG_CODE + 1;
  let total = 0, head = '', headDone = false, headStarted = false;
  const consume = chunk => {
    if (!chunk) return false;
    total += chunk.length;
    if (!headDone) {
      let start = 0;
      if (!headStarted) {
        while (start < chunk.length) {
          const c = chunk.charCodeAt(start);
          if (c > 32 && c !== 0x3000 && c !== 0x00a0 && c !== 0xfeff && !(c >= 0x1680 && /\s/.test(chunk[start]))) break;
          start++;
        }
        if (start < chunk.length) {
          if (chunk.charCodeAt(start) !== 60) { head = chunk[start]; headDone = true; }
          else headStarted = true;
        }
      }
      if (headStarted && !headDone) {
        const remain = HEAD_CHARS - head.length;
        const end = Math.min(chunk.length, start + remain);
        head += start === 0 && end === chunk.length ? chunk : chunk.slice(start, end);
        if (head.length >= HEAD_CHARS) headDone = true;
      }
    }
    return total >= stopAt && headDone;
  };
  if (root.firstChild !== undefined) {
    let cur = root.firstChild;
    while (cur) {
      if (cur.nodeType === 3 && consume(cur.data)) break;
      if (cur.firstChild) { cur = cur.firstChild; continue; }
      while (cur && cur !== root && !cur.nextSibling) cur = cur.parentNode;
      if (!cur || cur === root) break;
      cur = cur.nextSibling;
    }
  } else {
    const stack = [root];
    while (stack.length) {
      const node = stack.pop();
      if (node.nodeType === 3) {
        if (consume(node.data ?? node.textContent)) break;
        continue;
      }
      if (node.nodeType !== 1) continue;
      const kids = node.childNodes;
      if (!kids.length) {
        if (consume(node.textContent)) break;
        continue;
      }
      const own = Object.getOwnPropertyDescriptor(node, 'textContent')?.value;
      if (own && consume(own)) break;
      for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
    }
  }
  const isLong = total > LONG_CODE;
  const startsWithTag = head.charCodeAt(0) === 60;
  return {
    empty: total === 0,
    isLong,
    isHtmlPage: isLong && startsWithTag && HTML_HOLD_RE.test(head),
    isDocHtml: startsWithTag && HTML_DOC_RE.test(head),
  };
}

function findCodeChild(pre) {
  for (const child of pre.children) {
    if (child.tagName === 'CODE') return child;
  }
  return null;
}

function readCodeLanguage(el) {
  if (!el) return '';
  for (const cls of el._classes ?? el.classList ?? []) {
    if (cls.startsWith('language-')) return cls.slice(9).toLowerCase();
    if (cls.startsWith('lang-')) return cls.slice(5).toLowerCase();
  }
  return '';
}

function collectPres(root, skipComponent) {
  if (skipComponent && root.hasAttribute('data-component')) return [];
  if (root.tagName === 'PRE') return [root];
  if (LEAF_TAGS.has(root.tagName) || !root.children.length) return [];
  const out = [], stack = [];
  for (let i = root.children.length - 1; i >= 0; i--) stack.push(root.children[i]);
  while (stack.length) {
    const el = stack.pop();
    if (el.nodeType !== 1) continue;
    if (skipComponent && el.hasAttribute('data-component')) continue;
    const tag = el.tagName;
    if (tag === 'PRE') { out.push(el); continue; }
    if (LEAF_TAGS.has(tag)) continue;
    const kids = el.children;
    for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
  }
  return out;
}

function findMesText(row) {
  for (const c of row.children) {
    if (c.classList.contains('mes_text')) return c;
    if (c.classList.contains('mes_block')) {
      for (const b of c.children) if (b.classList.contains('mes_text')) return b;
    }
  }
  return row.querySelector('.mes_text');
}

// Decorates plain <pre><code> blocks inside assistant/user messages with a language header & copy button.
export function createCodeBlocks({ doc, win, signal, chat }) {
  const copyTimers = new Map();
  const copyTargets = new WeakMap();
  const scannedPres = new WeakSet();
  const decoratedPres = new WeakSet();
  const probes = new WeakMap();
  const holdStates = new WeakMap();
  const activeStates = new Set();

  const rendersPages = () => doc.getElementById('TH-render-enabled')?.checked;
  const holds = new Set();

  function probeNode(node) {
    let info = probes.get(node);
    if (!info) {
      const code = node.tagName === 'PRE' ? findCodeChild(node) : null;
      const target = code ?? node;
      info = probes.get(target) ?? scanNodePrefix(target);
      if (!info.empty) {
        probes.set(node, info);
        if (code) probes.set(code, info);
      }
    }
    return info;
  }

  function buildHead() {
    const tools = doc.createElement('div'); tools.className = 'cwn-code-head';
    const name = doc.createElement('span');
    const copy = doc.createElement('button'); copy.type = 'button'; copy.className = 'cwn-code-copy';
    const icon = doc.createElement('span'); icon.className = 'cwn-svg'; icon.setAttribute('aria-hidden', 'true'); icon.innerHTML = COPY_SVG;
    copy.append(icon);
    copy.setAttribute('aria-label', '复制代码');
    tools.append(name, copy);
    return tools;
  }
  const headProto = buildHead();
  const canClone = typeof headProto.cloneNode === 'function';

  function resolveHoldScope(pre) {
    return pre.closest?.('.mes') ?? pre.closest?.('.mes_text') ?? chat ?? pre.parentElement ?? pre;
  }

  function clearStateTimer(state) {
    if (state.timer === null) return;
    win.clearTimeout(state.timer);
    holds.delete(state.timer);
    state.timer = null;
  }

  function expireHoldState(state) {
    clearStateTimer(state);
    state.expired = true;
    for (const pre of state.pres) pre.classList.remove('cwn-code-held');
    state.pres.clear();
    activeStates.delete(state);
  }

  function holdPre(pre) {
    const scope = resolveHoldScope(pre);
    const now = win.performance?.now?.() ?? Date.now();
    let state = holdStates.get(scope);
    if (state && state.pres.size === 0 && state.timer === null && now - state.lastSeenAt > HOLD_RESET_IDLE_MS) {
      state = null;
    }
    if (!state) {
      state = { deadline: now + HOLD_MS, timer: null, pres: new Set(), expired: false, lastSeenAt: now };
      holdStates.set(scope, state);
    }
    state.lastSeenAt = now;
    if (state.expired) return;
    const remain = state.deadline - now;
    if (remain <= 0) {
      expireHoldState(state);
      return;
    }
    pre.classList.add('cwn-code-held');
    state.pres.add(pre);
    activeStates.add(state);
    if (state.timer === null) {
      const delay = Math.min(HOLD_MS, Math.max(1, remain));
      const timer = win.setTimeout(() => {
        holds.delete(timer);
        if (state.timer === timer) state.timer = null;
        expireHoldState(state);
      }, delay);
      state.timer = timer;
      holds.add(timer);
    }
  }

  function pruneDetachedHolds() {
    if (!activeStates.size) return;
    for (const state of [...activeStates]) {
      for (const pre of state.pres) {
        if (chat ? !chat.contains(pre) : !pre.isConnected) {
          state.pres.delete(pre);
          pre.classList.remove('cwn-code-held');
        }
      }
      if (state.pres.size === 0) {
        clearStateTimer(state);
        activeStates.delete(state);
      }
    }
  }

  // 新楼层放上页面后、第一次排版前打标记：超长代码在屏幕外不排版；会被酒馆助手换成状态栏的先压住，
  // 同一条回复从首次命中起最多压 HOLD_MS，超时未接手即统一放开显示代码（样式见 base-shell.css）。
  function markLong(root) {
    if (root.classList?.contains('cwn-code-head')) return;
    if (chat && root !== chat && !chat.contains(root)) return;
    const target = root.parentElement?.tagName === 'PRE' ? root.parentElement : root;
    for (const pre of collectPres(target, false)) {
      if (scannedPres.has(pre)) continue;
      const info = probeNode(pre);
      if (info.empty) continue;
      scannedPres.add(pre);
      if (!info.isLong) continue;
      pre.classList.add('cwn-long-code');
      if (!rendersPages() || !info.isHtmlPage) continue;
      const code = findCodeChild(pre);
      const lang = readCodeLanguage(code) || readCodeLanguage(pre);
      if (lang && lang !== 'html' && lang !== 'htm') continue;
      holdPre(pre);
    }
  }

  const longObs = chat && win.MutationObserver ? new win.MutationObserver(records => {
    let hasRemoved = false;
    for (const { addedNodes, removedNodes } of records) {
      if (removedNodes?.length) hasRemoved = true;
      if (addedNodes) for (const node of addedNodes) if (node.nodeType === 1) markLong(node);
    }
    if (hasRemoved) pruneDetachedHolds();
  }) : null;
  longObs?.observe(chat, { childList: true, subtree: true });
  if (chat) markLong(chat);

  async function copyCode(copy, code) {
    const ok = await copyPlainText(doc, win, code.textContent);
    if (!copy.isConnected) return;
    copy.dataset.cwnCopy = ok ? 'ok' : 'failed';
    copy.setAttribute('aria-label', ok ? '已复制代码' : '复制失败');
    win.clearTimeout(copyTimers.get(copy));
    copyTimers.set(copy, win.setTimeout(() => {
      copyTimers.delete(copy);
      delete copy.dataset.cwnCopy;
      copy.setAttribute('aria-label', '复制代码');
    }, 1350));
  }

  (chat || doc).addEventListener('click', e => {
    const copy = e.target?.closest?.('.cwn-code-copy');
    const code = copy && copyTargets.get(copy);
    if (code) void copyCode(copy, code);
  }, { signal });

  function decorate(row) {
    const mesText = findMesText(row);
    if (!mesText || !mesText.children.length || mesText.closest('[data-component]')) return 0;
    let added = 0;
    for (const pre of collectPres(mesText, true)) {
      if (decoratedPres.has(pre)) continue;
      if (pre.id || pre.hasAttribute('style')) continue;
      let code = null, hasHead = false;
      for (const child of pre.children) {
        if (child.tagName === 'CODE' && !code) code = child;
        else if (child.classList.contains('cwn-code-head')) { hasHead = true; break; }
      }
      if (hasHead) { decoratedPres.add(pre); continue; }
      if (!code) continue;
      let language = '';
      for (const cls of code._classes ?? code.classList) {
        if (cls.startsWith('language-')) { language = cls.slice(9); break; }
      }
      if (language === 'html' && rendersPages() && probeNode(code).isDocHtml) continue;
      const tools = canClone ? headProto.cloneNode(true) : buildHead();
      if (language) tools.children[0].textContent = language;
      copyTargets.set(tools.children[1], code);
      pre.prepend(tools);
      decoratedPres.add(pre);
      added++;
    }
    return added;
  }

  function dispose() {
    longObs?.disconnect();
    for (const state of activeStates) {
      clearStateTimer(state);
      for (const pre of state.pres) pre.classList.remove('cwn-code-held');
      state.pres.clear();
    }
    activeStates.clear();
    for (const timer of holds) win.clearTimeout(timer);
    holds.clear();
    for (const pre of doc.querySelectorAll('.cwn-long-code')) pre.classList.remove('cwn-long-code', 'cwn-code-held');
    for (const timer of copyTimers.values()) win.clearTimeout(timer);
    copyTimers.clear();
    for (const node of doc.querySelectorAll('.cwn-code-head')) node.remove();
  }

  return { decorate, dispose };
}
