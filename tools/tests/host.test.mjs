// src/host 的测试：酒馆接口适配。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { createNativePort, guardDetachedAutocomplete } from '../../src/host/native-port.js';
import { createStorage, createFakeDom } from './fake-dom.mjs';

test('autocomplete: resize skips removed editors and preserves live positioning and teardown', async () => {
  class AutoComplete {
    textarea = { isConnected: true };
    updatePosition() { return [this.updateFloatingPosition(), this.updateFloatingDetailsPosition()]; }
    updateFloatingPosition() { return this.textarea; }
    updateFloatingDetailsPosition() { return 'details'; }
  }
  const original = AutoComplete.prototype.updateFloatingPosition;
  const port = { importHostModule: async () => ({ AutoComplete }) };
  const ac = new AutoComplete();
  const resize = ac.updatePosition.bind(ac);
  const stop = guardDetachedAutocomplete(port);
  await Promise.resolve();
  assert.deepEqual(resize(), [ac.textarea, 'details']);
  ac.textarea.isConnected = false;
  assert.deepEqual(resize(), [undefined, undefined]);
  ac.textarea.isConnected = true;
  assert.deepEqual(resize(), [ac.textarea, 'details']);
  const other = () => 'other extension';
  AutoComplete.prototype.updateFloatingDetailsPosition = other;
  stop();
  assert.equal(AutoComplete.prototype.updateFloatingPosition, original);
  assert.equal(AutoComplete.prototype.updateFloatingDetailsPosition, other);
  guardDetachedAutocomplete(port)();
  await Promise.resolve();
  assert.equal(AutoComplete.prototype.updateFloatingPosition, original);
});

test('native-port Bug 2: cw3:pinnedChats overlay protects CW pins across ST rename/cache flush and handles unpinning native pins', async () => {
  const { doc, win } = createFakeDom();
  const accountStorage = createStorage();
  const stNativeCache = {
    'char_Alice.png_N.jsonl': { group: '', avatar: 'Alice.png', file_name: 'N.jsonl' },
  };
  accountStorage.setItem('pinnedChats', JSON.stringify(stNativeCache));

  const ctxObj = {
    groupId: null,
    characterId: 0,
    chatId: 'N',
    characters: [{ name: 'Alice', avatar: 'Alice.png' }, { name: 'Bob', avatar: 'Bob.png' }],
    groups: [],
    accountStorage,
    getRequestHeaders: () => ({}),
  };
  const port = createNativePort(doc, () => ctxObj);

  const recN = { group: '', avatar: 'Alice.png', file: 'N' };
  const recA = { group: '', avatar: 'Alice.png', file: 'A' };
  const recB = { group: '', avatar: 'Bob.png', file: 'B' };

  assert.equal(port.isPinned(recN), true);
  assert.equal(port.togglePinned(recA), true);
  assert.equal(port.togglePinned(recB), true);
  assert.equal(port.isPinned(recA), true);
  assert.equal(port.isPinned(recB), true);
  // ST's 'pinnedChats' MUST remain untouched
  assert.deepEqual(JSON.parse(accountStorage.getItem('pinnedChats')), stNativeCache);

  // Simulate ST renaming N -> N2 from its in-memory cache (which only knows N)
  delete stNativeCache['char_Alice.png_N.jsonl'];
  stNativeCache['char_Alice.png_N2.jsonl'] = { group: '', avatar: 'Alice.png', file_name: 'N2.jsonl' };
  accountStorage.setItem('pinnedChats', JSON.stringify(stNativeCache));
  port.syncPinnedRename('N', 'N2');

  const recN2 = { group: '', avatar: 'Alice.png', file: 'N2' };
  assert.equal(port.isPinned(recN2), true);
  assert.equal(port.isPinned(recA), true, 'CW pin A survives ST native rename');
  assert.equal(port.isPinned(recB), true, 'CW pin B survives ST native rename');

  // Verify readRecents forwards merged pinned list (N2, A, B)
  let sentBody = null;
  win.fetch = async (_url, init) => {
    sentBody = JSON.parse(init.body);
    return { ok: true, json: async () => [] };
  };
  await port.readRecents(new AbortController().signal, []);
  const pinnedFiles = sentBody.pinned.map(p => p.file_name).sort();
  assert.deepEqual(pinnedFiles, ['A.jsonl', 'B.jsonl', 'N2.jsonl']);

  // Unpinning ST-native pin N2 creates a tombstone without mutating ST 'pinnedChats'
  assert.equal(port.togglePinned(recN2), true);
  assert.equal(port.isPinned(recN2), false);
  assert.ok(JSON.parse(accountStorage.getItem('pinnedChats'))['char_Alice.png_N2.jsonl']);
  // Even after another ST cache flush, N2 stays unpinned
  accountStorage.setItem('pinnedChats', JSON.stringify(stNativeCache));
  assert.equal(port.isPinned(recN2), false);
  // Re-pinning N2 clears tombstone
  assert.equal(port.togglePinned(recN2), true);
  assert.equal(port.isPinned(recN2), true);

  // Renaming and deleting CW-pinned chat A -> A2 keeps B intact
  assert.equal(port.syncPinnedRename('A.jsonl', 'A2.jsonl'), true);
  assert.equal(port.isPinned(recA), false);
  assert.equal(port.isPinned({ group: '', avatar: 'Alice.png', file: 'A2' }), true);
  assert.equal(port.isPinned(recB), true);

  // 酒馆改名事件带 avatarId：改的是别的角色的聊天时，不能记到当前角色上
  assert.equal(port.syncPinnedRename({ avatarId: 'Bob.png', oldFileName: 'B.jsonl', newFileName: 'B2.jsonl' }), true);
  assert.equal(port.isPinned({ group: '', avatar: 'Bob.png', file: 'B2' }), true);
  assert.equal(port.syncPinnedRename({ avatarId: 'Bob.png', oldFileName: 'B2.jsonl', newFileName: 'B.jsonl' }), true);

  assert.equal(port.syncPinnedDelete('A2.jsonl', false), true);
  assert.equal(port.isPinned({ group: '', avatar: 'Alice.png', file: 'A2' }), false);
  assert.equal(port.isPinned(recB), true);
});

test('native-port Bug 9a: searchLibrary throws without headers, surfaces non-OK failures, ignores AbortError', async () => {
  const { doc, win } = createFakeDom();
  let ctx = { characters: [], groups: [] };
  const port = createNativePort(doc, () => ctx);

  await assert.rejects(
    () => port.searchLibrary('hello', new AbortController().signal, () => {}),
    /搜索服务未就绪/
  );

  ctx = {
    characters: [{ name: 'Alice', avatar: 'a.png' }, { name: 'Bob', avatar: 'b.png' }],
    groups: [],
    getRequestHeaders: () => ({}),
  };
  let call = 0;
  win.fetch = async (url) => {
    const href = String(url);
    if (href.includes('api/chats/search')) {
      call++;
      if (call === 1) return { ok: false, status: 503, json: async () => [] };
      return { ok: true, json: async () => [{ file_name: 'chat1.jsonl', preview_message: 'hello world', last_mes: '2026-01-01' }] };
    }
    return { ok: true, json: async () => [{ mes: 'hello world snippet' }] };
  };
  const states = [], rows = [];
  await port.searchLibrary('hello', new AbortController().signal, (kind, value) => {
    if (kind === 'state') states.push(value);
    if (kind === 'row') rows.push(value);
  });
  const finalState = states.at(-1);
  assert.equal(finalState.done, true);
  assert.equal(finalState.total, 2);
  assert.equal(finalState.checked, 2);
  assert.equal(finalState.failed, 1);
  assert.equal(rows.length, 1);

  // AbortError must not increment failed or emit done:true
  const abortCtrl = new AbortController();
  win.fetch = async () => {
    abortCtrl.abort();
    const err = new Error('aborted');
    err.name = 'AbortError';
    throw err;
  };
  const abortStates = [];
  await port.searchLibrary('hello', abortCtrl.signal, (k, v) => {
    if (k === 'state') abortStates.push(v);
  });
  assert.equal(abortStates.every(s => s.failed === 0 && s.done === false), true);
});

test('native-port Bug 14 & warnMissing: extraDrawers filters native/hidden drawers and warnMissing dedupes', () => {
  const { doc } = createFakeDom();
  const holder = doc.createElement('div');
  holder.id = 'top-settings-holder';
  doc.body.append(holder);

  const addDrawer = ({ id, title, cls = '', hidden = false, display = '', toggleVisibility = '' }) => {
    const d = doc.createElement('div');
    d.className = 'drawer ' + cls;
    if (id) d.id = id;
    d.hidden = hidden;
    if (display) d.style.display = display;
    const toggle = doc.createElement('div');
    toggle.className = 'drawer-toggle';
    if (title) toggle.setAttribute('title', title);
    if (toggleVisibility) toggle.style.visibility = toggleVisibility;
    const panel = doc.createElement('div');
    panel.className = 'drawer-content';
    d.append(toggle, panel);
    holder.append(d);
    return { d, toggle, panel };
  };

  // Native endpoints must be excluded
  for (const nativeId of [
    'rightNavHolder', 'ai-config-button', 'sys-settings-button', 'user-settings-button',
    'extensions-settings-button', 'WI-SP-button', 'advanced-formatting-button',
    'backgrounds-button', 'persona-management-button',
  ]) {
    addDrawer({ id: nativeId, title: 'Native ' + nativeId });
  }
  // Hidden / displayNone / display:none third-party drawers must be skipped
  addDrawer({ id: 'ext-hidden', title: 'Hidden Ext', hidden: true });
  addDrawer({ id: 'ext-display-none-cls', title: 'DisplayNone Class', cls: 'displayNone' });
  addDrawer({ id: 'ext-display-none-style', title: 'DisplayNone Style', display: 'none' });
  // Valid third-party drawer with visibility:hidden on toggle MUST still be returned!
  addDrawer({ id: 'ext-visible', title: '第三方扩展面板', toggleVisibility: 'hidden' });

  const port = createNativePort(doc, () => ({}));
  const extras = port.extraDrawers();
  assert.equal(extras.length, 1);
  assert.equal(extras[0].id, 'ext-visible');
  assert.equal(extras[0].label, '第三方扩展面板');

  // warnMissing dedupes repeated labels
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    port.warnMissing('#missing-btn');
    port.warnMissing('#missing-btn');
    port.invoke(null, '#missing-btn');
    port.warnMissing('#another-missing');
    assert.equal(warnings.length, 2);
    assert.match(warnings[0], /#missing-btn/);
    assert.match(warnings[1], /#another-missing/);
  } finally {
    console.warn = origWarn;
  }
});

test('native-port: an updated extension runs its own update hook, and a broken hook does not fail the update', async () => {
  const { doc } = createFakeDom();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw3-hook-'));
  const home = path.join(dir, 'scripts/extensions/third-party/demo');
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  fs.writeFileSync(path.join(home, 'index.js'), 'export const migrate=async()=>{globalThis.__hookRuns++};export const broken=()=>{throw Error("boom")};');
  doc.baseURI = pathToFileURL(dir + '/').href;
  globalThis.__hookRuns = 0;
  const port = createNativePort(doc, () => ({}));
  const run = manifest => port.runExtensionUpdateHook('third-party/demo', manifest);

  await run({ js: 'index.js' });
  await run(undefined);
  assert.equal(globalThis.__hookRuns, 0, '没有升级步骤就什么都不做');
  await run({ js: 'index.js', hooks: { update: 'migrate' } });
  assert.equal(globalThis.__hookRuns, 1);

  const warn = console.warn;
  let warned = 0;
  console.warn = () => warned++;
  try {
    await run({ js: 'index.js', hooks: { update: 'broken' } });
    await run({ js: 'index.js', hooks: { update: 'missing' } });
  } finally { console.warn = warn; }
  assert.equal(warned, 2);
});

test('native-port: any recent chat can be renamed, exported or deleted without disturbing the open chat or other owners', async () => {
  const { doc, win } = createFakeDom();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw3-delete-'));
  fs.mkdirSync(path.join(dir, 'scripts'));
  const files = {
    'package.json': '{"type":"module"}',
    'script.js': 'const h=globalThis.__del;export const isChatSaving=false,is_send_press=false;export const doNewChat=async()=>h.open("新对话");export const deleteCharacterChatByName=(i,f)=>h.remove(i,f);export const renameChat=async(a,b)=>{h.note(`native rename ${a} ${b}`)};export const updateRemoteChatName=async(i,f)=>{h.note(`remote ${i} ${f}`)};export const saveChatConditional=async()=>{h.note("save")};',
    'scripts/group-chats.js': 'const h=globalThis.__del;export const is_group_generating=false;export const deleteGroupChat=(g,f)=>h.removeGroup("open",g,f);export const deleteGroupChatByName=(g,f)=>h.removeGroup("other",g,f);export const renameGroupChat=async(g,a,b)=>{h.note(`group ${g} ${a} ${b}`)};',
    'scripts/popup.js': 'export const POPUP_RESULT={AFFIRMATIVE:1};export const Popup={show:{confirm:async(t,x)=>globalThis.__del.ask(x)}};export const POPUP_TYPE={INPUT:3};export const callGenericPopup=async()=>globalThis.__del.newName;',
    'scripts/utils.js': 'export const escapeHtml=s=>s.replaceAll("<","&lt;");export const download=(text,name)=>globalThis.__del.note(`download ${name} ${text}`);',
    'scripts/templates.js': 'export const renderTemplateAsync=async()=>"";',
  };
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  doc.baseURI = pathToFileURL(dir + '/').href;
  for (const id of ['send_textarea', 'file_form_input']) {
    const node = doc.createElement('input');
    node.id = id; node.value = ''; node.files = [];
    doc.body.append(node);
  }

  const handlers = {}, log = [], accountStorage = createStorage();
  const fire = (type, name) => (handlers[type] ?? []).forEach(fn => fn(name));
  let answer = 1, works = true;
  const ctx = {
    characterId: 0, chatId: 'A', chat: [], groups: [{ id: 'g', name: '群', chats: ['G1', 'G2'] }],
    characters: [{ name: 'Alice', avatar: 'Alice.png' }, { name: 'Bob', avatar: 'Bob.png' }],
    accountStorage, getRequestHeaders: () => ({}),
    eventTypes: { CHAT_DELETED: 'CHAT_DELETED', GROUP_CHAT_DELETED: 'GROUP_CHAT_DELETED', CHAT_RENAMED: 'CHAT_RENAMED' },
    eventSource: {
      emit: async (type, data) => fire(type, data),
      on: (type, fn) => (handlers[type] ??= []).push(fn),
      removeListener: (type, fn) => { handlers[type] = handlers[type].filter(x => x !== fn); },
    },
    openCharacterChat: async file => globalThis.__del.open(file),
  };
  globalThis.__del = {
    note: text => log.push(text),
    ask: text => { log.push('ask ' + text); return answer; },
    open: file => { log.push('open ' + file); ctx.chatId = file; },
    remove: async (index, file) => { log.push(`remove ${index} ${file}`); if (works) fire('CHAT_DELETED', file); },
    removeGroup: async (kind, group, file) => { log.push(`remove ${kind} ${group} ${file}`); fire('GROUP_CHAT_DELETED', file); },
  };
  let chats = [];
  win.fetch = async () => ({ ok: true, json: async () => chats });
  const toasts = [];
  win.toastr = { info: text => toasts.push(text), error: text => toasts.push(text), success() {} };
  const port = createNativePort(doc, () => ctx);
  port.subscribe(['CHAT_DELETED'], name => port.syncPinnedDelete(name, false));
  const item = (avatar, file, label = file) => ({ key: JSON.stringify(['character', avatar, file]), group: '', avatar, file, label });
  const steps = () => log.splice(0).filter(line => !line.startsWith('ask'));

  answer = 0;
  assert.equal(await port.deleteRecent(item('Bob.png', 'A', '<b>')), false);
  assert.deepEqual(log.splice(0), ['ask 「&lt;b>」会被永久删除，无法撤销。'], '取消后什么都不删，名字不当成 HTML');

  answer = 1;
  port.togglePinned(item('Alice.png', 'A'));
  port.togglePinned(item('Bob.png', 'A'));
  assert.equal(await port.deleteRecent(item('Bob.png', 'A')), true);
  assert.deepEqual(steps(), ['remove 1 A'], '删别人的对话不动当前对话');
  assert.equal(port.isPinned(item('Bob.png', 'A')), false);
  assert.equal(port.isPinned(item('Alice.png', 'A')), true, '当前角色的同名对话保留置顶');

  doc.getElementById('send_textarea').value = '草稿';
  assert.equal(await port.deleteRecent(item('Alice.png', 'A')), false);
  assert.deepEqual(log, [], '有草稿时不删当前对话');
  doc.getElementById('send_textarea').value = '';

  chats = [{ file_name: 'A.jsonl', last_mes: 9 }, { file_name: 'B.jsonl', last_mes: 1 }, { file_name: 'C.jsonl', last_mes: 5 }];
  assert.equal(await port.deleteRecent(item('Alice.png', 'A')), true);
  assert.deepEqual(steps(), ['open C', 'remove 0 A'], '先切到最近的另一条，再删');
  chats = [{ file_name: 'C.jsonl', last_mes: 5 }];
  assert.equal(await port.deleteRecent(item('Alice.png', 'C')), true);
  assert.deepEqual(steps(), ['open 新对话', 'remove 0 C'], '没有别的对话就新建一条');

  works = false;
  toasts.length = 0;
  const error = console.error;
  console.error = () => {};
  try { assert.equal(await port.deleteRecent(item('Bob.png', 'B')), false); } finally { console.error = error; }
  assert.equal(toasts.length, 1, '酒馆没删成时要告诉用户');
  steps();

  const chat = file => ({ key: JSON.stringify(['group', 'g', file]), group: 'g', avatar: '', file, label: file });
  assert.equal(await port.deleteRecent(chat('G1')), true);
  ctx.groupId = 'g'; ctx.chatId = 'G2';
  assert.equal(await port.deleteRecent(chat('G2')), true);
  assert.deepEqual(steps(), ['remove other g G1', 'remove open g G2']);

  // 改名和导出：对任意对话都直接生效，不切换当前对话
  ctx.groupId = undefined; ctx.chatId = 'C';
  ctx.characters[1].chat = 'B';
  port.subscribe(['CHAT_RENAMED'], event => port.syncPinnedRename(event));
  const sent = [];
  win.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    sent.push([url, body]);
    return { ok: true, json: async () => url.endsWith('rename') ? { ok: true, sanitizedFileName: '新名' } : { result: '正文' } };
  };
  globalThis.__del.newName = null;
  assert.equal(await port.renameRecent(item('Bob.png', 'B')), false);
  assert.deepEqual([sent.length, log.length], [0, 0], '取消改名什么都不做');

  globalThis.__del.newName = ' 新:名 ';
  port.togglePinned(item('Bob.png', 'B'));
  assert.equal(await port.renameRecent(item('Bob.png', 'B')), true);
  assert.deepEqual(sent.pop(), ['api/chats/rename', { is_group: false, avatar_url: 'Bob.png', original_file: 'B.jsonl', renamed_file: '新:名.jsonl' }]);
  assert.deepEqual(steps(), ['remote 1 新名'], '角色记着的对话跟着改名，当前对话不重载');
  assert.equal(port.isPinned(item('Bob.png', '新名')), true, '置顶跟着酒馆清理过的文件名走');
  assert.equal(await port.renameRecent(item('Bob.png', '旧的')), true);
  assert.deepEqual(steps(), [], '不是角色记着的那条就不动角色');
  assert.equal(await port.renameRecent(chat('G1')), true);
  assert.deepEqual(steps(), ['group g G1 新名']);
  assert.equal(await port.renameRecent(item('Alice.png', 'C')), true);
  assert.deepEqual(steps(), ['native rename C 新:名'], '当前对话交给酒馆改');

  assert.equal(await port.exportRecent(item('Bob.png', 'B')), true);
  assert.equal(sent.pop()[1].avatar_url, 'Bob.png');
  assert.deepEqual(steps(), ['download B.txt 正文']);
  assert.equal(await port.exportRecent(item('Alice.png', 'C')), true);
  assert.deepEqual(steps(), ['save', 'download C.txt 正文'], '导出当前对话前先保存');
  delete globalThis.__del;
});

test('native-port: leaving a temporary chat asks first once anything has been said', async () => {
  const { doc } = createFakeDom();
  let answer = 0, asked = 0, closed = 0;
  globalThis.__tempAsk = () => { asked++; return answer; };
  const popup = 'export const POPUP_RESULT={AFFIRMATIVE:1};export const Popup={show:{confirm:async()=>globalThis.__tempAsk()}};';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw3-popup-'));
  fs.mkdirSync(path.join(dir, 'scripts'));
  fs.writeFileSync(path.join(dir, 'scripts/popup.js'), popup);
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  doc.baseURI = pathToFileURL(dir + '/').href;
  const close = doc.createElement('a');
  close.id = 'option_close_chat';
  close.addEventListener('click', () => closed++);
  doc.body.append(close);

  const ctx = { name2: 'Assistant', chat: [{ extra: { type: 'assistant_note' } }] };
  const port = createNativePort(doc, () => ctx);
  assert.equal(port.inTemporary(), true);
  await port.leaveTemporary();
  assert.deepEqual([asked, closed], [0, 1], '没聊过就直接退出');

  ctx.chat.push({ is_user: false });
  await port.leaveTemporary();
  assert.deepEqual([asked, closed], [1, 1], '取消后留在原处');
  answer = 1;
  await port.leaveTemporary();
  assert.deepEqual([asked, closed], [2, 2]);

  ctx.characterId = 0;
  assert.equal(port.inTemporary(), false, '选了角色就不是临时聊天');
  delete globalThis.__tempAsk;
  fs.rmSync(dir, { recursive: true });
});

test('native-port: 命令和没连 API 不算开始生成，欢迎页只留给开场提示', () => {
  const { doc, win } = createFakeDom();
  let began = 0, marked, handler;
  win.MutationObserver = class { constructor(cb) { marked = cb; } observe() {} disconnect() {} };
  const ctx = {
    chat: [], characterId: undefined, name1: 'User', eventTypes: { GENERATION_STARTED: 'g' },
    eventSource: { on: (_, fn) => { handler = fn; }, removeListener() {} },
  };
  const port = createNativePort(doc, () => ctx);
  port.onGenerating(() => began++);
  const mark = on => { if (on) doc.body.dataset.generating = 'true'; else delete doc.body.dataset.generating; marked(); };

  handler('normal', null, false);
  assert.equal(began, 0, '斜杠命令只发开始事件，不算生成');
  handler('normal', null, false); mark(true);
  assert.equal(began, 1, '酒馆标记生成中才开始');
  marked();
  assert.equal(began, 1, '重复标记不重复开始');
  mark(false); handler('normal', null, false); handler('normal', null, true); mark(true);
  assert.equal(began, 2, '计算 Token 的试算不冲掉真正的生成');
  mark(false); handler('normal', null, false); handler('quiet', null, false); mark(true);
  assert.equal(began, 2, '后台生成不算');
  handler('normal', null, false);
  assert.equal(began, 3, '群聊里已经在生成时立即开始');

  const show = (...chat) => { ctx.chat = chat; return port.welcomeState().show; };
  assert.equal(show(), true);
  assert.equal(show({ extra: { type: 'assistant_message' } }, { extra: { type: 'welcome_prompt' } }), true);
  assert.equal(show({ extra: { type: 'assistant_note' } }), true, '刚开的临时聊天');
  assert.equal(show({ extra: { type: 'welcome_prompt' } }, { extra: {} }), false, '有了真正的消息就离开欢迎页');
  assert.equal(show({ is_user: true, extra: {} }), false);
});

test('native-port: closeOtherDrawers synchronously closes stray unpinned .openDrawer nodes while keeping target and pinned drawers', () => {
  const { doc } = createFakeDom();
  const holder = doc.createElement('div');
  holder.id = 'top-settings-holder';
  doc.body.append(holder);

  const makeDrawer = (id, open = false, pinned = false) => {
    const wrap = doc.createElement('div');
    wrap.id = id;
    wrap.className = 'drawer';
    const toggle = doc.createElement('div');
    toggle.className = 'drawer-toggle';
    const icon = doc.createElement('div');
    icon.className = 'drawer-icon ' + (open ? 'openIcon' : 'closedIcon');
    toggle.append(icon);
    const panel = doc.createElement('div');
    panel.className = 'drawer-content ' + (open ? 'openDrawer' : 'closedDrawer') + (pinned ? ' pinnedOpen' : '');
    toggle.addEventListener('click', () => {
      const wasOpen = panel.classList.contains('openDrawer');
      panel.classList.toggle('openDrawer', !wasOpen);
      panel.classList.toggle('closedDrawer', wasOpen);
      icon.classList.toggle('openIcon', !wasOpen);
      icon.classList.toggle('closedIcon', wasOpen);
    });
    wrap.append(toggle, panel);
    holder.append(wrap);
    return { wrap, toggle, icon, panel };
  };

  for (const id of [
    'rightNavHolder', 'ai-config-button', 'sys-settings-button', 'user-settings-button',
    'extensions-settings-button', 'WI-SP-button', 'advanced-formatting-button',
    'backgrounds-button', 'persona-management-button',
  ]) {
    makeDrawer(id, id === 'backgrounds-button');
  }
  const stray = doc.createElement('div');
  stray.id = 'floatingPrompt';
  stray.className = 'drawer-content openDrawer';
  const pinned = doc.createElement('div');
  pinned.id = 'pinnedPanel';
  pinned.className = 'drawer-content openDrawer pinnedOpen';
  const hiddenExt = makeDrawer('hidden-ext', true);
  hiddenExt.wrap.hidden = true;
  doc.body.append(stray, pinned);

  const port = createNativePort(doc, () => ({}));
  port.closeOtherDrawers('persona');

  assert.equal(doc.getElementById('backgrounds-button').querySelector('.drawer-content').classList.contains('openDrawer'), false);
  assert.equal(stray.classList.contains('openDrawer'), false, '残留的未固定 .openDrawer 应同步收起');
  assert.equal(stray.classList.contains('closedDrawer'), true);
  assert.equal(hiddenExt.panel.classList.contains('openDrawer'), false, '隐藏扩展的 .openDrawer 也应同步收起');
  assert.equal(hiddenExt.icon.classList.contains('closedIcon'), true);
  assert.equal(pinned.classList.contains('openDrawer'), true, '固定的面板保持不变');
});
