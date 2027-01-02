// src/drawers 的测试：角色页、偏好设置页和路由。
import test from 'node:test';
import assert from 'node:assert/strict';

import { createFakeDom } from './fake-dom.mjs';
import { createPrefs } from '../../src/core/prefs.js';
import { createPageKit } from '../../src/drawers/pages/page-kit.js';
import { mountCharacter } from '../../src/drawers/pages/character.js';
import { mountPreferences } from '../../src/drawers/pages/preferences.js';
import { mountWorld } from '../../src/drawers/pages/world.js';
import { mountBackground } from '../../src/drawers/pages/background.js';
import { updateAll, updatingAll } from '../../src/drawers/extension-updates.js';
import * as routes from '../../src/drawers/routes.js';
import { createDrawerHost } from '../../src/shell/drawer-host.js';
import { createNativePort } from '../../src/host/native-port.js';

test('ST 1.14 background: switch between native lists and restore them on close', () => {
  const {doc, win} = createFakeDom();
  win.getComputedStyle = () => ({ getPropertyValue: () => '0' });
  const panel = doc.createElement('div'), root = doc.createElement('div');
  doc.body.append(panel);
  panel.append(root);
  const nodes = ['background_fitting','bg-filter','bg_thumb_zoom_in','bg_thumb_zoom_out','bg_menu_content','bg_chat_hint','bg_custom_content'].map(id => {
    const node = doc.createElement('div');
    node.id = id;
    panel.append(node);
    return node;
  });
  const kit = createPageKit({ doc, win, panel, root, prefs: createPrefs(win), menu: { close() {} } });
  mountBackground(kit);
  const tabs = root.querySelectorAll('.r6tab');
  assert.equal(tabs.length, 2);
  const [global, hint, chat] = nodes.slice(-3);
  assert.equal(chat.parentElement.hidden, true);
  tabs[1].click();
  assert.equal(global.parentElement.hidden, true);
  assert.equal(chat.parentElement.hidden, false);
  assert.equal(hint.parentElement, chat.parentElement);
  kit.reset();
  for (const node of nodes) assert.ok(node.parentElement === panel);
});

test('character page Bug 4 & Bug 15: borrows/restores #tagList and enforces spoiler-free masking on desktop and mobile', () => {
  function runCase({ phone, spoilerSetting = false }) {
    const { doc, win } = createFakeDom({ mode: phone ? 'mobile' : 'desktop' });
    const panel = doc.createElement('div');
    panel.id = 'right-nav-panel';

    // Put a group block BEFORE character block to ensure .tags_view does not bind to group's button
    const groupBlock = doc.createElement('div');
    groupBlock.id = 'rm_group_chats_block';
    const groupTagsView = doc.createElement('button');
    groupTagsView.className = 'tags_view';
    groupBlock.append(groupTagsView);

    const chBlock = doc.createElement('div');
    chBlock.id = 'rm_ch_create_block';
    const form = doc.createElement('form');
    form.id = 'form_create';
    form.setAttribute('actiontype', 'editcharacter');
    const pole = doc.createElement('input');
    pole.id = 'avatar_url_pole';
    pole.value = 'alice.png';

    const descWrap = doc.createElement('div');
    descWrap.id = 'descriptionWrapper';
    const expand1 = doc.createElement('button');
    expand1.className = 'editor_maximize';
    const desc = doc.createElement('textarea');
    desc.id = 'description_textarea';
    desc.value = 'TOP SECRET DESCRIPTION';
    descWrap.append(expand1, desc);

    const firstWrap = doc.createElement('div');
    firstWrap.id = 'firstMessageWrapper';
    const first = doc.createElement('textarea');
    first.id = 'firstmessage_textarea';
    first.value = 'TOP SECRET FIRST MESSAGE';
    const expand2 = doc.createElement('button');
    expand2.className = 'editor_maximize';
    firstWrap.append(expand2, first);

    const counters = ['description_textarea', 'firstmessage_textarea'].map(id => {
      const counter = doc.createElement('span');
      counter.setAttribute('data-token-counter', id);
      return counter;
    });
    const favorite = doc.createElement('div');
    favorite.id = 'favorite_button';

    const tagInput = doc.createElement('input');
    tagInput.id = 'tagInput';
    const charTagsView = doc.createElement('button');
    charTagsView.className = 'tags_view';
    const tagList = doc.createElement('div');
    tagList.id = 'tagList';

    form.append(pole, favorite, descWrap, firstWrap, ...counters);
    chBlock.append(form, tagInput, charTagsView, tagList);
    panel.append(groupBlock, chBlock);
    doc.body.append(panel);

    const root = doc.createElement('div');
    panel.append(root);
    const ctx = {
      characterId: 0,
      groupId: null,
      characters: [{ name: 'Alice', avatar: 'alice.png', data: {} }],
      chatMetadata: {},
      powerUserSettings: { spoiler_free_mode: spoilerSetting },
    };
    const menus = {};
    const kit = createPageKit({
      doc, win, panel, phone, root,
      port: { avatarUrl: () => '', context: () => ctx },
      menu: { close() {}, open: (_, label, items) => { menus[label] = items(); } },
    });

    mountCharacter(kit);
    return { doc, kit, menus, root, chBlock, groupBlock, tagList, charTagsView, groupTagsView, desc, first };
  }

  // Desktop with spoiler_free_mode = true
  {
    const s = runCase({ phone: false, spoilerSetting: true });
    // Bug 4: #tagList borrowed and character's .tags_view chosen (not group's)
    assert.equal(s.root.contains(s.tagList), true);
    assert.equal(s.root.contains(s.charTagsView), true);
    assert.equal(s.groupBlock.contains(s.groupTagsView), true);

    // Bug 15 desktop masking
    assert.equal(s.desc.hidden, true);
    assert.equal(s.first.hidden, true);
    const reveals = s.root.querySelectorAll('.c87-excerpt');
    assert.equal(reveals.length, 2);
    assert.equal(reveals[0].textContent, '已开启无剧透模式 · 点击显示');

    // Expand button is hidden until revealed
    const expandBtn = s.root.querySelector('.c125-simple-action');
    assert.ok(expandBtn);
    assert.equal(expandBtn.hidden, true);

    reveals[0].click();
    assert.equal(s.desc.hidden, false);
    assert.equal(reveals[0].hidden, true);
    assert.equal(expandBtn.hidden, false);
    assert.equal(s.desc._focused, true);

    s.kit.reset();
    assert.equal(s.desc.hidden, false);
    assert.equal(s.first.hidden, false);
    assert.equal(s.chBlock.contains(s.tagList), true);
  }

  // Mobile with spoiler_free_mode = true masks preview text without leaking n.value
  {
    const s = runCase({ phone: true, spoilerSetting: true });
    assert.equal(s.desc.hidden, true);
    const previews = s.root.querySelectorAll('.c87-excerpt');
    assert.equal(previews[0].textContent, '已隐藏 · 点击显示');
    assert.equal(previews[0].textContent.includes('TOP SECRET'), false);
    previews[0].click();
    assert.equal(s.desc.hidden, false);
    s.kit.reset();
    assert.equal(s.desc.hidden, false);
  }

  // Desktop with spoiler_free_mode = false leaves textareas directly visible
  {
    const s = runCase({ phone: false, spoilerSetting: false });
    assert.equal(s.desc.hidden, false);
    assert.equal(s.first.hidden, false);
    assert.equal(s.root.querySelectorAll('.c87-excerpt').length, 0);

    // 导出直接点格式，不经过会跑到屏幕左上角的原生小框
    const exported = [];
    for (const format of ['png', 'json']) {
      const item = s.doc.createElement('div');
      item.className = 'export_format';
      item.setAttribute('data-format', format);
      item.addEventListener('click', () => exported.push(format));
      s.doc.body.append(item);
    }
    for (const id of ['import_character_info', 'convert_to_persona', 'character_source', 'replace_update', 'import_tags', 'set_as_assistant']) {
      const option = s.doc.createElement('option');
      option.id = id;
      s.doc.body.append(option);
    }
    s.root.querySelector('.r6more').click();
    for (const item of s.menus['角色操作'].filter(item => item?.label.startsWith('导出'))) item.run();
    assert.deepEqual(exported, ['png', 'json']);
    s.kit.reset();
  }
});

test('preferences page: every registered field gets a control, including ones added later', () => {
  const ALL_CATEGORIES = ['外观', '界面', 'Clawd', '消息', '聊天', '角色', '高级', '账户和语言'];
  const buildStock = doc => {
    const ids = [
      'themes', 'color-picker-block', 'ui_preset_import_button', 'ui_preset_export_button',
      'ui-preset-update-button', 'ui-preset-save-button', 'ui-preset-delete-button',
      'smooth_streaming_control', 'smooth_streaming_no_think_control', 'smooth_streaming_speed_control',
      'UI-language-block', 'account_controls', 'version_display', 'tauritavern_settings',
    ];
    const nodes = ids.map(id => { const n = doc.createElement('div'); n.id = id; return n; });
    const names = ['themeToggles', 'AvatarAndChatDisplay', 'FontBlurChatWidthBlock', 'CharacterHandlingToggles', 'ChatMessageHandlingToggles', 'MiscellaneousToggles', 'STscriptToggles', 'AutoCompleteToggle'];
    for (const nm of names) {
      const box = doc.createElement('div');
      box.setAttribute('name', nm);
      const item = doc.createElement('label');
      item.textContent = nm;
      box.append(item);
      nodes.push(box);
    }
    const control = id => { const n = doc.createElement('input'); n.id = id; const wrap = doc.createElement('div'); wrap.append(n); return wrap; };
    const named = name => nodes.find(n => n.getAttribute('name') === name);
    named('themeToggles').append(...['zoomed_avatar_magnification', 'hotswapEnabled', 'hideChatAvatarsEnabled', 'tmpUnknown'].map(control));
    named('FontBlurChatWidthBlock').append(...['chat_width_slider', 'font_scale'].map(control));
    const pair = doc.createElement('div');
    pair.append(control('chat_truncation'), control('streaming_fps'));
    named('ChatMessageHandlingToggles').append(pair);
    return nodes;
  };

  for (const phone of [false, true]) {
    const { doc, win } = createFakeDom({ mode: phone ? 'mobile' : 'desktop' });
    win.getComputedStyle = () => ({ getPropertyValue: () => '#112233' });
    let styleChanged, frame;
    win.MutationObserver = class {
      constructor(fn) { this.fn = fn; }
      observe(node, opts) {
        if (node === doc.documentElement && opts.attributes && (!opts.attributeFilter || opts.attributeFilter.includes('style'))) styleChanged = this.fn;
      }
      disconnect() {}
    };
    win.requestAnimationFrame = fn => { frame = fn; return 1; };
    const prefs = createPrefs(win);
    const coreGroups = prefs.groups();

    const extend = (id, row, deps = {}) => {
      const group = prefs.groups().find(g => g.id === id);
      const fields = group.fields.map(f => [f.key, f.label, f.default, f.type, f]);
      prefs.registerGroup(id, { ...group, fields: [...fields, row], deps: { ...group.deps, ...deps } });
    };
    extend('appearance', ['tmpLook', '临时外观项', false], { tmpLook: s => s.theme === 'night' });
    extend('components', ['tmpFlag', '临时组件开关', false], { tmpFlag: s => s.genTimer });
    extend('components', ['tmpSize', '临时组件选项', 'a', [['a', '甲'], ['b', '乙']]]);
    prefs.registerGroup('tmp-group', {
      label: '临时分组', order: 90,
      fields: [['tmpOn', '临时分组开关', true], ['tmpText', '临时分组文本', '', 'text']],
      deps: { tmpText: s => s.tmpOn },
    });
    prefs.registerGroup('tmp-theme', {
      label: '临时主题', order: 80,
      theme: [{ key: 'tmpTheme', label: '雪夜' }],
      fields: [['tmpTheme', '雪夜主题', false], ['tmpSnow', '启用雪花', true], ['tmpGlow', '微光', false], ['tmpDress', '临时换装', false, null, { costume: true }]],
      deps: { tmpGlow: s => s.tmpSnow, tmpDress: s => s.tmpTheme },
    });

    const panel = doc.createElement('div');
    const nav = doc.createElement('nav');
    const navItem = doc.createElement('button');
    navItem.dataset.path = 'preferences';
    nav.append(navItem);
    const root = doc.createElement('div');
    panel.append(nav, root, ...buildStock(doc));
    doc.body.append(panel);

    const writes = [];
    const kit = createPageKit({ doc, win, panel, nav, root, phone, prefs, changePref: key => writes.push(key), menu: { close() {} } });
    mountPreferences(kit);

    const openPage = name => {
      if (!phone) {
        const btn = nav.querySelectorAll('.r6subnav button').find(b => b.textContent === name);
        assert.ok(btn, `desktop nav has ${name}`);
        btn.click();
      } else {
        const sel = root.querySelector('.r6prefsel select');
        assert.ok(sel, `mobile select present before switching to ${name}`);
        const opt = sel.querySelectorAll('option').find(o => o.textContent === name);
        assert.ok(opt, `mobile select has ${name}`);
        if (sel.value !== opt.value) {
          sel.value = opt.value;
          sel.dispatchEvent({ type: 'change' });
        }
      }
      assert.equal(root.querySelector('.c113-pref-title')?.textContent, name, `${phone ? 'mobile' : 'desktop'} title is ${name}`);
    };

    // 遍历全部 8 个分类，统计每个设置项实际被绘制的次数（既不能漏画，也不能画两次）。
    const totalCounts = new Map();
    const pages = {};
    for (const name of ALL_CATEGORIES) {
      openPage(name);
      writes.length = 0;
      for (const node of root.querySelectorAll('.r6cols input, .r6cols select')) {
        if (node.type !== 'file') node.dispatchEvent({ type: 'change' });
      }
      if (phone) {
        for (const sw of root.querySelectorAll('.r6cols button.c173-quote-switch')) {
          sw.click();
          sw.click(); // 恢复初始 aria-checked，仅记作 1 个控件
          writes.pop();
        }
      }
      const pageCounts = new Map();
      for (const key of writes) {
        pageCounts.set(key, (pageCounts.get(key) || 0) + 1);
        totalCounts.set(key, (totalCounts.get(key) || 0) + 1);
      }
      pages[name] = pageCounts;
    }

    const modeTag = phone ? 'mobile' : 'desktop';
    for (const group of coreGroups) {
      for (const { key } of group.fields) {
        const expected = group.id === 'background' ? 0 : 1;
        assert.equal(totalCounts.get(key) || 0, expected, `${modeTag} ${group.id}.${key} rendered count`);
      }
    }
    for (const key of ['tmpLook', 'tmpTheme', 'tmpSnow', 'tmpGlow']) {
      assert.equal(pages['外观'].get(key) || 0, 1, `${modeTag} 外观.${key} once`);
      assert.equal(totalCounts.get(key) || 0, 1, `${modeTag} total.${key} once`);
    }
    for (const [key, page] of [['tmpDress', 'Clawd'], ['tmpFlag', '消息'], ['tmpSize', '消息'], ['tmpOn', '界面'], ['tmpText', '界面']]) {
      assert.equal(pages[page].get(key) || 0, 1, `${modeTag} ${page}.${key} once`);
      assert.equal(totalCounts.get(key) || 0, 1, `${modeTag} total.${key} once`);
    }
    // 酒馆原生项：认识的进指定页，不认识的（酒馆或扩展新增）进“高级”，每项只出现一次。
    for (const [id, page] of [['zoomed_avatar_magnification', '消息'], ['hotswapEnabled', '角色'], ['chat_truncation', '聊天'], ['streaming_fps', '消息'], ['font_scale', '界面'], ['tauritavern_settings', '高级'], ['tmpUnknown', '高级']]) {
      const seen = ALL_CATEGORIES.filter(name => { openPage(name); return root.querySelector('#' + id); });
      assert.deepEqual(seen, [page], `${modeTag} native ${id}`);
    }
    // “页面宽度”已由拖动输入框边缘代替，任何一页都不出现，也不落进“高级”的“其他”。
    assert.deepEqual(ALL_CATEGORIES.filter(name => { openPage(name); return root.querySelector('#chat_width_slider'); }), [], `${modeTag} chat_width_slider`);
    openPage('外观');
    assert.ok(!root.querySelector('#hideChatAvatarsEnabled'), `${modeTag} replaced native toggle stays out`);

    const control = label => root.querySelectorAll('input, select, button[role=switch]').find(n => n.getAttribute('aria-label') === label);
    openPage('外观');
    // 主题自带选项与依赖显隐 + 从别处改动时的反向同步
    const themeSel = control('主题');
    assert.ok(themeSel.querySelectorAll('option').some(o => o.value === 'tmpTheme' && o.textContent === '雪夜'), `${modeTag} theme pack option`);
    const snowRow = control('启用雪花').closest('.r6row');
    const glowRow = control('微光').closest('.r6row');
    assert.equal(snowRow.hidden, true, `${modeTag} theme field hidden when pack off`);
    const packCard = root.querySelectorAll('h3').find(n => n.textContent === '临时主题').parentElement;
    assert.equal(packCard.hidden, true, `${modeTag} theme card hidden when pack off`);
    assert.equal(glowRow.hidden, true, `${modeTag} nested theme dep hidden when pack off`);
    prefs.set('tmpTheme', true);
    assert.equal(themeSel.value, 'tmpTheme', `${modeTag} reverse sync theme select`);
    assert.equal(snowRow.hidden, false, `${modeTag} theme field visible when pack on`);
    assert.equal(packCard.hidden, false, `${modeTag} theme card visible when pack on`);
    assert.equal(glowRow.hidden, false, `${modeTag} nested theme dep visible when pack & snow on`);
    prefs.set('tmpSnow', false);
    assert.equal(control('启用雪花').checked, false, `${modeTag} reverse sync theme checkbox`);
    assert.equal(glowRow.hidden, true, `${modeTag} nested theme dep reacts to snow off`);
    prefs.set('tmpTheme', false);
    assert.equal(snowRow.hidden, true, `${modeTag} theme field hides again`);

    const look = control('临时外观项').closest('.r6row');
    assert.equal(look.hidden, true);
    prefs.set('theme', 'night');
    assert.equal(look.hidden, false, `${modeTag} appearance deps`);

    prefs.set('reading-face', 'serif');
    assert.equal(control('正文字体').value, 'serif', `${modeTag} reverse sync reading-face`);
    prefs.set('reading-weight', '600');
    assert.equal(control('文字粗细').value, '600', `${modeTag} reverse sync reading-weight`);
    prefs.set('weightScope', 'all');
    assert.equal(control('作用范围').value, 'all', `${modeTag} reverse sync weightScope`);
    const quoteCtl = control('引号内文字变色');
    const nextQuote = !prefs.get('quote-tone');
    prefs.set('quote-tone', nextQuote);
    if (phone) {
      assert.equal(quoteCtl.classList.contains('c173-quote-switch'), true, 'mobile quote uses button switch');
      assert.equal(quoteCtl.getAttribute('aria-checked'), String(nextQuote), 'mobile reverse sync quote-tone');
    } else {
      assert.equal(quoteCtl.checked, nextQuote, 'desktop reverse sync quote-tone');
    }

    openPage('消息');
    const flag = control('临时组件开关').closest('label');
    assert.equal(flag.hidden, true);
    prefs.set('genTimer', true);
    assert.equal(flag.hidden, false, `${modeTag} components deps`);
    prefs.set('tmpFlag', true);
    assert.equal(control('临时组件开关').checked, true, `${modeTag} reverse sync tmpFlag`);
    prefs.set('tmpSize', 'b');
    assert.equal(control('临时组件选项').value, 'b', `${modeTag} reverse sync tmpSize`);

    openPage('界面');
    assert.ok(root.querySelectorAll('h3').some(n => n.textContent === '临时分组'), `${modeTag} unknown group has its own card`);
    const text = control('临时分组文本').closest('.r6row');
    assert.equal(text.hidden, false);
    prefs.set('tmpOn', false);
    assert.equal(text.hidden, true, `${modeTag} unknown group deps`);

    openPage('Clawd');
    const dress = control('临时换装').closest('.r6row');
    assert.equal(dress.hidden, true, `${modeTag} theme costume hidden when pack off`);
    prefs.set('tmpTheme', true);
    assert.equal(dress.hidden, false, `${modeTag} theme costume shown when pack on`);
    const nextClawd = !prefs.get('clawd');
    prefs.set('clawd', nextClawd);
    assert.equal(control('显示 Clawd').checked, nextClawd, `${modeTag} reverse sync clawd`);

    const search = control('搜索偏好设置');
    const hits = value => {
      search.value = value;
      search.dispatchEvent({ type: 'input' });
      return root.querySelectorAll('.c129-pref-result button').map(b => b.children.length ? b.children.map(c => c.textContent).join('') : b.textContent);
    };
    assert.deepEqual(hits('临时外观项'), ['外观 · 风格']);
    assert.deepEqual(hits('雪夜'), ['外观 · 风格', '外观 · 临时主题']);
    assert.deepEqual(hits('启用雪花'), ['外观 · 临时主题']);
    assert.deepEqual(hits('临时换装'), ['Clawd · 节日换装']);
    for (const word of ['临时分组', '临时分组文本']) assert.deepEqual(hits(word), ['界面 · 临时分组'], `${modeTag} ${word}`);
    assert.deepEqual(hits('临时组件选项'), ['消息 · 消息信息'], `${modeTag} component search`);

    // 实时取色预览 + 单项恢复默认
    openPage('外观');
    const bgPicker = control('页面');
    const bgCell = bgPicker.closest('.c192-color-item');
    prefs.set('tint-bg', '#abcdef');
    frame();
    frame = null;
    bgPicker.value = '#123456';
    bgPicker.dispatchEvent({ type: 'input' });
    styleChanged?.();
    frame?.();
    assert.equal(bgPicker.value, '#123456', '下一帧不能用已保存的旧色覆盖预览');
    assert.equal(doc.documentElement.style.getPropertyValue('--user-bg'), '#123456', `${modeTag} live color preview on input`);
    assert.equal(bgCell.hasAttribute('data-cwn-dirty'), true, `${modeTag} dirty marker shown`);
    writes.length = 0;
    bgCell.querySelector('.c192-color-reset-one').click();
    assert.equal(doc.documentElement.style.getPropertyValue('--user-bg'), '', `${modeTag} single color reset clears user var`);
    assert.ok(writes.includes('tint-bg'), `${modeTag} single color reset persists empty tint`);

    // 5 档字重离散切换
    const weightBtns = root.querySelectorAll('.cwn-weight-seg button');
    assert.deepEqual(weightBtns.map(b => b.textContent), ['300', '400', '500', '600', '700']);
    writes.length = 0;
    weightBtns[3].click();
    assert.equal(control('文字粗细').value, '600', `${modeTag} 5-step weight button updates value`);
    assert.ok(writes.includes('reading-weight'), `${modeTag} 5-step weight button persists`);
    kit.reset();
  }
});

test('routes: exports only hostActions returning { scope, reveal } without dead code', () => {
  assert.equal('mountHostCommands' in routes, false);
  assert.deepEqual(Object.keys(routes), ['hostActions']);

  let wentTo = null;
  const { doc, win } = createFakeDom();
  const actions = routes.hostActions({
    doc, win,
    port: { context: () => ({ groupId: 'g-1' }) },
    panel: doc.createElement('div'),
    go: dest => { wentTo = dest; },
  });
  assert.deepEqual(Object.keys(actions).sort(), ['reveal', 'scope']);
  actions.scope('character');
  assert.equal(wentTo, 'characters');
});

test('更新全部扩展：单个失败不影响其他，结果合并提示，进行中不重复发起', async () => {
  const replies = { '/a': [200, { isUpToDate: false }], '/b': [200, { isUpToDate: true }], '/c': [403], '/d': [500], '/e': 'offline' };
  const sent = [], hooks = [], toasts = [];
  const toast = type => text => { toasts.push([type, text]); return type; };
  const host = {
    isGlobal: id => id === 'third-party/c',
    port: { context: () => ({ getRequestHeaders: () => ({}) }), runExtensionUpdateHook: async id => hooks.push(id) },
    win: {
      toastr: { info: toast('info'), success: toast('success'), warning: toast('warning'), error: toast('error'), clear: toast('clear') },
      fetch: async (_, { body }) => {
        const request = JSON.parse(body), reply = replies[request.extensionName];
        sent.push(request);
        if (reply === 'offline') throw new TypeError('offline');
        return { status: reply[0], ok: reply[0] === 200, json: async () => reply[1] };
      },
    },
  };
  const items = names => names.map(n => ({ id: 'third-party/' + n, label: n.toUpperCase() }));
  const warn = console.warn;
  console.warn = () => {};
  try {
    const first = updateAll(host, items(['a', 'b', 'c', 'd', 'e']));
    assert.equal(updatingAll(), true);
    await updateAll(host, items(['a']));
    await first;
  } finally { console.warn = warn; }
  assert.equal(updatingAll(), false);
  assert.equal(sent.length, 5);
  assert.deepEqual(sent.filter(r => r.global).map(r => r.extensionName), ['/c']);
  assert.deepEqual(hooks, ['third-party/a']);
  assert.deepEqual(toasts.slice(1), [
    ['clear', 'info'],
    ['success', '已更新 1 个扩展：A。刷新页面后生效。'],
    ['warning', '只有管理员可以更新这 1 个扩展：C。'],
    ['error', '未能更新 2 个扩展：D、E。请检查网络和安装方式后重试。'],
  ]);

  toasts.length = 0;
  await updateAll(host, items(['b']));
  assert.deepEqual(toasts.at(-1), ['success', '全部扩展已是最新版本。']);
});

test('preferences Clawd page: deps hide children when Clawd off, reset position syncs with clawdActions, conflict notice & preview update live', () => {
  const { doc, win } = createFakeDom({ mode: 'desktop' });
  const toasts = [];
  win.toastr = { info: msg => toasts.push(msg) };
  win.getComputedStyle = () => ({ getPropertyValue: () => '#112233' });
  win.MutationObserver = class { observe() {} disconnect() {} };
  const prefs = createPrefs(win);
  prefs.registerGroup('noel', {
    label: '圣诞主题', order: 15, theme: { key: 'noel', label: '圣诞' },
    fields: [
      ['noel', '启用平安夜来信', false],
      ['noelClawd', '圣诞 Clawd', 'santa', [['santa', '圣诞老人'], ['reindeer', '麋鹿'], ['tree', '小松树'], ['off', '不换装']], { costume: true }],
    ],
    deps: { noelClawd: s => s.noel },
  });
  prefs.registerGroup('lamp', {
    label: '灯主题', order: 16, theme: { key: 'lamp', label: '灯' },
    fields: [
      ['lamp', '启用', false],
      ['lampClawd', '灯 Clawd', 'hold', [['hold', '提灯'], ['off', '不换装']], { costume: true, preview: { hold: { label: '提灯', hat: '', pile: '<svg id="lamp"></svg>' } } }],
    ],
  });

  const panel = doc.createElement('div');
  const nav = doc.createElement('nav');
  const navItem = doc.createElement('button'); navItem.dataset.path = 'preferences';
  nav.append(navItem);
  const root = doc.createElement('div');
  const stockIds = ['themes', 'color-picker-block', 'ui_preset_import_button', 'ui_preset_export_button', 'ui-preset-update-button', 'ui-preset-save-button', 'ui-preset-delete-button'];
  panel.append(nav, root, ...stockIds.map(id => { const n = doc.createElement('div'); n.id = id; return n; }));
  doc.body.append(panel);

  let moved = true, resetCount = 0;
  const clawdActions = {
    isMoved: () => moved,
    resetPosition: () => { moved = false; resetCount++; return true; },
  };
  const kit = createPageKit({ doc, win, panel, nav, root, phone: false, prefs, changePref: prefs.set, clawdActions, menu: { close() {} } });
  mountPreferences(kit);

  nav.querySelectorAll('.r6subnav button').find(b => b.textContent === 'Clawd').click();
  assert.equal(root.querySelector('.c113-pref-title')?.textContent, 'Clawd');

  // 1. 还原默认按钮反映 isMoved 并在点击后复位
  const resetBtn = root.querySelectorAll('button').find(b => b.textContent === '还原默认');
  assert.ok(resetBtn, '存在 Clawd 位置还原默认按钮');
  assert.equal(resetBtn.disabled, false);
  resetBtn.click();
  assert.equal(resetCount, 1);
  assert.equal(resetBtn.disabled, true);
  assert.equal(toasts.at(-1), 'Clawd 已还原默认位置');

  // 2. 万圣节 + 圣诞同时开启时显示互斥提示，迷你预览切换装扮标签
  const [conflictNotice, noelHint] = root.querySelectorAll('.cwn-clawd-notice');
  const badge = root.querySelector('.cwn-clawd-preview-badge');
  assert.equal(conflictNotice.hidden, true);
  assert.equal(noelHint.hidden, false, '未开圣诞主题时展示圣诞入口轻提示');
  prefs.set('noel', true);
  assert.equal(noelHint.hidden, true);
  assert.ok(badge.textContent.includes('圣诞老人'), '开圣诞后预览切到圣诞老人');
  prefs.set('halloween', true);
  assert.equal(conflictNotice.hidden, false, '万圣节与圣诞同开时显示覆盖优先级提示');
  assert.ok(badge.textContent.includes('万圣节'), '预览实时反映万圣节优先');
  const pilePreview = root.querySelector('.cwn-clawd-preview-pile');
  const halloweenPile = pilePreview.innerHTML;
  prefs.set('decorations', false);
  assert.ok(badge.textContent.includes('万圣节'), '关闭装饰仍保留独立的万圣节换装');
  assert.equal(pilePreview.innerHTML, halloweenPile);
  prefs.set('halloween', false);
  assert.ok(badge.textContent.includes('普通装扮'));
  assert.notEqual(pilePreview.innerHTML, halloweenPile);
  prefs.set('decorations', true);
  assert.ok(badge.textContent.includes('圣诞老人'));
  prefs.set('noel', false);
  prefs.set('lamp', true);
  assert.ok(badge.textContent.includes('提灯'), '主题自带的预览优先');
  assert.equal(pilePreview.innerHTML, '<svg id="lamp"></svg>');
  assert.equal(noelHint.hidden, true);
  prefs.set('lamp', false);
  prefs.set('noel', true);

  // 3. 关闭显示 Clawd 后，子项、节日换装卡自动隐藏且预览显示关闭蒙层
  const holidayCard = root.querySelectorAll('.r6label').find(n => n.textContent === '节日换装').parentElement;
  const pileRow = root.querySelectorAll('input').find(n => n.getAttribute('aria-label') === '小 Clawd 堆叠').closest('.r6row');
  const offMask = root.querySelector('.cwn-clawd-preview-off');
  prefs.set('clawd', false);
  assert.equal(pileRow.hidden, true, '关闭显示 Clawd 时隐藏子开关');
  assert.equal(holidayCard.hidden, true, '关闭显示 Clawd 时隐藏节日换装卡片');
  assert.equal(offMask.hidden, false, '预览舞台显示已关闭提示');
  prefs.set('clawd', true);
  assert.equal(pileRow.hidden, false);
  assert.equal(holidayCard.hidden, false);
  assert.equal(offMask.hidden, true);
});

test('世界书：全局启用的排在两个列表前面，切换开关后立即重排', () => {
  const { doc, win } = createFakeDom();
  const panel = doc.createElement('div');
  const root = doc.createElement('div');
  const names = ['甲', '乙', '丙', '丁'];
  const select = (id, enabled = []) => {
    const node = doc.createElement('select');
    node.id = id;
    node.options = [{ value: '', textContent: '请选择' }, ...names.map((name, i) => ({ value: String(i), textContent: name, selected: enabled.includes(name) }))];
    Object.defineProperty(node, 'selectedOptions', { get: () => node.options.filter(o => o.selected) });
    return node;
  };
  const primary = select('world_info', ['丙']);
  const activation = doc.createElement('div');
  activation.id = 'wiActivationSettings';
  panel.append(primary, select('world_editor_select'), activation, root);
  doc.body.append(panel);
  const kit = createPageKit({
    doc, win, panel, phone: false, root, bridge: {}, menu: { close() {} },
    port: { context: () => ({ characters: [], chatMetadata: {} }) },
  });
  mountWorld(kit);

  const listbox = root.querySelector('details');
  listbox.open = true;
  listbox.dispatchEvent(new win.Event('toggle'));
  const switches = () => root.querySelectorAll('.c113-world-options label');
  const nameOf = label => label.querySelector('span').textContent;
  const switchNames = () => switches().map(nameOf).join('');
  const bookNames = () => root.querySelectorAll('.r6book').map(book => book.dataset.name).join('');
  const toggle = (name, checked) => {
    const tick = switches().find(label => nameOf(label) === name).querySelector('input');
    tick.checked = checked;
    tick.dispatchEvent(new win.Event('change'));
  };
  assert.deepEqual([switchNames(), bookNames()], ['丙甲乙丁', '丙甲乙丁']);
  toggle('丁', true);
  assert.deepEqual([switchNames(), bookNames()], ['丙丁甲乙', '丙丁甲乙']);
  toggle('丙', false);
  assert.deepEqual([switchNames(), bookNames()], ['丁甲乙丙', '丁甲乙丙'], '停用后回到原来的位置');
  assert.deepEqual(primary.selectedOptions.map(o => o.textContent), ['丁']);
  kit.reset();
});

test('luker: page-kit borrow() moves and restores .luker-select wrapper and preferences harvests .luker-us-shell cards', () => {
  const { doc, win } = createFakeDom();
  win.getComputedStyle = () => ({ getPropertyValue: () => '#112233' });
  const panel = doc.createElement('div');
  panel.id = 'user-settings-block';
  const hostOrigin = doc.createElement('div');
  const lukerWrap = doc.createElement('div');
  lukerWrap.className = 'luker-select';
  const themesSel = doc.createElement('select');
  themesSel.id = 'themes';
  themesSel.className = 'luker-select-native';
  const trigger = doc.createElement('button');
  trigger.className = 'luker-select-trigger';
  lukerWrap.append(themesSel, trigger);
  hostOrigin.append(lukerWrap);

  for (const id of ['ui_preset_import_button', 'ui_preset_export_button', 'ui-preset-update-button', 'ui-preset-save-button', 'ui-preset-delete-button']) {
    const b = doc.createElement('div');
    b.id = id;
    hostOrigin.append(b);
  }
  const palette = doc.createElement('div');
  palette.id = 'color-picker-block';
  hostOrigin.append(palette);

  const shell = doc.createElement('div');
  shell.id = 'user-settings-block-content';
  shell.className = 'luker-us-shell';
  const card = doc.createElement('div');
  card.className = 'luker-us-card';
  const makeRow = (id, envHidden = false) => {
    const r = doc.createElement('div');
    r.className = 'luker-us-row';
    if (envHidden) r.setAttribute('data-us-env-hidden', 'true');
    const inp = doc.createElement('input');
    inp.id = id;
    r.append(inp);
    return r;
  };
  const sendRow = makeRow('send_on_enter');
  const autoScrollTopRow = makeRow('auto_scroll_to_new_message_top');
  const replacedRow = makeRow('hideChatAvatarsEnabled');
  const hiddenEnvRow = makeRow('luker_mobile_keep_alive', true);
  card.append(sendRow, autoScrollTopRow, replacedRow, hiddenEnvRow);
  shell.append(card);

  const root = doc.createElement('div');
  const nav = doc.createElement('nav');
  const prefNav = doc.createElement('button');
  prefNav.dataset.path = 'preferences';
  nav.append(prefNav);
  panel.append(hostOrigin, shell, root);
  doc.body.append(nav, panel);

  const prefs = createPrefs(win);
  const kit = createPageKit({
    doc, win, panel, nav, phone: false, root, prefs, changePref: prefs.set,
    menu: { close() {} },
  });

  mountPreferences(kit);
  // Appearance tab borrowed the outer .luker-select wrapper (including trigger), not just hidden select
  assert.equal(root.contains(lukerWrap), true);
  assert.equal(root.contains(trigger), true);

  // Switch to 聊天 tab (index 4) and verify Luker rows were harvested
  const subTabs = nav.querySelectorAll('.r6subnav button');
  subTabs[4].click();
  assert.equal(root.contains(sendRow), true, 'send_on_enter harvested from Luker shell');
  assert.equal(root.contains(autoScrollTopRow), true, 'Luker auto_scroll_to_new_message_top placed in 聊天');
  assert.equal(root.contains(replacedRow), false, 'replaced hideChatAvatarsEnabled skipped');
  assert.equal(root.contains(hiddenEnvRow), false, 'env-hidden Luker setting skipped');

  kit.reset();
  assert.equal(hostOrigin.contains(lukerWrap), true, '.luker-select wrapper restored on reset');
  assert.equal(card.contains(sendRow), true, 'Luker setting row restored on reset');
});

function buildDrawerTestRig({ mode = 'desktop', loadBundle } = {}) {
  const { doc, win } = createFakeDom({ mode });
  win.getComputedStyle = () => ({ getPropertyValue: () => '0' });
  win.addEventListener = () => {};
  win.removeEventListener = () => {};
  win.visualViewport = { offsetLeft: 0, offsetTop: 0, width: 1024, height: 768, addEventListener() {}, removeEventListener() {} };

  const holder = doc.createElement('div');
  holder.id = 'top-settings-holder';
  const header = doc.createElement('header');
  const rail = doc.createElement('aside');
  const opener = doc.createElement('button');
  doc.body.append(holder, header, rail, opener);
  doc.activeElement = opener;

  const drawerDefs = [
    ['characters', 'rightNavHolder', 'right-nav-panel'],
    ['presets', 'ai-config-button', 'left-nav-panel'],
    ['api', 'sys-settings-button', 'rm_api_block'],
    ['preferences', 'user-settings-button', 'user-settings-block'],
    ['extensions', 'extensions-settings-button', 'rm_extensions_block'],
    ['world', 'WI-SP-button', 'WorldInfo'],
    ['formatting', 'advanced-formatting-button', 'AdvancedFormatting'],
    ['background', 'backgrounds-button', 'backgrounds-panel'],
    ['persona', 'persona-management-button', 'PersonaManagement'],
  ];
  const panels = {};
  for (const [key, wrapId, panelId] of drawerDefs) {
    const wrap = doc.createElement('div');
    wrap.id = wrapId;
    wrap.className = 'drawer';
    const toggle = doc.createElement('div');
    toggle.className = 'drawer-toggle';
    const icon = doc.createElement('div');
    icon.className = 'drawer-icon closedIcon';
    toggle.append(icon);
    const panel = doc.createElement('div');
    panel.id = panelId;
    panel.className = 'drawer-content closedDrawer';
    toggle.addEventListener('click', () => {
      const open = !panel.classList.contains('openDrawer');
      panel.classList.toggle('openDrawer', open);
      panel.classList.toggle('closedDrawer', !open);
      icon.classList.toggle('openIcon', open);
      icon.classList.toggle('closedIcon', !open);
    });
    wrap.append(toggle, panel);
    holder.append(wrap);
    panels[key] = panel;
  }

  for (const id of ['background_fitting', 'bg-filter', 'bg_thumb_zoom_in', 'bg_thumb_zoom_out', 'bg_menu_content', 'bg_chat_hint', 'bg_custom_content']) {
    const n = doc.createElement('div');
    n.id = id;
    panels.background.append(n);
  }

  const prefs = createPrefs(win);
  const port = createNativePort(doc, () => ({ characters: [], chatMetadata: {}, eventSource: { on() {}, removeListener() {} }, eventTypes: {} }));
  const changes = [];
  const host = createDrawerHost({
    doc, win, root: doc.documentElement, holder, header,
    getRail: () => rail,
    port, prefs,
    clawdActions: { isMoved: () => false, resetPosition: () => false },
    closeRail() {},
    onPanelChange: key => changes.push(key),
    loadBundle,
  });
  return { doc, win, holder, header, rail, opener, panels, prefs, port, host, changes };
}

test('drawer-host lazy loading: dynamic import opens background cleanly without unstyled flash, caches for synchronous reopen, and restores borrowed nodes', async () => {
  const { doc, holder, opener, panels, host } = buildDrawerTestRig();
  const bgNodes = ['background_fitting', 'bg_menu_content', 'bg_custom_content'].map(id => doc.getElementById(id));

  // 冷打开：import() 完成前不提前点开未修饰的原生面板（防闪烁）
  host.go('background');
  assert.equal(panels.background.classList.contains('openDrawer'), false, '动态 import 解析前不裸开原生抽屉');
  for (let i = 0; i < 6 && host.currentKey() !== 'background'; i++) await new Promise(r => setTimeout(r, 0));

  assert.equal(host.currentKey(), 'background');
  assert.equal(panels.background.dataset.cwnDrawer, 'background');
  assert.equal(panels.background.dataset.cwnLive, 'background');
  assert.ok(doc.querySelector('body>.cwn-preset-sidebar'), '左侧设置导航已挂载');
  assert.ok(doc.querySelector('body>.cwn-preset-backdrop'), '背景遮罩已挂载');
  assert.equal(holder.hasAttribute('data-cwn-modal-open'), true);

  // 关闭面板：同步收起、归还全部借用节点并还原焦点
  doc.activeElement = doc.body;
  opener._focused = false;
  host.go('background');
  assert.equal(host.currentKey(), null);
  assert.equal(doc.querySelector('body>.cwn-preset-sidebar'), null);
  assert.equal(doc.querySelector('body>.cwn-preset-backdrop'), null);
  assert.equal(panels.background.querySelector('.cwn-page-head'), null);
  for (const n of bgNodes) assert.equal(n.parentElement, panels.background, '借出的原生节点完整归还');
  assert.equal(opener._focused, true, '关闭后焦点还给触发按钮');

  // 二次打开：命中模块缓存，0 微任务同步秒开
  host.go('background');
  assert.equal(host.currentKey(), 'background', '模块缓存命中后同步完成挂载');
  host.dispose();
  assert.equal(host.currentKey(), null);
  assert.equal(doc.querySelector('body>.cwn-preset-sidebar'), null);
  assert.equal(holder.hasAttribute('data-cwn-native-open'), false);
});

test('drawer-host race conditions: cancel mid-import, rapid out-of-order switching, extensions/presets cleanup, and dispose() mid-flight', async () => {
  const pending = new Map();
  const mounted = [];
  const loadBundle = key => new Promise((resolve, reject) => {
    pending.set(key, { resolve, reject });
  });
  const makeBundle = key => {
    if (key === 'presets') {
      return {
        mountPresetPane: ({ doc, panel }) => {
          mounted.push('presets');
          const marker = doc.createElement('div');
          marker.className = 'test-preset-marker';
          panel.append(marker);
          return () => marker.remove();
        },
      };
    }
    return {
      mountLocalSettings: key === 'extensions' ? ({ doc, panel }) => {
        const box = doc.createElement('details');
        box.className = 'cwn-local-settings';
        panel.prepend(box);
        return () => box.remove();
      } : null,
      mountDrawerSurface: ({ doc, panel, key: k }) => {
        mounted.push(k);
        panel.dataset.cwnDrawer = k;
        const nav = doc.createElement('nav');
        nav.className = 'cwn-preset-sidebar';
        doc.body.append(nav);
        return () => { nav.remove(); delete panel.dataset.cwnDrawer; };
      },
    };
  };

  const { doc, holder, header, rail, panels, host } = buildDrawerTestRig({ loadBundle });

  // 1. import() 完成前再次点击同一面板 -> 干净取消，绝不迟到弹出
  host.go('preferences');
  host.go('preferences');
  pending.get('preferences').resolve(makeBundle('preferences'));
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(host.currentKey(), null, '加载中途取消后面板不弹出');
  assert.equal(panels.preferences.classList.contains('openDrawer'), false);
  assert.deepEqual(mounted, []);

  // 2. 连续快速切换 world -> extensions -> presets，且旧请求乱序晚到 -> 仅最终目标生效
  host.go('world');
  host.go('extensions');
  host.go('presets');
  pending.get('extensions').resolve(makeBundle('extensions'));
  pending.get('world').resolve(makeBundle('world'));
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(host.currentKey(), null, '过期的异步加载不得抢挂');
  assert.deepEqual(mounted, []);

  pending.get('presets').resolve(makeBundle('presets'));
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(host.currentKey(), 'presets');
  assert.deepEqual(mounted, ['presets']);
  assert.equal(header.hasAttribute('data-cwn-preset-overlay'), true);
  assert.equal(rail.hasAttribute('data-cwn-preset-overlay'), true);

  // 3. presets 已打开时切去尚未加载完的 api，中途关闭 presets -> api 到达后必须放弃
  host.go('api');
  host.go('presets'); // 关闭当前打开的 presets
  assert.equal(host.currentKey(), null);
  assert.equal(header.hasAttribute('data-cwn-preset-overlay'), false);
  pending.get('api').resolve(makeBundle('api'));
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(host.currentKey(), null, '关闭后晚到的切换请求必须丢弃');

  // 4. extensions 本地设置租约在切换与卸载时干净清理；dispose() 拦截在途加载
  host.go('extensions'); // 已在步骤 2 缓存，同步打开
  assert.equal(host.currentKey(), 'extensions');
  assert.ok(panels.extensions.querySelector('.cwn-local-settings'));

  host.go('formatting'); // 冷加载在途
  host.dispose();
  assert.equal(panels.extensions.querySelector('.cwn-local-settings'), null, 'dispose 清理本地设置节点');
  assert.equal(doc.querySelector('body>.cwn-preset-sidebar'), null, 'dispose 清理侧边导航');
  assert.equal(holder.hasAttribute('data-cwn-native-open'), false);

  pending.get('formatting').resolve(makeBundle('formatting'));
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(host.currentKey(), null, 'dispose 之后解析的模块绝不挂载');
  assert.equal(panels.formatting.classList.contains('openDrawer'), false);
});
