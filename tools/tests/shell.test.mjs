// src/shell 的测试：侧栏、最近聊天、账号菜单、下拉和建议列表、取色、弹窗关闭。
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

import { createStorage, createFakeDom } from './fake-dom.mjs';
import { createPrefs } from '../../src/core/prefs.js';
import { createNativePort } from '../../src/host/native-port.js';
import { mountFloorNavigation } from '../../src/chat/floor-navigation.js';
import { mountRailOrdering } from '../../src/shell/rail-order.js';
import { mountRecents } from '../../src/shell/recents.js';
import { mountRailSearch } from '../../src/shell/rail-search.js';
import { createRowHold } from '../../src/chat/row-hold.js';
import { attachCapabilities } from '../../src/shell/account.js';
import { dropRoom, mountSelectMenu, optionRows } from '../../src/shell/select-menu.js';
import { matchOptions, mountSuggestList } from '../../src/shell/suggest-list.js';
import { hexToHsv, hsvToHex, hsvToRgba, mountColorPanel, parseHex } from '../../src/shell/color-panel.js';
import { isDeletePrompt, mountDeleteConfirm } from '../../src/shell/delete-confirm.js';
import { mountOutsideClose } from '../../src/shell/outside-close.js';
import { mountCompactMenus } from '../../src/shell/compact-menus.js';
import { mountWelcome } from '../../src/shell/welcome.js';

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

test('楼层返回保留原消息的可见部分，补载旧消息后仍对齐', async () => {
  const { doc, win } = createFakeDom();
  const chat = doc.createElement('div'), anchor = doc.createElement('form'), row = doc.createElement('div');
  doc.body.append(chat, anchor);
  row.className = 'mes';
  chat.append(row);
  let above = 700;
  chat.scrollTop = 800;
  row.getBoundingClientRect = () => ({ top: above - chat.scrollTop, bottom: above + 300 - chat.scrollTop });
  const landing = createRowHold({ win, chat });
  const dispose = mountFloorNavigation({
    doc, win, chat, anchor, jump: doc.createElement('button'), landOn: landing.hold, onIntent: landing.stop,
    port: { subscribe: () => () => {}, previousUserFloor: () => 1, messageIdentity: () => ({}),
      revealMessage: async () => { above += 2000; return row; } },
  });
  doc.querySelector('.cwn-floor-previous').click();
  await Promise.resolve();
  assert.equal(chat.scrollTop, 2680);
  doc.querySelector('.cwn-floor-back').click();
  assert.equal(chat.scrollTop, 2800);
  dispose();
  landing.stop();
});

test('搜索分批重排后回车仍打开原选中的聊天', () => {
  const { doc, win } = createFakeDom();
  const brand = doc.createElement('div');
  doc.body.append(brand);
  let emit, opened;
  mountRailSearch({ doc, win, brand, rail: doc.body, lane: { request: (_, fn) => fn() },
    port: { searchLibrary: (_, signal, send) => { emit = send; } }, onChoose: item => { opened = item.key; } });
  const trigger = brand.querySelector('button');
  trigger.querySelector = () => ({ cloneNode: () => doc.createElement('svg') });
  trigger.click();
  const input = brand.querySelector('input'), press = key => input.dispatchEvent({ type: 'keydown', key });
  input.value = 'a';
  input.dispatchEvent({ type: 'input' });
  press('Enter');
  const add = last => emit('row', { key: String(last), last, name: 'a' });
  add(1);
  press('ArrowDown');
  add(2);
  assert.equal(doc.querySelector('[aria-selected=true]').dataset.cwnResult, '1');
  for (let i = 3; i <= 51; i++) add(i);
  press('Enter');
  assert.equal(opened, '1');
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
    doc, win, container: doc.createElement('div'), prefs: createPrefs(win), onNativeChoice() {},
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

test('recents: chats are grouped by day in English or Chinese, and only pinned rows keep the date in the name', async () => {
  const { doc, win } = createFakeDom();
  const today = new Date(), stamp = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  const row = (name, last_mes) => ({ avatar: 'Alice.png', file_name: name + '.jsonl', last_mes, mes: 'hi' });
  const old = new Date(today.getFullYear() - 1, 2, 5, 12);
  win.fetch = async () => ({ ok: true, json: async () => [
    row(`Alice - ${stamp(today)}@01h02m03s`, today.getTime()), row('自己起的名字', old.getTime()), row(`Alice - ${stamp(old)}@01h02m03s`, old.getTime()),
  ] });
  const native = createNativePort(doc, () => ({
    characters: [{ name: 'Alice', avatar: 'Alice.png' }], groups: [], chatId: '', chat: [], getRequestHeaders: () => ({}), getThumbnailUrl: () => '',
    accountStorage: { getItem: () => null, setItem() {} },
  }));
  const prefs = createPrefs(win), container = doc.createElement('div');
  let pinned = '', opened = 0;
  doc.body.append(container);
  win.visualViewport = { offsetLeft: 0, offsetTop: 0, width: 800, height: 600, addEventListener() {} };
  win.addEventListener = () => {};
  win.getComputedStyle = () => ({ getPropertyValue: () => '0' });
  const recents = mountRecents({
    doc, win, container, prefs, onNativeChoice() { opened++; },
    port: { ...native, currentAccount: async () => 'me', activeRecent: () => null, pinnedSnapshot: () => item => item.file === pinned, subscribe: () => () => {} },
  });
  const settle = async () => { for (let i = 0; i < 4; i++) await new Promise(resolve => setTimeout(resolve)); };
  const heads = () => container.querySelectorAll('.cwn-recent-group').map(n => n.textContent);
  const names = () => container.querySelectorAll('.cwn-recent-name').map(n => n.textContent);
  recents.show(true);
  await settle();
  assert.deepEqual(heads(), [today.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), `Mar 5, ${old.getFullYear()}`]);
  assert.deepEqual(names(), ['Alice', '自己起的名字', 'Alice'], '日期只写在分组标题里');

  pinned = `Alice - ${stamp(old)}@01h02m03s`;
  prefs.set('recentDate', 'zh');
  await settle();
  assert.deepEqual(heads(), ['置顶', '今天', `${old.getFullYear()}年3月5日`]);
  assert.equal(names()[0], `Alice · ${old.getFullYear()}年3月5日`, '置顶没有日期标题，名字后面保留日期');
  container.querySelector('.cwn-recent-more').click();
  const other = container.querySelectorAll('.cwn-recent-name')[1];
  other.dispatchEvent({ type: 'pointerdown' });
  other.click();
  assert.equal(opened, 0, '第一次点其他对话只收起菜单');
  assert.equal(doc.querySelector('.cwn-compact'), null);
  other.click();
  assert.equal(opened, 1);
  recents.dispose();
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
      assert.deepEqual(names(menu()), ['切换用户角色', '甲', '乙', '管理用户角色']);
      assert.ok(rows(menu())[0].querySelector('.cwn-svg')?.innerHTML.includes('<svg'), 'back row uses SVG arrow instead of text glyph');
      rows(menu())[1].click();
    }
    assert.deepEqual(picked, ['a.png']);
    assert.equal(menu(), null, 'choosing a persona closes everything');
    account.dispose(); life.abort();
  }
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
  select.multiple = true;
  select.options = [{ label: '-- 未找到 --', value: '', parentElement: select }, { label: '甲', value: '0', parentElement: select }];
  assert.deepEqual(optionRows(select, () => {}).map(r => r.label), ['甲'], '多选不列空值占位项');
  select.options = [];
  assert.deepEqual(optionRows(select, () => {}), [{ label: '没有可选项', disabled: true }]);
});

test('select-menu: a Select2 list opens below while it reasonably fits, and above only near the bottom', () => {
  assert.equal(dropRoom({ top: 598, bottom: 642 }, 813), 163, '下方略矮于列表时仍向下开，在列表里滚动');
  assert.equal(dropRoom({ top: 700, bottom: 740 }, 800), 692, '贴近底部时用上方');
  assert.equal(dropRoom({ top: 40, bottom: 80 }, 200), 112, '上下都不够时选大的一边');
});

test('select-menu: takes over dropdowns only, and leaves card content and list boxes alone', () => {
  const { doc } = createFakeDom();
  const handlers = {};
  doc.addEventListener = (type, fn) => { handlers[type] = fn; };
  doc.defaultView.jQuery = () => ({ on() {}, off() {} });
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
  assert.equal(press(fakeSelect({ ...labelled, multiple: true, parentElement: { hasAttribute: n => n === 'data-cwn-picked' } })), true, '收成一行的多选框用鼠标也能点开');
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

test('outside-close: an enlarged avatar closes on an outside click or Escape, unless the user keeps it pinned', () => {
  const { doc, win } = createFakeDom();
  const { signal } = new AbortController();
  mountOutsideClose({ doc, win, signal });
  let closed = 0, stopped = 0;
  const image = doc.createElement('div');
  image.className = 'zoomed_avatar';
  image.setAttribute('forchar', 'Alice');
  const dragClose = doc.createElement('div');
  dragClose.className = 'dragClose';
  dragClose.addEventListener('click', () => closed++);
  image.append(dragClose);
  doc.body.append(image);
  const click = inside => doc.documentElement.dispatchEvent({ type: 'click', target: { id: '', tagName: 'DIV', closest: () => inside ? {} : null } });
  const escape = () => doc.documentElement.dispatchEvent({ type: 'keydown', key: 'Escape', target: {}, stopImmediatePropagation: () => stopped++ });

  click(true);
  assert.equal(closed, 0, '点大图或头像时不插手');
  click(false);
  assert.equal(closed, 1);
  escape();
  assert.deepEqual([closed, stopped], [2, 1], 'Esc 只关大图，不再往下传');
  doc.body.classList.add('movingUI');
  click(false);
  escape();
  assert.deepEqual([closed, stopped], [2, 1], '可移动面板开着时，大图留在原处');
  doc.body.classList.remove('movingUI');
  image.remove();
  escape();
  assert.equal(stopped, 1, '没有大图时不拦 Esc');
});

test('outside-close & delete-confirm: ordinary chat taps and composer typing trigger zero full-document queries', () => {
  const { doc, win } = createFakeDom();
  let observerCb = null;
  win.MutationObserver = class {
    constructor(cb) { observerCb = cb; }
    observe() {}
    disconnect() {}
  };
  const life = new AbortController();
  mountOutsideClose({ doc, win, signal: life.signal });
  mountDeleteConfirm({ doc, win, signal: life.signal });

  const sheld = doc.createElement('div'); sheld.id = 'sheld';
  const chat = doc.createElement('div'); chat.id = 'chat';
  const row = doc.createElement('div'); row.className = 'mes';
  const text = doc.createElement('div'); text.className = 'mes_text';
  const textarea = doc.createElement('textarea'); textarea.id = 'send_textarea';
  row.append(text); chat.append(row); sheld.append(chat, textarea);
  doc.body.append(sheld);

  let docQueries = 0;
  const origQS = doc.querySelector.bind(doc), origQSA = doc.querySelectorAll.bind(doc);
  doc.querySelector = sel => { docQueries++; return origQS(sel); };
  doc.querySelectorAll = sel => { docQueries++; return origQSA(sel); };

  for (let i = 0; i < 20; i++) {
    doc.documentElement.dispatchEvent({ type: 'pointerdown', target: text, clientX: 120, clientY: 200 });
    doc.documentElement.dispatchEvent({ type: 'click', target: text, clientX: 120, clientY: 200 });
    doc.documentElement.dispatchEvent({ type: 'input', target: textarea });
  }
  assert.equal(docQueries, 0, '20 次普通阅读点击与主输入框打字零全文档 querySelector 扫描');

  // delete-confirm 忽略普通浮层节点，仅对真实删除确认 dialog.popup 标红确认按钮
  const toast = doc.createElement('div'); toast.className = 'toast';
  const dialog = doc.createElement('dialog'); dialog.className = 'popup';
  const content = doc.createElement('div'); content.className = 'popup-content';
  const h3 = doc.createElement('h3'); h3.textContent = '删除角色？';
  const ok = doc.createElement('div'); ok.className = 'popup-button-ok';
  const cancel = doc.createElement('div'); cancel.className = 'popup-button-cancel';
  content.append(h3); dialog.append(content, ok, cancel);
  observerCb([{ addedNodes: [toast, dialog] }]);
  assert.equal(ok.hasAttribute('data-cwn-destructive'), true);
  life.abort();
});

test('welcome: chat message mutations while in active chat do not spam onPaint hooks, while clearing chat still notifies', () => {
  const { doc, win } = createFakeDom();
  win.navigator = { language: 'zh-CN' };
  win.sessionStorage = createStorage();
  let chatWatch = null;
  win.MutationObserver = class {
    constructor(cb) { chatWatch = cb; }
    observe() {}
    disconnect() {}
  };
  const sheld = doc.createElement('div'); sheld.id = 'sheld';
  const chat = doc.createElement('div'); chat.id = 'chat';
  const firstMes = doc.createElement('div'); firstMes.className = 'mes';
  chat.append(firstMes); sheld.append(chat); doc.body.append(sheld);

  let showWelcome = false, paintCalls = 0;
  const welcome = mountWelcome({
    doc, win, chat,
    port: { welcomeState: () => ({ show: showWelcome, person: '哥哥' }), subscribe: () => () => {} },
    lane: { request: (_, fn) => fn() },
  });
  welcome.onPaint(() => { paintCalls++; });
  assert.equal(paintCalls, 1, '注册时立即同步通知一次初始状态');

  // 在非欢迎页连续插入多楼消息：不重复广播 hooks
  for (let i = 0; i < 10; i++) {
    const m = doc.createElement('div'); m.className = 'mes';
    chat.append(m);
    chatWatch();
  }
  assert.equal(paintCalls, 1, '聊天中连续新增消息不重复触发 welcome hooks');

  // 临时聊天清空全部消息（即使 showWelcome 仍为 false）：hasMes 变化仍通知 header 更新空状态
  chat.replaceChildren();
  chatWatch();
  assert.equal(paintCalls, 2, '消息区被清空为 0 条时通知一次以同步空聊天提示');

  showWelcome = true;
  chatWatch();
  assert.equal(paintCalls, 3, '切回欢迎页正常渲染并通知');
  welcome.dispose();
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

test('background prefs & composer menus: reading veil defaults on, previous-message button stays, composer buttons open native menus directly', () => {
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
  assert.equal(nav.querySelectorAll('.cwn-floor-previous').length, 1, '“上一条我说的”要保留');
  assert.notEqual(nav.querySelector('.cwn-floor-previous').innerHTML, nav.querySelector('.c90-floor').innerHTML, '两个按钮的图标不能看着一样');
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

test('mobile sideSwipe: swiping left on open rail closes the sidebar symmetrically', () => {
  const { doc, win, storage } = createFakeDom({ mode: 'mobile' });
  const rail = doc.createElement('aside');
  rail.id = 'cwn-rail';
  rail.hidden = false;
  const persona = doc.createElement('button');
  rail.append(persona);
  doc.body.append(rail);
  const calls = [], life = new AbortController();
  const account = attachCapabilities({
    doc, win, root: doc.documentElement, rail, chat: null, persona, editRail() {},
    prefs: createPrefs({ localStorage: storage }),
    port: { info: () => ({ persona: '我' }), context: () => ({ powerUserSettings: { personas: {} } }) },
    go() {}, setRail: open => calls.push(open), appearance() {}, refreshClawd() {}, signal: life.signal,
  });
  rail.dispatchEvent({ type: 'touchstart', touches: [{ clientX: 220, clientY: 200 }] });
  rail.dispatchEvent({ type: 'touchend', changedTouches: [{ clientX: 110, clientY: 205 }] });
  assert.deepEqual(calls, [false], 'left swipe on open rail closes sidebar');
  account.dispose();
  life.abort();
});

test('mountRegions: skips Clawd/Pile entirely when clawd=off, defers clawd-pile.js via requestIdleCallback on boot, coalesces sprite sync, and cancels cleanly on dispose', async () => {
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith('/scripts/')) {
        return { shortCircuit: true, url: 'data:text/javascript,export const extension_settings={};' };
      }
      return nextResolve(specifier, context);
    },
  });
  try {
  const { mountRegions } = await import('../../src/shell/regions.js');
  function setupHost(initialStorage = {}) {
    const { doc, win, storage } = createFakeDom({ mode: 'mobile', storage: createStorage(initialStorage) });
    let nextIdle = 1;
    const idles = new Map();
    const NodeCtor = doc.body.constructor;
    win.Node = NodeCtor;
    win.Element = NodeCtor;
    win.HTMLElement = NodeCtor;
    win.HTMLIFrameElement = NodeCtor;
    win.getSelection = () => ({ isCollapsed: true, rangeCount: 0 });
    doc.getSelection = win.getSelection;
    doc.elementsFromPoint = () => [];
    let nextTimer = 1;
    const timers = new Map();
    win.setTimeout = fn => { const id = nextTimer++; timers.set(id, fn); return id; };
    win.clearTimeout = id => { timers.delete(id); };
    win.requestAnimationFrame = fn => win.setTimeout(fn);
    win.cancelAnimationFrame = id => win.clearTimeout(id);
    win.navigator = { userAgent: 'Mozilla/5.0 (Linux; Android 14; Mobile)', language: 'zh-CN' };
    win.sessionStorage = createStorage();
    win.toastr = { info() {}, warning() {}, error() {}, success() {} };
    win.jQuery = () => ({ on() {}, off() {} });
    win.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
    win.visualViewport = { offsetLeft: 0, offsetTop: 0, width: 390, height: 800, addEventListener() {}, removeEventListener() {} };
    win.getComputedStyle = () => ({ getPropertyValue: () => '0' });
    win.addEventListener = () => {};
    win.removeEventListener = () => {};
    win.requestIdleCallback = fn => { const id = nextIdle++; idles.set(id, fn); return id; };
    win.cancelIdleCallback = id => { idles.delete(id); };

    const holder = doc.createElement('div'); holder.id = 'top-settings-holder';
    const sheld = doc.createElement('div'); sheld.id = 'sheld';
    const chat = doc.createElement('div'); chat.id = 'chat';
    const formSheld = doc.createElement('div'); formSheld.id = 'form_sheld';
    const form = doc.createElement('form'); form.id = 'send_form';
    const leftSend = doc.createElement('div'); leftSend.id = 'leftSendForm';
    const rightSend = doc.createElement('div'); rightSend.id = 'rightSendForm';
    const textarea = doc.createElement('textarea'); textarea.id = 'send_textarea';
    textarea.setAttribute('connected_text', '输入消息');
    const sprite = doc.createElement('div'); sprite.id = 'expression-holder';
    const spriteImg = doc.createElement('img'); spriteImg.setAttribute('src', 'a.png');
    sprite.append(spriteImg);
    form.append(leftSend, textarea, rightSend);
    formSheld.append(form);
    sheld.append(chat, formSheld);
    doc.body.append(holder, sheld, sprite);

    const native = createNativePort(doc, () => ({
      characterId: 0,
      characters: [{ name: 'Alice', avatar: 'Alice.png' }],
      groups: [],
      chatId: 'Alice - chat',
      chat: [],
      eventSource: { on() {}, removeListener() {} },
      eventTypes: new Proxy({}, { get: (_, k) => String(k) }),
      getThumbnailUrl: () => '',
      getRequestHeaders: () => ({}),
      powerUserSettings: { personas: {} },
      accountStorage: { getItem: () => null, setItem() {} },
    }));
    const laneTasks = new Map();
    const lane = {
      request(key, fn) { laneTasks.set(key, fn); },
      flush() { const list = [...laneTasks.values()]; laneTasks.clear(); for (const fn of list) fn(); },
      dispose() { laneTasks.clear(); },
    };
    const prefs = createPrefs(win);
    return { doc, win, storage, prefs, port: native, lane, laneTasks, idles, form, sprite, spriteImg };
  }

  // 1. clawd=off 时：首屏零 .cwn-clawd 节点、零 clawd-art.css、零万圣节样式表、零空闲加载排队；动态开启后即时补挂
  {
    const env = setupHost({ 'cw3:clawd': 'off', 'cw3:halloween': 'on' });
    const app = mountRegions({ doc: env.doc, window: env.win, port: env.port, lane: env.lane, prefs: env.prefs });
    assert.equal(env.form.querySelector('.cwn-clawd'), null, 'clawd=off 时首屏不创建 .cwn-clawd DOM');
    assert.equal(env.doc.head.querySelectorAll('link').length, 0, 'clawd=off 时不挂载 clawd-art.css 或万圣节 CSS');
    assert.equal(env.idles.size, 0, 'clawd=off 时不排空闲任务');
    assert.equal(env.doc.documentElement.hasAttribute('data-cwn-sprite'), true, '初始可见立绘同步标记 data-cwn-sprite');

    // 动态打开 clawd：立即挂载 .cwn-clawd + 万圣节样式，并通过 requestIdleCallback 排队加载 clawd-pile.js
    env.prefs.set('clawd', true);
    assert.ok(env.form.querySelector('.cwn-clawd'), '开启 clawd 后即时补挂 .cwn-clawd');
    assert.ok(env.idles.size >= 1, '开启后通过 requestIdleCallback 排入美术与堆叠加载');
    app.dispose();
    assert.equal(env.idles.size, 0, 'dispose 干净取消所有未执行的 requestIdleCallback');
  }

  // 2. 默认 clawd=on & pile=on 时：首屏不阻塞挂载 .cwn-pile，空闲回调触发后才动态加载挂载，且 dressPile 幂等短路
  {
    const env = setupHost();
    const app = mountRegions({ doc: env.doc, window: env.win, port: env.port, lane: env.lane, prefs: env.prefs });
    assert.ok(env.form.querySelector('.cwn-clawd'), '默认开启时 .cwn-clawd 骨架就位');
    assert.equal(env.form.querySelector('.cwn-pile'), null, '首屏同步阶段不立即阻塞挂载 .cwn-pile');
    const idleCountBeforeDress = env.idles.size;
    const loader = async () => () => [];
    app.dressPile(loader);
    app.dressPile(loader);
    assert.equal(env.idles.size, idleCountBeforeDress, '并发 dressPile 与重复同值调用不重复堆叠空闲任务');

    for (const [id, fn] of [...env.idles.entries()]) {
      env.idles.delete(id);
      fn();
    }
    for (let i = 0; i < 6 && !env.form.querySelector('.cwn-pile'); i++) {
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.ok(env.form.querySelector('.cwn-pile'), '空闲回调执行后成功异步挂载 .cwn-pile');
    app.dispose();
    assert.equal(env.form.querySelector('.cwn-pile'), null, 'dispose 移除 .cwn-pile');
    assert.equal(env.form.querySelector('.cwn-clawd'), null, 'dispose 移除 .cwn-clawd');
  }
  } finally {
    hook.deregister?.();
  }
});
