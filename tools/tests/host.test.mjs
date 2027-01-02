// src/host 的测试：酒馆接口适配。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { createNativePort, guardDetachedAutocomplete } from '../../src/host/native-port.js';
import { isTauriTavern, attachDeleteAnchor } from '../../src/host/tauritavern.js';
import { isLuker, attachLukerThemeSync, lukerSelectCarrier } from '../../src/host/luker.js';
import { resolveExtensionSource, nativeStandaloneComponents, nativeExtensionLabels } from '../../src/host/extension-sources.js';
import { createStorage, createFakeDom } from './fake-dom.mjs';
import { preloadBootFiles } from '../../src/host/boot-files.js';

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

test('native-port: only welcome text may follow a character switch', async () => {
  const { doc } = createFakeDom();
  const text = doc.createElement('textarea'), file = doc.createElement('input');
  text.id = 'send_textarea';
  text.value = '未发送的草稿';
  file.id = 'file_form_input';
  file.files = [{}];
  doc.body.append(text, file);
  const ctx = {
    chat: [{ extra: { type: 'welcome' } }],
    characters: [{ avatar: 'Alice.png' }, { avatar: 'Bob.png' }],
    selectCharacterById: i => { ctx.characterId = i; },
  };
  const port = createNativePort(doc, () => ctx);
  assert.equal(await port.chooseActor('Alice.png'), false);
  file.files = [];
  assert.equal(await port.chooseActor('Alice.png'), true);
  assert.equal(text.value, '未发送的草稿');
  assert.equal(await port.chooseActor('Bob.png'), false);
  assert.equal(ctx.characterId, 0);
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

test('锁定的面板：启动时被酒馆重新展开会立刻收起，停手后不再干预', () => {
  const { doc, win } = createFakeDom();
  let mutated, ready, expire, watching = true;
  win.MutationObserver = class { constructor(cb) { mutated = () => watching && cb(); } observe() {} disconnect() { watching = false; } };
  win.setTimeout = fn => { expire = fn; return 1; };
  win.clearTimeout = () => {};
  const make = (id, pinned) => {
    const wrap = doc.createElement('div'), toggle = doc.createElement('div'), panel = doc.createElement('div');
    wrap.id = id;
    toggle.className = 'drawer-toggle';
    panel.className = 'drawer-content closedDrawer' + (pinned ? ' pinnedOpen' : '');
    toggle.addEventListener('click', () => { panel.classList.toggle('openDrawer'); panel.classList.toggle('closedDrawer'); mutated(); });
    wrap.append(toggle, panel);
    doc.body.append(wrap);
    return { toggle, isOpen: () => panel.classList.contains('openDrawer') };
  };
  const presets = make('ai-config-button', true), world = make('WI-SP-button', true), characters = make('rightNavHolder', false);
  const eventSource = { on: (_, fn) => { ready = fn; }, removeListener: () => { ready = null; } };
  mutated = () => {};
  world.toggle.click();
  const port = createNativePort(doc, () => ({ eventSource, eventTypes: { APP_READY: 'app_ready' } }));
  port.holdPinnedDrawers();
  assert.equal(world.isOpen(), false, '接管前已经展开的也收起');
  presets.toggle.click();
  assert.equal(presets.isOpen(), false, '刚展开就收起');
  characters.toggle.click();
  assert.equal(characters.isOpen(), true, '没锁定的不管');
  ready();
  expire();
  presets.toggle.click();
  assert.equal(presets.isOpen(), true, '启动阶段过后不再干预');
  assert.equal(ready, null, '监听已解除');
});

test('tauritavern: isTauriTavern detects all TT markers and attachDeleteAnchor pins tail and restores scroll position', () => {
  assert.equal(isTauriTavern({ location: { hostname: 'localhost' } }), false);
  assert.equal(isTauriTavern({ __TAURITAVERN__: true, location: { hostname: 'localhost' } }), true);
  assert.equal(isTauriTavern({ __TAURI_INTERNALS__: {}, location: { hostname: 'localhost' } }), true);
  assert.equal(isTauriTavern({ __TAURITAVERN_EMBEDDED_RUNTIME__: {}, location: { hostname: 'localhost' } }), true);
  assert.equal(isTauriTavern({ location: { hostname: 'tauri.localhost' } }), true);

  const { doc, win } = createFakeDom();
  win.__TAURITAVERN__ = true;
  const winListeners = [];
  win.addEventListener = (type, fn) => winListeners.push({ type, fn });
  win.removeEventListener = (type, fn) => {
    const i = winListeners.findIndex(r => r.type === type && r.fn === fn);
    if (i >= 0) winListeners.splice(i, 1);
  };
  doc.removeEventListener = (type, fn) => {
    const list = doc.documentElement._listeners;
    const i = list.findIndex(r => r.type === type && r.fn === fn);
    if (i >= 0) list.splice(i, 1);
  };
  doc.dispatchEvent = ev => doc.documentElement.dispatchEvent(ev);
  let nowMs = 1000;
  win.performance = { now: () => nowMs };
  const rafs = [];
  win.requestAnimationFrame = fn => { rafs.push(fn); return rafs.length; };
  win.cancelAnimationFrame = () => {};
  const timeouts = [];
  win.setTimeout = fn => { timeouts.push(fn); return timeouts.length; };
  win.clearTimeout = () => {};

  const chat = doc.createElement('div');
  chat.id = 'chat';
  chat.clientHeight = 400;
  chat.scrollHeight = 2000;
  chat.scrollTop = 600;
  chat.getBoundingClientRect = () => ({ top: 0, bottom: 400 });
  const delBar = doc.createElement('div');
  delBar.id = 'dialogue_del_mes';
  delBar.style.display = 'none';
  doc.body.append(chat, delBar);

  const records = [0, 1, 2, 3, 4].map(i => ({ id: i, mes: 'm' + i }));
  let measurements = 0;
  let rowTops = [0, 400, 620, 1000, 1400];
  const makeRow = (id) => {
    const row = doc.createElement('div');
    row.className = 'mes';
    row.setAttribute('mesid', String(id));
    row.getBoundingClientRect = () => {
      measurements++;
      const idx = Number(row.getAttribute('mesid'));
      const top = (rowTops[idx] ?? 0) - chat.scrollTop;
      return { top, bottom: top + 300 };
    };
    return row;
  };
  let rows = records.map((_, i) => makeRow(i));
  chat.append(...rows);

  const listeners = {};
  const port = {
    context: () => ({ chat: records }),
    subscribe(names, fn) {
      for (const n of names) (listeners[n] ||= []).push(fn);
      return () => { for (const n of names) listeners[n] = (listeners[n] || []).filter(f => f !== fn); };
    },
  };
  const emit = name => { for (const fn of listeners[name] || []) fn(); };

  const dispose = attachDeleteAnchor({ doc, win, chat, port });

  // Pointerdown snapshots existing rows and topmost visible anchor (mesid=2, offset = 620 - 600 = 20)
  doc.dispatchEvent({ type: 'pointerdown', target: rows[3] });

  // Simulate TT ChatSurface deleting mesid=3: splice record, replace trailing row with a fresh node,
  // and clamp scrollTop upward as if content-visibility collapsed height!
  records.splice(3, 1);
  rows[3].remove();
  rows[4].remove();
  const rebuiltLast = makeRow(3);
  rowTops = [0, 400, 620, 1000];
  chat.append(rebuiltLast);
  chat.scrollTop = 250; // Simulated TT upward jump!

  emit('MESSAGE_DELETED');
  // Layer 1 synchronously pins the newly replaced trailing row to content-visibility: visible
  assert.equal(rebuiltLast.style.getPropertyValue('content-visibility'), 'visible');
  assert.equal(rows[0].style.getPropertyValue('content-visibility'), '');
  // Layer 2 synchronously restores scrollTop back to 600 (620 - 20)
  assert.equal(chat.scrollTop, 600);

  // Even if TT drifts scrollTop on the next frame, hold loop restores it
  chat.scrollTop = 310;
  nowMs = 1200;
  rafs.pop()();
  assert.equal(chat.scrollTop, 600);

  // User wheel cancels hold immediately and releases inline content-visibility
  doc.dispatchEvent({ type: 'wheel', target: chat });
  assert.equal(rebuiltLast.style.getPropertyValue('content-visibility'), '');
  chat.scrollTop = 350;
  if (rafs.length) rafs.pop()();
  assert.equal(chat.scrollTop, 350, 'user wheel stops hold without pulling back');

  // Deleting last message while at bottom pins tail and keeps scrollTop at scrollHeight
  chat.scrollHeight = 1400;
  chat.scrollTop = 980; // gap = 20 <= 80
  doc.dispatchEvent({ type: 'pointerdown', target: rebuiltLast });
  records.pop();
  rebuiltLast.remove();
  chat.scrollHeight = 1000;
  chat.scrollTop = 300;
  emit('MESSAGE_DELETED');
  assert.equal(chat.scrollTop, 1000);

  doc.dispatchEvent({ type: 'wheel', target: chat });
  for (let i = records.length; i < 500; i++) {
    records.push({ id: i });
    rowTops[i] = i * 400;
    chat.append(makeRow(i));
  }
  chat.scrollHeight = 500 * 400;
  chat.scrollTop = 450 * 400 + 40;
  measurements = 0;
  doc.dispatchEvent({ type: 'scroll', target: chat });
  rafs.pop()();
  assert.ok(measurements > 0 && measurements < 20, 'long chat should skip offscreen history');
  records.pop();
  chat.querySelector('.mes[mesid="499"]').remove();
  chat.scrollTop = 0;
  emit('MESSAGE_DELETED');
  assert.equal(chat.scrollTop, 450 * 400 + 40);

  dispose();
  assert.equal(listeners.MESSAGE_DELETED.length, 0);
});

test('native-port: deleteMessage invokes context.deleteMessage directly and respects swipe/confirm rules', () => {
  const { doc } = createFakeDom();
  const calls = [];
  const ctx = {
    chat: [
      { is_user: true, mes: 'hi' },
      { is_user: false, mes: 'hello', swipes: ['hello', 'alt'], swipe_id: 1 },
    ],
    powerUserSettings: { confirm_message_delete: true },
    deleteMessage(id, swipeIdx, ask) { calls.push([id, swipeIdx, ask]); },
  };
  const port = createNativePort(doc, () => ctx);
  const row0 = doc.createElement('div'); row0.setAttribute('mesid', '0');
  const row1 = doc.createElement('div'); row1.setAttribute('mesid', '1');

  assert.equal(port.deleteMessage(row0), true);
  assert.equal(port.deleteMessage(row1), true);
  ctx.powerUserSettings.confirm_message_delete = false;
  assert.equal(port.deleteMessage(row1), true);
  assert.deepEqual(calls, [
    [0, undefined, true],
    [1, 1, true],
    [1, undefined, false],
  ]);

  delete ctx.deleteMessage;
  assert.equal(port.deleteMessage(row0), false, 'returns false so caller can fall back');
});

test('luker: extraDrawers detects Workbench header, theme sync locks data-theme-luminance, and extension sources resolve Luker built-ins', () => {
  const { doc, win } = createFakeDom();
  win.Luker = { getContext: () => ({ getExtensionApi: () => ({ open() {} }) }) };
  assert.equal(isLuker(win), true);

  // Topbar Workbench drawer (no .drawer-toggle, uses .drawer-header > .drawer-icon[role=button])
  const holder = doc.createElement('div');
  holder.id = 'top-settings-holder';
  const wbHolder = doc.createElement('div');
  wbHolder.id = 'workbench_topbar_holder';
  wbHolder.className = 'drawer wb-topbar-drawer';
  const wbHeader = doc.createElement('div');
  wbHeader.className = 'drawer-header';
  const wbBtn = doc.createElement('div');
  wbBtn.id = 'workbench_topbar_drawer';
  wbBtn.className = 'drawer-icon';
  wbBtn.setAttribute('role', 'button');
  wbBtn.setAttribute('title', '工作台');
  wbHeader.append(wbBtn);
  wbHolder.append(wbHeader);
  holder.append(wbHolder);
  doc.body.append(holder);

  const port = createNativePort(doc, () => ({}));
  const extras = port.extraDrawers();
  assert.equal(extras.length, 1);
  assert.equal(extras[0].id, 'workbench_topbar_holder');
  assert.equal(extras[0].label, '工作台');
  assert.equal(extras[0].toggle, wbBtn);
  assert.equal(extras[0].panel, null);

  // Theme luminance + .wbench surface sync follows data-cwn-theme, resists host overrides, and restores on dispose
  const root = doc.documentElement;
  const observers = [];
  win.MutationObserver = class {
    constructor(fn) { this.fn = fn; this.target = null; observers.push(this); }
    observe(target) { this.target = target; }
    disconnect() { this.target = null; }
  };
  const wbSurface = doc.createElement('div');
  wbSurface.className = 'wbench lw-surface';
  wbSurface.dataset.theme = 'light';
  doc.body.append(wbSurface);

  root.dataset.themeLuminance = 'light';
  root.dataset.cwnTheme = 'night';
  const stopTheme = attachLukerThemeSync({ win, root });
  assert.equal(root.dataset.themeLuminance, 'dark');
  assert.equal(wbSurface.dataset.theme, 'dark');
  const rootObs = observers.find(o => o.target === root);
  const bodyObs = observers.find(o => o.target === doc.body);
  // Simulate Luker overwriting data-theme-luminance back to light during CW night mode
  root.dataset.themeLuminance = 'light';
  rootObs.fn();
  assert.equal(root.dataset.themeLuminance, 'dark');
  // Switch CW to day mode -> both luminance and Workbench switch to light
  root.dataset.cwnTheme = 'day';
  rootObs.fn();
  assert.equal(root.dataset.themeLuminance, 'light');
  assert.equal(wbSurface.dataset.theme, 'light');
  // Switch back to night, lazy-mount a second surface, then dispose restores initial values
  root.dataset.cwnTheme = 'night';
  rootObs.fn();
  const lazyLens = doc.createElement('div');
  lazyLens.className = 'mlens lw-surface';
  lazyLens.dataset.theme = 'light';
  doc.body.append(lazyLens);
  bodyObs.fn([{ addedNodes: [lazyLens] }]);
  assert.equal(lazyLens.dataset.theme, 'dark');
  stopTheme();
  assert.equal(root.dataset.themeLuminance, 'light');
  assert.equal(wbSurface.dataset.theme, 'light');
  assert.equal(lazyLens.dataset.theme, 'light');

  // lukerSelectCarrier returns outer .luker-select for native select
  const selWrap = doc.createElement('div');
  selWrap.className = 'luker-select';
  const selNative = doc.createElement('select');
  selNative.className = 'luker-select-native';
  selWrap.append(selNative);
  assert.equal(lukerSelectCarrier(selNative), selWrap);

  // Luker built-in extension resolution & labels
  assert.equal(nativeExtensionLabels.workbench, '工作台');
  assert.equal(nativeExtensionLabels['memory-graph'], '记忆图谱');
  const extPanel = doc.createElement('div');
  const host2 = doc.createElement('div');
  host2.id = 'extensions_settings2';
  const mg = doc.createElement('div');
  mg.id = 'memory_graph_settings';
  mg.className = 'extension_settings lns-root lns-root-entry';
  const mgBtn = doc.createElement('div');
  mgBtn.setAttribute('role', 'button');
  mg.append(mgBtn);
  const customLns = doc.createElement('div');
  customLns.id = 'custom_lns_settings';
  const customTitle = doc.createElement('b');
  customTitle.className = 'lns-title';
  customTitle.textContent = '自定义 Luker 面板';
  const customBtn = doc.createElement('div');
  customBtn.setAttribute('role', 'button');
  customLns.append(customTitle, customBtn);
  host2.append(mg, customLns);
  extPanel.append(host2);
  doc.body.append(extPanel);

  assert.equal(resolveExtensionSource(doc, extPanel, { id: 'memory-graph' }).node, mg);
  assert.equal(resolveExtensionSource(doc, extPanel, { id: 'workbench' }).openWorkbench, true);
  const standalone = nativeStandaloneComponents(doc, extPanel, [{ id: 'memory-graph' }]);
  assert.equal(standalone.length, 1);
  assert.equal(standalone[0].label, '自定义 Luker 面板');
});

test('正文重写扩展：扩展页能接入它挂在原生设置里的入口', () => {
  const { doc } = createFakeDom();
  const panel = doc.createElement('div');
  const mount = doc.createElement('div');
  mount.id = 'extensions_settings2';
  const entry = doc.createElement('div');
  entry.id = 'auto-rewrite-settings-entry';
  entry.append(doc.createElement('button'));
  mount.append(entry);
  panel.append(mount);
  assert.equal(resolveExtensionSource(doc, panel, { id: 'third-party/SillyTavern-Auto-Rewrite', third: true }).node, entry);
});

test('boot-files: preloads last boot files, then remembers what this boot used', () => {
  const { doc, win } = createFakeDom();
  const store = new Map(), KEY = 'cw3:boot-files', at = path => 'http://st.test' + path;
  let report;
  Object.assign(win, {
    location: { origin: 'http://st.test' },
    performance: { now: () => 100 },
    localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
    PerformanceObserver: class { constructor(cb) { report = entries => cb({ getEntries: () => entries }); } observe() {} disconnect() {} },
  });
  const ext = '/scripts/extensions/third-party/';
  store.set(KEY, JSON.stringify([ext + 'a/index.js?ver=1', ext + 'a/style.css', ext + 'off/index.js', ext + 'gone/index.js', ext + 'a/panel.html']));

  const before = doc.head.children.length;
  const finish = preloadBootFiles({ doc, win, disabled: ['third-party/off'] });
  const links = [...doc.head.children].slice(before);
  assert.deepEqual(links.map(link => [link.rel, link.as]), [['modulepreload', undefined], ['preload', 'style'], ['modulepreload', undefined], ['preload', 'fetch']], '停用的扩展不预取');

  report([
    { name: at('/scripts/old.js'), startTime: 50 },
    { name: at(ext + 'a/index.js?ver=1'), startTime: 110, responseStatus: 200 },
    { name: at(ext + 'gone/index.js'), startTime: 110, responseStatus: 404 },
    { name: at(ext + 'a/index.js?ver=2'), startTime: 200, responseStatus: 200 },
    { name: at('/api/settings/get'), startTime: 210, responseStatus: 200 },
    { name: 'https://cdn.test/scripts/x.js', startTime: 220, responseStatus: 200 },
  ]);
  finish();
  assert.deepEqual(JSON.parse(store.get(KEY)), { runs: 2, files: [ext + 'a/index.js?ver=2'] }, '只留取得到的，升级后换成新版');
  assert.equal(doc.head.children.length, before, '预取标签收走');

  store.set(KEY, '{坏的');
  assert.doesNotThrow(() => preloadBootFiles({ doc, win, disabled: [] }), '名单坏了照常启动');
});

test('boot-files: cold-start coreFiles preload, deferred art/drawer filtering, concurrency cap, low priority, and malformed URL safety', () => {
  const { doc, win } = createFakeDom();
  const store = new Map(), KEY = 'cw3:boot-files', at = p => 'http://st.test' + p;
  let report;
  Object.assign(win, {
    location: { origin: 'http://st.test' },
    performance: { now: () => 100 },
    localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
    PerformanceObserver: class { constructor(cb) { report = entries => cb({ getEntries: () => entries }); } observe() {} disconnect() {} },
  });

  const cw = '/scripts/extensions/third-party/cw3-conversation/';
  const coreFiles = [cw + 'shell.css', cw + 'styles/base-shell.css', cw + 'entry.js'];

  // 1. 冷启动（名单为空）直接按 coreFiles 建立低抢占预取
  const baseCount = doc.head.children.length;
  const finishCold = preloadBootFiles({ doc, win, disabled: [], coreFiles });
  const coldLinks = [...doc.head.children].slice(baseCount);
  assert.deepEqual(coldLinks.map(l => l.href), coreFiles, '冷启动零名单时仍预取核心资源');
  assert.equal(coldLinks.every(l => l.fetchPriority === 'low'), true, '预取均标记为 low 优先级避免饿死首屏 API');
  finishCold();
  finishCold(); // 幂等调用不抛错
  assert.equal(doc.head.children.length, baseCount);

  // 2. 热启动：剔除懒加载抽屉/Clawd 美术/主题与重复核心项，并将单次预取限制在 64 个以内
  const bloated = [
    cw + 'entry.js',
    cw + 'src/drawers/pages/preferences.js',
    cw + 'src/drawers/secondary-ui.js',
    cw + 'src/host/extension-sources.js',
    cw + 'src/clawd/clawd-halloween-activity-art.css',
    cw + 'src/clawd/clawd-pile.js',
    cw + 'src/themes/noel/noel-v95.css',
    ...Array.from({ length: 80 }, (_, i) => `/scripts/extensions/third-party/ext-${i}/index.js`),
  ];
  store.set(KEY, JSON.stringify(bloated));

  const finishWarm = preloadBootFiles({ doc, win, disabled: [], coreFiles });
  const warmLinks = [...doc.head.children].slice(baseCount);
  assert.equal(warmLinks.length, 64, '单次并发预取上限控制在 64 个');
  assert.deepEqual(warmLinks.slice(0, 3).map(l => l.href), coreFiles, '核心首屏样式与入口排在最前');
  assert.equal(warmLinks.some(l => /\/src\/(?:drawers|clawd|themes)\/|extension-sources\.js/.test(l.href)), false, '过滤懒加载模块与大体积像素美术');

  // 3. PerformanceObserver 遇到非法 URL / data: / blob: 不崩溃，且不把懒加载资源写回名单
  assert.doesNotThrow(() => report([
    { name: '', startTime: 120, responseStatus: 200 },
    { name: '://malformed-url', startTime: 120, responseStatus: 200 },
    { name: null, startTime: 120, responseStatus: 200 },
    { name: 'data:image/png;base64,' + 'A'.repeat(4096), startTime: 120, responseStatus: 200 },
    { name: 'blob:http://st.test/abc', startTime: 120, responseStatus: 200 },
    { name: 'http://st.test.evil.com/scripts/x.js', startTime: 120, responseStatus: 200 },
    { name: at(cw + 'entry.js'), startTime: 120, responseStatus: 200 },
    { name: at(cw + 'src/drawers/pages/preferences.js'), startTime: 130, responseStatus: 200 },
    { name: at(cw + 'src/clawd/clawd-art.css'), startTime: 130, responseStatus: 200 },
    { name: at(cw + 'src/themes/newyear/newyear.css'), startTime: 130, responseStatus: 200 },
    { name: at('/scripts/extensions/third-party/ext-0/index.js'), startTime: 140, responseStatus: 200 },
  ]));
  finishWarm();
  assert.deepEqual(JSON.parse(store.get(KEY)), { runs: 2, files: ['/scripts/extensions/third-party/ext-0/index.js'] }, '仅持久化非核心且非懒加载的有效首屏脚本');
  assert.equal(doc.head.children.length, baseCount);
});

test('boot-files: periodic refresh evicts stale files that only survive via preload requests within 3 boots', () => {
  const KEY = 'cw3:boot-files', at = p => 'http://st.test' + p;
  const ext = '/scripts/extensions/third-party/demo/';
  const realFile = ext + 'real.js';
  const staleFile = ext + 'stale.js';
  const coreFile = '/scripts/extensions/third-party/cw3-conversation/shell.css';

  // 模拟一次启动：只有挂上 <link> 预取的资源才会产生预取请求，而只有 realFile 会被扩展真实请求。
  function simulateBoot(store) {
    const { doc, win } = createFakeDom();
    let report = () => {};
    Object.assign(win, {
      location: { origin: 'http://st.test' },
      performance: { now: () => 100 },
      localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
      PerformanceObserver: class { constructor(cb) { report = entries => cb({ getEntries: () => entries }); } observe() {} disconnect() {} },
    });
    const finish = preloadBootFiles({ doc, win, disabled: [], coreFiles: [coreFile] });
    const preloaded = [...doc.head.children].map(l => l.href);
    const networkEntries = [
      // 模拟浏览器发出本次挂上的 <link> 预取请求（均返回 200）
      ...preloaded.map(href => ({ name: at(href), startTime: 105, responseStatus: 200 })),
      // 模拟本次启动中扩展实际加载的只有 realFile，staleFile 已废弃不再使用
      { name: at(realFile), startTime: 140, responseStatus: 200 },
    ];
    report(networkEntries);
    finish();
    const saved = JSON.parse(store.get(KEY));
    return { preloaded, files: Array.isArray(saved) ? saved : saved.files, runs: saved.runs };
  }

  // 场景 A：从刚采集完成的名单（runs=0）起算，连续三次启动后废弃文件必被淘汰，第四次恢复干净预取
  const storeFromFresh = new Map([[KEY, JSON.stringify({ runs: 0, files: [realFile, staleFile] })]]);
  const boot1 = simulateBoot(storeFromFresh);
  assert.equal(boot1.preloaded.includes(staleFile), true);
  const boot2 = simulateBoot(storeFromFresh);
  assert.equal(boot2.preloaded.includes(staleFile), true);
  const boot3 = simulateBoot(storeFromFresh);
  assert.equal(boot3.preloaded.includes(staleFile), false, '第 3 次启动进入重采周期，跳过旧名单预取');
  assert.equal(boot3.preloaded.includes(coreFile), true, '重采周期仍保留核心静态文件预取');
  assert.deepEqual(boot3.files, [realFile], '连续三次启动内仅靠预取续命的废弃文件被彻底淘汰');
  const boot4 = simulateBoot(storeFromFresh);
  assert.deepEqual(boot4.preloaded, [coreFile, realFile], '淘汰后的下一轮恢复对真实使用文件的预取');

  // 场景 B：兼容旧版纯数组存储格式，连续三次启动内同样淘汰废弃文件
  const storeFromLegacy = new Map([[KEY, JSON.stringify([realFile, staleFile])]]);
  simulateBoot(storeFromLegacy);
  const legacyBoot2 = simulateBoot(storeFromLegacy);
  assert.deepEqual(legacyBoot2.files, [realFile], '旧版纯数组名单在刷新轮即淘汰废弃文件');
  const legacyBoot3 = simulateBoot(storeFromLegacy);
  assert.deepEqual(legacyBoot3.preloaded, [coreFile, realFile]);
});

test('boot.js: skips preload, observer, and shell.css when CW is disabled or 2.0 owns interface while keeping recovery/priority UI', async () => {
  const mod = await import('node:module');
  const stubUrl = 'data:text/javascript,' + encodeURIComponent(
    'export const extensionNames = globalThis.__stBootExt.extensionNames;' +
    'export const extension_settings = globalThis.__stBootExt.extension_settings;' +
    'export const getExtensionManifest = (...a) => globalThis.__stBootExt.getExtensionManifest?.(...a);'
  );
  if (typeof mod.registerHooks === 'function') {
    mod.registerHooks({
      resolve(specifier, context, nextResolve) {
        if (specifier === '/scripts/extensions.js') return { url: stubUrl, shortCircuit: true };
        return nextResolve(specifier, context);
      },
    });
  } else {
    mod.register('data:text/javascript,' + encodeURIComponent(
      `export function resolve(s,c,n){return s==='/scripts/extensions.js'?{url:${JSON.stringify(stubUrl)},shortCircuit:true}:n(s,c)}`
    ));
  }

  globalThis.__stBootExt = {
    extensionNames: [],
    extension_settings: { disabledExtensions: [] },
    getExtensionManifest: () => null,
  };
  const { boot } = await import('../../boot.js');
  const { disabledEntry } = await import('../../src/drawers/local-settings.js');

  const KEY = 'cw3:boot-files';
  const cw = '/scripts/extensions/third-party/cw3-conversation/';
  const coreFiles = [cw + 'shell.css', cw + 'entry.js'];
  const savedSeed = JSON.stringify({ runs: 0, files: ['/scripts/extensions/third-party/other/index.js'] });

  function makeEnv({ enabled = 'on', formalActive = false } = {}) {
    const storage = createStorage({ 'cw3:enabled': enabled, [KEY]: savedSeed });
    const { doc, win } = createFakeDom({ storage });
    const extSettings = doc.createElement('div');
    extSettings.id = 'extensions_settings';
    doc.body.append(extSettings);

    let observerCount = 0, reloads = 0, entryLoads = 0;
    const timers = [], handlers = {};
    win.location = { origin: 'http://st.test', reload: () => { reloads++; } };
    win.performance = { now: () => 100 };
    win.PerformanceObserver = class {
      constructor() { observerCount++; }
      observe() {}
      disconnect() {}
    };
    win.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
    win.SillyTavern = {
      getContext: () => ({
        eventTypes: { EXTENSION_SETTINGS_LOADED: 'ext_loaded', APP_READY: 'app_ready' },
        eventSource: { on: (ev, fn) => { (handlers[ev] ??= []).push(fn); } },
      }),
    };

    globalThis.__stBootExt.extensionNames.splice(
      0,
      globalThis.__stBootExt.extensionNames.length,
      ...(formalActive ? ['third-party/claude-web', 'third-party/late-ext'] : ['third-party/late-ext']),
    );
    globalThis.__stBootExt.extension_settings.disabledExtensions.length = 0;
    globalThis.__stBootExt.getExtensionManifest = name => {
      if (name === 'third-party/claude-web') return { version: '2.4.0', homePage: 'https://github.com/claudenoshujin/claude-web' };
      if (name === 'third-party/late-ext') return { version: '1.0.0', loading_order: 200 };
      return null;
    };

    const stylesheets = () => [...doc.head.children].filter(n => n.tagName === 'LINK' && (n.rel === 'stylesheet' || n.getAttribute('rel') === 'stylesheet'));
    const preloads = () => [...doc.head.children].filter(n => n.tagName === 'LINK' && (n.rel === 'modulepreload' || n.rel === 'preload'));

    const fire = async ev => {
      for (const fn of handlers[ev] ?? []) {
        const p = fn();
        for (const link of stylesheets()) link.onload?.();
        await p;
      }
    };

    boot({
      doc,
      win,
      shellCss: cw + 'shell.css',
      coreFiles,
      loadEntry: async () => { entryLoads++; },
      loadDisabledEntry: async () => ({ disabledEntry }),
    });

    return { doc, win, storage, extSettings, timers, fire, stylesheets, preloads, stats: () => ({ observerCount, reloads, entryLoads }) };
  }

  // 1) 关闭 CW 界面（cw3:enabled = off）：跳过预取与采集、不注入 shell.css、仍保留重新启用入口
  {
    const env = makeEnv({ enabled: 'off', formalActive: false });
    assert.equal(env.doc.head.children.length, 0, '关闭 CW 时不创建任何预取 <link>');
    assert.equal(env.stats().observerCount, 0, '关闭 CW 时不启动 PerformanceObserver 采集');
    assert.equal(env.timers.length, 0);
    await env.fire('ext_loaded');
    await env.fire('app_ready');
    assert.equal(env.stylesheets().length, 0, '关闭 CW 时不插入 shell.css');
    assert.equal(env.stats().entryLoads, 0, '关闭 CW 时不加载 entry.js');
    assert.equal(env.storage.getItem(KEY), savedSeed, '关闭 CW 时不改写启动文件名单');
    const recover = env.doc.getElementById('c87-recover');
    assert.ok(recover, '保留重新启用 Claude Web 的勾选入口');
    const checkbox = recover.querySelector('input');
    checkbox.checked = true;
    checkbox.dispatchEvent({ type: 'change', bubbles: true });
    assert.equal(env.storage.getItem('cw3:enabled'), 'on');
    assert.equal(env.stats().reloads, 1);
  }

  // 2) 由 2.0 接管（formalOwnsInterface() === true）：跳过预取与采集、不注入 shell.css、仍显示版本优先级提示
  {
    const env = makeEnv({ enabled: 'on', formalActive: true });
    assert.equal(env.doc.head.children.length, 0, '2.0 接管时不创建任何预取 <link>');
    assert.equal(env.stats().observerCount, 0, '2.0 接管时不启动 PerformanceObserver 采集');
    await env.fire('ext_loaded');
    await env.fire('app_ready');
    assert.equal(env.stylesheets().length, 0, '2.0 接管时不插入 shell.css');
    assert.equal(env.stats().entryLoads, 0, '2.0 接管时不加载 entry.js');
    assert.equal(env.storage.getItem(KEY), savedSeed, '2.0 接管时不改写启动文件名单');
    const note = env.extSettings.querySelector('p.notes');
    assert.ok(note?.textContent.includes('2.0'), '保留 2.0/3.0 版本优先级提示');
  }

  // 3) 正常启用且无 2.0 接管：抢先并行预取，并在顺序 >100 的扩展样式前插入 shell.css、加载 entry.js
  {
    const env = makeEnv({ enabled: 'on', formalActive: false });
    assert.equal(env.preloads().length, 3, '正常启用时立即预取核心与历史名单');
    assert.equal(env.stats().observerCount, 1);
    const lateSheet = env.doc.createElement('link');
    lateSheet.setAttribute('rel', 'stylesheet');
    lateSheet.setAttribute('href', '/scripts/extensions/third-party/late-ext/style.css');
    env.doc.head.append(lateSheet);

    await env.fire('ext_loaded');
    await env.fire('app_ready');
    assert.equal(env.stats().entryLoads, 1, 'entry.js 仅挂载一次');
    assert.deepEqual(env.stylesheets().map(s => s.getAttribute('href') || s.href), [
      cw + 'shell.css',
      '/scripts/extensions/third-party/late-ext/style.css',
    ], 'shell.css 插在 loading_order > 100 的扩展样式表之前');

    // 执行结算回调后收走预取 <link>
    for (const t of env.timers) t.fn();
    assert.equal(env.preloads().length, 0);
  }
  delete globalThis.__stBootExt;
});
