import test from 'node:test';
import assert from 'node:assert/strict';
import { createFakeDom } from './fake-dom.mjs';
import { collectGroups, createQrDrawer } from '../../src/chat/qr-drawer.js';
import { createQrPopout } from '../../src/chat/qr-popout.js';

test('合并显示的 QR 仍按集合分组，重名按钮独立，重绘后常用标识稳定', () => {
  const { doc } = createFakeDom();
  const bar = doc.createElement('div');
  const combined = doc.createElement('div');
  combined.className = 'qr--buttons';
  bar.append(combined);
  function makeSet(name) {
    const dom = doc.createElement('div');
    dom.className = 'qr--buttons';
    const node = doc.createElement('div');
    node.className = 'qr--button';
    node.textContent = '继续';
    dom.append(node);
    combined.append(dom);
    return { set: { name, dom, qrList: [{ id: 1, dom: node }] } };
  }
  const settings = { config: { setList: [makeSet('剧情')] }, chatConfig: { setList: [makeSet('工具')] } };
  const groups = collectGroups(bar, settings);
  assert.deepEqual(groups.map(group => group.name), ['剧情', '工具']);
  const key = groups[0].entries[0].key;
  assert.notEqual(key, groups[1].entries[0].key);
  combined.replaceChildren();
  settings.config.setList = [makeSet('剧情')];
  assert.equal(collectGroups(bar, settings)[0].entries[0].key, key);
  settings.config.setList[0].set.dom.classList.add('displayNone');
  assert.deepEqual(collectGroups(bar, settings), []);
});

test('脚本按钮用酒馆助手里的脚本名分组，查不到时显示“脚本”', () => {
  const { doc } = createFakeDom();
  const bar = doc.createElement('div');
  doc.body.append(bar);
  for (const id of ['abc-1', 'abc-2']) {
    const container = doc.createElement('div');
    container.id = 'script_container_' + id;
    container.className = 'qr--buttons';
    const node = doc.createElement('div');
    node.className = 'qr--button';
    node.textContent = '重新处理变量';
    container.append(node);
    bar.append(container);
  }
  const frame = doc.createElement('iframe');
  frame.id = 'TH-script--MVU--变量框架--abc-1';
  doc.body.append(frame);
  assert.deepEqual(collectGroups(bar).map(group => group.name), ['MVU--变量框架', '脚本']);
});

test('qr-popout: 拖标题栏移动、限幅记忆、关闭键可点击且不触发拖拽、detach 完整清理', () => {
  const { doc, win, storage } = createFakeDom();
  win.innerWidth = 1000;
  win.innerHeight = 700;
  const listeners = new Map();
  win.addEventListener = (type, fn, opts) => {
    const list = listeners.get(type) ?? [];
    list.push(fn);
    listeners.set(type, list);
    opts?.signal?.addEventListener('abort', () => {
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    }, { once: true });
  };

  const popout = doc.createElement('div');
  popout.id = 'qr--popout';
  popout.getBoundingClientRect = () => ({
    left: parseFloat(popout.style.getPropertyValue('--cwn-qr-x')) || 0,
    top: parseFloat(popout.style.getPropertyValue('--cwn-qr-y')) || 0,
    width: 340,
    height: 200,
    right: 340,
    bottom: 200,
  });
  const header = doc.createElement('div');
  header.className = 'qr--header';
  const controls = doc.createElement('div');
  controls.className = 'qr--controls';
  const close = doc.createElement('div');
  close.className = 'qr--close';
  controls.append(close);
  header.append(controls);
  popout.append(header);
  doc.body.append(popout);

  const life = new AbortController();
  const ctrl = createQrPopout({ win, doc, signal: life.signal });
  ctrl.sync(popout);

  assert.equal(close.getAttribute('role'), 'button');
  assert.equal(close.getAttribute('aria-label'), '关闭并收回输入栏');
  const initX = parseFloat(popout.style.getPropertyValue('--cwn-qr-x'));
  const initY = parseFloat(popout.style.getPropertyValue('--cwn-qr-y'));
  assert.ok(initX >= 8 && initX <= 1000 - 340 - 8);
  assert.ok(initY >= 8 && initY <= 700 - 200 - 8);

  // Drag header smoothly and clamp to viewport
  header.dispatchEvent({ type: 'pointerdown', pointerId: 1, pointerType: 'mouse', button: 0, clientX: 500, clientY: 300 });
  header.dispatchEvent({ type: 'pointermove', pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: 300, clientY: 180 });
  assert.equal(popout.hasAttribute('data-cwn-dragging'), true);
  assert.equal(doc.documentElement.hasAttribute('data-cwn-qr-dragging'), true);
  assert.equal(popout.style.getPropertyValue('--cwn-qr-x'), (initX - 200) + 'px');
  assert.equal(popout.style.getPropertyValue('--cwn-qr-y'), (initY - 120) + 'px');

  // Drag past left/top edge -> clamped to PAD (8px)
  header.dispatchEvent({ type: 'pointermove', pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: -999, clientY: -999 });
  assert.equal(popout.style.getPropertyValue('--cwn-qr-x'), '8px');
  assert.equal(popout.style.getPropertyValue('--cwn-qr-y'), '8px');
  header.dispatchEvent({ type: 'pointerup', pointerId: 1, pointerType: 'mouse', clientX: -999, clientY: -999 });
  assert.equal(popout.hasAttribute('data-cwn-dragging'), false);
  assert.equal(doc.documentElement.hasAttribute('data-cwn-qr-dragging'), false);
  assert.deepEqual(JSON.parse(storage.getItem('cw3:qr-popout-pos')), { x: 8, y: 8 });

  // Pointerdown on close must NOT initiate drag; Enter triggers close click
  let closed = 0;
  close.addEventListener('click', () => { closed++; });
  close.dispatchEvent({ type: 'pointerdown', pointerId: 2, pointerType: 'mouse', button: 0, clientX: 20, clientY: 20 });
  close.dispatchEvent({ type: 'pointermove', pointerId: 2, pointerType: 'mouse', buttons: 1, clientX: 120, clientY: 120 });
  assert.equal(popout.hasAttribute('data-cwn-dragging'), false);
  assert.equal(popout.style.getPropertyValue('--cwn-qr-x'), '8px');
  close.dispatchEvent({ type: 'keydown', key: 'Enter' });
  assert.equal(closed, 1);

  // Saved out-of-bounds position is clamped on next open and resize
  storage.setItem('cw3:qr-popout-pos', JSON.stringify({ x: 9999, y: 9999 }));
  ctrl.sync(null);
  assert.equal(popout.style.getPropertyValue('--cwn-qr-x'), '');
  ctrl.sync(popout);
  assert.equal(popout.style.getPropertyValue('--cwn-qr-x'), (1000 - 340 - 8) + 'px');
  assert.equal(popout.style.getPropertyValue('--cwn-qr-y'), (700 - 200 - 8) + 'px');

  win.innerWidth = 500;
  for (const fn of listeners.get('resize') ?? []) fn();
  assert.equal(popout.style.getPropertyValue('--cwn-qr-x'), (500 - 340 - 8) + 'px');

  life.abort();
  assert.equal(popout.style.getPropertyValue('--cwn-qr-x'), '');
  assert.equal((listeners.get('resize') ?? []).length, 0);
});

test('qr-drawer: uses SVG close icon, exposes popout trigger in header, and guards Escape against open dialogs', () => {
  const { doc, win } = createFakeDom();
  const form = doc.createElement('form');
  const left = doc.createElement('div');
  left.id = 'leftSendForm';
  const bar = doc.createElement('div');
  bar.id = 'qr--bar';
  const popTrigger = doc.createElement('button');
  popTrigger.id = 'qr--popoutTrigger';
  let popClicked = 0;
  popTrigger.addEventListener('click', () => { popClicked++; });
  const group = doc.createElement('div');
  group.className = 'qr--buttons';
  const btn = doc.createElement('div');
  btn.className = 'qr--button';
  btn.textContent = '继续';
  group.append(btn);
  bar.append(popTrigger, group);
  form.append(left, bar);
  doc.body.append(form);

  const life = new AbortController();
  const drawer = createQrDrawer({ doc, win, form, signal: life.signal });
  drawer.sync(bar);
  const close = drawer.head.querySelector('.cwn-qr-close');
  assert.ok(close.innerHTML.includes('<svg'), 'close button renders SVG icon instead of text ×');
  const popoutBtn = drawer.head.querySelector('.cwn-qr-popout');
  assert.equal(popoutBtn.hidden, false, 'popout button visible whenever #qr--popoutTrigger exists');

  form.querySelector('.cwn-qr-trigger').click();
  assert.equal(form.dataset.cwnDrawer, 'open');

  // Open dialog blocks QR Escape handler
  const dlg = doc.createElement('dialog');
  dlg.setAttribute('open', '');
  doc.body.append(dlg);
  doc.documentElement.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(form.dataset.cwnDrawer, 'open', 'Escape does not close QR while a modal dialog is open');
  dlg.remove();

  // Without dialog, Escape closes QR drawer
  doc.documentElement.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(form.dataset.cwnDrawer, 'closed');

  // Popout header button forwards click to native #qr--popoutTrigger
  form.querySelector('.cwn-qr-trigger').click();
  popoutBtn.click();
  assert.equal(popClicked, 1);
  assert.equal(form.dataset.cwnDrawer, 'closed');
  life.abort();
});
