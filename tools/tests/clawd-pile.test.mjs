// src/clawd 的测试：堆叠、装扮和抛物运动。
import test from 'node:test';
import assert from 'node:assert/strict';

import { createStorage, createFakeDom, createImmediateLane } from './fake-dom.mjs';
import { mountClawdPile } from '../../src/clawd/clawd-pile.js';
import { dragTilt, flightPath, groundX } from '../../src/clawd/clawd-kinetics.js';
import { align, dropPile, loadPile, unseat } from '../../src/clawd/pile-layout.js';
import { pileArt } from '../../src/clawd/pile-sprites.js';
import { halloweenPileCells } from '../../src/clawd/pile-costume-art.js';
import { christmasPileCells } from '../../src/themes/noel/noel-pile-art.js';
import { newYearPileCells } from '../../src/themes/newyear/newyear-pile-art.js';

test('clawd costumes: each companion gets its own art per costume and distinct dangleB kicks', () => {
  for (const id of ['cowboy', 'wizard', 'shades']) {
    const looks = [null, halloweenPileCells, christmasPileCells, newYearPileCells].map(costume => pileArt(id, { eyes: 'open', pose: 'stand' }, costume));
    assert.equal(new Set(looks).size, 4, id + ' 的四种样子不能共用缓存');
    assert.ok(looks.every(look => !look.includes('undefined')), id + ' 用到了没有定义的颜色');
    for (const costume of [null, halloweenPileCells, christmasPileCells, newYearPileCells]) {
      for (const night of [false, true]) {
        const a = pileArt(id, { eyes: 'open', pose: 'dangleA' }, costume, night);
        const b = pileArt(id, { eyes: 'open', pose: 'dangleB' }, costume, night);
        assert.notEqual(a, b, `${id} ${costume?.name ?? 'default'} night=${night} 的 dangleA/dangleB 不能相同`);
        assert.ok(!a.includes('undefined') && !b.includes('undefined'), id + ' 踢腿帧不能含 undefined');
      }
    }
  }
  // 万圣节 cowboy 幽灵定高不露脚红线：无论 pose 与传入 by，床单固定 y ∈ [4, 15] 且不含主体橙色 #d97757
  for (const pose of ['stand', 'crouch', 'dangleA', 'dangleB']) {
    for (const by of [7, 8, 10]) {
      const cells = halloweenPileCells('cowboy', 'open', pose, 0, by, false);
      assert.ok(cells.length > 0);
      assert.ok(cells.every(([, y]) => y >= 4 && y <= 15), `cowboy 幽灵 pose=${pose} by=${by} 越出定高 [4,15]`);
      assert.ok(cells.every(([, , col]) => col !== '#d97757'), `cowboy 幽灵 pose=${pose} 绝不能露出身脚橙色`);
    }
  }
  const ghostA = JSON.stringify(halloweenPileCells('cowboy', 'open', 'dangleA', 0, 7, false));
  const ghostB = JSON.stringify(halloweenPileCells('cowboy', 'open', 'dangleB', 0, 7, false));
  assert.notEqual(ghostA, ghostB, 'cowboy 幽灵 dangleA/dangleB 下摆应有轻微区分');
});

test('clawd-kinetics: a throw follows a parabola and keeps its momentum', () => {
  const bounds = { minX: -2000, maxX: 2000, minY: -500, ground: [[-2000, 2000]] };
  const throwIt = (p, v, b = bounds, target = null, opts = {}) => flightPath(p, v, b, 0, false, target, opts);
  const path = throwIt({ x: 0, y: -100 }, { x: 0.8, y: -0.6 });
  const firstGround = path.events.find(e => e.kind === 'ground');
  assert.ok(firstGround && firstGround.t > 0, 'throw hits the ground');
  // 首段落地前严格满足恒定水平速度与恒定重力加速度
  const at = Array.from({ length: 11 }, (_, i) => path.at(firstGround.t * i / 10));
  const diff = list => list.slice(1).map((n, i) => n - list[i]);
  const same = list => Math.max(...list) - Math.min(...list) < 1e-6;
  assert.ok(same(diff(at.map(p => p.x))), 'horizontal speed stays constant in the first arc');
  assert.ok(same(diff(diff(at.map(p => p.y)))), 'gravity stays constant in the first arc');
  assert.ok(Math.abs(at[1].x / (firstGround.t / 10) - 0.8) < 1e-6, 'it leaves the hand at the hand speed');
  assert.ok(Math.min(...at.map(p => p.y)) < -150);
  const fin = path.at(path.duration);
  assert.deepEqual(fin, { x: path.end, y: 0, vx: 0, vy: 0, skidding: false, done: true });
  assert.ok(throwIt({ x: 0, y: -100 }, { x: 1.6, y: -0.6 }).end > path.end * 1.5, 'a faster throw lands farther');
  assert.ok(throwIt({ x: 0, y: 0 }, { x: 1, y: 0 }).at(80).y < 0, 'a throw along the ground still leaves it');
  assert.equal(throwIt({ x: 5, y: -80 }, { x: 0, y: 0 }).end, 5, 'letting go without speed drops straight down');

  const lowBounds = { ...bounds, maxX: 60, minY: -150, ground: [[-300, 40]] };
  const low = throwIt({ x: 0, y: -100 }, { x: 0.8, y: -1.4 }, lowBounds);
  for (let t = 0; t <= low.duration; t += 10) {
    const s = low.at(t);
    assert.ok(s.y >= -150 && s.y <= 0 && s.x >= -2000 && s.x <= 60, 'it stays inside the chat area');
  }
  assert.equal(groundX(lowBounds, low.end), low.end, 'it lands only where it may stand');
  assert.equal(throwIt({ x: 55, y: -60 }, { x: 0, y: 0 }, lowBounds).end, 40, 'forbidden-zone landing settles onto nearest valid ground');
  const aimed = throwIt({ x: 0, y: -90 }, { x: 0.2, y: 0 }, bounds, 24);
  assert.equal(aimed.bounces, 0, 'aimed target drop never bounces');
  assert.equal(aimed.wallHits, 0);
  assert.equal(aimed.ceilHits, 0);
  assert.equal(aimed.events.length, 0);
  assert.equal(aimed.at(5000).x, 24, 'a target below wins over the drift');
});

test('clawd-kinetics: wall/ceiling/ground bounces, braking skid, duration cap, bounds and dragTilt', () => {
  // 撞右墙与撞左墙反弹
  const rightBox = { minX: -400, maxX: 200, minY: -500, ground: [[-400, 200]] };
  const hitRight = flightPath({ x: 0, y: -80 }, { x: 1.8, y: -0.4 }, rightBox, 1000);
  assert.ok(hitRight.wallHits >= 1, 'hits right wall');
  const wR = hitRight.events.find(e => e.kind === 'wall');
  assert.equal(wR.side, 1);
  assert.equal(wR.x, 200);
  assert.ok(Math.abs(hitRight.at(1000 + wR.t + 1).vx - (-1.8 * 0.58)) < 1e-6, 'right wall rebound uses WALL_BOUNCE=0.58');

  const leftBox = { minX: -200, maxX: 400, minY: -500, ground: [[-200, 400]] };
  const hitLeft = flightPath({ x: 0, y: -80 }, { x: -1.8, y: -0.4 }, leftBox, 200);
  assert.ok(hitLeft.wallHits >= 1, 'hits left wall');
  assert.equal(hitLeft.events.find(e => e.kind === 'wall').side, -1);

  // 撞顶栏反弹（vx *= 0.9，vy 转正 * 0.45）
  const ceilBox = { minX: -600, maxX: 600, minY: -150, ground: [[-600, 600]] };
  const hitCeil = flightPath({ x: 0, y: -100 }, { x: 0.8, y: -1.4 }, ceilBox, 500);
  assert.equal(hitCeil.ceilHits, 1, 'hits ceiling once');
  const cEv = hitCeil.events[0];
  assert.equal(cEv.kind, 'ceil');
  assert.equal(cEv.y, -150);
  const afterCeil = hitCeil.at(500 + cEv.t + 0.5);
  assert.ok(afterCeil.vy > 0, 'ceiling rebound reverses vy downward');
  assert.ok(Math.abs(afterCeil.vx - 0.8 * 0.9) < 1e-6, 'ceiling hit damps vx by 0.9');

  // 多次落地弹跳阻尼（最多 2 次，每次 vx *= 0.72）+ 贴地刹车微滑
  const wide = { minX: -2000, maxX: 2000, minY: -600, ground: [[-2000, 2000]] };
  const multi = flightPath({ x: 0, y: -100 }, { x: 1.5, y: -0.5 }, wide, 300);
  assert.equal(multi.bounces, 2, 'strong throw bounces up to 2 times');
  const grounds = multi.events.filter(e => e.kind === 'ground');
  assert.equal(grounds.length, 3);
  assert.ok(grounds[0].speed > grounds[1].speed && grounds[1].speed > grounds[2].speed, 'ground speeds decay');
  assert.ok(Math.abs(multi.at(300 + grounds[0].t + 1).vx - 1.5 * 0.72) < 1e-6, 'ground bounce damps vx by 0.72');
  const skidEv = multi.events.find(e => e.kind === 'skid');
  assert.ok(skidEv && skidEv.dir === 1 && skidEv.speed >= 0.12, 'records skid event after bounces');
  assert.equal(multi.at(300 + 20).skidding, false, 'not skidding in air');
  const midSkid = multi.at(300 + skidEv.t + 15);
  assert.equal(midSkid.skidding, true, 'skidding=true during skid segment');
  assert.equal(midSkid.y, 0);
  assert.ok(midSkid.vx > 0 && midSkid.vx < skidEv.speed, 'skid decelerates smoothly');
  assert.deepEqual(multi.at(300 + multi.duration), { x: multi.end, y: 0, vx: 0, vy: 0, skidding: false, done: true });

  // 纯高空静落轻弹 1 次，低处静落不弹
  assert.equal(flightPath({ x: 10, y: -100 }, { x: 0, y: 0 }, wide, 0).bounces, 1);
  assert.equal(flightPath({ x: 10, y: -30 }, { x: 0, y: 0 }, wide, 0).bounces, 0);

  // 总时长 <= 1650ms 且所有时刻严格落在 bounds 内（含极端高落差与禁区）
  const extremeBounds = { minX: -200, maxX: 200, minY: -2000, ground: [[-200, -80], [80, 200]] };
  const extreme = flightPath({ x: 0, y: -1800 }, { x: 2.2, y: -1.55 }, extremeBounds, 400);
  assert.ok(extreme.duration <= 1650, `duration ${extreme.duration} exceeds 1650ms`);
  assert.equal(groundX(extremeBounds, extreme.end), extreme.end);
  for (let i = 0; i <= 80; i++) {
    const s = extreme.at(400 + extreme.duration * i / 80);
    assert.ok(s.x >= -200 && s.x <= 200 && s.y >= -2000 && s.y <= 0, 'strictly inside bounds');
  }

  // dragTilt 钟摆阻尼倾角、[-28, 28] 限幅与零值收敛（无 -0）
  assert.ok(Object.is(dragTilt(0), 0), 'dragTilt(0) returns +0');
  assert.ok(Math.abs(dragTilt(1, 0, 16) - (-18 * (1 - Math.exp(-16 / 45)))) < 1e-12);
  assert.ok(dragTilt(-1, 0, 16) > 0, 'dragging left tilts positive');
  assert.ok(dragTilt(10, 0, 5000) >= -28 && dragTilt(-10, 0, 5000) <= 28, 'clamped to [-28, 28]');
  let tilt = 24;
  for (let i = 0; i < 60; i++) tilt = dragTilt(0, tilt, 16);
  assert.ok(Math.abs(tilt) < 1e-5, 'decays smoothly to 0 when stopped');
});

test('clawd-pile: a released piece and the piece it was holding fall instead of jumping', () => {
  const setup = motion => {
    const { doc, win } = createFakeDom({ storage: createStorage() });
    win.matchMedia = () => ({ matches: false, addEventListener() {} });
    win.addEventListener = () => {};
    win.performance = { now: () => 0 };
    win.setTimeout = () => 1;
    win.clearTimeout = () => {};
    const falls = [];
    const create = doc.createElement.bind(doc);
    doc.createElement = tag => {
      const node = create(tag);
      if (tag === 'div') node.getBoundingClientRect = () => ({ left: 0, top: 600, right: 600, bottom: 600, width: 600, height: 0 });
      if (tag === 'span') node.animate = (frames, options) => {
        const flight = { id: node.dataset.clawdId, frames, options, playState: 'finished', cancel() { this.playState = 'idle'; } };
        falls.push(flight);
        return flight;
      };
      return node;
    };
    const form = doc.createElement('form');
    doc.body.append(form);
    const pile = mountClawdPile({ doc, win, form, lane: createImmediateLane(), large: null, motion });
    const grip = id => [...form.querySelectorAll('.cwn-pile-piece')].find(n => n.dataset.clawdId === id).querySelector('button');
    const send = (id, type, x, y, timeStamp) => grip(id).dispatchEvent({ type, bubbles: false, button: 0, pointerId: 1, clientX: x, clientY: y, timeStamp });
    return { doc, win, pile, falls, send };
  };

  const { doc, win, pile, falls, send } = setup(true);
  // 默认布局里 wizard 坐在另外两只身上，两只都被拿走才会掉下来。
  send('cowboy', 'pointerdown', 500, 0);
  send('cowboy', 'pointermove', 300, -100);
  assert.deepEqual(falls.map(f => [f.id, f.frames[0].translate, f.frames.at(-1).translate]), [['wizard', '-16px 0px', '0px 0px']], 'the rider slides over the piece still under it');
  falls.length = 0;
  const held = () => doc.documentElement.hasAttribute('data-cwn-clawd-held');
  assert.ok(held(), 'iframes stop taking the pointer while a piece is held');
  send('cowboy', 'pointerup', 300, -100);
  assert.ok(!held(), 'and take it again after release');
  assert.deepEqual(falls.map(f => [f.id, f.frames[0].translate, f.frames.at(-1).translate]), [['cowboy', '0px -100px', '0px 0px']]);
  assert.ok(falls[0].options.duration >= 135 && falls[0].options.duration <= 580);
  falls.length = 0;
  send('shades', 'pointerdown', 550, 0);
  send('shades', 'pointermove', 450, -60);
  assert.deepEqual(falls.map(f => [f.id, f.frames[0].translate]), [['wizard', '0px -14px']], 'losing its last support drops the rider');
  send('shades', 'pointerup', 450, -60);
  falls.length = 0;
  // 向左大力甩：顺着惯性飞向左侧撞墙并反弹；停住再松手就直直落下。
  const flick = releaseAt => {
    send('cowboy', 'pointerdown', 300, 0, 0);
    for (let i = 1; i <= 5; i++) send('cowboy', 'pointermove', 300 - i * 20, -i * 10, i * 20);
    send('cowboy', 'pointerup', 200, -50, releaseAt);
    return falls.at(-1);
  };
  const thrown = flick(110);
  const xs = thrown.frames.map(f => parseFloat(f.translate.split(' ')[0]));
  const ys = thrown.frames.map(f => parseFloat(f.translate.split(' ')[1]));
  assert.ok(xs[1] < xs[0] && Math.min(...xs) < xs[0] - 100, 'a flick carries the piece leftward in the throw direction');
  assert.ok(xs.at(-1) > Math.min(...xs) + 100, 'hitting the left wall rebounds it back rightward');
  assert.ok(Math.min(...ys) < -50, 'an upward flick arcs above the hand');
  assert.equal(parseFloat(flick(400).frames[0].translate), 0, 'pausing before release drops it straight down');

  // 飞到半空时抓住：原来的飞行停下，不移动就松手，从抓住的高度落下。
  const flight = falls.at(-1);
  flight.playState = 'running';
  win.getComputedStyle = () => ({ translate: '222px -40px' });
  falls.length = 0;
  send('cowboy', 'pointerdown', 222, -40, 500);
  assert.equal(flight.playState, 'idle', 'catching it stops the flight');
  send('cowboy', 'pointerup', 222, -40, 900);
  assert.deepEqual(falls.map(f => [f.id, f.frames[0].translate]), [['cowboy', '0px -40px']], 'it falls again from where it was caught');
  pile.dispose();

  const still = setup(false);
  still.send('cowboy', 'pointerdown', 500, 0);
  still.send('cowboy', 'pointermove', 300, -100);
  still.send('cowboy', 'pointerup', 300, -100);
  assert.equal(still.falls.length, 0, 'motion off places it directly');
  still.pile.dispose();
});

test('clawd-pile: free drag height, mid-air catch shake, small-small & small-big collisions, big-small collide, 3x flee, reduced-motion and held cleanup', () => {
  function createPileRig({ motion = true, prefersReduced = false, withLarge = false, saved = null, onSupportLost, onBonk } = {}) {
    const storage = createStorage(saved ? { 'cw3:clawd-pile-positions': JSON.stringify(saved) } : {});
    const { doc, win } = createFakeDom({ storage });
    let clock = 1000, nextTimer = 1, nextRaf = 1;
    const timers = new Map(), rafs = new Map();
    const shellFx = [], artFx = [], starFx = [];
    win.matchMedia = () => ({ matches: prefersReduced, addEventListener() {} });
    win.addEventListener = () => {};
    win.performance = { now: () => clock };
    win.setTimeout = (fn, ms = 0) => {
      const id = nextTimer++;
      timers.set(id, { fn, at: clock + ms, ms });
      return id;
    };
    win.clearTimeout = id => { timers.delete(id); };
    win.requestAnimationFrame = fn => {
      const id = nextRaf++;
      rafs.set(id, fn);
      return id;
    };
    win.cancelAnimationFrame = id => { rafs.delete(id); };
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
      if (tag === 'div') node.getBoundingClientRect = () => ({ left: 0, top: 600, right: 600, bottom: 600, width: 600, height: 0 });
      if (tag === 'span') node.animate = (frames, options) => {
        const fx = { id: node.dataset.clawdId, frames, options, playState: 'finished', cancel() { this.playState = 'idle'; this.oncancel?.(); } };
        shellFx.push(fx);
        return fx;
      };
      if (tag === 'img') node.animate = (frames, options) => {
        const fx = { id: node.parentElement?.dataset?.clawdId, frames, options, playState: 'running', cancel() { this.playState = 'idle'; this.oncancel?.(); } };
        artFx.push(fx);
        return fx;
      };
      if (tag === 'i') node.animate = (frames, options) => {
        const fx = { cls: node.className, frames, options, playState: 'running', cancel() { this.playState = 'idle'; this.oncancel?.(); } };
        starFx.push(fx);
        return fx;
      };
      return node;
    };
    const form = doc.createElement('form');
    let large = null;
    if (withLarge) {
      large = doc.createElement('button');
      large.getBoundingClientRect = () => ({ left: 350, top: 552, right: 398, bottom: 600, width: 48, height: 48 });
      form.append(large);
    }
    doc.body.append(form);
    const pile = mountClawdPile({ doc, win, form, lane: createImmediateLane(), large, motion, onSupportLost, onBonk });
    const piece = id => [...form.querySelectorAll('.cwn-pile-piece')].find(n => n.dataset.clawdId === id);
    const xOf = id => parseFloat(piece(id).style.getPropertyValue('--cwn-pile-x'));
    const yOf = id => parseFloat(piece(id).style.getPropertyValue('--cwn-pile-y'));
    const send = (id, type, x, y, timeStamp = clock) => piece(id).querySelector('button').dispatchEvent({ type, bubbles: false, button: 0, pointerId: 1, clientX: x, clientY: y, timeStamp });
    return { doc, win, pile, piece, xOf, yOf, send, advance, timers, rafs, shellFx, artFx, starFx, setClock: v => { clock = v; } };
  }

  // 1. 放开 130px 拖高上限 + 拖动倾角 + 半空截胡微震 + data-cwn-clawd-held 全退出路径释放
  {
    const rig = createPileRig({ saved: { cowboy: { dx: -100, on: [] }, shades: { dx: 100, on: [] }, wizard: { dx: 200, on: [] } } });
    const held = () => rig.doc.documentElement.hasAttribute('data-cwn-clawd-held');
    rig.send('cowboy', 'pointerdown', 200, 0, 1000);
    assert.equal(held(), true);
    rig.send('cowboy', 'pointermove', 230, -260, 1016);
    assert.equal(rig.yOf('cowboy'), -260, '放开 130px 拖高上限，可拖至 260px');
    assert.ok(rig.piece('cowboy').style.getPropertyValue('--cwn-pile-tilt').endsWith('deg'), '拖动时写入 --cwn-pile-tilt');
    rig.send('cowboy', 'pointerup', 230, -260, 1200);
    assert.equal(held(), false, 'pointerup 释放 data-cwn-clawd-held');
    assert.equal(rig.piece('cowboy').style.getPropertyValue('--cwn-pile-tilt'), '', '松手清理 --cwn-pile-tilt');

    // 半空截胡微震（160ms + 迸星）
    const activeFlight = rig.shellFx.at(-1);
    activeFlight.playState = 'running';
    rig.win.getComputedStyle = () => ({ translate: '220px -70px' });
    rig.artFx.length = 0; rig.starFx.length = 0;
    rig.send('cowboy', 'pointerdown', 220, -70, 1300);
    assert.ok(rig.artFx.some(f => f.id === 'cowboy' && f.options.duration === 160), '半空截胡触发 160ms 惊魂微震');
    assert.ok(rig.starFx.length >= 2, '半空截胡迸出像素星');
    rig.send('cowboy', 'pointercancel', 220, -70, 1350);
    assert.equal(held(), false, 'pointercancel 释放 data-cwn-clawd-held');

    // lostpointercapture 与 dispose 路径必释放 data-cwn-clawd-held
    rig.send('cowboy', 'pointerdown', 200, 0, 1400);
    assert.equal(held(), true);
    rig.send('cowboy', 'lostpointercapture', 200, 0, 1420);
    assert.equal(held(), false, 'lostpointercapture 释放 data-cwn-clawd-held');

    // 快甩途中只收到 lostpointercapture、没有 pointerup：照样按手速甩出去，不退回原位
    const before = Number.parseFloat(rig.piece('cowboy').style.getPropertyValue('--cwn-pile-x'));
    rig.send('cowboy', 'pointerdown', 200, 0, 1430);
    for (let i = 1; i <= 4; i++) rig.send('cowboy', 'pointermove', 200 + 30 * i, -30 * i, 1430 + 16 * i);
    rig.send('cowboy', 'lostpointercapture', 320, -120, 1495);
    assert.ok(Number.parseFloat(rig.piece('cowboy').style.getPropertyValue('--cwn-pile-x')) > before + 120, '丢失鼠标时保留惯性');

    rig.send('cowboy', 'pointerdown', 200, 0, 1500);
    assert.equal(held(), true);
    rig.pile.dispose();
    assert.equal(held(), false, 'dispose 释放 data-cwn-clawd-held');
    assert.equal(rig.timers.size, 0, 'dispose 清理全部计时器');
    assert.equal(rig.rafs.size, 0, 'dispose 清理全部 rAF');
  }

  // 2. 小撞小撞散堆叠 + 触发 onSupportLost
  {
    let supportLost = 0;
    const rig = createPileRig({
      saved: { cowboy: { dx: 0, on: [] }, wizard: { dx: 0, on: ['cowboy'] }, shades: { dx: -220, on: [] } },
      onSupportLost: () => { supportLost++; },
    });
    // 让大只坐在 wizard（骑在 cowboy 身上）上
    rig.pile.ride.finish(0, -28, 'wizard');
    const cowboyBefore = rig.xOf('cowboy');
    // 将 shades 拖至 x=180 处、y=40，向右快甩使落点直击 x=300 的 cowboy
    rig.send('shades', 'pointerdown', 80, 0, 1000);
    rig.send('shades', 'pointermove', 130, -40, 1020);
    rig.send('shades', 'pointermove', 160, -40, 1040);
    rig.send('shades', 'pointermove', 190, -40, 1060);
    rig.send('shades', 'pointerup', 190, -40, 1070);
    assert.ok(Math.abs(rig.xOf('cowboy') - cowboyBefore) >= 30, '被撞小 Clawd 被弹开');
    assert.equal(supportLost, 1, '撞散驮着大只的底座时触发 onSupportLost');
    assert.equal(rig.yOf('wizard'), 0, '原本踩在 cowboy 身上的 wizard 随之落回地面');
    rig.pile.dispose();
  }

  // 3. 小撞大弹回 + 触发 onBonk
  {
    const bonks = [];
    const rig = createPileRig({
      withLarge: true,
      saved: { cowboy: { dx: -160, on: [] }, shades: { dx: -240, on: [] }, wizard: { dx: 200, on: [] } },
      onBonk: payload => bonks.push(payload),
    });
    rig.send('cowboy', 'pointerdown', 140, 0, 1000);
    rig.send('cowboy', 'pointermove', 190, -30, 1020);
    rig.send('cowboy', 'pointermove', 240, -30, 1040);
    rig.send('cowboy', 'pointermove', 280, -30, 1060);
    rig.send('cowboy', 'pointerup', 280, -30, 1070);
    assert.equal(bonks.length, 1, '高速小 Clawd 撞进大只命中区触发 onBonk');
    assert.equal(bonks[0].by, 'cowboy');
    assert.equal(bonks[0].dir, 1);
    assert.ok(bonks[0].speed >= 0.45);
    assert.ok(Math.abs(rig.xOf('cowboy') - 353) >= 40, '小 Clawd 撞大只后弹回安全空地');
    rig.pile.dispose();
  }

  // 4. 大撞小 ride.collide 去重与散开
  {
    const rig = createPileRig({
      withLarge: true,
      saved: { cowboy: { dx: 50, on: [] }, shades: { dx: -240, on: [] }, wizard: { dx: -180, on: [] } },
    });
    const before = rig.xOf('cowboy');
    assert.equal(rig.pile.ride.collide(0, -10, 1.2, 0.2, 77), true, '大只高速掠过命中地面小 Clawd');
    const after = rig.xOf('cowboy');
    assert.ok(Math.abs(after - before) >= 30, '被大只撞开');
    assert.equal(rig.pile.ride.collide(after - 353, -10, 1.2, 0.2, 77), false, '同一 flightId 内去重不再重复撞击');
    assert.equal(rig.pile.ride.collide(after - 353, -10, 1.2, 0.2, 78), true, '新 flightId 可再次命中');
    rig.pile.dispose();
  }

  // 5. 同一只小 Clawd 12s 内连甩 3 次后扭头躲开并装睡
  {
    const rig = createPileRig({
      saved: { cowboy: { dx: 0, on: [] }, shades: { dx: -280, on: [] }, wizard: { dx: -240, on: [] } },
    });
    const flingOnce = baseT => {
      rig.setClock(baseT);
      const startX = rig.xOf('cowboy');
      const dir = startX > 360 ? -1 : 1;
      rig.send('cowboy', 'pointerdown', startX, 0, baseT);
      for (let i = 1; i <= 4; i++) rig.send('cowboy', 'pointermove', startX + dir * i * 10, -24, baseT + i * 20);
      rig.send('cowboy', 'pointerup', startX + dir * 40, -24, baseT + 90);
    };
    flingOnce(1000);
    rig.advance(1000);
    flingOnce(3000);
    rig.advance(1000);
    flingOnce(5000);
    const landedX = rig.xOf('cowboy');
    rig.advance(2500);
    const fledX = rig.xOf('cowboy');
    assert.ok(Math.abs(fledX - landedX) >= 44, `连甩 3 次后应扭头躲开 48–90px (移动 ${Math.abs(fledX - landedX)}px)`);
    assert.equal(rig.piece('cowboy').dataset.pose, 'sleep', '躲开落地后缩成 sleep 装睡');
    // 计数已清零：再甩 1 次不会立刻再次触发躲人
    flingOnce(9000);
    const afterOneX = rig.xOf('cowboy');
    rig.advance(2500);
    assert.equal(rig.xOf('cowboy'), afterOneX, '清零计数后单次甩出不触发连甩躲人');
    rig.pile.dispose();
    assert.equal(rig.timers.size, 0, '连甩躲人计时器在 dispose 后零残留');
  }

  // 6. prefers-reduced-motion 与 motion=off 下零反弹、零动画、零泄漏计时器
  for (const cfg of [{ motion: false, prefersReduced: false }, { motion: true, prefersReduced: true }]) {
    const rig = createPileRig({ ...cfg, saved: { cowboy: { dx: 0, on: [] }, shades: { dx: -200, on: [] }, wizard: { dx: 200, on: [] } } });
    rig.send('cowboy', 'pointerdown', 300, 0, 1000);
    rig.send('cowboy', 'pointermove', 240, -180, 1020);
    rig.send('cowboy', 'pointermove', 180, -180, 1040);
    rig.send('cowboy', 'pointerup', 180, -180, 1050);
    assert.equal(rig.shellFx.length, 0, '减弱动效下零飞行/弹跳动画');
    assert.equal(rig.artFx.length, 0, '减弱动效下零压扁/翻滚动画');
    assert.equal(rig.starFx.length, 0, '减弱动效下零像素星');
    assert.equal(rig.timers.size, 0, '减弱动效下不留任何计时器');
    assert.equal(rig.rafs.size, 0, '减弱动效下不留任何 rAF');
    rig.pile.dispose();
  }
});

test('clawd-pile: a piece released near another snaps right above it', () => {
  const spread = () => ({ cowboy: { x: 100, on: [] }, shades: { x: 300, on: [] }, wizard: { x: 500, on: [] } });
  for (const [x, expected] of [[100, 100], [132, 100], [68, 100], [134, 134]]) {
    const state = spread();
    dropPile(state, 'wizard', x, 40, 600);
    assert.deepEqual(state.wizard, { x: expected, on: expected === 100 ? ['cowboy'] : [] }, `released at ${x}`);
  }
  const pair = { ...spread(), shades: { x: 134, on: [] } };
  dropPile(pair, 'wizard', 110, 40, 600);
  assert.deepEqual(pair.wizard, { x: 118, on: ['cowboy', 'shades'] }, 'two neighbours share the rider');

  const tower = spread();
  dropPile(tower, 'wizard', 110, 40, 600);
  dropPile(tower, 'shades', 90, 60, 600);
  assert.deepEqual([tower.shades.x, tower.shades.on], [100, ['wizard']], 'the highest piece catches it');
  unseat(tower, 'wizard', 600);
  assert.deepEqual([tower.shades.x, tower.shades.on], [100, ['cowboy']], 'pulling the middle out lowers the top one');

  const onBig = spread();
  dropPile(onBig, 'wizard', 230, 40, 600, { big: 200 });
  assert.deepEqual(onBig.wizard, { x: 200, on: ['big'] });
  align(onBig, 600, 20);
  assert.equal(onBig.wizard.x, 20, 'a rider follows the big one after a reload');
});

test('clawd-pile: pieces pushed to the same edge by a narrow window never share a spot', () => {
  const saved = { cowboy: { dx: 339, on: [] }, shades: { dx: 373, on: [] }, wizard: { dx: 339, on: ['cowboy'] } };
  for (const width of [838, 772, 320, 140]) {
    const state = loadPile(saved, width);
    assert.ok(Math.abs(state.cowboy.x - state.shades.x) >= 34, `width ${width}`);
    assert.equal(state.wizard.x, state.cowboy.x, 'the rider stays on its base');
  }
});

test('clawd-pile: single-actor hold preserves siblings, GPU-safe frames omit zIndex, touch threshold, pet soothes grudge, 4-tap protest, cushion, ride.eject, and resetPosition', () => {
  const storage = createStorage({ 'cw3:clawd-pile-positions': JSON.stringify({ cowboy: { dx: -160, on: [] }, shades: { dx: 0, on: [] }, wizard: { dx: 160, on: [] } }) });
  const { doc, win } = createFakeDom({ storage });
  let clock = 1000, nextTimer = 1, nextRaf = 1;
  const timers = new Map(), rafs = new Map(), shellFx = [], artFx = [], starFx = [];
  win.matchMedia = () => ({ matches: false, addEventListener() {} });
  win.addEventListener = () => {};
  win.getComputedStyle = el => ({ translate: `${el?.style?.getPropertyValue('--cwn-pile-x') || '0px'} ${el?.style?.getPropertyValue('--cwn-pile-y') || '0px'}` });
  win.performance = { now: () => clock };
  win.setTimeout = (fn, ms = 0) => { const id = nextTimer++; timers.set(id, { fn, at: clock + ms }); return id; };
  win.clearTimeout = id => { timers.delete(id); };
  win.requestAnimationFrame = fn => { const id = nextRaf++; rafs.set(id, fn); return id; };
  win.cancelAnimationFrame = id => { rafs.delete(id); };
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
    if (tag === 'div') node.getBoundingClientRect = () => ({ left: 0, top: 600, right: 600, bottom: 600, width: 600, height: 0 });
    if (tag === 'span') node.animate = (frames, options) => {
      const fx = { id: options.id, actor: node.dataset.clawdId, frames, options, playState: 'running', cancel() { this.playState = 'idle'; this.oncancel?.(); }, finish() { this.playState = 'finished'; this.onfinish?.(); } };
      shellFx.push(fx);
      return fx;
    };
    if (tag === 'img') node.animate = (frames, options) => {
      const fx = { id: node.parentElement?.dataset?.clawdId, frames, options, playState: 'running', cancel() { this.playState = 'idle'; this.oncancel?.(); } };
      artFx.push(fx);
      return fx;
    };
    if (tag === 'i') node.animate = (frames, options) => {
      const fx = { cls: node.className, frames, options, playState: 'running', cancel() { this.playState = 'idle'; this.oncancel?.(); } };
      starFx.push(fx);
      return fx;
    };
    return node;
  };
  const form = doc.createElement('form');
  const large = doc.createElement('button');
  large.getBoundingClientRect = () => ({ left: 260, top: 552, right: 308, bottom: 600, width: 48, height: 48 });
  form.append(large);
  doc.body.append(form);

  let bigCushions = 0;
  const pile = mountClawdPile({ doc, win, form, lane: createImmediateLane(), large, motion: true, onCushion: () => { bigCushions++; } });
  const piece = id => [...form.querySelectorAll('.cwn-pile-piece')].find(n => n.dataset.clawdId === id);
  const xOf = id => parseFloat(piece(id).style.getPropertyValue('--cwn-pile-x'));
  const send = (id, type, x, y, ts = clock, pointerType = 'mouse') =>
    piece(id).querySelector('button').dispatchEvent({ type, bubbles: false, button: 0, pointerId: 1, pointerType, clientX: x, clientY: y, timeStamp: ts });

  // 1. 单只接管：先戳醒 shades，再按 cowboy，shades 不能被强行打回 sleep
  send('shades', 'pointerdown', 300, 0, clock);
  send('shades', 'pointerup', 300, 0, clock + 20);
  assert.equal(piece('shades').dataset.pose, 'sit', 'shades 处于清醒坐姿');
  clock += 100;
  send('cowboy', 'pointerdown', 140, 0, clock);
  assert.equal(piece('shades').dataset.pose, 'sit', '碰 cowboy 时，清醒的 shades 不会被强行扑倒装睡');
  send('cowboy', 'pointerup', 140, 0, clock + 20);

  // 2. 触屏 8px 抖动不误判成拖拽
  const cowboyX0 = xOf('cowboy');
  clock += 200;
  send('cowboy', 'pointerdown', 140, 0, clock, 'touch');
  send('cowboy', 'pointermove', 146, -2, clock + 16, 'touch'); // 8px < 11px
  send('cowboy', 'pointerup', 146, -2, clock + 32, 'touch');
  assert.equal(xOf('cowboy'), cowboyX0, '触屏 8px 抖动不触发拖拽位移');

  // 3. 长按 450ms 摸头哄好小 Clawd：冒星 + 弹性微压 + 清零连甩记仇
  const starsBefore = starFx.length, artBefore = artFx.length;
  clock += 200;
  send('cowboy', 'pointerdown', 140, 0, clock);
  advance(480);
  assert.ok(starFx.length > starsBefore, '长按摸头冒出像素星');
  assert.ok(artFx.slice(artBefore).some(f => f.id === 'cowboy' && f.options.duration === 260), '长按摸头触发 260ms 弹性轻压');
  send('cowboy', 'pointerup', 140, 0, clock + 10);

  // 4. 快速连戳 4 下触发 360ms 左右摇晃抗议 + 冒星
  const artTapBefore = artFx.length;
  const computed = win.getComputedStyle;
  for (let i = 0; i < 4; i++) {
    clock += 120;
    if (i === 3) {
      const jump = parseFloat(shellFx.at(-1).frames[1].translate.split(' ')[1]);
      assert.equal(jump, -10);
      win.getComputedStyle = el => el === piece('wizard') ? { translate: `${xOf('wizard')}px ${jump}px` } : computed(el);
    }
    send('wizard', 'pointerdown', 460, 0, clock);
    win.getComputedStyle = computed;
    assert.equal(piece('wizard').hasAttribute('data-held'), false, '小跳期间继续戳不会触发空中抓取');
    send('wizard', 'pointerup', 460, 0, clock + 20);
  }
  assert.ok(artFx.slice(artTapBefore).some(f => f.id === 'wizard' && f.options.duration === 360), '连戳 4 下触发 360ms 晃身抗议');

  // 5. 叠到大 Clawd 头上触发 onCushion，随后大 Clawd 高速甩出调用 ride.eject 甩飞骑乘者，且关键帧零 zIndex
  clock += 300;
  send('wizard', 'pointerdown', 460, 0, clock);
  send('wizard', 'pointermove', 263, -40, clock + 30);
  send('wizard', 'pointerup', 263, -40, clock + 300); // 慢放吸附到大 Clawd 头顶
  assert.equal(bigCushions, 1, '小分身落到大 Clawd 头顶触发承重微压 onCushion');
  assert.equal(pile.ride.riders(), 1, 'wizard 正在骑大 Clawd');

  pile.ride.start(0, -40);
  shellFx.length = 0;
  const ejected = pile.ride.eject(0, -40, { x: 1.2, y: -0.5 });
  assert.equal(ejected, true, '大 Clawd 甩出时 ride.eject 成功甩落骑乘小分身');
  assert.equal(pile.ride.riders(), 0, '甩落后不再骑乘大 Clawd');
  assert.ok(shellFx.some(f => f.actor === 'wizard'), '被甩落的 wizard 启动抛物线飞行动画');
  for (const fx of shellFx) {
    assert.ok(fx.frames.every(frame => !('zIndex' in frame)), 'WAAPI 飞行关键帧不含 zIndex，确保走 GPU 合成器');
  }
  assert.equal(piece('wizard').hasAttribute('data-airborne'), true, '飞行期间通过 data-airborne 控层级');
  const wizardFx = shellFx.at(-1);
  advance(wizardFx.options.duration + 10);
  assert.equal(piece('wizard').style.getPropertyValue('z-index'), '8', '落地计时器先于动画结束时仍保持飞行层级');
  wizardFx.finish();
  assert.equal(piece('wizard').hasAttribute('data-airborne'), false, '落地完成后清理 data-airborne');
  const restedZ = String(Math.round(Math.abs(parseFloat(piece('wizard').style.getPropertyValue('--cwn-pile-y'))) / 14) + 1);
  assert.notEqual(restedZ, '8');
  assert.equal(piece('wizard').style.getPropertyValue('z-index'), restedZ, '动画 onfinish 重画后 z-index 恢复落地层级');

  // 6. resetPosition 清除自定义位置并恢复默认叠放
  assert.equal(pile.isCustomized(), true);
  pile.resetPosition();
  assert.equal(pile.isCustomized(), false, 'resetPosition 后 isCustomized 归 false');
  assert.equal(storage.getItem('cw3:clawd-pile-positions'), null, 'resetPosition 清除持久化位置');

  const root = form.querySelector('.cwn-pile');
  for (const event of ['pointerup', 'pointercancel']) {
    pile.setReading(true);
    send('shades', 'pointerdown', 300, 0);
    pile.setReading(false);
    assert.equal(root.hasAttribute('data-resting'), false);
    send('shades', event, 300, 0);
    assert.equal(root.hasAttribute('data-resting'), true, event + ' 后恢复待机');
  }

  pile.dispose();
  assert.equal(timers.size, 0, 'dispose 后零残留计时器');
});

test('clawd-pile perf: 20 rapid #qr--bar mutations skip hidden drawer mode, coalesce to 1 rAF when exposed, and clean up on dispose', () => {
  const { doc, win } = createFakeDom({ storage: createStorage() });
  let rectCalls = 0, nextRaf = 1;
  const rafs = new Map(), mObservers = [];
  win.matchMedia = () => ({ matches: false, addEventListener() {} });
  win.addEventListener = () => {};
  win.visualViewport = { addEventListener() {} };
  win.performance = { now: () => 1000 };
  win.setTimeout = () => 1;
  win.clearTimeout = () => {};
  win.requestAnimationFrame = fn => { const id = nextRaf++; rafs.set(id, fn); return id; };
  win.cancelAnimationFrame = id => { rafs.delete(id); };
  win.MutationObserver = class {
    constructor(cb) { this.cb = cb; this.target = null; mObservers.push(this); }
    observe(target) { this.target = target; }
    disconnect() { this.target = null; }
  };

  const create = doc.createElement.bind(doc);
  doc.createElement = tag => {
    const node = create(tag);
    node.getBoundingClientRect = () => {
      rectCalls++;
      return { left: 0, top: 600, right: 600, bottom: 630, width: 600, height: 30 };
    };
    return node;
  };

  const form = doc.createElement('form');
  const qrBar = doc.createElement('div'); qrBar.id = 'qr--bar';
  form.dataset.cwnDrawer = 'closed';
  form.append(qrBar);
  doc.body.append(form);

  const pile = mountClawdPile({ doc, win, form, lane: createImmediateLane(), large: null, motion: false });
  const qrWatch = mObservers.find(o => o.target === qrBar);
  const outerWatch = mObservers.find(o => o.target === form);
  assert.ok(qrWatch && outerWatch, 'pile 绑定了 qrWatch 与 form 观察器');

  // 1. data-cwn-drawer="closed" 时连续插入 20 个按钮：0 次排帧、0 次测量
  rafs.clear();
  rectCalls = 0;
  for (let i = 0; i < 20; i++) {
    const btn = doc.createElement('div'); btn.className = 'qr--button';
    qrBar.append(btn);
    qrWatch.cb([{ type: 'childList', target: qrBar, addedNodes: [btn], removedNodes: [] }]);
  }
  assert.equal(rafs.size, 0, '抽屉收起态下 #qr--bar 变动不排 geomFrame');
  assert.equal(rectCalls, 0, '抽屉收起态下零 getBoundingClientRect');

  // 2. 展开态（无 data-cwn-drawer）下连续 20 次变动（即使使用 createImmediateLane）严格合并为 1 个 rAF
  delete form.dataset.cwnDrawer;
  outerWatch.cb([{ type: 'attributes', target: form, attributeName: 'data-cwn-drawer' }]);
  for (let i = 0; i < 20; i++) {
    qrWatch.cb([{ type: 'childList', target: qrBar, addedNodes: [], removedNodes: [] }]);
  }
  assert.equal(rafs.size, 1, '展开属性切换 + 20 次 QR 变动严格合帧为 1 个 rAF');
  const [[rafId, rafFn]] = [...rafs.entries()];
  rafs.delete(rafId);
  rafFn();
  assert.equal(rectCalls, 1 + 1 + 20, '单帧仅测量 root(1) + qrBar(1) + 20 个可见按钮(20)');

  // 3. 排队中的 geomFrame 在 dispose 时被干净取消
  qrWatch.cb([{ type: 'childList', target: qrBar, addedNodes: [], removedNodes: [] }]);
  assert.equal(rafs.size, 1);
  pile.dispose();
  assert.equal(rafs.size, 0, 'dispose 干净取消未执行的 geomFrame');
});
