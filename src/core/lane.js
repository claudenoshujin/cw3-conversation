/** Scheduling boundary: keyed, latest-write per region; no background work. */
export function createLane(win) {
  const tasks = new Map();
  let frame = 0, closed = false;
  function request(key, fn) {
    if (closed) return;
    tasks.set(key, fn);
    if (!frame) frame = win.requestAnimationFrame(() => {
      frame = 0;
      const work = Array.from(tasks.values());
      tasks.clear();
      // 一块界面出错不能让同一帧的其他更新落空。
      for (const render of work) try { render(); } catch (error) { win.reportError(error); }
    });
  }
  return {
    request,
    dispose() { closed = true; win.cancelAnimationFrame(frame); },
  };
}
