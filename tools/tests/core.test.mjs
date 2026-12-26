// src/core 的测试：设置中心、拖拽排序、图标和动效。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createPrefs, COLOR_LIST } from '../../src/core/prefs.js';
import * as routes from '../../src/drawers/routes.js';
import { mountDragSort } from '../../src/core/drag-sort.js';
import { ROUTE_FILES, routeIcon } from '../../src/core/route-icons.js';
import { icons } from '../../src/core/ui-icons.js';
import { fold, leave, slideMark } from '../../src/core/motion.js';
import { createStorage, createFakeDom } from './fake-dom.mjs';

test('prefs: cw3:* persistence, normalization, subscribe/unsubscribe', () => {
  const storage = createStorage();
  const prefs = createPrefs({ localStorage: storage });

  const events = [];
  const unsubKey = prefs.subscribe('theme', (k, v) => events.push(['key', k, v]));
  const unsubAll = prefs.subscribe('*', (k, v) => events.push(['all', k, v]));

  assert.equal(prefs.get('theme'), 'day');
  assert.equal(prefs.hasStored('theme'), false);

  assert.equal(prefs.set('theme', 'night'), true);
  assert.equal(prefs.get('theme'), 'night');
  assert.equal(storage.getItem('cw3:theme'), 'night');
  assert.equal(prefs.hasStored('theme'), true);
  assert.deepEqual(events, [['key', 'theme', 'night'], ['all', 'theme', 'night']]);

  // Setting same value is a no-op and does not fire subscribers
  assert.equal(prefs.set('theme', 'night'), false);
  assert.equal(events.length, 2);

  // Boolean serialization ('on'/'off') & numeric clamping
  assert.equal(prefs.set('genTimer', true), true);
  assert.equal(storage.getItem('cw3:genTimer'), 'on');
  assert.equal(prefs.set('opacity', 120), true);
  assert.equal(prefs.get('opacity'), '100');
  assert.equal(storage.getItem('cw3:opacity'), '100');

  // Unsubscribe stops further notifications
  unsubKey();
  unsubAll();
  const before = events.length;
  assert.equal(prefs.set('theme', 'auto'), true);
  assert.equal(events.length, before);
});

test('prefs: legacy claude-web:* fallback reads and cw3:* precedence', () => {
  const storage = createStorage({
    'claude-web:theme-auto': 'auto',
    'claude-web:composer-lines': '5',
    'claude-web:bg-transparent': 'on',
    'cw3:lines': '3',
  });
  const prefs = createPrefs({ localStorage: storage });
  assert.equal(prefs.get('theme'), 'auto');
  assert.equal(prefs.get('transparent'), true);
  // 旧的行数换算成像素，cw3:lines 优先于 claude-web:composer-lines
  assert.equal(prefs.get('composerHeight'), '83');
  assert.equal(createPrefs({ localStorage: createStorage({ 'claude-web:composer-lines': '5' }) }).get('composerHeight'), '128');
  assert.equal(createPrefs({ localStorage: createStorage({ 'cw3:lines': '1' }) }).get('composerHeight'), '');
  // 还原过默认高度后，旧的行数不能再冒出来
  prefs.set('composerHeight', '');
  assert.equal(createPrefs({ localStorage: storage }).get('composerHeight'), '');

  const nightLegacy = createPrefs({ localStorage: createStorage({ 'claude-web:variant': 'night' }) });
  assert.equal(nightLegacy.get('theme'), 'night');
});

test('prefs: registerGroup / unregisterGroup and resetColors', () => {
  const storage = createStorage();
  const prefs = createPrefs({ localStorage: storage });

  const unreg = prefs.registerGroup('custom-test', {
    label: '测试分组',
    order: 5,
    fields: [['customFlag', '开关', true]],
  });
  assert.equal(prefs.get('customFlag'), true);
  assert.equal(prefs.groups()[0].id, 'custom-test');
  assert.equal(prefs.set('customFlag', false), true);
  assert.equal(storage.getItem('cw3:customFlag'), 'off');

  unreg();
  assert.equal(prefs.groups().some(g => g.id === 'custom-test'), false);

  // resetColors clears all COLOR_LIST tint-* entries
  prefs.set('tint-bg', '#112233');
  prefs.set('tint-accent', '#abcdef');
  assert.equal(prefs.get('tint-bg'), '#112233');
  assert.equal(prefs.get('tint-accent'), '#abcdef');
  // Invalid hex color normalizes to ''
  prefs.set('tint-ink', 'not-a-color');
  assert.equal(prefs.get('tint-ink'), '');

  prefs.resetColors();
  for (const [k] of COLOR_LIST) {
    assert.equal(prefs.get('tint-' + k), '');
  }
});

test('drag-sort: a row stays in its group, and the list scrolls while the row is held at an edge', () => {
  const { doc, win } = createFakeDom(), frames = [], log = [];
  win.requestAnimationFrame = fn => frames.push(fn);
  const mk = parent => { const node = doc.createElement('div'); parent.append(node); return node; };
  const scroller = mk(doc.body), head = mk(scroller), list = mk(scroller), [first, second] = [mk(list), mk(list)];
  const rows = [first, first, first, second].map((group, i) => {
    const row = mk(group), grip = doc.createElement('button'); row.id = 'r' + i; grip.className = 'cwn-sort-grip'; row.append(grip); return row;
  });
  scroller.scrollTop = 0;
  scroller.getBoundingClientRect = () => ({ top: 0, bottom: 400, height: 400 });
  head.getBoundingClientRect = () => ({ top: 0, bottom: 50, height: 50 });
  const place = node => ({ top: 100 + 40 * [...first.children, ...second.children].indexOf(node), height: 40 });
  rows.forEach(row => { row.getBoundingClientRect = () => place(row); });
  list.setPointerCapture = () => {};
  mountDragSort({ win, list, scroller, head, groups: row => [row.parentElement], commit: () => log.push('commit'), cancel: () => log.push('cancel'), openMenu() {}, closeMenu() {} });
  const pointer = (type, target, clientY) => target.dispatchEvent({ type, target, clientY, pointerId: 1, button: 0, buttons: 1 });
  const ids = group => group.children.map(node => node.id);

  pointer('pointerdown', rows[0].children[0], 120);
  pointer('pointermove', list, 390);
  assert.deepEqual([ids(first), ids(second)], [['r1', 'r2', 'r0'], ['r3']], 'the row never leaves its own group');
  frames.shift()();
  assert.ok(scroller.scrollTop > 0, 'held near the bottom edge, the list scrolls down');
  const down = scroller.scrollTop;
  pointer('pointermove', list, 60);
  frames.shift()();
  assert.ok(scroller.scrollTop < down, 'held under the sticky head, it scrolls back up');
  pointer('pointerup', list, 60);
  frames.shift()();
  assert.equal(frames.length, 0, 'scrolling stops with the drag');
  assert.deepEqual(log, ['commit']);
});

test('route-icons: every route icon file exists and routes without a file fall back to a glyph', () => {
  const { doc } = createFakeDom();
  for (const key of Object.keys(ROUTE_FILES)) {
    const icon = routeIcon(doc, key);
    assert.equal(icon.dataset.cwnRoute, key);
    assert.ok(fs.existsSync(new URL(icon.src)), key);
  }
  assert.match(routeIcon(doc, 'persona').innerHTML, /^<svg/);
});

test('ui-icons: every referenced UI icon name exists', () => {
  const used = [];
  const walk = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) {
        const src = fs.readFileSync(full, 'utf8');
        if (!src.includes('ui-icons.js')) continue;
        for (const m of src.matchAll(/(?<![-/\w])icons\.(\w+)/g)) if (m[1] !== 'js') used.push(m[1]);
        for (const m of src.matchAll(/\bcard\(\w+,'[^']+','(\w+)'/g)) used.push(m[1]);
      }
    }
  };
  walk(fileURLToPath(new URL('../../src', import.meta.url)));
  assert.ok(used.length);
  assert.deepEqual(used.filter(key => !icons[key]), []);
});

test('motion: leave and slideMark respect the shared duration and never strand a node', async () => {
  const make = (duration) => {
    const calls = [];
    let finish;
    const node = {
      calls,
      removed: 0,
      finish: () => finish(),
      remove() { this.removed++; },
      getBoundingClientRect: () => ({ left: 10, top: 0, width: 20, height: 10 }),
      ownerDocument: { defaultView: { getComputedStyle: () => ({ getPropertyValue: (k) => ({ '--cwn-dur': duration, '--cwn-dur-fast': duration === '0ms' ? '0ms' : '120ms' }[k] ?? 'ease') }) } },
      animate(frames, options) {
        calls.push(options);
        return { finished: new Promise((resolve) => { finish = resolve; }) };
      },
    };
    return node;
  };

  const moving = make('200ms');
  leave(moving);
  assert.equal(moving.inert, true, '淡出期间不能再响应点击');
  assert.equal(moving.removed, 0);
  assert.equal(moving.calls[0].duration, 200);
  moving.finish();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(moving.removed, 1);

  const reduced = make('0ms');
  leave(reduced);
  assert.equal(reduced.calls.length, 0, '减弱动态效果时不播放');
  assert.equal(reduced.removed, 1);

  const tab = make('200ms');
  slideMark(undefined, tab);
  slideMark(tab, tab);
  assert.equal(tab.calls.length, 0, '首次显示和点当前项不播放');
  slideMark(make('200ms'), tab);
  assert.equal(tab.calls[0].pseudoElement, '::before');
  assert.equal(tab.calls[0].duration, 120, '切换选中项用快档');
});

test('motion: fold switches state at once, resumes from the current height and cleans up', async () => {
  const make = (duration) => {
    const styles = { rowGap: '2px', getPropertyValue: (k) => (k === '--cwn-dur' ? duration : 'ease') };
    const attrs = new Set();
    let live = null;
    return {
      calls: [], attrs, hidden: true, parentElement: {},
      ownerDocument: { defaultView: { getComputedStyle: () => styles } },
      get offsetHeight() { return live ? live.height : this.hidden ? 0 : 80; },
      toggleAttribute: (name, on) => (on ? attrs.add(name) : attrs.delete(name)),
      removeAttribute: (name) => attrs.delete(name),
      getAnimations: () => (live ? [live] : []),
      animate(frames) {
        this.calls.push(frames);
        const run = { height: parseFloat(frames[0].height) };
        run.finished = new Promise((resolve, reject) => {
          run.cancel = () => { live = null; reject(new Error('cancelled')); };
          run.finish = () => { live = null; resolve(); };
        });
        live = run;
        return run;
      },
    };
  };
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  const list = make('200ms');
  fold(list, true);
  assert.equal(list.hidden, false);
  assert.deepEqual(list.calls[0].map((f) => [f.height, f.marginTop, f.opacity]), [['0px', '-2px', 0], ['80px', '0px', 1]]);

  list.getAnimations()[0].height = 20;
  fold(list, false);
  await settle();
  assert.equal(list.hidden, true, '状态立即切换，不等动画');
  assert.deepEqual(list.calls[1].map((f) => [f.height, f.marginTop, f.opacity]), [['20px', '-1.5px', 0.25], ['0px', '-2px', 0]], '中途反向从当前高度接着走');
  assert.ok(list.attrs.has('data-cwn-folding'), '被打断的那段动画不能提前收尾');
  list.getAnimations()[0].finish();
  await settle();
  assert.equal(list.attrs.size, 0, '收完后清掉标记');
  assert.equal(list.hidden, true, '收完后仍然隐藏');

  const reduced = make('0ms');
  fold(reduced, true);
  assert.equal(reduced.hidden, false);
  assert.equal(reduced.calls.length + reduced.attrs.size, 0, '减弱动态效果时直接到位');
});
