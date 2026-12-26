// Keep native buttons in place so scripts, context menus and Ctrl+click still work.
export function collectGroups(bar, settings) {
  const sets = new Map();
  for (const config of [settings?.config, settings?.chatConfig, settings?.charConfig]) {
    for (const { set } of config?.setList ?? []) {
      if (set?.dom) sets.set(set.dom, set);
    }
  }
  const groups = [];
  for (const container of bar.querySelectorAll('.qr--buttons')) {
    if (container.closest('[hidden],.displayNone,.qrq-hidden-by-plugin') || container.style.display === 'none') continue;
    const set = sets.get(container);
    const script = container.id.startsWith('script_container_');
    const name = set?.name || (script ? '脚本' : '快捷回复');
    const replies = new Map(set?.qrList.map(reply => [reply.dom, reply]));
    const entries = [];
    for (const node of container.querySelectorAll(':scope > .qr--button')) {
      if (node.matches('[hidden],.displayNone,.qrq-hidden-by-plugin') || node.style.display === 'none') continue;
      const reply = replies.get(node);
      const label = (node.querySelector('.qr--button-label') ?? node).textContent.trim() || reply?.icon || '快捷回复';
      const key = JSON.stringify([set ? 'set' : 'button', set?.name ?? container.id, reply?.id ?? label]);
      entries.push({ node, label, key });
    }
    if (entries.length) groups.push({ container, name, entries });
  }
  const names = new Set();
  for (const group of groups) {
    const base = group.name;
    let number = 1;
    while (names.has(group.name)) group.name = base + ' ' + (++number);
    names.add(group.name);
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
    node.onclick = action;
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
  dock.append(trigger, pins);
  const head = doc.createElement('div');
  head.className = 'cwn-qr-head';
  const title = doc.createElement('strong');
  title.textContent = trigger.title;
  const edit = button('管理常用', () => {
    editing = !editing;
    paint();
  });
  const close = button('×', dismiss);
  close.setAttribute('aria-label', '关闭快捷回复');
  const tabs = doc.createElement('div');
  tabs.className = 'cwn-qr-tabs';
  head.append(title, edit, close, tabs);

  let bar, groups = [], selected, open = false, editing = false;
  let saved = new Set();
  const entries = new Map();
  function paint() {
    form.dataset.cwnDrawer = open ? 'open' : 'closed';
    trigger.setAttribute('aria-expanded', String(open));
    edit.textContent = editing ? '完成' : '管理常用';
    title.textContent = editing ? '点击固定或取消常用' : trigger.title;
    for (const [index, group] of groups.entries()) {
      const active = selected === group.name;
      group.container.toggleAttribute('data-cwn-inactive', !active);
      tabs.children[index].setAttribute('aria-pressed', String(active));
    }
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
  doc.addEventListener('pointerdown', event => {
    if (open && !bar.contains(event.target) && !trigger.contains(event.target)) show(false);
  }, { capture: true, signal });
  doc.addEventListener('keydown', event => {
    if (open && event.key === 'Escape') dismiss();
  }, { signal });

  function clearGroups() {
    for (const group of groups) group.container.removeAttribute('data-cwn-inactive');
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
    if (!groups.some(group => group.name === selected)) selected = groups[0].name;
    tabs.replaceChildren(...groups.map(group => {
      for (const entry of group.entries) entries.set(entry.node, entry);
      return button(group.name, () => {
        selected = group.name;
        paint();
      });
    }));
    paintPins();
    paint();
  }
  return { sync, detach, head };
}
