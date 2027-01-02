// src/themes 的测试：圣诞主题、元旦主题。
import test from 'node:test';
import assert from 'node:assert/strict';

import { createPrefs } from '../../src/core/prefs.js';
import { isChristmasSeason, mountNoel } from '../../src/themes/noel/noel-v95.js';
import { isNewYearSeason, mountNewYear, newYearCopy } from '../../src/themes/newyear/newyear.js';
import { createStorage, createFakeDom, createImmediateLane } from './fake-dom.mjs';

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
  const sysMsg = doc.createElement('div');
  sysMsg.className = 'mes';
  sysMsg.setAttribute('is_user', 'false');
  sysMsg.setAttribute('is_system', 'true');
  const userMsg = doc.createElement('div');
  userMsg.className = 'mes';
  userMsg.setAttribute('is_user', 'true');
  userMsg.setAttribute('is_system', 'false');
  const msg = doc.createElement('div');
  msg.className = 'mes';
  msg.setAttribute('is_user', 'false');
  msg.setAttribute('is_system', 'false');
  chat.append(sysMsg, userMsg, msg);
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
  assert.equal(sysMsg.hasAttribute('data-n179-letter'), false, '系统消息不标首封来信');
  assert.equal(userMsg.hasAttribute('data-n179-letter'), false, '用户消息不标首封来信');
  assert.equal(msg.hasAttribute('data-n179-letter'), true);
  assert.ok(hero.querySelector('.nv95-cover-issue'));
  assert.ok(hero.querySelector('.nv95-cover-greeting').textContent.includes('哥哥'));
  assert.ok(header.querySelector('.nv95-led-host'));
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

function newYearPage(stored = {}) {
  const { doc, win } = createFakeDom({ storage: createStorage(stored) });
  const [header, sheld, hero] = ['header', 'div', 'h1'].map(name => doc.createElement(name));
  header.className = 'cwn-header';
  sheld.id = 'sheld';
  doc.body.append(header, sheld, hero);
  win.matchMedia ??= () => ({ matches: false });
  const prefs = createPrefs(win);
  let paint = null, dress = null, trick = null;
  const mount = () => mountNewYear({
    doc, prefs, lane: createImmediateLane(),
    welcome: { onPaint: fn => { paint = fn; fn({ hero, show: true, person: '哥哥' }); return () => { paint = null; }; } },
    dressPile: load => { dress = load; }, teachClawd: next => { trick = next; },
  });
  const load = () => doc.head.querySelector('link').dispatchEvent({ type: 'load', bubbles: false });
  return { doc, prefs, header, sheld, hero, mount, load, dress: () => dress, trick: () => trick, win, paint: state => paint(state), listening: () => paint !== null };
}

test('元旦主题：12 月 31 日到 1 月 3 日默认开启，手动选择优先，已选圣诞的不换掉', () => {
  for (const [y, m, d, on] of [[2026, 11, 30, false], [2026, 11, 31, true], [2027, 0, 1, true], [2027, 0, 3, true], [2027, 0, 4, false], [2027, 6, 1, false]])
    assert.equal(isNewYearSeason(new Date(y, m, d)), on, `${m + 1} 月 ${d} 日`);
  for (const [stored, expected] of [[{}, isNewYearSeason()], [{ 'cw3:newyear': 'off' }, false], [{ 'cw3:newyear': 'on' }, true]]) {
    const page = newYearPage(stored), dispose = page.mount();
    assert.equal(page.prefs.get('newyear'), expected);
    dispose();
  }
  const page = newYearPage({ 'cw3:noel': 'on' });
  page.prefs.registerGroup('noel', { label: '圣诞主题', fields: [['noel', '圣诞', false]] });
  const dispose = page.mount();
  assert.equal(page.prefs.get('newyear'), false);
  dispose();
});

test('元旦主题：问候语跟着日期走', () => {
  assert.equal(newYearCopy(new Date(2026, 11, 31), '哥哥').greeting, '明年见，哥哥。');
  assert.equal(newYearCopy(new Date(2027, 0, 1), '').greeting, '新年快乐。');
  assert.equal(newYearCopy(new Date(2027, 6, 1), '哥哥').greeting, '新的一页，哥哥。');
});

test('元旦主题：装饰随设置和欢迎页出现、收起，关闭后不留节点', () => {
  const page = newYearPage({ 'cw3:newyear': 'on' }), { doc, prefs, header, sheld, hero } = page, root = doc.documentElement;
  const dispose = page.mount();
  page.load();
  assert.equal(root.dataset.cwNewyear, 'on');
  for (const side of ['left', 'right']) assert.equal(header.querySelectorAll('.cwny-lantern.is-' + side).length, 2);
  assert.ok(hero.querySelector('.cwny-greeting').textContent.includes('哥哥'));
  assert.equal(hero.querySelector('.cwny-day').textContent, String(new Date().getDate()));
  const sky = sheld.querySelector('.cwny-sky');
  assert.equal(sky.hidden, false);
  page.paint({ hero, show: false, person: '' });
  assert.equal(sky.hidden, true, '进聊天后收起夜空');
  prefs.set('newyearLanterns', false);
  assert.equal(header.querySelector('.cwny-lanterns').hidden, true);

  assert.equal(typeof page.dress(), 'function');
  for (const [key, off, on] of [['newyearClawd', 'off', 'sparkler'], ['decorations', false, true], ['newyear', false, true]]) {
    prefs.set(key, off);
    assert.equal(page.dress(), null, key + ' 关掉后要脱掉');
    prefs.set(key, on);
    if (key === 'newyear') page.load();
    assert.equal(typeof page.dress(), 'function', key + ' 打开后要穿回');
  }

  dispose();
  assert.equal(page.dress(), null);
  assert.equal(doc.head.querySelector('link'), null);
  for (const cl of ['lanterns', 'mark', 'sky', 'calendar', 'greeting', 'caption', 'pop']) assert.equal(doc.querySelector('.cwny-' + cl), null, cl + ' 没有清掉');
  assert.equal(root.dataset.cwNewyear, undefined);
  assert.equal(root.dataset.cwNewyearClawd, undefined);
  assert.equal(prefs.groups().some(g => g.id === 'newyear'), false);
  assert.equal(page.listening(), false);
});

test('元旦主题：戳 Clawd 不放烟花，只有它自己的放烟花动作才放，被打断就不放', () => {
  const page = newYearPage({ 'cw3:newyear': 'on' }), { doc, win, prefs, sheld } = page, timers = [];
  win.setTimeout = fn => timers.push(fn);
  win.clearTimeout = id => { timers[id - 1] = null; };
  const rail = doc.createElement('nav'), label = doc.createElement('span');
  rail.id = 'cwn-rail'; label.className = 'cwn-brand-label'; rail.append(label); doc.body.append(rail);
  const clawd = doc.createElement('button'), hand = doc.createElement('i');
  clawd.className = 'cwn-clawd'; hand.className = 'clr-p-clawR'; clawd.append(hand); sheld.append(clawd);
  hand.getBoundingClientRect = () => ({ left: 100, top: 400, width: 3 });
  const dispose = page.mount();
  page.load();
  page.paint({ hero: page.hero, show: false, person: '' });
  assert.ok(label.querySelector('.cwny-mark'), '侧栏名字旁有小灯笼');
  const bursts = () => doc.querySelectorAll('.cwny-pop .cwny-firework').length;
  const perform = clip => { timers.length = 0; clawd.dataset.clawdClip = 'firework'; page.trick().run(clawd); clawd.dataset.clawdClip = clip; timers[0]?.(); };

  clawd.dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(bursts(), 0, '戳一下只做原来的反应');
  perform('press');
  assert.equal(bursts(), 0, '举到一半被抓起来就不放');
  const trick = page.trick(), shown = hand.getBoundingClientRect;
  const late = change => { timers.length = 0; clawd.dataset.clawdClip = 'firework'; trick.run(clawd); change(); timers[0]?.(); };
  for (const [key, off, on] of [['newyearClawd', 'off', 'sparkler'], ['decorations', false, true]]) {
    late(() => prefs.set(key, off));
    assert.equal(bursts(), 0, '举棒时关掉 ' + key + ' 就不放');
    prefs.set(key, on);
  }
  late(() => { hand.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0 }); });
  assert.equal(bursts(), 0, 'Clawd 被隐藏时不放到左上角');
  hand.getBoundingClientRect = shown;
  perform('firework');
  assert.equal(bursts(), 1);

  for (const [key, off, on] of [['newyearFireworks', false, true], ['newyearClawd', 'off', 'sparkler'], ['decorations', false, true]]) {
    prefs.set(key, off);
    assert.equal(page.trick(), null, key + ' 关掉后不再放烟花');
    prefs.set(key, on);
    assert.equal(page.trick().clip, 'firework');
  }
  dispose();
  assert.equal(page.trick(), null);
  assert.equal(doc.querySelector('.cwny-mark'), null);
});
