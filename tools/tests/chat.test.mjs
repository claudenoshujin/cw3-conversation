// src/chat 的测试：滚动和消息按钮。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { mountChatScroll } from '../../src/chat/scroll.js';
import { createRowHold } from '../../src/chat/row-hold.js';
import { mountComposerResize } from '../../src/chat/composer-resize.js';
import { createCodeBlocks } from '../../src/chat/code-blocks.js';
import { createPrefs } from '../../src/core/prefs.js';
import { mountMessageActions } from '../../src/chat/message-actions.js';
import { mountComposer } from '../../src/chat/composer.js';
import { createNativePort } from '../../src/host/native-port.js';
import { createFakeDom, createImmediateLane } from './fake-dom.mjs';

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

// 布局用数字模拟：目标楼层上方内容的总高度是 above，滚动位置决定它离对话区顶部多远。
function heldRow() {
  const { doc, win } = createFakeDom();
  let resized;
  win.ResizeObserver = class { constructor(fn) { resized = fn; } observe() {} disconnect() {} };
  const chat = doc.createElement('div'), row = doc.createElement('div');
  chat.append(row);
  doc.body.append(chat);
  const page = { above: 1000 };
  chat.scrollHeight = 5000;
  chat.getBoundingClientRect = () => ({ top: 0 });
  row.getBoundingClientRect = () => ({ top: page.above - chat.scrollTop });
  const landing = createRowHold({ win, chat });
  landing.hold(row);
  const grow = by => { page.above += by; chat.scrollHeight += by; resized(); };
  return { chat, row, landing, grow, gap: () => page.above - chat.scrollTop };
}

test('跳楼层：上方状态栏晚一步长高或变矮，目标楼层仍停在原位', () => {
  const { gap, grow, landing } = heldRow();
  assert.equal(gap(), 20);
  grow(760);
  landing.notice();
  assert.equal(gap(), 20);
  grow(-300);
  assert.equal(gap(), 20);
});

test('跳楼层：页面被用户或酒馆滚走后不再拽回，并还原滚动锚定', () => {
  for (const viaScrollEvent of [true, false]) {
    const { chat, grow, landing } = heldRow();
    assert.equal(chat.style.overflowAnchor, 'none');
    chat.scrollTop = 3000;
    if (viaScrollEvent) landing.notice();
    grow(760);
    assert.equal(chat.scrollTop, 3000);
    assert.ok(!chat.style.overflowAnchor);
  }
});

// 用数字模拟样式：宽度限制在 560–1200，高度限制在 36–360，内容再多就由内容撑高。
function resizable(stored = {}) {
  const { doc, win, storage } = createFakeDom();
  for (const [k, v] of Object.entries(stored)) storage.setItem(k, v);
  doc.elementsFromPoint = () => [];
  const root = doc.documentElement, prefs = createPrefs(win), page = { content: 38 };
  const [chat, form, textarea] = ['div', 'form', 'textarea'].map(tag => doc.createElement(tag));
  form.append(textarea);
  doc.body.append(chat, form);
  const set = (name, fallback) => parseFloat(root.style.getPropertyValue(name)) || fallback;
  Object.defineProperty(form, 'offsetWidth', { get: () => Math.min(1200, Math.max(560, set('--cwn-col-set', 840))) });
  Object.defineProperty(textarea, 'offsetHeight', { get: () => Math.max(36, page.content, Math.min(360, set('--cwn-input-set', 0))) });
  const release = mountComposerResize({ doc, root, chat, form, textarea, lane: createImmediateLane(), prefs });
  const edge = name => form.querySelector('[data-edge="' + name + '"]');
  const fire = (name, type, x = 0, y = 0) => edge(name).dispatchEvent({ type, pointerId: 1, button: 0, clientX: x, clientY: y });
  for (const name of ['w', 'e', 'n', 'nw', 'ne']) edge(name).setPointerCapture = () => {};
  const drag = (name, x, y, end = 'pointerup') => { fire(name, 'pointerdown'); fire(name, 'pointermove', x, y); fire(name, end, x, y); };
  return { root, form, textarea, storage, prefs, page, edge, fire, drag, release };
}

test('拖动输入框边缘：居中缩放、宽高限幅，松手才保存', () => {
  const { root, storage, prefs, fire, drag } = resizable();
  fire('e', 'pointerdown');
  fire('e', 'pointermove', 50, 0);
  assert.equal(root.dataset.cwnResizing, 'e');
  assert.equal(root.style.getPropertyValue('--cwn-col-set'), '940px');
  assert.equal(storage.getItem('cw3:chatWidth'), null);
  fire('e', 'pointerup', 50, 0);
  assert.equal(storage.getItem('cw3:chatWidth'), '940');
  assert.equal(root.hasAttribute('data-cwn-resizing'), false);

  drag('w', -30, 0);
  assert.equal(prefs.get('chatWidth'), '1000');
  drag('e', 900, 0);
  assert.equal(prefs.get('chatWidth'), '1200');
  drag('e', -900, 0);
  assert.equal(prefs.get('chatWidth'), '560');

  drag('n', 0, -100);
  assert.equal(prefs.get('composerHeight'), '138');
  assert.equal(prefs.get('chatWidth'), '560');
  drag('n', 0, -900);
  assert.equal(prefs.get('composerHeight'), '360');
  drag('n', 0, 900);
  assert.equal(prefs.get('composerHeight'), '');

  // 角上同时调两项；指针捕获被收走也算松手
  drag('ne', 20, -60, 'lostpointercapture');
  assert.equal(prefs.get('chatWidth'), '600');
  assert.equal(prefs.get('composerHeight'), '98');
});

test('拖动输入框边缘：双击、取消、键盘和卸载', () => {
  const { root, form, prefs, page, edge, fire, drag, release } = resizable({ 'cw3:chatWidth': '1000', 'cw3:composerHeight': '120' });
  assert.equal(root.style.getPropertyValue('--cwn-col-set'), '1000px');
  fire('e', 'pointerdown');
  fire('e', 'pointermove', 40, 0);
  fire('e', 'pointercancel');
  assert.equal(root.style.getPropertyValue('--cwn-col-set'), '1000px');
  drag('e', 0, 0);
  assert.equal(prefs.get('chatWidth'), '1000');

  // 内容撑高时往下拖，存的是设定值而不是内容高度
  page.content = 200;
  drag('n', 0, 50);
  assert.equal(prefs.get('composerHeight'), '150');
  page.content = 38;

  fire('w', 'dblclick');
  assert.equal(prefs.get('chatWidth'), '');
  assert.equal(prefs.get('composerHeight'), '150');
  assert.ok(!root.style.getPropertyValue('--cwn-col-set'));
  fire('n', 'dblclick');
  assert.equal(prefs.get('composerHeight'), '');

  let leaked = 0;
  form.addEventListener('keydown', () => leaked++);
  const press = (name, key) => edge(name).dispatchEvent({ type: 'keydown', key, bubbles: true });
  press('e', 'ArrowRight');
  assert.equal(prefs.get('chatWidth'), '860');
  press('n', 'ArrowUp');
  assert.equal(prefs.get('composerHeight'), '58');
  press('e', 'Enter');
  assert.equal(prefs.get('chatWidth'), '');
  assert.equal(leaked, 0, '方向键不能传到酒馆，否则会换回复');

  release();
  assert.equal(form.querySelectorAll('.cwn-resize').length, 0);
  assert.ok(!root.style.getPropertyValue('--cwn-input-set'));
});

test('message-actions: only genuine buttons switch or append replies without deleting the floor', async () => {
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

  const message = { swipes: ['first'], swipe_id: 0 }, calls = [];
  const context = {
    chat: [{ is_user: true }, message],
    swipe: { state: () => 'none', to: async (_, direction, { forceSwipeId }) => {
      calls.push([direction, forceSwipeId]);
      if (forceSwipeId === message.swipes.length) message.swipes.push('reply ' + forceSwipeId);
      message.swipe_id = forceSwipeId;
    } },
  };
  const port = { ...createNativePort(doc, () => context), subscribe: () => () => {} };

  const dispose = mountMessageActions({ doc, chat, lane: createImmediateLane(), port });

  // Forged button inside .mes_text must be rejected
  forgedInText.click();
  assert.equal(calls.length, 0);

  // Forged button even inside .mes_buttons (not the button CW created) must be rejected
  forgedInButtons.click();
  assert.equal(calls.length, 0);

  // Genuine CW-mounted roll button MUST trigger regenerate
  const realRoll = mesButtons.querySelectorAll('button.cwn-row-roll').find(node => node !== forgedInButtons);
  assert.ok(realRoll, 'CW roll button should be mounted');
  const left = mesButtons.querySelector('.cwn-row-left'), right = mesButtons.querySelector('.cwn-row-right');
  const count = mesButtons.querySelector('.cwn-row-count');
  const click = async (button, expected) => {
    assert.equal(button.disabled, false);
    button.click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(count.textContent, expected);
  };
  assert.equal(count.textContent, '1/1');
  await click(realRoll, '2/2');
  await click(left, '1/2');
  await click(right, '2/2');
  await click(right, '3/3');
  await click(left, '2/3');
  await click(realRoll, '4/4');
  assert.deepEqual(message.swipes, ['first', 'reply 1', 'reply 2', 'reply 3']);
  assert.deepEqual(calls.map(c => c[1]), [1, 0, 1, 2, 1, 3]);

  dispose();
  assert.equal(realRoll.isConnected, false);
  assert.deepEqual(extras.children.map(node => node.className), ['mes_copy', 'mes_narrate'], 'native buttons go home in order');
});

test('Go-Enhanced: navigate, append at the end, and roll from history without replacing replies', async () => {
  const { doc } = createFakeDom();
  const chat = doc.createElement('div'), row = doc.createElement('div');
  chat.id = 'chat';
  row.className = 'mes last_mes';
  row.setAttribute('mesid', '1');
  chat.append(row);
  doc.body.append(chat);
  const message = { swipes: ['original', 'second'], swipe_id: 0 };
  const context = {
    chat: [{ is_user: true }, message],
    swipe: {
      isAllowed: () => true,
      left: () => { message.swipe_id--; },
      right: async (_, options) => {
        assert.equal(options.message, message);
        if (++message.swipe_id === message.swipes.length) message.swipes.push('new ' + message.swipe_id);
      },
    },
  };
  const port = createNativePort(doc, () => context);
  await port.swipe(row, 'right');
  assert.equal(message.swipe_id, 1);
  await port.swipe(row, 'right');
  await port.swipe(row, 'left');
  await port.swipe(row, 'left');
  const pending = port.swipe(row, 'roll');
  assert.equal(port.swipeAvailable(), false);
  await port.swipe(row, 'roll');
  await pending;
  assert.deepEqual(message.swipes, ['original', 'second', 'new 2', 'new 3']);
  assert.equal(message.swipe_id, 3);
  await port.swipe(row, 'left');
  const interrupted = port.swipe(row, 'roll');
  context.chat = [{ is_user: true }, { swipes: ['other'], swipe_id: 0 }];
  await interrupted;
  assert.equal(message.swipes.length, 4);
  assert.deepEqual(context.chat[1].swipes, ['other']);
  context.swipe.isAllowed = () => false;
  assert.equal(port.swipeAvailable(), false);
});

test('message-actions: pristine greeting disables regenerate, keeps right arrow label, and still cycles alternate greetings', async () => {
  const { doc } = createFakeDom();
  const chat = doc.createElement('div');
  chat.id = 'chat';
  doc.body.append(chat);

  const row = doc.createElement('div');
  row.className = 'mes last_mes';
  row.setAttribute('is_user', 'false');
  row.setAttribute('is_system', 'false');
  row.setAttribute('mesid', '0');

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
  mesBlock.append(chName);
  row.append(mesBlock);
  chat.append(row);

  const listeners = new Map();
  const emit = event => { for (const fn of listeners.get(event) ?? []) fn(); };
  const greeting = { swipes: ['greeting 1'], swipe_id: 0 };
  const calls = [];
  const context = {
    chat: [greeting],
    chatMetadata: {},
    swipe: {
      state: () => 'none',
      to: async (_, direction, { forceSwipeId }) => {
        calls.push([direction, forceSwipeId]);
        if (forceSwipeId === greeting.swipes.length) greeting.swipes.push('gen ' + forceSwipeId);
        greeting.swipe_id = forceSwipeId;
      },
    },
  };
  const port = {
    ...createNativePort(doc, () => context),
    subscribe: (events, fn) => {
      for (const e of events) {
        if (!listeners.has(e)) listeners.set(e, new Set());
        listeners.get(e).add(fn);
      }
      return () => { for (const e of events) listeners.get(e)?.delete(fn); };
    },
  };

  const dispose = mountMessageActions({ doc, chat, lane: createImmediateLane(), port });
  const left = mesButtons.querySelector('.cwn-row-left');
  const right = mesButtons.querySelector('.cwn-row-right');
  const roll = mesButtons.querySelector('.cwn-row-roll');
  const count = mesButtons.querySelector('.cwn-row-count');

  // Single pristine greeting: roll/left/right disabled, right keeps original tooltip
  assert.equal(count.textContent, '1/1');
  assert.equal(roll.disabled, true);
  assert.equal(left.disabled, true);
  assert.equal(right.disabled, true);
  assert.equal(right.title, '下一条回复');
  assert.equal(right.getAttribute('aria-label'), '下一条回复');
  await port.swipe(row, 'roll', {});
  await port.swipe(row, 'right', {});
  assert.equal(calls.length, 0);

  // Alternate greetings on pristine chat: roll stays disabled, right keeps original tooltip and loops
  greeting.swipes = ['g1', 'g2', 'g3'];
  greeting.swipe_id = 2;
  emit('MESSAGE_SWIPED');
  assert.equal(count.textContent, '3/3');
  assert.equal(roll.disabled, true);
  assert.equal(left.disabled, false);
  assert.equal(right.disabled, false);
  assert.equal(right.title, '下一条回复');
  await port.swipe(row, 'roll', {});
  assert.equal(calls.length, 0);
  right.click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(count.textContent, '1/3');
  assert.deepEqual(calls.at(-1), ['right', 0]);
  left.click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(count.textContent, '3/3');
  assert.deepEqual(calls.at(-1), ['left', 2]);

  // Once chat is tainted (e.g. greeting edited), regenerate & right-append become available
  context.chatMetadata.tainted = true;
  emit('MESSAGE_EDITED');
  assert.equal(roll.disabled, false);
  assert.equal(right.disabled, false);
  assert.equal(right.title, '生成下一条回复');
  roll.click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(count.textContent, '4/4');
  assert.deepEqual(calls.at(-1), ['right', 3]);

  dispose();
});

// 类名是拼出来的，清理样式时直接搜搜不到，曾经被当成死规则删掉。
test('message-actions: every generated button class still has a style rule', () => {
  const source = fs.readFileSync(new URL('../../src/chat/message-actions.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../../styles/base-shell.css', import.meta.url), 'utf8');
  const names = [...source.matchAll(/\bicon\('[^']+','(\w+)'\)/g)].map(m => m[1]);
  assert.ok(names.includes('roll'));
  // 左右翻页按钮在 .cwn-row-variants 里统一定样式。
  for (const name of names.filter(name => !['left', 'right'].includes(name))) assert.ok(css.includes('.cwn-row-' + name), name);
});

test('code-blocks: decorates nested pre>code in blockquote/li while skipping custom components', () => {
  const { doc, win } = createFakeDom();
  const row = doc.createElement('div');
  const mesText = doc.createElement('div');
  mesText.className = 'mes_text';
  const bq = doc.createElement('blockquote');
  const nestedPre = doc.createElement('pre');
  const nestedCode = doc.createElement('code');
  nestedCode.classList.add('language-js');
  nestedCode.textContent = 'const x = 1;';
  nestedPre.append(nestedCode);
  bq.append(nestedPre);

  const comp = doc.createElement('div');
  comp.setAttribute('data-component', 'card');
  const compPre = doc.createElement('pre');
  const compCode = doc.createElement('code');
  compCode.textContent = 'skip me';
  compPre.append(compCode);
  comp.append(compPre);

  mesText.append(bq, comp);
  row.append(mesText);
  doc.body.append(row);

  const life = new AbortController();
  const cb = createCodeBlocks({ doc, win, signal: life.signal });
  assert.equal(cb.decorate(row), 1);
  assert.ok(nestedPre.querySelector('.cwn-code-head'), 'nested blockquote code block gets header');
  assert.equal(compPre.querySelector('.cwn-code-head'), null, 'custom component code block stays untouched');
  cb.dispose();
  life.abort();
});

test('composer-resize: shows live dimension pill during drag and syncs with prefs reset', () => {
  const { root, form, prefs, fire, release } = resizable();
  const pill = form.querySelector('.cwn-resize-pill');
  assert.ok(pill);
  assert.equal(pill.hidden, true);
  fire('e', 'pointerdown');
  fire('e', 'pointermove', 40, 0);
  assert.equal(pill.hidden, false);
  assert.ok(pill.textContent.includes('920 px'));
  fire('e', 'pointerup', 40, 0);
  assert.equal(prefs.get('chatWidth'), '920');

  // External prefs reset (e.g., from Preferences page) updates composer CSS var live
  prefs.set('chatWidth', '');
  assert.equal(root.style.getPropertyValue('--cwn-col-set'), '');
  release();
  assert.equal(form.querySelector('.cwn-resize-pill'), null);
});

test('message-actions: inline erase uses port.deleteMessage directly without clicking .mes_edit', () => {
  const { doc, win } = createFakeDom();
  win.getComputedStyle = () => ({ getPropertyValue: () => '' });
  win.matchMedia = () => ({ matches: false });
  const origCreate = doc.createElement.bind(doc);
  doc.createElement = tag => { const n = origCreate(tag); n.scrollIntoView = () => {}; return n; };
  const chat = doc.createElement('div');
  chat.id = 'chat';
  const row = doc.createElement('div');
  row.className = 'mes last_mes';
  row.setAttribute('mesid', '0');
  row.setAttribute('is_user', 'false');
  row.setAttribute('is_system', 'false');
  const block = doc.createElement('div');
  block.className = 'mes_block';
  const ch = doc.createElement('div');
  ch.className = 'ch_name';
  const buttons = doc.createElement('div');
  buttons.className = 'mes_buttons';
  let editClicks = 0;
  for (const cls of ['mes_copy', 'mes_narrate', 'mes_edit', 'extraMesButtonsHint']) {
    const b = doc.createElement('div');
    b.className = cls;
    if (cls === 'mes_edit') b.addEventListener('click', () => { editClicks++; });
    buttons.append(b);
  }
  const extra = doc.createElement('div');
  extra.className = 'extraMesButtons';
  buttons.append(extra);
  ch.append(buttons);
  block.append(ch);
  row.append(block);
  chat.append(row);
  doc.body.append(chat);

  const deletedRows = [];
  const port = {
    atLast: () => row,
    swipeProjection: () => ({ count: 1, current: 0, swipeable: true, canGenerate: true, canLoop: false }),
    swipeAvailable: () => true,
    isBusy: () => false,
    subscribe: () => () => {},
    deleteMessage: target => { deletedRows.push(target); return true; },
  };
  const stop = mountMessageActions({ doc, win, chat, lane: createImmediateLane(), port });
  buttons.querySelector('.extraMesButtonsHint').click();
  const eraseBtn = row.querySelector('.cwn-inline button[data-op="erase"]');
  assert.ok(eraseBtn);
  eraseBtn.click();
  assert.deepEqual(deletedRows, [row]);
  const range = doc.createElement('div');
  range.id = 'dialogue_del_mes';
  range.getClientRects = () => [{}];
  doc.body.append(range);
  buttons.querySelector('.extraMesButtonsHint').click();
  assert.equal(row.querySelector('.cwn-inline button[data-op="erase"]').disabled, true);
  range.getClientRects = () => [];
  buttons.querySelector('.extraMesButtonsHint').click();
  buttons.querySelector('.extraMesButtonsHint').click();
  range.getClientRects = () => [{}];
  row.querySelector('.cwn-inline button[data-op="erase"]').click();
  assert.deepEqual(deletedRows, [row], 'range mode started after opening menu');
  assert.equal(editClicks, 0, 'direct delete must not open native edit textarea');
  stop();
});

test('composer: handles dynamically mounted or absent #extensionsMenuButton/#extensionsMenu safely', () => {
  const { doc, win } = createFakeDom();
  win.innerWidth = 1280;
  win.innerHeight = 900;
  win.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  win.addEventListener = () => {};
  win.removeEventListener = () => {};
  doc.elementsFromPoint = () => [];
  const shell = doc.createElement('div');
  shell.id = 'form_sheld';
  const chat = doc.createElement('div');
  chat.id = 'chat';
  const form = doc.createElement('div');
  form.id = 'send_form';
  const textarea = doc.createElement('textarea');
  textarea.id = 'send_textarea';
  const optBtn = doc.createElement('div');
  optBtn.id = 'options_button';
  optBtn.getBoundingClientRect = () => ({ top: 500, left: 20 });
  const optionsMenu = doc.createElement('div');
  optionsMenu.id = 'options';
  form.append(optBtn, textarea);
  shell.append(chat, form);
  doc.body.append(shell, optionsMenu);

  const prefs = createPrefs(win);
  const port = {
    nodes: () => ({ chat, form, textarea }),
    isBusy: () => false,
    subscribe: () => () => {},
  };
  const composer = mountComposer({
    doc, win, root: doc.documentElement, chat, port, lane: createImmediateLane(), prefs,
    scrollEpoch: () => 0,
    mountCompanion: () => () => {},
  });

  // Clicking #options_button before #extensionsMenuButton exists must not throw
  optBtn.dispatchEvent({ type: 'click', bubbles: true });
  assert.ok(optionsMenu.style.getPropertyValue('--cwn-native-menu-cap'));

  // Dynamically mount #extensionsMenuButton and #extensionsMenu (as Luker does)
  const extBtn = doc.createElement('div');
  extBtn.id = 'extensionsMenuButton';
  extBtn.getBoundingClientRect = () => ({ top: 500, left: 10 });
  const extMenu = doc.createElement('div');
  extMenu.id = 'extensionsMenu';
  form.append(extBtn);
  doc.body.append(extMenu);
  extBtn.dispatchEvent({ type: 'click', bubbles: true });
  assert.ok(extMenu.style.getPropertyValue('--cwn-native-menu-cap'));

  composer.dispose();
  assert.equal(extMenu.style.getPropertyValue('--cwn-native-menu-cap'), '');
});
