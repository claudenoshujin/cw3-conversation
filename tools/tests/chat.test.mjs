// src/chat 的测试：滚动和消息按钮。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { mountChatScroll } from '../../src/chat/scroll.js';
import { createRowHold } from '../../src/chat/row-hold.js';
import { mountMessageActions } from '../../src/chat/message-actions.js';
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

// 类名是拼出来的，清理样式时直接搜搜不到，曾经被当成死规则删掉。
test('message-actions: every generated button class still has a style rule', () => {
  const source = fs.readFileSync(new URL('../../src/chat/message-actions.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../../styles/base-shell.css', import.meta.url), 'utf8');
  const names = [...source.matchAll(/\bicon\('[^']+','(\w+)'\)/g)].map(m => m[1]);
  assert.ok(names.includes('roll'));
  // 左右翻页按钮在 .cwn-row-variants 里统一定样式。
  for (const name of names.filter(name => !['left', 'right'].includes(name))) assert.ok(css.includes('.cwn-row-' + name), name);
});
