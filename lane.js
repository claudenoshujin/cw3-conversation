/** Scheduling boundary: keyed, latest-write per region; no background work. */
export function createLane(win) {
  const tasks = new Map();
  const counts = Object.create(null);
  let frame = 0, closed = false;
  function request(key, fn) {
    if (closed) return;
    tasks.set(key, fn);
    if (!frame) frame = win.requestAnimationFrame(() => {
      frame = 0;
      const work = Array.from(tasks);
      tasks.clear();
      for (const [name, render] of work) {
        if(closed)break;
        counts[name] = (counts[name] || 0) + 1;
        try{render();}catch(error){win.console?.error?.('[CW3 region]',name,error);}
      }
    });
  }
  return {
    request,
    snapshot: () => ({ ...counts }),
    dispose() { closed = true; if (frame) win.cancelAnimationFrame(frame); tasks.clear(); },
  };
}
