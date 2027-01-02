// src/chat 的测试：滚动和消息按钮。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { mountChatScroll } from '../../src/chat/scroll.js';
import { mountFloorNavigation } from '../../src/chat/floor-navigation.js';
import { createRowHold } from '../../src/chat/row-hold.js';
import { mountComposerResize } from '../../src/chat/composer-resize.js';
import { createCodeBlocks } from '../../src/chat/code-blocks.js';
import { createPrefs } from '../../src/core/prefs.js';
import { mountMessageActions } from '../../src/chat/message-actions.js';
import { mountComposer } from '../../src/chat/composer.js';
import { mountStory } from '../../src/chat/story.js';
import { mountQuotes } from '../../src/chat/quotes.js';
import { mountChatRows } from '../../src/chat/rows.js';
import { createLane } from '../../src/core/lane.js';
import { createNativePort } from '../../src/host/native-port.js';
import { attachDeleteAnchor } from '../../src/host/tauritavern.js';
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
  const prefs = createPrefs(win);
  const scroll = mountChatScroll({
    prefs,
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
  prefs.set('floorNavigation', false);
  assert.equal(doc.querySelector('.cwn-floor-nav'), null);
  assert.equal(scroll.jump.isConnected, false);
  assert.equal(createPrefs(win).get('floorNavigation'), false);
  prefs.set('floorNavigation', true);
  assert.equal(doc.querySelectorAll('.cwn-floor-nav').length, 1);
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

test('跳楼层：st-mate 休眠远处楼层改写滚动位置后再对齐一次，用户自己滚过就不管', async () => {
  for (const { mate, userScrolls, expected } of [
    { mate: true, userScrolls: false, expected: 980 },
    { mate: true, userScrolls: true, expected: 0 },
    { mate: false, userScrolls: false, expected: 0 },
  ]) {
    const { doc, win } = createFakeDom(), life = new AbortController();
    win.ResizeObserver = class { observe() {} disconnect() {} };
    let settle;
    const wait = win.setTimeout;
    win.setTimeout = (fn, ms) => ms === 150 ? (settle = fn, 0) : wait(fn, ms);
    const chat = doc.createElement('div'), row = doc.createElement('div'), anchor = doc.createElement('div');
    chat.append(row);
    doc.body.append(chat, anchor);
    doc.body.classList.toggle('stm-turbo-active', mate);
    chat.scrollHeight = 5000;
    chat.getBoundingClientRect = () => ({ top: 0 });
    row.getBoundingClientRect = () => ({ top: 1000 - chat.scrollTop });
    const scroll = mountChatScroll({
      prefs: createPrefs(win), doc, win, root: doc.documentElement, chat, anchor, lane: createImmediateLane(), signal: life.signal, onSample() {},
      port: { info: () => ({}), isBusy: () => false, atLast: () => null, autoScroll: () => ({ enabled: false }), subscribe: () => () => {} },
    });
    scroll.landOn(row);
    assert.equal(chat.scrollTop, 980);
    chat.scrollTop = 0;
    if (userScrolls) chat.dispatchEvent({ type: 'wheel', bubbles: false });
    settle?.();
    assert.equal(chat.scrollTop, expected);
    scroll.dispose();
    life.abort();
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

test('code-blocks: long status-page source is held until Tavern Helper takes it, then released', () => {
  const { doc, win } = createFakeDom();
  let mutated, release;
  win.MutationObserver = class { constructor(cb) { mutated = cb; } observe() {} disconnect() {} };
  win.setTimeout = fn => { release = fn; return 1; };
  win.clearTimeout = () => {};
  const toggle = doc.createElement('input');
  toggle.id = 'TH-render-enabled';
  toggle.checked = true;
  const chat = doc.createElement('div');
  doc.body.append(toggle, chat);
  const addPre = text => {
    const pre = doc.createElement('pre');
    pre.textContent = text;
    chat.append(pre);
    mutated([{ addedNodes: [pre] }]);
    return ['cwn-long-code', 'cwn-code-held'].map(name => pre.classList.contains(name));
  };
  const cb = createCodeBlocks({ doc, win, signal: new AbortController().signal, chat });
  const long = 'x'.repeat(30000);

  assert.deepEqual(addPre('<html>短</html>'), [false, false], '短代码不动');
  assert.deepEqual(addPre(long), [true, false], '普通长代码只在屏幕外省排版');
  assert.deepEqual(addPre('<body>' + long), [true, true], '会变成状态栏的先压住');
  const held = chat.querySelector('.cwn-code-held');
  release();
  assert.equal(held.classList.contains('cwn-code-held'), false, '没人接手时照常显示代码');

  toggle.checked = false;
  assert.deepEqual(addPre('<body>' + long), [true, false], '没开渲染时不压');
  cb.dispose();
  assert.equal(doc.querySelectorAll('.cwn-long-code').length, 0, '停用后不留标记');
});

test('chat-reading: mobile restores full --cwn-gutter for chat and composer while desktop keeps floor-nav gutter', () => {
  const reading = fs.readFileSync(new URL('../../styles/chat-reading.css', import.meta.url), 'utf8');
  const shell = fs.readFileSync(new URL('../../styles/base-shell.css', import.meta.url), 'utf8');
  assert.match(reading, /--r90-gutter\s*:\s*var\(--cwn-gutter\)/);
  assert.doesNotMatch(reading, /--r90-gutter\s*:\s*max\(/);
  assert.match(reading, /&>#chat\{padding-inline:var\(--r90-gutter\)!important/);
  assert.match(reading, /& #form_sheld\{padding-inline:var\(--r90-gutter\)!important/);
  assert.match(reading, /&\[data-cwn-mode=desktop\]\s*\{[^}]*--r90-gutter:calc\(var\(--cwn-ctl-sm\) \+ 2\*var\(--cwn-sp-xs\)\)/);
  assert.match(shell, /\.cwn-floor-nav\[data-cwn-idle\]\{opacity:0;visibility:hidden;pointer-events:none;\}/);
  assert.match(shell, /\.cwn-floor-nav\[data-cwn-cramped\] button::before/);
  assert.match(shell, /\.cwn-floor-nav\[data-cwn-idle\] button::before\{pointer-events:none;\}/);
});

function createFloorFixture({ mode = 'mobile' } = {}) {
  const { doc, win } = createFakeDom({ mode });
  let clock = 0, nextId = 1;
  const timers = new Map(), winListeners = [];
  win.visualViewport = { width: 363, height: 760, scale: 1, offsetTop: 0, addEventListener() {}, removeEventListener() {} };
  win.innerHeight = 760;
  win.getComputedStyle = () => ({ getPropertyValue: () => '0ms' });
  const rawCreate = doc.createElement.bind(doc);
  doc.createElement = tag => {
    const el = rawCreate(tag);
    if (tag === 'dialog') { el.showModal = () => { el.open = true; }; el.close = () => { el.open = false; }; }
    return el;
  };
  win.performance = { now: () => clock };
  win.setTimeout = (fn, ms = 0) => {
    const id = nextId++;
    timers.set(id, { at: clock + ms, fn });
    return id;
  };
  win.clearTimeout = id => { timers.delete(id); };
  win.addEventListener = (type, fn, opts = {}) => {
    if (opts?.signal?.aborted) return;
    const rec = { type, fn };
    winListeners.push(rec);
    opts?.signal?.addEventListener('abort', () => {
      const idx = winListeners.indexOf(rec);
      if (idx >= 0) winListeners.splice(idx, 1);
    }, { once: true });
  };
  const fireWin = (type, ev = {}) => {
    for (const rec of [...winListeners]) if (rec.type === type) rec.fn({ type, ...ev });
  };
  const advance = ms => {
    const target = clock + ms;
    while (true) {
      let pick = null;
      for (const [id, item] of timers) {
        if (item.at <= target && (!pick || item.at < pick.item.at)) pick = { id, item };
      }
      if (!pick) break;
      timers.delete(pick.id);
      clock = pick.item.at;
      pick.item.fn();
    }
    clock = target;
  };
  const resizeCallbacks = [];
  win.ResizeObserver = class {
    constructor(fn) { resizeCallbacks.push(fn); }
    observe() {}
    disconnect() {}
  };
  const triggerResize = () => resizeCallbacks.forEach(fn => fn());

  const header = doc.createElement('header');
  header.className = 'cwn-header';
  const sheld = doc.createElement('div');
  sheld.id = 'sheld';
  const chat = doc.createElement('div');
  chat.id = 'chat';
  chat.scrollHeight = 1600;
  chat.clientHeight = 600;
  chat.scrollTop = 1000;
  const row = doc.createElement('div');
  row.className = 'mes';
  row.setAttribute('is_user', 'true');
  row.setAttribute('mesid', '3');
  chat.append(row);
  const formSheld = doc.createElement('div');
  formSheld.id = 'form_sheld';
  const sendForm = doc.createElement('form');
  sendForm.id = 'send_form';
  formSheld.append(sendForm);
  sheld.append(chat, formSheld);
  doc.body.append(header, sheld);

  const jump = doc.createElement('button');
  jump.className = 'cwn-bottom-jump';
  jump.hidden = true;
  const subs = new Map();
  const emit = ev => { for (const fn of subs.get(ev) ?? []) fn(); };
  const port = {
    subscribe: (events, fn) => {
      for (const e of events) {
        if (!subs.has(e)) subs.set(e, new Set());
        subs.get(e).add(fn);
      }
      return () => { for (const e of events) subs.get(e)?.delete(fn); };
    },
    previousUserFloor: () => 3,
    messageIdentity: id => ({ id }),
    revealMessage: async () => row,
    floorEnd: () => 5,
    userFloors: () => ({ items: [{ id: 3, text: 'hello' }], before: 0 }),
  };
  return { doc, win, header, sheld, chat, row, formSheld, sendForm, jump, port, advance, fireWin, emit, triggerResize };
}

test('floor-nav: dim the up arrow only when no earlier user message is reachable', () => {
  const {doc, win, chat, row, sendForm, jump, port, emit} = createFloorFixture({ mode: 'mobile' });
  port.previousUserFloor = () => null;
  row.getBoundingClientRect = () => ({ top: 120 - chat.scrollTop });
  chat.scrollTop = 0;
  const dispose = mountFloorNavigation({ doc, win, chat, anchor: sendForm, jump, port, lane: createImmediateLane() });
  const prev = doc.querySelector('.cwn-floor-previous');
  assert.equal(prev.getAttribute('aria-disabled'), 'true');
  chat.scrollTop = 200;
  chat.dispatchEvent({ type: 'scroll' });
  assert.equal(prev.getAttribute('aria-disabled'), 'false');
  chat.scrollTop = 0;
  chat.dispatchEvent({ type: 'scroll' });
  assert.equal(prev.getAttribute('aria-disabled'), 'true');
  port.previousUserFloor = () => 0;
  emit('CHAT_CHANGED');
  assert.equal(prev.getAttribute('aria-disabled'), 'false');
  dispose();
});

test('floor-nav mobile: 3s intro, 2s scroll idle, streaming ignored, pointer hold pause, and 6s return linger', async () => {
  const { doc, win, chat, sendForm, jump, port, advance, fireWin, emit } = createFloorFixture({ mode: 'mobile' });
  const dispose = mountFloorNavigation({
    doc, win, chat, anchor: sendForm, jump, port, lane: createImmediateLane(),
    onIntent() {}, landOn() {},
  });
  const nav = doc.querySelector('.cwn-floor-nav');
  const prev = nav.querySelector('.cwn-floor-previous');
  const back = nav.querySelector('.cwn-floor-back');

  // 1. Intro reveal lasts 3000ms
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  advance(2999);
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  advance(1);
  assert.equal(nav.hasAttribute('data-cwn-idle'), true);

  // 2. Streaming bottom-follow (gap stays <= 6) must NOT wake buttons
  chat.scrollHeight = 1660;
  chat.scrollTop = 1060;
  chat.dispatchEvent({ type: 'scroll', bubbles: false });
  assert.equal(nav.hasAttribute('data-cwn-idle'), true);

  // 3. Real scroll wakes buttons and hides 2000ms after scroll stops
  chat.scrollTop = 800;
  chat.dispatchEvent({ type: 'scroll', bubbles: false });
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  advance(1500);
  chat.scrollTop = 700;
  chat.dispatchEvent({ type: 'scroll', bubbles: false });
  advance(1999);
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  advance(1);
  assert.equal(nav.hasAttribute('data-cwn-idle'), true);

  // 4. Holding finger on button pauses hide even past 2000ms (e.g. during long-press)
  chat.scrollTop = 650;
  chat.dispatchEvent({ type: 'scroll', bubbles: false });
  advance(1800);
  prev.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 7, clientX: 10, clientY: 10, bubbles: true });
  advance(400);
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  prev.dispatchEvent({ type: 'pointerup', pointerId: 7, bubbles: true });
  fireWin('pointerup', { pointerId: 7 });
  advance(1999);
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  advance(1);
  assert.equal(nav.hasAttribute('data-cwn-idle'), true);

  // 4b. Full 450ms long-press opens floor picker and keeps nav awake until dialog closes
  chat.scrollTop = 600;
  chat.dispatchEvent({ type: 'scroll', bubbles: false });
  advance(1800);
  prev.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 8, clientX: 10, clientY: 10, bubbles: true });
  advance(500);
  assert.ok(doc.getElementById('cwn-floor-pane'), 'long-press opens floor picker dialog');
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  prev.dispatchEvent({ type: 'pointerup', pointerId: 8, bubbles: true });
  fireWin('pointerup', { pointerId: 8 });
  advance(5000);
  assert.equal(nav.hasAttribute('data-cwn-idle'), false, 'nav stays awake while floor picker dialog is open');
  doc.querySelector('.c91-floor-close').click();
  assert.equal(doc.getElementById('cwn-floor-pane'), null);
  advance(1999);
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  advance(1);
  assert.equal(nav.hasAttribute('data-cwn-idle'), true);

  // 5. Jumping to a floor shows back button and lingers for 6000ms; landing scroll must not shorten it
  prev.click();
  await Promise.resolve();
  assert.equal(back.hidden, false);
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  chat.scrollTop = 200;
  chat.dispatchEvent({ type: 'scroll', bubbles: false });
  advance(5999);
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  advance(1);
  assert.equal(nav.hasAttribute('data-cwn-idle'), true);

  // 6. Clicking back clears return state and drops back to 2000ms idle timeout
  back.click();
  assert.equal(back.hidden, true);
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  advance(1999);
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  advance(1);
  assert.equal(nav.hasAttribute('data-cwn-idle'), true);

  // 7. Entering another chat triggers a fresh 3000ms intro reveal
  emit('CHAT_CHANGED');
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  advance(2999);
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  advance(1);
  assert.equal(nav.hasAttribute('data-cwn-idle'), true);

  dispose();
});

test('floor-nav stays available for keyboard focus but not touch focus', () => {
  const { doc, win, chat, sendForm, jump, port, advance } = createFloorFixture();
  const dispose = mountFloorNavigation({ doc, win, chat, anchor: sendForm, jump, port, lane: createImmediateLane() });
  const nav = doc.querySelector('.cwn-floor-nav');
  const picker = nav.querySelector('.c90-floor');
  doc.activeElement = picker;
  picker.matches = selector => selector === ':focus-visible';
  advance(3100);
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  doc.activeElement = null;
  nav.dispatchEvent({ type: 'focusout' });
  advance(1999);
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  advance(1);
  assert.equal(nav.hasAttribute('data-cwn-idle'), true);
  doc.activeElement = picker;
  picker.matches = () => false;
  chat.scrollTop = 700;
  chat.dispatchEvent({ type: 'scroll' });
  advance(2000);
  assert.equal(nav.hasAttribute('data-cwn-idle'), true);
  dispose();
});

test('floor-nav desktop: stays permanently visible without idle hiding', () => {
  const { doc, win, chat, sendForm, jump, port, advance } = createFloorFixture({ mode: 'desktop' });
  const dispose = mountFloorNavigation({
    doc, win, chat, anchor: sendForm, jump, port, lane: createImmediateLane(),
    onIntent() {}, landOn() {},
  });
  const nav = doc.querySelector('.cwn-floor-nav');
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  advance(10000);
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  chat.scrollTop = 500;
  chat.dispatchEvent({ type: 'scroll', bubbles: false });
  advance(10000);
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  dispose();
});

test('floor-nav overlap guard: drops below header when squeezed and hides when chat is too cramped', () => {
  const { doc, win, header, chat, formSheld, sendForm, jump, port, triggerResize } = createFloorFixture({ mode: 'mobile' });
  const layout = { headerBottom: 65, chatBottom: 652 };
  header.getBoundingClientRect = () => ({ top: 0, bottom: layout.headerBottom, height: layout.headerBottom });
  chat.getBoundingClientRect = () => ({ top: layout.headerBottom, bottom: layout.chatBottom, height: Math.max(0, layout.chatBottom - layout.headerBottom) });
  formSheld.getBoundingClientRect = () => ({ top: layout.chatBottom, bottom: 760, height: 760 - layout.chatBottom });

  const dispose = mountFloorNavigation({
    doc, win, chat, anchor: sendForm, jump, port, lane: createImmediateLane(),
    onIntent() {}, landOn() {},
  });
  const nav = doc.querySelector('.cwn-floor-nav');
  const drop = () => parseFloat(nav.style.getPropertyValue('--cwn-floor-drop')) || 0;
  // Emulate mobile CSS: previous sits 124px..96px above formSheld, jump sits 84px..56px above formSheld
  nav.getBoundingClientRect = () => ({ top: layout.chatBottom - 124 + drop(), bottom: layout.chatBottom - 96 + drop(), height: 28 });
  jump.getBoundingClientRect = () => ({ top: layout.chatBottom - 84 + drop(), bottom: layout.chatBottom - 56 + drop(), height: 28 });

  // Normal mobile height (587px chat): no drop, not cramped
  triggerResize();
  assert.equal(drop(), 0);
  assert.equal(nav.hasAttribute('data-cwn-cramped'), false);

  // Keyboard + tall composer leaves 95px chat (65..160) with jump visible (68px stack):
  // natural top would be 160 - 124 = 36 (under 65px header!); clamp drops it to y = 71 (drop = 35px)
  jump.hidden = false;
  layout.chatBottom = 160;
  triggerResize();
  assert.equal(nav.hasAttribute('data-cwn-cramped'), false);
  assert.equal(drop(), 35);
  assert.ok(nav.getBoundingClientRect().top >= layout.headerBottom + 6);
  assert.ok(jump.getBoundingClientRect().bottom <= layout.chatBottom - 8);

  // Even tighter chat (55px, 65..120) cannot fit 68px stack -> hides cleanly via data-cwn-cramped
  layout.chatBottom = 120;
  triggerResize();
  assert.equal(nav.hasAttribute('data-cwn-cramped'), true);
  assert.equal(drop(), 0);

  const back = nav.querySelector('.cwn-floor-back');
  back.hidden = false;
  back.getBoundingClientRect = () => ({ height: 28 });
  triggerResize();
  assert.equal(nav.hasAttribute('data-cwn-back-only'), true);
  assert.equal(nav.hasAttribute('data-cwn-cramped'), false);
  assert.equal(nav.getBoundingClientRect().top, 71);
  layout.chatBottom = 100;
  triggerResize();
  assert.equal(nav.hasAttribute('data-cwn-cramped'), true);
  assert.equal(nav.hasAttribute('data-cwn-back-only'), false);

  // Closing keyboard restores normal room -> un-cramped and drop reset
  layout.chatBottom = 652;
  triggerResize();
  assert.equal(nav.hasAttribute('data-cwn-back-only'), false);
  assert.equal(nav.hasAttribute('data-cwn-cramped'), false);
  assert.equal(drop(), 0);

  dispose();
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

test('story: scans first non-space character and short-circuits user wide check without serializing trailing giant statusbar', () => {
  const { doc, win } = createFakeDom();
  doc.documentElement.setAttribute('data-c90', '');
  const chat = doc.createElement('div');
  doc.body.append(chat);

  const makeRow = (isUser, ...nodes) => {
    const row = doc.createElement('div');
    row.className = 'mes';
    row.setAttribute('is_system', 'false');
    row.setAttribute('is_user', String(isUser));
    const block = doc.createElement('div');
    block.className = 'mes_block';
    const body = doc.createElement('div');
    body.className = 'mes_text';
    body.append(...nodes);
    block.append(body);
    row.append(block);
    chat.append(row);
    return row;
  };

  const pVoiceFullWidth = doc.createElement('p');
  pVoiceFullWidth.textContent = '\u3000\u3000“全角缩进后的角色台词”';
  const pVoiceInline = doc.createElement('p');
  const em = doc.createElement('em');
  em.textContent = '「内联标签台词」';
  pVoiceInline.append(em);
  const pCodeSkip = doc.createElement('p');
  const codeInline = doc.createElement('code');
  codeInline.textContent = '“代码块开头不算台词”';
  pCodeSkip.append(codeInline);
  const assistantRow = makeRow(false, pVoiceFullWidth, pVoiceInline, pCodeSkip);

  const pUserLead = doc.createElement('p');
  pUserLead.textContent = '这是一段超过九十个字符的用户输入正文，用来确认前置文本已经越过宽气泡阈值时立即短路退出，绝不会再去读取后面挂载的十几万字状态栏代码块节点。'.repeat(2);
  const giantPre = doc.createElement('pre');
  const giantCode = doc.createElement('code');
  let giantReads = 0;
  Object.defineProperty(giantCode, 'textContent', {
    get() { giantReads++; return 'x'.repeat(180000); },
  });
  giantPre.append(giantCode);
  const userRow = makeRow(true, pUserLead, giantPre);

  const pShortUser = doc.createElement('p');
  pShortUser.textContent = '简短回复';
  const shortUserRow = makeRow(true, pShortUser);

  const life = new AbortController();
  const story = mountStory({ chat, root: doc.documentElement, prefs: createPrefs(win), signal: life.signal });
  story.mark(assistantRow);
  story.mark(userRow);
  story.mark(shortUserRow);

  assert.equal(pVoiceFullWidth.hasAttribute('data-c90-voice'), true);
  assert.equal(pVoiceInline.hasAttribute('data-c90-voice'), true);
  assert.equal(pCodeSkip.hasAttribute('data-c90-voice'), false);
  assert.equal(userRow.hasAttribute('data-c90-wide'), true);
  assert.equal(giantReads, 0, 'exceeding 90 chars in leading paragraph must never read trailing giant code block');
  assert.equal(shortUserRow.hasAttribute('data-c90-wide'), false);

  story.dispose();
  life.abort();
});

test('code-blocks: 3.2k threshold, prefix short-circuit on 180k spans, detached hold timer cleanup, and forged copy rejection', async () => {
  const { doc, win } = createFakeDom();
  let mutated = null;
  const activeTimers = new Map();
  let nextTimer = 1;
  win.MutationObserver = class { constructor(cb) { mutated = cb; } observe() {} disconnect() {} };
  win.setTimeout = fn => { const id = nextTimer++; activeTimers.set(id, fn); return id; };
  win.clearTimeout = id => { activeTimers.delete(id); };
  let copied = '';
  win.navigator = { clipboard: { writeText: async text => { copied = text; } } };

  const toggle = doc.createElement('input');
  toggle.id = 'TH-render-enabled';
  toggle.checked = true;
  const chat = doc.createElement('div');
  doc.body.append(toggle, chat);

  const life = new AbortController();
  const cb = createCodeBlocks({ doc, win, signal: life.signal, chat });

  // 1) Medium 4.5k statusbar HTML is now caught by lowered LONG_CODE (3200) and held; removing it cancels timer immediately
  const medRow = doc.createElement('div');
  medRow.className = 'mes';
  const medText = doc.createElement('div');
  medText.className = 'mes_text';
  const medPre = doc.createElement('pre');
  const medCode = doc.createElement('code');
  medCode.classList.add('language-html');
  const headSpan = doc.createElement('span');
  headSpan.textContent = '<!doctype html><html><body>' + 'a'.repeat(4500);
  let tailReads = 0;
  const tailSpan = doc.createElement('span');
  Object.defineProperty(tailSpan, 'textContent', {
    get() { tailReads++; return 'b'.repeat(180000); },
  });
  medCode.append(headSpan, tailSpan);
  medPre.append(medCode);
  medText.append(medPre);
  medRow.append(medText);
  chat.append(medRow);
  mutated([{ addedNodes: [medRow], removedNodes: [] }]);

  assert.equal(medPre.classList.contains('cwn-long-code'), true);
  assert.equal(medPre.classList.contains('cwn-code-held'), true);
  assert.equal(tailReads, 0, 'prefix sampling must stop at 4KB without touching 180KB trailing span');
  assert.equal(activeTimers.size, 1);
  assert.equal(cb.decorate(medRow), 0, 'full HTML statusbar skips code header decoration');
  assert.equal(tailReads, 0, 'decorate reuses cached prefix probe without reading trailing span');

  // Simulate Tavern Helper replacing medPre with rendered iframe wrapper -> hold timer cleared immediately
  medPre.remove();
  mutated([{ addedNodes: [], removedNodes: [medPre] }]);
  assert.equal(activeTimers.size, 0, 'detached held <pre> immediately releases its timeout');

  // 2) Normal JS code block gets delegated copy button, while forged .cwn-code-copy is ignored
  const jsRow = doc.createElement('div');
  const jsText = doc.createElement('div');
  jsText.className = 'mes_text';
  const jsPre = doc.createElement('pre');
  const jsCode = doc.createElement('code');
  jsCode.classList.add('language-js');
  jsCode.textContent = 'const ok = 42;';
  jsPre.append(jsCode);
  const forged = doc.createElement('button');
  forged.className = 'cwn-code-copy';
  jsText.append(jsPre, forged);
  jsRow.append(jsText);
  chat.append(jsRow);

  assert.equal(cb.decorate(jsRow), 1);
  assert.equal(cb.decorate(jsRow), 0, 'repeated decorate on same row is a fast no-op');
  forged.click();
  await Promise.resolve();
  assert.equal(copied, '', 'forged .cwn-code-copy button must be ignored');

  jsPre.querySelector('.cwn-code-copy').click();
  await Promise.resolve();
  assert.equal(copied, 'const ok = 42;');

  cb.dispose();
  life.abort();
});

test('floor-nav & rows: scroll and CHAT_CHANGED perform zero synchronous layout reads before lane rAF', () => {
  const { doc, win, header, chat, formSheld, sendForm, jump, port, advance, fireWin, triggerResize, emit } = createFloorFixture({ mode: 'mobile' });
  const rafs = [];
  win.requestAnimationFrame = fn => { rafs.push(fn); return rafs.length; };
  win.cancelAnimationFrame = () => {};
  const flush = () => { for (const fn of rafs.splice(0)) fn(); };
  const lane = createLane(win);

  let scrollReads = 0, rectReads = 0;
  let sTop = 1000, sHeight = 1600, cHeight = 600;
  Object.defineProperty(chat, 'scrollTop', { get() { scrollReads++; return sTop; }, set(v) { sTop = v; } });
  Object.defineProperty(chat, 'scrollHeight', { get() { scrollReads++; return sHeight; }, set(v) { sHeight = v; } });
  Object.defineProperty(chat, 'clientHeight', { get() { scrollReads++; return cHeight; }, set(v) { cHeight = v; } });
  header.getBoundingClientRect = () => { rectReads++; return { top: 0, bottom: 65, height: 65 }; };
  chat.getBoundingClientRect = () => { rectReads++; return { top: 65, bottom: 665, height: 600 }; };
  formSheld.getBoundingClientRect = () => { rectReads++; return { top: 665, bottom: 760, height: 95 }; };

  const dispose = mountFloorNavigation({
    doc, win, chat, anchor: sendForm, jump, port, lane,
    onIntent() {}, landOn() {},
  });
  const nav = doc.querySelector('.cwn-floor-nav');
  nav.getBoundingClientRect = () => { rectReads++; return { top: 541, bottom: 569, height: 28 }; };
  flush();

  // 1) 25 consecutive scroll events must do 0 synchronous scrollTop/scrollHeight/clientHeight/rect reads
  scrollReads = 0;
  rectReads = 0;
  for (let i = 0; i < 25; i++) {
    sTop = 1000 - i * 10;
    chat.dispatchEvent({ type: 'scroll', bubbles: false });
  }
  assert.equal(scrollReads, 0, 'scroll listener must never read scroll geometry synchronously');
  assert.equal(rectReads, 0, 'scroll listener must never call getBoundingClientRect synchronously');
  flush();
  assert.equal(scrollReads, 3, 'coalesced rAF reads scrollTop/scrollHeight/clientHeight once');

  // 2) CHAT_CHANGED must do 0 synchronous layout reads before rAF
  scrollReads = 0;
  rectReads = 0;
  emit('CHAT_CHANGED');
  assert.equal(scrollReads, 0, 'CHAT_CHANGED must not force synchronous scroll layout read');
  assert.equal(rectReads, 0, 'CHAT_CHANGED must not force synchronous rect read');
  flush();

  // 3) While mobile nav is idle, resize/jump changes defer rect measurements until wake
  advance(3100);
  assert.equal(nav.hasAttribute('data-cwn-idle'), true);
  rectReads = 0;
  jump.hidden = false;
  // Re-request placement while idle
  fireWin('resize');
  triggerResize();
  flush();
  assert.equal(rectReads, 0, 'idle mobile nav skips rect measurements');

  // Waking via real scroll applies deferred placement
  sTop = 400;
  chat.dispatchEvent({ type: 'scroll', bubbles: false });
  flush();
  flush();
  assert.equal(nav.hasAttribute('data-cwn-idle'), false);
  assert.ok(rectReads > 0, 'deferred placement runs once nav wakes');

  // 4) mountChatRows skips already-hydrated rows on MORE_MESSAGES_LOADED
  let decorated = 0;
  const rowsCtrl = mountChatRows({
    chat,
    port,
    lane: createImmediateLane(),
    story: { mark() { decorated++; } },
    codeBlocks: { decorate() { return 0; } },
    scroll: { follow() {} },
  });
  assert.equal(decorated, 1);
  const older = doc.createElement('div');
  older.className = 'mes';
  older.setAttribute('mesid', '0');
  chat.prepend(older);
  emit('MORE_MESSAGES_LOADED');
  assert.equal(decorated, 2, 'MORE_MESSAGES_LOADED decorates only newly prepended row');

  rowsCtrl.dispose();
  lane.dispose();
  dispose();
});

test('quotes & tauritavern: collapsed selectionchange and passive reading pointerdown are O(1) zero-reflow', () => {
  const { doc, win } = createFakeDom({ mode: 'mobile' });
  win.__TAURITAVERN__ = true;
  win.addEventListener = () => {};
  win.removeEventListener = () => {};
  doc.removeEventListener = () => {};
  let laneCalls = 0;
  const lane = { request(_k, fn) { laneCalls++; fn(); } };

  const header = doc.createElement('header');
  const chat = doc.createElement('div');
  chat.id = 'chat';
  let rectReads = 0, scrollReads = 0;
  let sTop = 400, sHeight = 1200;
  Object.defineProperty(chat, 'scrollTop', { get() { scrollReads++; return sTop; }, set(v) { sTop = v; } });
  Object.defineProperty(chat, 'scrollHeight', { get() { scrollReads++; return sHeight; }, set(v) { sHeight = v; } });
  chat.clientHeight = 400;
  chat.getBoundingClientRect = () => { rectReads++; return { top: 0, bottom: 400 }; };

  const records = [0, 1, 2].map(id => ({ id }));
  const rows = records.map(r => {
    const row = doc.createElement('div');
    row.className = 'mes';
    row.setAttribute('mesid', String(r.id));
    row.getBoundingClientRect = () => { rectReads++; return { top: r.id * 400 - sTop, bottom: r.id * 400 + 300 - sTop }; };
    const text = doc.createElement('div');
    text.className = 'mes_text';
    const p = doc.createElement('p');
    p.textContent = '正文内容 ' + r.id;
    text.append(p);
    row.append(text);
    chat.append(row);
    return row;
  });
  doc.body.append(header, chat);

  let containsCalls = 0;
  const origContains = chat.contains.bind(chat);
  chat.contains = node => { containsCalls++; return origContains(node); };
  win.getSelection = () => ({ isCollapsed: true, rangeCount: 0, anchorNode: rows[1].children[0].children[0] });

  const port = {
    context: () => ({ chat: records }),
    subscribe: () => () => {},
    messageIdentity: id => ({ index: id, owner: { file_name: 'a.jsonl' } }),
    chatIdentity: () => ({ file_name: 'a.jsonl' }),
    currentAccount: async () => 'me',
  };

  const stopQuotes = mountQuotes({ doc, win, chat, header, port, lane, landOn() {} });
  const stopAnchor = attachDeleteAnchor({ doc, win, chat, port });

  // Reset counters after initial mount capture
  rectReads = 0;
  scrollReads = 0;
  laneCalls = 0;
  containsCalls = 0;

  // Simulate 15 taps on chat paragraph text (pointerdown + collapsed selectionchange)
  const para = rows[1].children[0].children[0];
  for (let i = 0; i < 15; i++) {
    para.dispatchEvent({ type: 'pointerdown', target: para, bubbles: true });
    doc.documentElement.dispatchEvent({ type: 'selectionchange', bubbles: false });
  }
  assert.equal(rectReads, 0, 'tapping .mes_text must trigger 0 getBoundingClientRect calls');
  assert.equal(scrollReads, 0, 'tapping .mes_text must trigger 0 scrollTop/scrollHeight reads');
  assert.equal(laneCalls, 0, 'collapsed selectionchange must schedule 0 lane frames');
  assert.equal(containsCalls, 0, 'collapsed selectionchange must not walk chat.contains');

  // Even pointerdown on row chrome reuses fresh watermark without re-measuring rects
  rows[1].dispatchEvent({ type: 'pointerdown', target: rows[1], bubbles: true });
  assert.equal(rectReads, 0, 'unchanged scroll watermark reuses cached delete anchor without rect reads');

  stopAnchor();
  stopQuotes();
});

test('code-blocks: streaming 250ms replacements cap total hold at 3s with 0 leaked timers, and ordinary code containing "<body>" is never hidden', () => {
  const { doc, win } = createFakeDom();
  let mutated = null, clock = 0, nextTimerId = 1, maxTimers = 0;
  const timers = new Map();
  win.performance = { now: () => clock };
  win.MutationObserver = class { constructor(cb) { mutated = cb; } observe() {} disconnect() {} };
  win.setTimeout = (fn, ms = 0) => {
    const id = nextTimerId++;
    timers.set(id, { at: clock + ms, fn });
    if (timers.size > maxTimers) maxTimers = timers.size;
    return id;
  };
  win.clearTimeout = id => { timers.delete(id); };
  const advance = ms => {
    const end = clock + ms;
    while (true) {
      let pick = null;
      for (const [id, item] of timers) {
        if (item.at <= end && (!pick || item.at < pick.item.at)) pick = { id, item };
      }
      if (!pick) break;
      timers.delete(pick.id);
      clock = pick.item.at;
      pick.item.fn();
    }
    clock = end;
  };

  const toggle = doc.createElement('input');
  toggle.id = 'TH-render-enabled';
  toggle.checked = true;
  const chat = doc.createElement('div');
  chat.id = 'chat';
  doc.body.append(toggle, chat);

  const life = new AbortController();
  const cb = createCodeBlocks({ doc, win, signal: life.signal, chat });
  const pad = 'a'.repeat(5000);

  // 1) 普通长代码（含 "<body>" 字符串、非 HTML 语言标注、普通局部标签）绝不误触发 cwn-code-held
  const checkFlags = (lang, text) => {
    const row = doc.createElement('div');
    row.className = 'mes';
    const mesText = doc.createElement('div');
    mesText.className = 'mes_text';
    const pre = doc.createElement('pre');
    const code = doc.createElement('code');
    if (lang) code.classList.add('language-' + lang);
    code.textContent = text;
    pre.append(code);
    mesText.append(pre);
    row.append(mesText);
    chat.append(row);
    mutated([{ addedNodes: [row], removedNodes: [] }]);
    return [pre.classList.contains('cwn-long-code'), pre.classList.contains('cwn-code-held')];
  };

  assert.deepEqual(checkFlags('', `const tpl = "<body>hello</body>";\n${pad}`), [true, false], '无语言标注但首部非 HTML 根标签的长代码不隐藏');
  assert.deepEqual(checkFlags('js', `<body>${pad}</body>`), [true, false], '标有非 HTML 语言（如 language-js）的长代码即使以 <body> 开头也不隐藏');
  assert.deepEqual(checkFlags('markdown', `<!doctype html>\n<html><body>${pad}</body></html>`), [true, false], 'language-markdown 示例源码不隐藏');
  assert.deepEqual(checkFlags('html', `const html = "<!doctype html><html><body></body></html>";\n${pad}`), [true, false], '即使误标 language-html 但内容为普通 JS 也不隐藏');
  assert.deepEqual(checkFlags('', `<div class="card"><span>"<body>"</span>${pad}</div>`), [true, false], '非页面根标签片段含 "<body>" 不隐藏');
  assert.deepEqual(checkFlags('', `<header>${pad}</header>`), [true, false], '<header> 不误判为 <head>');
  assert.equal(timers.size, 0, '普通长代码不产生任何隐藏定时器');

  // 2) 模拟流式输出：每 250ms 替换一次 pre（覆盖直接替换与父容器包裹替换、拆分为移除+新增两条记录），持续 10 秒（40 次）
  const streamRow = doc.createElement('div');
  streamRow.className = 'mes';
  const streamText = doc.createElement('div');
  streamText.className = 'mes_text';
  streamRow.append(streamText);
  chat.append(streamRow);

  let currentPre = null, currentCarrier = null;
  const replaceStreamPre = step => {
    const pre = doc.createElement('pre');
    const code = doc.createElement('code');
    code.classList.add('language-html');
    code.textContent = `<!doctype html><html><body><div>chunk-${step}</div>${pad}</body></html>`;
    pre.append(code);
    // 交替覆盖直接挂 pre 与嵌套容器包裹挂 pre 两种替换形态
    const nextCarrier = step % 2 === 1 ? (() => { const w = doc.createElement('div'); w.append(pre); return w; })() : pre;
    const prevCarrier = currentCarrier;
    if (prevCarrier) prevCarrier.remove();
    streamText.append(nextCarrier);
    currentPre = pre;
    currentCarrier = nextCarrier;
    mutated(prevCarrier
      ? [{ addedNodes: [], removedNodes: [prevCarrier] }, { addedNodes: [nextCarrier], removedNodes: [] }]
      : [{ addedNodes: [nextCarrier], removedNodes: [] }]);
  };

  replaceStreamPre(0);
  assert.equal(currentPre.classList.contains('cwn-code-held'), true, '首次命中 HTML 页面源码时压住等待酒馆助手');
  assert.equal(timers.size, 1);

  for (let step = 1; step <= 40; step++) {
    advance(250);
    replaceStreamPre(step);
    const elapsed = step * 250;
    if (elapsed < 3000) {
      assert.equal(currentPre.classList.contains('cwn-code-held'), true, `${elapsed}ms 仍在首次命中 3 秒窗口内`);
      assert.equal(timers.size, 1, '替换过程中只保留唯一首次计时器，绝不累加');
    } else {
      assert.equal(currentPre.classList.contains('cwn-code-held'), false, `${elapsed}ms 满 3 秒后后续流式替换不再隐藏`);
      assert.equal(timers.size, 0, `${elapsed}ms 超时后无残留定时器`);
    }
  }

  assert.equal(currentPre.classList.contains('cwn-code-held'), false, '持续 10 秒后当前代码正常显示');
  assert.equal(timers.size, 0, '10 秒后未释放定时器数为 0');
  assert.equal(maxTimers, 1, '全过程同时存活定时器最多不超过 1 个');

  // 3) 下一条新回复（独立 .mes）仍独立享有自己的 3 秒等待窗口，被包裹移除时立即清零定时器
  const nextRow = doc.createElement('div');
  nextRow.className = 'mes';
  const nextWrap = doc.createElement('div');
  nextWrap.className = 'mes_text';
  const nextPre = doc.createElement('pre');
  nextPre.textContent = `<!-- 状态栏 -->\n<html><body>${pad}</body></html>`;
  nextWrap.append(nextPre);
  nextRow.append(nextWrap);
  chat.append(nextRow);
  mutated([{ addedNodes: [nextRow], removedNodes: [] }]);
  assert.equal(nextPre.classList.contains('cwn-code-held'), true, '新回复楼层拥有独立 3 秒等待窗口');
  assert.equal(timers.size, 1);

  // 整楼层（父容器）移除时嵌套的 held pre 也必须同步释放定时器
  nextRow.remove();
  mutated([{ addedNodes: [], removedNodes: [nextRow] }]);
  assert.equal(timers.size, 0, '移除外层容器时嵌套 pre 的定时器立即释放');

  cb.dispose();
  life.abort();
});
