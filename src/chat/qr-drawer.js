import { icons } from '../core/ui-icons.js';

// Keep native buttons in place so scripts, context menus and Ctrl+click still work.
const SCRIPT_PREFIX = 'script_container_';

// 酒馆助手只把脚本名写在后台 iframe 的 id 里（TH-script--名称--脚本 id），同轮分组按需只扫一次文档。
function createScriptNameLookup(doc) {
  let frames = null;
  return container => {
    const suffix = '--' + container.id.slice(SCRIPT_PREFIX.length);
    if (!frames) {
      frames = [];
      for (const node of doc.querySelectorAll('iframe')) {
        if (node.id?.startsWith('TH-script--')) frames.push(node.id);
      }
    }
    for (const id of frames) {
      if (id.endsWith(suffix)) return id.slice('TH-script--'.length, -suffix.length) || '脚本';
    }
    return '脚本';
  };
}

function isHiddenQrNode(node) {
  return Boolean(
    node.hidden
    || node.hasAttribute('hidden')
    || node.classList.contains('displayNone')
    || node.classList.contains('qrq-hidden-by-plugin')
    || node.style.display === 'none'
  );
}

function hasHiddenQrAncestor(node) {
  let cur = node;
  while (cur && cur.nodeType === 1) {
    if (isHiddenQrNode(cur)) return true;
    cur = cur.parentElement;
  }
  return false;
}

function collectButtonContainers(bar) {
  const out = [], stack = [];
  for (let i = bar.children.length - 1; i >= 0; i--) stack.push(bar.children[i]);
  while (stack.length) {
    const el = stack.pop();
    if (el.nodeType !== 1 || el.classList.contains('qr--button') || el.classList.contains('cwn-qr-head')) continue;
    if (isHiddenQrNode(el)) continue;
    if (el.classList.contains('qr--buttons')) out.push(el);
    const kids = el.children;
    for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
  }
  return out;
}

function findButtonLabel(node) {
  const kids = node.children;
  if (!kids.length) return node;
  for (const c of kids) if (c.classList.contains('qr--button-label')) return c;
  return node.querySelector('.qr--button-label') ?? node;
}

export function collectGroups(bar, settings) {
  if (hasHiddenQrAncestor(bar)) return [];
  const sets = new Map();
  for (const config of [settings?.config, settings?.chatConfig, settings?.charConfig]) {
    for (const { set } of config?.setList ?? []) {
      if (set?.dom) sets.set(set.dom, set);
    }
  }
  const lookupScriptName = createScriptNameLookup(bar.ownerDocument);
  const groups = [];
  for (const container of collectButtonContainers(bar)) {
    const set = sets.get(container);
    const name = set?.name || (container.id.startsWith(SCRIPT_PREFIX) ? lookupScriptName(container) : '快捷回复');
    const replies = set?.qrList ? new Map(set.qrList.map(reply => [reply.dom, reply])) : null;
    const entries = [];
    for (const node of container.children) {
      if (node.nodeType !== 1 || !node.classList.contains('qr--button') || isHiddenQrNode(node)) continue;
      const reply = replies?.get(node);
      const label = findButtonLabel(node).textContent.trim() || reply?.icon || '快捷回复';
      const key = JSON.stringify([set ? 'set' : 'button', set?.name ?? container.id, reply?.id ?? label]);
      entries.push({ node, label, key });
    }
    if (entries.length) groups.push({ container, name, entries });
  }
  return groups;
}

export function createQrDrawer({ doc, win, form, signal }) {
  const storageKey = 'cw3:qr-pins';
  const storage = () => win.SillyTavern?.getContext()?.accountStorage ?? win.localStorage;
  const left = form.querySelector('#leftSendForm');
  const dock = doc.createElement('span');
  dock.className = 'cwn-qr-dock';
  function button(label, action) {
    const node = doc.createElement('button');
    node.type = 'button';
    node.textContent = label;
    node.addEventListener('click', action, { signal });
    return node;
  }
  const trigger = button('', () => show(!open));
  trigger.className = 'cwn-qr-trigger';
  trigger.title = '快捷回复';
  trigger.setAttribute('aria-label', trigger.title);
  trigger.setAttribute('aria-controls', 'qr--bar');
  trigger.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M3 14 6 5h12l3 9v5H3ZM3 14h6l1 2h4l1-2h6"/></svg>';
  const pins = doc.createElement('span');
  pins.className = 'cwn-qr-pins';
  dock.append(pins, trigger);
  const head = doc.createElement('div');
  head.className = 'cwn-qr-head';
  const title = doc.createElement('strong');
  title.textContent = trigger.title;
  const edit = button('管理常用', () => {
    editing = !editing;
    paint();
  });
  const popout = button('', () => {
    const triggerNode = bar?.querySelector('#qr--popoutTrigger');
    if (!triggerNode) return;
    show(false);
    triggerNode.click();
  });
  popout.className = 'cwn-qr-popout';
  popout.innerHTML = icons.popout;
  popout.title = '移到浮窗';
  popout.setAttribute('aria-label', '移到浮窗');
  const close = button('', dismiss);
  close.className = 'cwn-qr-close';
  close.innerHTML = icons.close;
  close.setAttribute('aria-label', '关闭快捷回复');
  head.append(title, edit, popout, close);

  let bar, groups = [], open = false, editing = false;
  let saved = new Set();
  const entries = new Map();
  function hasPopoutTrigger() {
    if (!bar) return false;
    if (bar.isConnected) {
      const n = doc.getElementById('qr--popoutTrigger');
      return Boolean(n && bar.contains(n));
    }
    return Boolean(bar.querySelector('#qr--popoutTrigger'));
  }
  function paint() {
    form.dataset.cwnDrawer = open ? 'open' : 'closed';
    trigger.setAttribute('aria-expanded', String(open));
    edit.textContent = editing ? '完成' : '管理常用';
    title.textContent = editing ? '点击固定或取消常用' : trigger.title;
    popout.hidden = !hasPopoutTrigger();
    for (const [node, entry] of entries) {
      node.toggleAttribute('data-cwn-pinned', saved.has(entry.key));
    }
    bar.toggleAttribute('data-cwn-editing', editing);
  }
  function paintPins() {
    const active = new Map();
    for (const entry of entries.values()) {
      // Never bind a shortcut to an ambiguous script label.
      active.set(entry.key, active.has(entry.key) ? null : entry);
    }
    pins.replaceChildren();
    for (const key of saved) {
      const entry = active.get(key);
      if (!entry) continue;
      const pin = button(entry.label, () => {
        if (!bar?.contains(entry.node)) return;
        show(false);
        entry.node.click();
      });
      pin.title = entry.label;
      pins.append(pin);
    }
  }
  function show(value) {
    if (!bar) return;
    open = value;
    editing = false;
    paint();
  }
  function dismiss() {
    show(false);
    trigger.focus();
  }
  function handleClick(event) {
    const node = event.target.closest('.qr--button');
    const entry = entries.get(node);
    if (!entry) return;
    if (!editing) {
      if (!event.target.closest('.qr--button-expander')) show(false);
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (saved.has(entry.key)) saved.delete(entry.key);
    else if ([...entries.values()].some(other => other !== entry && other.key === entry.key)) {
      win.toastr?.warning('同一组中有重名按钮，无法单独固定。');
      return;
    }
    else saved.add(entry.key);
    try { storage().setItem(storageKey, JSON.stringify([...saved])); }
    catch { win.toastr?.warning('常用快捷回复仅在本页有效。'); }
    paintPins();
    paint();
  }
  form.addEventListener('click', handleClick, { capture: true, signal });
  // 酒馆把 #sheld 内的横划当成切换回复，在快捷回复上滑动时不能触发。
  for (const kind of ['swiped-left', 'swiped-right']) {
    form.addEventListener(kind, event => {
      if (dock.contains(event.target) || bar?.contains(event.target)) event.stopPropagation();
    }, { signal });
  }
  doc.addEventListener('pointerdown', event => {
    if (open && !bar.contains(event.target) && !trigger.contains(event.target)) show(false);
  }, { capture: true, signal });
  doc.addEventListener('keydown', event => {
    if (open && event.key === 'Escape' && !doc.querySelector('dialog[open]')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      dismiss();
    }
  }, { capture: true, signal });

  function clearGroups() {
    for (const group of groups) group.container.removeAttribute('data-cwn-group');
    for (const node of entries.keys()) node.removeAttribute('data-cwn-pinned');
    entries.clear();
    groups = [];
  }
  function detach() {
    if (!bar) return;
    clearGroups();
    bar.removeAttribute('data-cwn-editing');
    form.removeAttribute('data-cwn-drawer');
    head.remove();
    dock.remove();
    bar = null;
    open = editing = false;
  }
  function sync(next) {
    if (bar !== next) detach();
    if (!next) return;
    const current = collectGroups(next, win.quickReplyApi?.settings);
    if (!current.length) return detach();
    if (!bar) {
      bar = next;
      left.after(dock);
      try {
        const list = JSON.parse(storage().getItem(storageKey) ?? '[]');
        if (Array.isArray(list)) saved = new Set(list);
      } catch { saved = new Set(); }
    }
    if (head.parentNode !== bar) bar.prepend(head);
    clearGroups();
    groups = current;
    for (const group of groups) {
      if (groups.length > 1) group.container.setAttribute('data-cwn-group', group.name);
      for (const entry of group.entries) entries.set(entry.node, entry);
    }
    paintPins();
    paint();
  }
  return { sync, detach, head };
}
