// src/clawd 的测试：本体、节奏、滚动和指针交互。
import test from 'node:test';
import assert from 'node:assert/strict';

import { createFakeDom } from './fake-dom.mjs';
import { bindRhythm } from '../../src/clawd/clawd-rhythm.js';
import { createAmbient } from '../../src/clawd/clawd-ambient.js';
import { createClawdScroll } from '../../src/clawd/clawd-scroll.js';
import { mountClawd } from '../../src/clawd/clawd.js';

test('Clawd reacts once per IME commit, skips deletion and reads the last pasted mark', () => {
  const textarea = { value: '' }, events = {}, clips = [];
  const rhythm = bindRhythm({
    textarea, flex: {}, win: { performance, clearTimeout() {} }, port: { subscribe: () => () => {} },
    active: () => true, writing: () => false,
    listen: (_, name, fn) => { events[name] = fn; },
    compose: clip => { clips.push(clip); },
  });
  events.compositionstart();
  textarea.value = 'ni';
  events.input({ inputType: 'insertCompositionText', isComposing: true });
  textarea.value = '你？';
  events.compositionend({ data: '你？' });
  events.input({ inputType: 'insertText', data: '你？' });
  textarea.value = '你';
  events.input({ inputType: 'deleteContentBackward' });
  textarea.value = '你?好！';
  textarea.selectionStart = 4;
  events.input({ inputType: 'insertFromPaste' });
  assert.deepEqual(clips, ['tilt', 'wow']);
  rhythm.dispose();
});

test('Clawd cancels a pending idle clip when an interaction takes over', async () => {
  let run;
  const idle = createAmbient({
    win: { setTimeout(fn) { run = fn; }, clearTimeout() {} },
    riders: () => true, allowed: () => true, load: async () => true,
    play: () => assert.fail('stale idle animation'),
  });
  idle.schedule();
  const loading = run();
  idle.cancel();
  await loading;
});

test('主题带来的待机动作会被选中，收回后不再出现', async () => {
  let run, extra = ['firework', 1000, 1, 3200];
  const played = [], realRandom = Math.random;
  Math.random = () => .39;
  try {
    const idle = createAmbient({
      win: { setTimeout(fn) { run = fn; }, clearTimeout() {} }, trick: () => extra,
      riders: () => false, allowed: () => true, load: async () => true, walk: () => true, play: (...args) => played.push(args),
    });
    idle.schedule(); await run();
    assert.deepEqual(played, [['firework', 3200]]);
    idle.schedule(); await run();
    assert.equal(played.filter(([clip]) => clip === 'firework').length, 1, '冷却期内不连着放');
    extra = null;
    idle.schedule(); await run();
    assert.equal(played.filter(([clip]) => clip === 'firework').length, 1);
  } finally { Math.random = realRandom; }
});

test('Clawd keeps its planned idle time when scrolling reschedules it', () => {
  const waits = [], realNow = Date.now;
  let now = 1000;
  Date.now = () => now;
  try {
    const idle = createAmbient({
      win: { setTimeout(fn, ms) { waits.push(ms); }, clearTimeout() {} },
      riders: () => false, allowed: () => true, load: async () => true, play() {},
    });
    idle.schedule();
    now += 3000;
    idle.schedule();
    now += 60000;
    idle.schedule();
  } finally { Date.now = realNow; }
  assert.equal(waits[1], waits[0] - 3000);
  assert.ok(waits[2] > 0 && waits[2] < waits[0]);
});

test('clawd & clawd-pointer: mid-air catch recoil, bonk guards during generation/drag/reduced-motion, ride.collide on fast flight, and held cleanup', () => {
  const { doc, win } = createFakeDom();
  let clock = 1000, nextTimer = 1, nextRaf = 1;
  const timers = new Map(), rafs = new Map(), rigFx = [], starFx = [];
  let reduced = false;
  win.matchMedia = () => ({ get matches() { return reduced; }, addEventListener() {}, removeEventListener() {} });
  win.visualViewport = { offsetLeft: 0, offsetTop: 0, width: 800, height: 600, addEventListener() {} };
  win.getComputedStyle = () => ({ getPropertyValue: () => '', boxShadow: 'none', opacity: '0', transform: 'none', transformOrigin: '0 0' });
  win.performance = { now: () => clock };
  win.setTimeout = (fn, ms = 0) => { const id = nextTimer++; timers.set(id, { fn, at: clock + ms }); return id; };
  win.clearTimeout = id => { timers.delete(id); };
  win.requestAnimationFrame = fn => { const id = nextRaf++; rafs.set(id, fn); return id; };
  win.cancelAnimationFrame = id => { rafs.delete(id); };

  const create = doc.createElement.bind(doc);
  doc.createElement = tag => {
    const node = create(tag);
    node.setPointerCapture = id => { node._captured = id; };
    node.hasPointerCapture = id => node._captured === id;
    node.releasePointerCapture = () => { node._captured = null; };
    node.getAnimations = () => [];
    node.getBoundingClientRect = () => ({ left: 300, top: 552, right: 348, bottom: 600, width: 48, height: 48 });
    node.animate = (frames, options) => {
      const fx = { cls: node.className, frames, options, playState: 'running', cancel() { this.playState = 'idle'; this.oncancel?.(); } };
      if (node.className.includes('clawd-rig')) rigFx.push(fx);
      if (node.className.includes('cwn-clawd-star')) starFx.push(fx);
      return fx;
    };
    return node;
  };

  const shell = doc.createElement('div');
  const header = doc.createElement('header'); header.getBoundingClientRect = () => ({ left: 0, top: 0, right: 800, bottom: 48, width: 800, height: 48 });
  const rail = doc.createElement('aside'); rail.hidden = true;
  const chat = doc.createElement('div'); chat.getBoundingClientRect = () => ({ left: 0, top: 48, right: 800, bottom: 600, width: 800, height: 552 });
  const form = doc.createElement('form'); form.getBoundingClientRect = () => ({ left: 40, top: 552, right: 760, bottom: 600, width: 720, height: 48 });
  const textarea = doc.createElement('textarea');
  form.append(textarea);
  shell.append(header, rail, chat, form);
  doc.body.append(shell);

  const bus = new Map();
  const port = {
    isBusy: () => false,
    context: () => ({ chat: [] }),
    subscribe(events, fn) {
      for (const ev of events) { if (!bus.has(ev)) bus.set(ev, []); bus.get(ev).push(fn); }
      return () => {};
    },
    onGenerating: fn => port.subscribe(['generating'], fn),
  };
  const emit = (ev, ...args) => { for (const fn of bus.get(ev) ?? []) fn(...args); };
  const owned = new Set();
  const listen = (target, type, fn, opts) => target?.addEventListener?.(type, fn, opts);
  const clawd = mountClawd({ doc, win, form, textarea, port, listen, owned, root: doc.documentElement, chat, header, rail });

  // 1. bonk 在空闲时抖动 + 迸星 + 播受击动作
  clawd.bonk({ dir: 1, speed: 0.9 });
  assert.ok(rigFx.some(f => f.options.duration === 240), '重撞触发 240ms 受击抖动');
  assert.ok(starFx.length >= 3, '重撞迸出像素星');
  assert.ok(['stompSlap', 'rage'].includes(clawd.button.dataset.clawdClip), '重撞播 stompSlap 或 rage');
  for (const fx of [...starFx]) fx.onfinish?.();
  assert.equal(clawd.button.querySelectorAll('.cwn-clawd-star').length, 0, '像素星播完自动清理 DOM');

  // 2. bonk 绝不打断生成态
  emit('GENERATION_STARTED', 'normal', null, false);
  assert.notEqual(clawd.button.dataset.clawdClip, 'write', '斜杠命令不会真的生成，不写字');
  emit('generating');
  assert.equal(clawd.button.dataset.clawdClip, 'write');
  const rigBeforeGen = rigFx.length, starBeforeGen = starFx.length;
  clawd.bonk({ dir: -1, speed: 1.0 });
  assert.equal(clawd.button.dataset.clawdClip, 'write', '生成中 bonk 不打断写作状态');
  assert.equal(rigFx.length, rigBeforeGen);
  assert.equal(starFx.length, starBeforeGen);
  emit('GENERATION_STOPPED');

  // 3. bonk 绝不打断拖动 + 飞行中高速触发 ride.collide + 半空截胡微震 + 全路径清理 data-cwn-clawd-held
  const collideCalls = [];
  clawd.setPile({
    riders: () => 0, capture() {}, start() {}, move() {}, aim: () => null, contact: () => null, finish() {}, dismount() {}, groundBlocks: () => [],
    collide: (...args) => { collideCalls.push(args); return true; },
  });
  const sendBig = (type, x, y, ts) => clawd.button.dispatchEvent({ type, isPrimary: true, button: 0, pointerId: 1, clientX: x, clientY: y, timeStamp: ts });
  const held = () => doc.documentElement.hasAttribute('data-cwn-clawd-held');

  sendBig('pointerdown', 300, 560, 2000);
  assert.equal(held(), true);
  sendBig('pointermove', 340, 480, 2020);
  const rigDuringDrag = rigFx.length;
  clawd.bonk({ dir: 1, speed: 1.0 });
  assert.equal(rigFx.length, rigDuringDrag, '拖动中 bonk 不打断抓取');
  sendBig('pointermove', 390, 450, 2040);
  sendBig('pointerup', 390, 450, 2050);
  assert.equal(held(), false, '大只松手后立即释放 data-cwn-clawd-held');

  // 推进一帧飞行 rAF：高速飞行调用 ride.collide
  const firstRaf = [...rafs.entries()][0];
  assert.ok(firstRaf, '投掷启动飞行 rAF');
  rafs.delete(firstRaf[0]);
  clock += 24;
  firstRaf[1](clock);
  assert.ok(collideCalls.length >= 1, '大只高速飞行调用 ride.collide');

  // 半空截胡触发 160ms 微震 + 2 颗星，随后 pointercancel 必须释放 data-cwn-clawd-held
  const rigBeforeCatch = rigFx.length, starBeforeCatch = starFx.length;
  sendBig('pointerdown', 360, 440, 2100);
  assert.equal(held(), true);
  assert.ok(rigFx.slice(rigBeforeCatch).some(f => f.options.duration === 160), '大只半空截胡触发 160ms 微震');
  assert.equal(starFx.length - starBeforeCatch, 2, '大只半空截胡迸 2 颗星');
  sendBig('pointercancel', 360, 440, 2120);
  assert.equal(held(), false, 'pointercancel 释放大只 data-cwn-clawd-held');

  // lostpointercapture 也必释放 data-cwn-clawd-held
  sendBig('pointerdown', 300, 560, 2150);
  assert.equal(held(), true);
  sendBig('lostpointercapture', 300, 560, 2160);
  assert.equal(held(), false, 'lostpointercapture 释放大只 data-cwn-clawd-held');

  // 快甩途中只收到 lostpointercapture、没有 pointerup：照样横向飞出去，不直直落下
  const bigX = () => Number.parseFloat(clawd.button.style.getPropertyValue('--cwn-clawd-x')) || 0;
  sendBig('pointerdown', 300, 560, 2200);
  for (let i = 1; i <= 4; i++) sendBig('pointermove', 300 + 25 * i, 560 - 25 * i, 2200 + 16 * i);
  const lostAt = bigX();
  rafs.clear();
  sendBig('lostpointercapture', 400, 460, 2265);
  const [flyId, fly] = [...rafs.entries()][0];
  rafs.delete(flyId); clock += 100; fly(clock);
  assert.ok(bigX() > lostAt + 40, '大只丢失鼠标时保留惯性');

  // 4. motion=off 与 prefers-reduced-motion 下不反弹、不播受击、无残余 rAF；dispose 清理所有资源与 data-cwn-clawd-held
  doc.documentElement.dataset.cwnMotion = 'off';
  clawd.setMotion();
  const rigOff = rigFx.length;
  clawd.bonk({ dir: 1, speed: 1.0 });
  assert.equal(rigFx.length, rigOff, 'motion=off 下 bonk 静音');
  sendBig('pointerdown', 300, 560, 2200);
  sendBig('pointermove', 350, 460, 2220);
  sendBig('pointerup', 350, 460, 2230);
  assert.equal(rafs.size, 0, 'motion=off 下松手直落不启动飞行/摆动 rAF');

  delete doc.documentElement.dataset.cwnMotion;
  reduced = true;
  clawd.setMotion();
  const rigReduced = rigFx.length;
  clawd.bonk({ dir: -1, speed: 1.0 });
  assert.equal(rigFx.length, rigReduced, 'prefers-reduced-motion 下 bonk 静音');
  sendBig('pointerdown', 300, 560, 2250);
  sendBig('pointermove', 340, 460, 2270);
  sendBig('pointerup', 340, 460, 2280);
  assert.equal(rafs.size, 0, 'prefers-reduced-motion 下零飞行 rAF');

  sendBig('pointerdown', 300, 560, 2300);
  assert.equal(held(), true);
  clawd.dispose();
  assert.equal(held(), false, 'dispose 必释放大只 data-cwn-clawd-held');
  assert.equal(rafs.size, 0, 'dispose 后无残留 rAF');
});

test('clawd & clawd-pointer: flight survives pet star mutations and ground-only changes, but aborts on real bounds resize', () => {
  const { doc, win } = createFakeDom();
  let clock = 1000, nextTimer = 1, nextRaf = 1;
  const timers = new Map(), rafs = new Map(), observers = [];
  win.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  let viewWidth = 800;
  win.visualViewport = { offsetLeft: 0, offsetTop: 0, get width() { return viewWidth; }, height: 600, addEventListener() {} };
  win.getComputedStyle = () => ({ getPropertyValue: () => '', boxShadow: 'none', opacity: '0', transform: 'none', transformOrigin: '0 0' });
  win.performance = { now: () => clock };
  win.setTimeout = (fn, ms = 0) => { const id = nextTimer++; timers.set(id, { fn, at: clock + ms }); return id; };
  win.clearTimeout = id => { timers.delete(id); };
  win.requestAnimationFrame = fn => { const id = nextRaf++; rafs.set(id, fn); return id; };
  win.cancelAnimationFrame = id => { rafs.delete(id); };
  win.MutationObserver = class {
    constructor(cb) { this.cb = cb; this.target = null; observers.push(this); }
    observe(target) { this.target = target; }
    disconnect() { this.target = null; }
  };

  const create = doc.createElement.bind(doc);
  doc.createElement = tag => {
    const node = create(tag);
    node.setPointerCapture = id => { node._captured = id; };
    node.hasPointerCapture = id => node._captured === id;
    node.releasePointerCapture = () => { node._captured = null; };
    node.getAnimations = () => [];
    node.getBoundingClientRect = () => {
      const ox = parseFloat(node.style.getPropertyValue('--cwn-clawd-x')) || 0;
      const oy = parseFloat(node.style.getPropertyValue('--cwn-clawd-y')) || 0;
      return { left: 300 + ox, top: 552 + oy, right: 348 + ox, bottom: 600 + oy, width: 48, height: 48 };
    };
    node.animate = () => ({ playState: 'running', cancel() { this.playState = 'idle'; this.oncancel?.(); } });
    return node;
  };

  const shell = doc.createElement('div');
  const header = doc.createElement('header'); header.getBoundingClientRect = () => ({ left: 0, top: 0, right: viewWidth, bottom: 48, width: viewWidth, height: 48 });
  const rail = doc.createElement('aside'); rail.hidden = true;
  const chat = doc.createElement('div'); chat.getBoundingClientRect = () => ({ left: 0, top: 48, right: viewWidth, bottom: 600, width: viewWidth, height: 552 });
  const form = doc.createElement('form'); form.getBoundingClientRect = () => ({ left: 40, top: 552, right: viewWidth - 40, bottom: 600, width: viewWidth - 80, height: 48 });
  const textarea = doc.createElement('textarea');
  const fakePileEl = doc.createElement('div'); fakePileEl.className = 'cwn-pile';
  form.append(textarea, fakePileEl);
  shell.append(header, rail, chat, form);
  doc.body.append(shell);

  let companionBlocks = [{ left: 420, right: 464, top: 564, bottom: 600 }];
  const winListeners = new Map();
  const listen = (target, type, fn, opts) => {
    if (target === win) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
      return;
    }
    target?.addEventListener?.(type, fn, opts);
  };
  const port = { isBusy: () => false, context: () => ({ chat: [] }), subscribe: () => () => {}, onGenerating: () => () => {} };
  const owned = new Set();
  const clawd = mountClawd({ doc, win, form, textarea, port, listen, owned, root: doc.documentElement, chat, header, rail });
  clawd.setPile({
    riders: () => 0, capture() {}, start() {}, move() {}, aim: () => null, contact: () => null, finish() {}, dismount() {},
    groundBlocks: () => companionBlocks,
    collide: () => false,
  });

  const formWatch = observers.find(o => o.target === form);
  assert.ok(formWatch, 'clawd 监听了 form DOM 变更');
  const sendBig = (type, x, y, ts) => clawd.button.dispatchEvent({ type, isPrimary: true, button: 0, pointerId: 1, clientX: x, clientY: y, timeStamp: ts });
  const runRafs = (stepMs = 24) => {
    const batch = [...rafs.entries()];
    rafs.clear();
    clock += stepMs;
    for (const [, fn] of batch) fn(clock);
  };
  const launch = baseT => {
    clock = baseT;
    sendBig('pointerdown', 300, 560, baseT);
    sendBig('pointermove', 320, 440, baseT + 20);
    sendBig('pointermove', 360, 400, baseT + 40);
    sendBig('pointerup', 360, 400, baseT + 50);
    assert.equal(clawd.button.dataset.clawdClip, 'fly', '投掷后进入飞行态');
    runRafs(24);
    assert.ok(parseFloat(clawd.button.style.getPropertyValue('--cwn-clawd-y')) < 0, '推进一帧后处于半空');
  };

  // 1. 宠物内部星光 DOM 增删（.cwn-clawd-star 与 .cwn-pile-star）：formWatch 必须忽略，不安排 reframe 也不中断飞行
  launch(2000);
  const rafsBeforeStars = rafs.size;
  const bigStar = doc.createElement('i'); bigStar.className = 'cwn-clawd-star'; clawd.button.append(bigStar);
  const pileStar = doc.createElement('i'); pileStar.className = 'cwn-pile-star'; fakePileEl.append(pileStar);
  formWatch.cb([
    { target: clawd.button, addedNodes: [bigStar], removedNodes: [] },
    { target: fakePileEl, addedNodes: [pileStar], removedNodes: [] },
    { target: form, addedNodes: [bigStar], removedNodes: [pileStar] },
  ]);
  assert.equal(rafs.size, rafsBeforeStars, '宠物内部星光增删不应调度 reframe rAF');
  assert.equal(clawd.button.dataset.clawdClip, 'fly', '星光增删不中断飞行');

  // 2. 仅地面同伴位置变化（groundChanged=true, boundsBoxChanged=false）且由外部节点触发 reframe：不中断飞行，自然跑完并播 land
  companionBlocks = [{ left: 500, right: 544, top: 564, bottom: 600 }];
  const qrNode = doc.createElement('div');
  formWatch.cb([{ target: form, addedNodes: [qrNode], removedNodes: [] }]);
  assert.ok(rafs.size > rafsBeforeStars, '外部节点变更正常调度 reframe rAF');
  runRafs(24);
  assert.equal(clawd.button.dataset.clawdClip, 'fly', '仅地面同伴位置变化时绝不中断飞行');
  assert.ok(rafs.size >= 1 && parseFloat(clawd.button.style.getPropertyValue('--cwn-clawd-y')) < 0, '飞行继续停留在半空');

  // 让飞行自然跑完：应正常落地并触发 land 动作
  runRafs(2000);
  assert.equal(clawd.button.dataset.clawdClip, 'land', '自然落地后正常播放 land 动作');
  assert.equal(clawd.button.style.getPropertyValue('--cwn-clawd-y'), '', '落地后回到地面 y=0');

  // 3. 窗口/容器边界真变化（boundsBoxChanged=true）：必须立即中断飞行
  launch(5000);
  viewWidth = 640;
  for (const fn of winListeners.get('resize') ?? []) fn();
  runRafs(24);
  assert.notEqual(clawd.button.dataset.clawdClip, 'fly', '窗口尺寸变化时中断飞行');
  assert.equal(clawd.button.style.getPropertyValue('--cwn-clawd-y'), '', '窗口变化中断后立即落回地面');

  clawd.dispose();
});

test('clawd-scroll: only real movement after user input ducks Clawd, wheeling on at the bottom does not', () => {
  let now = 0, timer = null;
  const win = { performance: { now: () => now }, setTimeout: fn => { timer = fn; return 1; }, clearTimeout: () => { timer = null; } };
  const handlers = {}, seen = [];
  const pet = createClawdScroll({ win, chat: null, willHide: () => false, listen: (_, type, fn) => { handlers[type] = fn; }, notify: paused => seen.push(paused) });
  const wheel = () => handlers.wheel({ isTrusted: true, deltaX: 0, deltaY: 120 });
  wheel(); pet.sample(false, true);
  assert.deepEqual(seen, [true], '页面动了就缩下去');
  timer();
  assert.deepEqual(seen, [true, false], '停下后回来');
  now = 1000;
  for (let i = 0; i < 5; i++) { wheel(); pet.sample(false, false); }
  assert.deepEqual(seen, [true, false], '到底后继续滚不再反应');
  now = 2000; pet.sample(false, true);
  assert.deepEqual(seen, [true, false], '回复跟随滚动不算用户滚动');
  pet.dispose();
});

test('clawd & clawd-pointer: long-press pet soothes anger, touch threshold resists jitter, fling ejects riders, formWatch ignores resize pill, and resetPosition works', () => {
  const { doc, win } = createFakeDom();
  let clock = 1000, nextTimer = 1, nextRaf = 1;
  const timers = new Map(), rafs = new Map(), observers = [], rigFx = [], starFx = [];
  win.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  win.visualViewport = { offsetLeft: 0, offsetTop: 0, width: 800, height: 600, addEventListener() {} };
  win.getComputedStyle = () => ({ getPropertyValue: () => '', boxShadow: 'none', opacity: '0', transform: 'none', transformOrigin: '0 0' });
  win.performance = { now: () => clock };
  win.setTimeout = (fn, ms = 0) => { const id = nextTimer++; timers.set(id, { fn, at: clock + ms }); return id; };
  win.clearTimeout = id => { timers.delete(id); };
  win.requestAnimationFrame = fn => { const id = nextRaf++; rafs.set(id, fn); return id; };
  win.cancelAnimationFrame = id => { rafs.delete(id); };
  win.MutationObserver = class {
    constructor(cb) { this.cb = cb; this.target = null; observers.push(this); }
    observe(target) { this.target = target; }
    disconnect() { this.target = null; }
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

  const create = doc.createElement.bind(doc);
  doc.createElement = tag => {
    const node = create(tag);
    node.setPointerCapture = id => { node._captured = id; };
    node.hasPointerCapture = id => node._captured === id;
    node.releasePointerCapture = () => { node._captured = null; };
    node.getAnimations = () => [];
    node.getBoundingClientRect = () => {
      const ox = parseFloat(node.style.getPropertyValue('--cwn-clawd-x')) || 0;
      const oy = parseFloat(node.style.getPropertyValue('--cwn-clawd-y')) || 0;
      return { left: 300 + ox, top: 552 + oy, right: 348 + ox, bottom: 600 + oy, width: 48, height: 48 };
    };
    node.animate = (frames, options) => {
      const fx = { cls: node.className, frames, options, playState: 'running', cancel() { this.playState = 'idle'; this.oncancel?.(); } };
      if (node.className.includes('clawd-rig')) rigFx.push(fx);
      if (node.className.includes('cwn-clawd-star')) starFx.push(fx);
      return fx;
    };
    return node;
  };

  const shell = doc.createElement('div');
  const header = doc.createElement('header'); header.getBoundingClientRect = () => ({ left: 0, top: 0, right: 800, bottom: 48, width: 800, height: 48 });
  const rail = doc.createElement('aside'); rail.hidden = true;
  const chat = doc.createElement('div'); chat.getBoundingClientRect = () => ({ left: 0, top: 48, right: 800, bottom: 600, width: 800, height: 552 });
  const form = doc.createElement('form'); form.getBoundingClientRect = () => ({ left: 40, top: 552, right: 760, bottom: 600, width: 720, height: 48 });
  const textarea = doc.createElement('textarea');
  const pill = doc.createElement('div'); pill.className = 'cwn-resize-pill';
  form.append(textarea, pill);
  shell.append(header, rail, chat, form);
  doc.body.append(shell);

  const port = { isBusy: () => false, context: () => ({ chat: [] }), subscribe: () => () => {}, onGenerating: () => () => {} };
  const owned = new Set();
  const listen = (target, type, fn, opts) => target?.addEventListener?.(type, fn, opts);
  const clawd = mountClawd({ doc, win, form, textarea, port, listen, owned, root: doc.documentElement, chat, header, rail });

  const ejectCalls = [];
  let riderCount = 1;
  clawd.setPile({
    riders: () => riderCount,
    capture() {}, start() {}, move() {}, aim: () => null, contact: () => null, finish() {}, dismount() {}, groundBlocks: () => [],
    collide: () => false,
    eject: (...args) => { ejectCalls.push(args); riderCount = 0; return true; },
  });

  const sendBig = (type, x, y, ts, pointerType = 'mouse') =>
    clawd.button.dispatchEvent({ type, isPrimary: true, button: 0, pointerId: 1, pointerType, clientX: x, clientY: y, timeStamp: ts });

  // 1. 触屏 8px 轻抖不误判成拖拽，仍算轻点 poke
  sendBig('pointerdown', 300, 560, clock, 'touch');
  sendBig('pointermove', 305, 557, clock + 16, 'touch'); // |dx|+|dy|=8 <= 11
  sendBig('pointerup', 305, 557, clock + 32, 'touch');
  assert.ok(['poke1', 'poke1Shy'].includes(clawd.button.dataset.clawdClip), '触屏 8px 抖动仍识别为轻点戳戳');
  assert.equal(clawd.isMoved(), false);

  // 2. 连戳 4 下后再长按 480ms 摸头：清零怒气并冒出 4 颗温暖星，下次单点回到 poke1 而非暴走
  for (let i = 0; i < 3; i++) {
    clock += 100;
    sendBig('pointerdown', 300, 560, clock);
    sendBig('pointerup', 300, 560, clock + 20);
  }
  const starsBeforePet = starFx.length;
  clock += 100;
  sendBig('pointerdown', 300, 560, clock);
  advance(500);
  assert.equal(clawd.button.dataset.clawdClip, 'pet', '长按 480ms 触发摸头');
  assert.ok(starFx.length - starsBeforePet >= 4, '哄好生气大 Clawd 冒出 4 颗星');
  sendBig('pointerup', 300, 560, clock + 10);
  clock += 100;
  sendBig('pointerdown', 300, 560, clock);
  sendBig('pointerup', 300, 560, clock + 20);
  assert.ok(['poke1', 'poke1Shy'].includes(clawd.button.dataset.clawdClip), '摸头后连戳计数已清零，不会直接暴走');

  // 3. 慢放大 Clawd 不甩落头顶骑乘者；大力甩出（speed >= 0.35）触发 ride.eject
  clock += 200;
  sendBig('pointerdown', 300, 560, clock);
  sendBig('pointermove', 320, 520, clock + 20);
  sendBig('pointerup', 320, 520, clock + 250); // 停顿 > 85ms → 慢放
  assert.equal(ejectCalls.length, 0, '慢放不甩落骑乘小分身');
  assert.equal(clawd.isMoved(), true, '移位后 isMoved 为 true');

  clock += 400;
  sendBig('pointerdown', 320, 560, clock);
  sendBig('pointermove', 360, 510, clock + 16);
  sendBig('pointermove', 410, 470, clock + 32);
  sendBig('pointerup', 410, 470, clock + 40);
  assert.equal(ejectCalls.length, 1, '高速甩出大 Clawd 必触发 ride.eject 甩落头顶小分身');

  // 4. formWatch 忽略 .cwn-resize-pill 文本更新
  const formWatch = observers.find(o => o.target === form);
  const rafsBeforePill = rafs.size;
  formWatch.cb([{ target: pill, addedNodes: [], removedNodes: [] }]);
  assert.equal(rafs.size, rafsBeforePill, 'resize-pill 变更不触发 reframe');

  // 5. cushion 承重微压 & resetPosition 一键归位
  clawd.resetPosition();
  assert.equal(clawd.isMoved(), false, 'resetPosition 后回到原点');
  assert.equal(clawd.button.style.getPropertyValue('--cwn-clawd-x'), '');
  const rigBeforeCushion = rigFx.length;
  clawd.cushion();
  assert.ok(rigFx.length > rigBeforeCushion && rigFx.at(-1).options.duration === 145, 'cushion 触发 145ms 承重微压');

  clawd.dispose();
});

test('clawd perf: 15s activity timer throttle, sleep/drowsy immediate wake, lazy clawd-art.css under no-pet/idle, and coalesced QR measurements', () => {
  const { doc, win } = createFakeDom();
  let clock = 1000, nextTimer = 1, nextRaf = 1, nextIdle = 1, sleepAllocs = 0, rectCalls = 0;
  const timers = new Map(), rafs = new Map(), idles = new Map(), observers = [], viewportListeners = new Map();
  win.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  win.visualViewport = {
    offsetLeft: 0, offsetTop: 0, width: 800, height: 600,
    addEventListener(type, fn) { viewportListeners.set(type, fn); },
  };
  win.getComputedStyle = () => ({ getPropertyValue: () => '', boxShadow: 'none', opacity: '0', transform: 'none', transformOrigin: '0 0' });
  win.performance = { now: () => clock };
  win.setTimeout = (fn, ms = 0) => {
    if (ms === 300000) sleepAllocs++;
    const id = nextTimer++;
    timers.set(id, { fn, at: clock + ms, ms });
    return id;
  };
  win.clearTimeout = id => { timers.delete(id); };
  win.requestAnimationFrame = fn => { const id = nextRaf++; rafs.set(id, fn); return id; };
  win.cancelAnimationFrame = id => { rafs.delete(id); };
  win.requestIdleCallback = fn => { const id = nextIdle++; idles.set(id, fn); return id; };
  win.cancelIdleCallback = id => { idles.delete(id); };
  win.MutationObserver = class {
    constructor(cb) { this.cb = cb; this.target = null; observers.push(this); }
    observe(target) { this.target = target; }
    disconnect() { this.target = null; }
  };

  const create = doc.createElement.bind(doc);
  doc.createElement = tag => {
    const node = create(tag);
    node.getAnimations = () => [];
    node.getBoundingClientRect = () => {
      rectCalls++;
      return { left: 100, top: 552, right: 148, bottom: 600, width: 48, height: 48 };
    };
    node.animate = () => ({ playState: 'running', cancel() { this.playState = 'idle'; this.oncancel?.(); } });
    return node;
  };

  const shell = doc.createElement('div');
  const header = doc.createElement('header');
  const rail = doc.createElement('aside'); rail.hidden = true;
  const chat = doc.createElement('div');
  const form = doc.createElement('form');
  const textarea = doc.createElement('textarea');
  form.append(textarea);
  shell.append(header, rail, chat, form);
  doc.body.append(shell);

  // 1. data-cwn-no-pet 开启时：不插 clawd-art.css、不排 idle、不挂 formWatch、不分配 5 分钟 sleepTimer
  doc.documentElement.dataset.cwnNoPet = 'on';
  const port = { isBusy: () => false, context: () => ({ chat: [] }), subscribe: () => () => {}, onGenerating: () => () => {} };
  const owned = new Set();
  const listen = (target, type, fn, opts) => target?.addEventListener?.(type, fn, opts);
  const clawd = mountClawd({ doc, win, form, textarea, port, listen, owned, root: doc.documentElement, chat, header, rail });

  assert.equal(doc.head.querySelectorAll('link').length, 0, 'no-pet 下首屏零 clawd-art.css 插入');
  assert.equal(idles.size, 0, 'no-pet 下不排空闲样式任务');
  assert.equal(observers.some(o => o.target === form), false, 'no-pet 下不监听 #send_form 子树');
  assert.equal(sleepAllocs, 0, 'no-pet 下不分配睡眠定时器');

  // 2. 开启宠物：clawd-art.css 进入 requestIdleCallback 错峰，空闲触发后挂载
  delete doc.documentElement.dataset.cwnNoPet;
  clawd.setMotion();
  assert.equal(idles.size, 1, '开启宠物后通过 requestIdleCallback 错峰排入 clawd-art.css');
  assert.equal(doc.head.querySelectorAll('link').length, 0, '首屏繁忙期尚未同步插入 56KB clawd-art.css');
  const [[idleId, idleFn]] = [...idles.entries()];
  idles.delete(idleId);
  idleFn();
  assert.equal(doc.head.querySelectorAll('link').length, 1, '空闲期到达后挂载 clawd-art.css');
  assert.equal(sleepAllocs, 1, '开启后分配 1 次睡眠定时器');

  // 3. 15 秒窗口内连续 30 次 pointerdown / keydown / input 零重复 setTimeout 分配
  for (let i = 0; i < 10; i++) {
    clock += 400;
    doc.documentElement.dispatchEvent({ type: 'pointerdown' });
    doc.documentElement.dispatchEvent({ type: 'keydown', key: 'a' });
    doc.documentElement.dispatchEvent({ type: 'input' });
  }
  assert.equal(sleepAllocs, 1, '15 秒内 30 次全局交互零额外 sleepTimer 分配');

  // 超过 15 秒后的交互正常续期 1 次
  clock += 16000;
  doc.documentElement.dispatchEvent({ type: 'pointerdown' });
  assert.equal(sleepAllocs, 2, '满 15 秒后正常续期一次 sleepTimer');

  // 推进 5 分钟进入 drowsy -> sleep，此时立即触屏不受 15s 节流拦截，立刻唤醒为 wake
  for (const [id, t] of [...timers.entries()]) {
    if (t.ms === 300000) { timers.delete(id); clock = t.at; t.fn(); }
  }
  assert.equal(clawd.button.dataset.clawdClip, 'drowsy');
  for (const [id, t] of [...timers.entries()]) {
    if (t.ms === 1900) { timers.delete(id); clock = t.at; t.fn(); }
  }
  assert.equal(clawd.button.dataset.clawdClip, 'sleep');
  doc.documentElement.dispatchEvent({ type: 'pointerdown' });
  assert.equal(clawd.button.dataset.clawdClip, 'wake', '睡眠态下触屏立即唤醒');

  // 4. #qr--bar 在抽屉隐藏态（data-cwn-drawer=closed）下连续插入 20 个按钮：0 次排帧、0 次 getBoundingClientRect
  const formWatch = observers.find(o => o.target === form);
  assert.ok(formWatch, '开启宠物后已监听 form');
  const qrBar = doc.createElement('div'); qrBar.id = 'qr--bar';
  form.dataset.cwnDrawer = 'closed';
  form.append(qrBar);
  rafs.clear();
  rectCalls = 0;
  for (let i = 0; i < 20; i++) {
    const b = doc.createElement('div'); b.className = 'qr--button';
    qrBar.append(b);
    formWatch.cb([{ type: 'childList', target: qrBar, addedNodes: [b], removedNodes: [] }]);
  }
  assert.equal(rafs.size, 0, '抽屉收起态下 #qr--bar 插 20 个按钮不排 reframe rAF');
  assert.equal(rectCalls, 0, '抽屉收起态下零 getBoundingClientRect');

  // 5. #qr--bar 在展开态（无 data-cwn-drawer）下同一帧分 20 次插入按钮：合并为 1 帧测量
  delete form.dataset.cwnDrawer;
  rafs.clear();
  rectCalls = 0;
  for (let i = 0; i < 20; i++) {
    const b = doc.createElement('div'); b.className = 'qr--button';
    qrBar.append(b);
    formWatch.cb([{ type: 'childList', target: qrBar, addedNodes: [b], removedNodes: [] }]);
  }
  assert.equal(rafs.size, 1, '展开态同一帧 20 次 QR 插入严格合并为 1 个 rAF');
  const [[rafId, rafFn]] = [...rafs.entries()];
  rafs.delete(rafId);
  rafFn(clock);
  const singlePassRects = rectCalls;
  assert.ok(singlePassRects > 0 && singlePassRects < 55, `单帧只执行 1 轮测量 (实际 ${singlePassRects} 次 rectCalls)`);

  // 原点静止时 visualViewport scroll 不误触发强制测量
  rectCalls = 0;
  rafs.clear();
  viewportListeners.get('scroll')?.({ type: 'scroll' });
  assert.equal(rafs.size, 0, '原点静止时 visualViewport scroll 不调度 reframe');
  assert.equal(rectCalls, 0);

  clawd.dispose();
  assert.equal(idles.size, 0);
  assert.equal(rafs.size, 0);
});
