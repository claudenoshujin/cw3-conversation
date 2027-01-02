import { copyPlainText } from '../core/clipboard.js';

const COPY_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';

// 状态栏源码、变量 JSON 与长思维链多在三千到十几万字之间；酒馆助手接手前或屏幕外先省去全量排版。
const LONG_CODE = 3200, HOLD_MS = 3000, HTML_PROBE_CHARS = 4096, HEAD_CHARS = 128;
const HTML_HOLD_RE = /<(?:!doctype\s+html|html|head|body)\b/i;
const HTML_DOC_RE = /^<(?:!doctype\s+html|html)\b/i;
const LEAF_TAGS = new Set(['CODE', 'SVG', 'IFRAME', 'STYLE', 'SCRIPT', 'BUTTON', 'IMG', 'BR', 'HR', 'INPUT', 'TEXTAREA']);

// 单趟前置抽样：同时算出是否超长、前 4KB 片段与首个非空白头部，杜绝十几万字代码块重复读取 textContent。
function scanNodePrefix(root) {
  const stopAt = Math.max(LONG_CODE + 1, HTML_PROBE_CHARS);
  let total = 0, prefix = '', head = '', headDone = false, headStarted = false;
  const consume = chunk => {
    if (!chunk) return false;
    total += chunk.length;
    if (prefix.length < HTML_PROBE_CHARS) {
      const remain = HTML_PROBE_CHARS - prefix.length;
      prefix += chunk.length > remain ? chunk.slice(0, remain) : chunk;
    }
    if (!headDone) {
      let start = 0;
      if (!headStarted) {
        while (start < chunk.length) {
          const c = chunk.charCodeAt(start);
          if (c > 32 && c !== 0x3000 && c !== 0x00a0 && !(c >= 0x1680 && /\s/.test(chunk[start]))) break;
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
  return {
    empty: total === 0,
    isLong,
    isHoldHtml: isLong && HTML_HOLD_RE.test(prefix),
    isDocHtml: head.charCodeAt(0) === 60 && HTML_DOC_RE.test(head),
  };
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
  const heldTimers = new WeakMap();

  const rendersPages = () => doc.getElementById('TH-render-enabled')?.checked;
  const holds = new Set();

  function probeNode(node) {
    let info = probes.get(node);
    if (!info) {
      info = scanNodePrefix(node);
      if (!info.empty) {
        probes.set(node, info);
        if (node.tagName === 'PRE' && node.children.length === 1 && node.children[0].tagName === 'CODE') {
          probes.set(node.children[0], info);
        }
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

  function scheduleHoldRelease(target) {
    const ref = typeof WeakRef === 'function' ? new WeakRef(target) : null;
    let fallback = ref ? null : target;
    const timer = win.setTimeout(() => {
      holds.delete(timer);
      const el = ref ? ref.deref() : fallback;
      fallback = null;
      if (el) {
        heldTimers.delete(el);
        el.classList.remove('cwn-code-held');
      }
    }, HOLD_MS);
    holds.add(timer);
    heldTimers.set(target, timer);
  }

  function releaseDetachedHold(node) {
    const timer = heldTimers.get(node);
    if (timer === undefined) return;
    heldTimers.delete(node);
    holds.delete(timer);
    win.clearTimeout(timer);
    node.classList.remove('cwn-code-held');
  }

  // 新楼层放上页面后、第一次排版前打标记：超长代码在屏幕外不排版；会被酒馆助手换成状态栏的先压住，
  // 到时还没换走（比如超出渲染楼层）就放开，照常显示代码（样式见 base-shell.css）。
  function markLong(root) {
    if (root.classList?.contains('cwn-code-head')) return;
    const target = root.parentElement?.tagName === 'PRE' ? root.parentElement : root;
    for (const pre of collectPres(target, false)) {
      if (scannedPres.has(pre)) continue;
      const info = probeNode(pre);
      if (info.empty) continue;
      scannedPres.add(pre);
      if (!info.isLong) continue;
      pre.classList.add('cwn-long-code');
      if (!rendersPages() || !info.isHoldHtml) continue;
      pre.classList.add('cwn-code-held');
      scheduleHoldRelease(pre);
    }
  }

  const longObs = chat && win.MutationObserver ? new win.MutationObserver(records => {
    for (const { addedNodes, removedNodes } of records) {
      if (removedNodes) for (const node of removedNodes) if (node.nodeType === 1) releaseDetachedHold(node);
      if (addedNodes) for (const node of addedNodes) if (node.nodeType === 1) markLong(node);
    }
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
    for (const timer of holds) win.clearTimeout(timer);
    holds.clear();
    for (const pre of doc.querySelectorAll('.cwn-long-code')) pre.classList.remove('cwn-long-code', 'cwn-code-held');
    for (const timer of copyTimers.values()) win.clearTimeout(timer);
    copyTimers.clear();
    for (const node of doc.querySelectorAll('.cwn-code-head')) node.remove();
  }

  return { decorate, dispose };
}
