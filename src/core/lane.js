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
      for (const render of work) render();
    });
  }
  return {
    request,
    dispose() { closed = true; win.cancelAnimationFrame(frame); },
  };
}
