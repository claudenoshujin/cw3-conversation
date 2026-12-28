// 批量管理组件与各页面批量操作回归测试（P2 预设、P3 API 配置、P4 世界书、P5 扩展）。
import test from 'node:test';
import assert from 'node:assert/strict';

import { createFakeDom } from './fake-dom.mjs';
import { createPageKit } from '../../src/drawers/pages/page-kit.js';
import {
  applyRangeSelect,
  escapeHtml,
  formatNamePreview,
  sanitizeFilename,
  openBatchModal,
  batchExportPresets,
  batchDeletePresets,
  batchDeleteProfiles,
} from '../../src/drawers/batch-manager.js';
import { mountWorld } from '../../src/drawers/pages/world.js';
import { updateAll, uninstallExtensions } from '../../src/drawers/extension-updates.js';

test('batch-manager: helpers (escapeHtml, formatNamePreview, sanitizeFilename, applyRangeSelect)', () => {
  assert.equal(escapeHtml('<script>"a&b"</script>'), '&lt;script&gt;&quot;a&amp;b&quot;&lt;/script&gt;');
  assert.equal(sanitizeFilename('a/b:c*d?e<f>g|h'), 'a_b_c_d_e_f_g_h');
  assert.equal(formatNamePreview(['A', 'B']), '「A」、「B」');
  assert.equal(formatNamePreview(['1', '2', '3', '4', '5', '6'], 3), '「1」、「2」、「3」 等共 6 项');

  const ids = ['a', 'b', 'c', 'd', 'e'];
  const sel = new Set();
  let anchor = applyRangeSelect({ visibleIds: ids, selected: sel, anchorId: null, targetId: 'b', checked: true, shiftKey: false });
  assert.equal(anchor, 'b');
  assert.deepEqual([...sel], ['b']);

  anchor = applyRangeSelect({ visibleIds: ids, selected: sel, anchorId: anchor, targetId: 'd', checked: true, shiftKey: true });
  assert.equal(anchor, 'd');
  assert.deepEqual([...sel], ['b', 'c', 'd']);

  // Reverse range uncheck
  anchor = applyRangeSelect({ visibleIds: ids, selected: sel, anchorId: anchor, targetId: 'c', checked: false, shiftKey: true });
  assert.deepEqual([...sel], ['b']);
});

test('batch-manager: openBatchModal supports search, select-all, action guards, refresh & close', async () => {
  const { doc, win } = createFakeDom();
  let data = [
    { id: 'p1', label: '星港 Alpha', meta: 'openai · gpt-4o', badge: '当前' },
    { id: 'p2', label: '漫游 Beta', meta: 'claude · sonnet' },
    { id: 'p3', label: '本地 Gamma', meta: 'custom · llama', disabled: true },
  ];
  const ran = [];
  let doneCount = 0;
  const modal = openBatchModal({
    doc, win,
    title: '批量测试',
    searchPlaceholder: '搜索项',
    getItems: () => data,
    actions: [
      {
        id: 'del', label: '删除', danger: true,
        disabled: (picked, all) => picked.length === 0 || all.length - picked.length < 1,
        hint: (picked, all) => (picked.length > 0 && all.length - picked.length < 1 ? '至少保留 1 项' : ''),
        run: async picked => {
          ran.push(picked.map(x => x.id));
          data = data.filter(x => !picked.some(p => p.id === x.id));
        },
      },
    ],
    onDone: () => { doneCount++; },
  });

  const dlg = modal.dialog;
  assert.equal(doc.body.contains(dlg), true);
  assert.equal(dlg.querySelectorAll('.cwn-batch-item').length, 3);
  const delBtn = dlg.querySelector('[data-batch-action="del"]');
  assert.equal(delBtn.disabled, true);

  // Search filters visible rows
  const search = dlg.querySelector('.cwn-batch-search-wrap input');
  search.value = 'Beta';
  search.dispatchEvent(new win.Event('input'));
  assert.equal(dlg.querySelectorAll('.cwn-batch-item').length, 1);

  // Toggle select-all selects visible selectable items only
  const allCb = dlg.querySelector('.cwn-batch-toggle-all');
  allCb.checked = true;
  allCb.dispatchEvent(new win.Event('change'));
  assert.equal(delBtn.disabled, false);
  assert.equal(dlg.querySelector('.cwn-batch-count').textContent, '已选 1 项');

  // Execute action -> deletes p2 and refreshes list
  delBtn.click();
  await new Promise(r => setTimeout(r, 10));
  assert.deepEqual(ran, [['p2']]);
  assert.equal(data.length, 2);
  assert.equal(dlg.querySelector('.cwn-batch-count').textContent, '已选 0 项');

  // Close removes dialog & invokes onDone
  modal.close();
  assert.equal(doc.body.contains(dlg), false);
  assert.equal(doneCount, 1);
});

test('P2 presets: batchExportPresets strips sensitive fields when confirmed and downloads valid JSON', async () => {
  const { doc, win } = createFakeDom();
  const downloaded = [];
  win.Blob = class FakeBlob { constructor(parts, opts) { this.text = parts.join(''); this.type = opts.type; } };
  win.URL = {
    createObjectURL: blob => { downloaded.push({ blob }); return 'blob:fake-' + downloaded.length; },
    revokeObjectURL: () => {},
  };
  const origCreate = doc.createElement.bind(doc);
  doc.createElement = tag => {
    const node = origCreate(tag);
    if (tag === 'a') {
      node.click = () => { downloaded.at(-1).filename = node.download; };
    }
    return node;
  };
  const toasts = [];
  win.toastr = { success: m => toasts.push(['ok', m]), warning: m => toasts.push(['warn', m]), error: m => toasts.push(['err', m]) };

  const store = {
    'Preset A': { temperature: 0.7, reverse_proxy: 'https://secret.invalid', custom_url: 'https://api.invalid' },
    'Preset B': { temperature: 1.0 },
  };
  const POPUP_RESULT = { AFFIRMATIVE: 1, NEGATIVE: 0, CANCELLED: -1 };
  let confirmResult = POPUP_RESULT.AFFIRMATIVE;
  const port = {
    importHostModule: async mod => {
      if (mod === 'scripts/preset-manager.js') {
        return { getPresetManager: () => ({ getCompletionPresetByName: n => store[n] }) };
      }
      if (mod === 'scripts/popup.js') {
        return { Popup: { show: { confirm: async () => confirmResult } }, POPUP_RESULT };
      }
    },
  };

  // 1. Strip sensitive fields on AFFIRMATIVE
  const res1 = await batchExportPresets({ doc, win, port, names: ['Preset A', 'Preset B'] });
  assert.equal(res1.exported, 2);
  assert.equal(downloaded.length, 2);
  assert.equal(downloaded[0].filename, 'Preset A.json');
  const parsedA = JSON.parse(downloaded[0].blob.text);
  assert.equal(parsedA.temperature, 0.7);
  assert.equal('reverse_proxy' in parsedA, false, 'sensitive fields stripped');
  assert.equal(store['Preset A'].reverse_proxy, 'https://secret.invalid', 'original preset untouched');

  // 2. Cancelled aborts export
  downloaded.length = 0;
  confirmResult = POPUP_RESULT.CANCELLED;
  const res2 = await batchExportPresets({ doc, win, port, names: ['Preset A'] });
  assert.equal(res2.cancelled, true);
  assert.equal(downloaded.length, 0);

  confirmResult = null;
  const run = () => batchExportPresets({ doc, win, port, names: ['Preset A'] });
  assert.equal((await run()).cancelled, true);
  const load = port.importHostModule;
  port.importHostModule = async mod => {
    if (mod === 'scripts/popup.js') throw new Error('popup unavailable');
    return load(mod);
  };
  win.confirm = () => false;
  assert.equal((await run()).cancelled, true);
  assert.equal(downloaded.length, 0);
  win.confirm = () => true;
  await run();
  assert.deepEqual(JSON.parse(downloaded[0].blob.text), { temperature: 0.7 });
});

test('P2 presets: batchDeletePresets guards last preset, skips gui, deletes non-current before current (no-arg)', async () => {
  const { doc, win } = createFakeDom();
  const toasts = [];
  win.toastr = { info: m => toasts.push(['info', m]), success: m => toasts.push(['ok', m]), warning: m => toasts.push(['warn', m]) };
  win.confirm = () => true;

  const select = doc.createElement('select');
  select.options = [
    { value: '0', textContent: 'Alpha', selected: true },
    { value: '1', textContent: 'Beta', selected: false },
    { value: '2', textContent: 'Gamma', selected: false },
    { value: 'gui', textContent: 'GUI', selected: false },
  ];
  Object.defineProperty(select, 'selectedOptions', { get: () => select.options.filter(o => o.selected) });

  const calls = [];
  const emitted = [];
  let saved = 0;
  let reflected = 0;
  const pm = {
    getSelectedPresetName: () => select.selectedOptions[0]?.textContent || '',
    deletePreset: async name => {
      calls.push(name === undefined ? '<CURRENT_NO_ARG>' : name);
      const target = name === undefined ? select.selectedOptions[0]?.textContent : name;
      const idx = select.options.findIndex(o => o.textContent === target);
      if (idx >= 0) select.options.splice(idx, 1);
      if (name === undefined && select.options[0]) select.options[0].selected = true;
      return true;
    },
  };
  const port = {
    importHostModule: async mod => {
      if (mod === 'scripts/preset-manager.js') return { getPresetManager: () => pm };
      if (mod === 'scripts/popup.js') return { Popup: { show: { confirm: async () => 1 } }, POPUP_RESULT: { AFFIRMATIVE: 1 } };
    },
    context: () => ({
      eventSource: { emit: async (ev, payload) => emitted.push([ev, payload]) },
      eventTypes: { PRESET_DELETED: 'preset_deleted' },
      saveSettingsDebounced: () => { saved++; },
    }),
  };

  // Attempting to delete all non-gui presets still leaves GUI -> allowed, wait test leaving 0 total:
  const selectSmall = doc.createElement('select');
  selectSmall.options = [{ value: '0', textContent: 'Only', selected: true }];
  Object.defineProperty(selectSmall, 'selectedOptions', { get: () => selectSmall.options.filter(o => o.selected) });
  const blocked = await batchDeletePresets({ win, port, select: selectSmall, names: ['Only'] });
  assert.equal(blocked.deleted, 0);
  assert.equal(blocked.cancelled, true);

  // Delete Alpha (current) + Beta + GUI (protected) -> Beta deleted by name first, then Alpha deleted with NO arg, GUI skipped
  const res = await batchDeletePresets({ win, port, select, names: ['Alpha', 'Beta', 'GUI'], reflect: () => { reflected++; } });
  assert.equal(res.deleted, 2);
  assert.deepEqual(calls, ['Beta', '<CURRENT_NO_ARG>']);
  assert.deepEqual(emitted, [
    ['preset_deleted', { apiId: 'openai', name: 'Beta' }],
    ['preset_deleted', { apiId: 'openai', name: 'Alpha' }],
  ]);
  assert.equal(saved, 1);
  assert.equal(reflected, 1);

  const registry = { Gamma: 2, GUI: 'gui' };
  pm.getPresetList = () => ({ preset_names: registry });
  const gamma = select.options[0];
  gamma.index = 0;
  select.add = (option, index) => select.options.splice(index, 0, option);
  pm.deletePreset = async () => {
    delete registry.Gamma;
    select.options.shift();
    gamma.selected = false;
    return false;
  };
  const retry = await batchDeletePresets({ win, port, select, names: ['Gamma'] });
  assert.equal(retry.failed, 1);
  assert.equal(registry.Gamma, 2);
  assert.equal(select.selectedOptions[0], gamma);
  assert.equal(emitted.length, 2);
});

test('P3 API profiles: batchDeleteProfiles removes selected, resets current, syncs DOM & emits events', async () => {
  const { doc, win } = createFakeDom();
  win.toastr = { success: () => {} };
  const select = doc.createElement('select');
  select.id = 'connection_profiles';
  const noneOpt = doc.createElement('option');
  noneOpt.value = ''; noneOpt.textContent = '<无>';
  select.append(noneOpt);
  const details = doc.createElement('div');
  details.id = 'connection_profile_details_content';
  details.textContent = 'old details';
  doc.body.append(select, details);

  const profiles = [
    { id: '1', name: '云帆' },
    { id: '2', name: '深海' },
    { id: '3', name: '本地' },
  ];
  const cm = { profiles, selectedProfile: '1' };
  const emitted = [];
  let saved = 0;
  const port = {
    importHostModule: async () => ({ Popup: { show: { confirm: async () => 1 } }, POPUP_RESULT: { AFFIRMATIVE: 1 } }),
    context: () => ({
      extensionSettings: { connectionManager: cm },
      saveSettingsDebounced: () => { saved++; },
      eventSource: { emit: async (ev, payload) => emitted.push([ev, payload]) },
      eventTypes: { CONNECTION_PROFILE_DELETED: 'cp_del', CONNECTION_PROFILE_LOADED: 'cp_load' },
    }),
  };

  const res = await batchDeleteProfiles({ doc, win, port, ids: ['1', '3'] });
  assert.equal(res.deleted, 2);
  assert.equal(cm.profiles, profiles, 'mutates profiles array in place');
  assert.deepEqual(cm.profiles.map(p => p.id), ['2']);
  assert.equal(cm.selectedProfile, null);
  assert.deepEqual(select.children.map(o => [o.value, o.textContent]), [['', '<无>'], ['2', '深海']]);
  assert.equal(details.textContent, '未选择配置');
  assert.equal(saved, 1);
  assert.deepEqual(emitted.map(e => e[0]), ['cp_del', 'cp_del', 'cp_load']);
  assert.equal(emitted[2][1], '<无>');
});

test('P4 world info: inline batch mode toggles global selection and deletes books without close-event reset', async () => {
  const { doc, win } = createFakeDom();
  win.toastr = { success: () => {}, warning: () => {} };
  const panel = doc.createElement('div');
  const root = doc.createElement('div');
  const initialNames = ['星际', '港口', '法术'];
  const mkSelect = (id, enabled = []) => {
    const node = doc.createElement('select');
    node.id = id;
    node.options = [{ value: '', textContent: '请选择' }, ...initialNames.map((n, i) => ({ value: String(i + 1), textContent: n, selected: enabled.includes(n) }))];
    Object.defineProperty(node, 'selectedOptions', { get: () => node.options.filter(o => o.selected) });
    return node;
  };
  const primary = mkSelect('world_info', ['星际']);
  const pick = mkSelect('world_editor_select');
  const activation = doc.createElement('div');
  activation.id = 'wiActivationSettings';
  panel.append(primary, pick, activation, root);
  doc.body.append(panel);

  let primaryChanges = 0;
  primary.addEventListener('change', () => { primaryChanges++; });
  const deletedBooks = [];
  const world_info = { charLore: [{ extraBooks: ['港口'] }, { extraBooks: ['港口', '法术'] }] };
  const menus = {};
  const kit = createPageKit({
    doc, win, panel, phone: false, root, bridge: {},
    menu: { close() {}, open: (_, label, items) => { menus[label] = items(); } },
    port: {
      context: () => ({ characters: [], chatMetadata: {} }),
      importHostModule: async mod => {
        if (mod === 'scripts/popup.js') {
          return {
            Popup: {
              show: {
                confirm: async () => {
                  // Simulate native dialog close event captured on doc
                  doc.documentElement.dispatchEvent(new win.Event('close'));
                  return 1;
                },
              },
            },
            POPUP_RESULT: { AFFIRMATIVE: 1 },
          };
        }
        if (mod === 'scripts/world-info.js') {
          return {
            world_info,
            deleteWorldInfo: async name => {
              deletedBooks.push(name);
              if (deletedBooks.length === 2) return false;
              primary.options = primary.options.filter(o => o.textContent !== name);
              pick.options = pick.options.filter(o => o.textContent !== name);
              pick.options.forEach((o, i) => { o.value = i ? String(i) : ''; });
              return true;
            },
          };
        }
      },
    },
  });

  mountWorld(kit);
  const batchTrigger = root.querySelector('.cwn-world-batch-trigger');
  assert.ok(batchTrigger, 'world book 批量管理 flat trigger exists on section header');
  assert.equal(batchTrigger.hidden, false);
  batchTrigger.click();
  assert.equal(batchTrigger.hidden, true, 'trigger hides during batch mode to avoid duplicate controls');

  const bar = root.querySelector('.cwn-batch-bar');
  assert.equal(bar.hidden, false);

  // Select 港口 and 法术
  const rows = root.querySelectorAll('.r6books .r6book');
  const portRow = rows.find(r => r.dataset.name === '港口');
  const spellRow = rows.find(r => r.dataset.name === '法术');
  portRow.click();
  spellRow.click();
  assert.equal(bar.querySelector('.cwn-batch-count').textContent, '已选 2 项');

  // Batch global enable dispatches ONE change event
  bar.querySelector('[data-batch-action="enable"]').click();
  assert.equal(primaryChanges, 1);
  assert.deepEqual(primary.selectedOptions.map(o => o.textContent), ['星际', '港口', '法术']);

  // Batch global disable
  bar.querySelector('[data-batch-action="disable"]').click();
  assert.equal(primaryChanges, 2);
  assert.deepEqual(primary.selectedOptions.map(o => o.textContent), ['星际']);

  // A partial failure reindexes the surviving book before retry.
  bar.querySelector('[data-batch-action="delete"]').click();
  await new Promise(r => setTimeout(r, 220));
  assert.deepEqual(deletedBooks, ['港口', '法术']);
  assert.deepEqual(world_info.charLore, [{ extraBooks: ['法术'] }]);
  bar.querySelector('[data-batch-action="delete"]').click();
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(deletedBooks, ['港口', '法术', '法术']);
  assert.deepEqual(world_info.charLore, []);
  assert.equal(bar.hidden, false, 'batch mode not torn down by confirm dialog close event');
  assert.equal(root.querySelectorAll('.r6books .r6book').length, 1);

  // Exit batch mode
  bar.querySelector('.cwn-batch-done').click();
  assert.equal(bar.hidden, true);
  assert.equal(batchTrigger.hidden, false);
  kit.reset();
});

test('P5 extensions: updateAll(scope=selected) and uninstallExtensions run hooks, save once, and reload once', async () => {
  const toasts = [];
  const fetchCalls = [];
  let hookCalls = 0, saveCalls = 0, reloadCalls = 0;
  const win = {
    toastr: {
      info: m => { toasts.push(['info', m]); return 'waiting'; },
      clear: () => toasts.push(['clear']),
      success: m => toasts.push(['ok', m]),
      warning: m => toasts.push(['warn', m]),
      error: m => toasts.push(['err', m]),
    },
    location: { reload: () => { reloadCalls++; } },
    setTimeout: fn => { fn(); return 1; },
    fetch: async (url, init) => {
      const body = JSON.parse(init.body);
      fetchCalls.push([url, body]);
      if (url === '/api/extensions/update') return { status: 200, ok: true, json: async () => ({ isUpToDate: true }) };
      if (body.extensionName === '/forbidden-ext') return { status: 403, ok: false };
      if (body.extensionName === '/fail-ext') return { status: 500, ok: false };
      return { status: 200, ok: true };
    },
  };
  const port = {
    context: () => ({ getRequestHeaders: () => ({ 'X-CSRF': '1' }) }),
    runExtensionUpdateHook: async () => {},
    importHostModule: async path => {
      if (path === 'script.js') return { saveSettings: async () => { saveCalls++; } };
      if (path === 'scripts/extensions/third-party/ok-ext/index.js') return { onDelete: async () => { hookCalls++; } };
    },
  };
  const host = { win, port, isGlobal: id => id.includes('forbidden') };

  await updateAll(host, [{ id: 'third-party/ok-ext', label: 'A', manifest: {} }], { scope: 'selected' });
  assert.equal(toasts[0][1], '正在更新所选 1 个扩展，完成后会显示结果。');
  assert.equal(toasts.at(-1)[1], '所选扩展均已是最新版本。');

  toasts.length = 0;
  const res = await uninstallExtensions(host, [
    { id: 'third-party/ok-ext', label: 'A', manifest: { js: 'index.js', hooks: { delete: 'onDelete' } } },
    { id: 'third-party/forbidden-ext', label: 'B', manifest: {} },
    { id: 'third-party/fail-ext', label: 'C', manifest: {} },
  ], { reloadDelay: 0 });
  assert.deepEqual(res, { deleted: ['A'], forbidden: ['B'], failed: ['C'] });
  assert.equal(hookCalls, 1);
  assert.equal(saveCalls, 1);
  assert.equal(reloadCalls, 1, 'reloads only once after full batch');
  assert.ok(toasts.some(t => t[0] === 'ok' && t[1].includes('已卸载 1 个扩展')));
  assert.ok(toasts.some(t => t[0] === 'warn' && t[1].includes('只有管理员')));
  assert.ok(toasts.some(t => t[0] === 'err' && t[1].includes('未能卸载')));
});
