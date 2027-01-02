// 酒馆逐个加载扩展，每个都要来回等几次文件。记住上次启动用到的文件，这次一开始就并行取好。
const LIST_KEY = 'cw3:boot-files';
const EXTENSION_ROOT = '/scripts/extensions/';
const LOADABLE = /^\/scripts\/.*\.(?:m?js|css|html)$/;

function readList(storage) {
  try {
    const list = JSON.parse(storage.getItem(LIST_KEY));
    return Array.isArray(list) ? list.filter(url => typeof url === 'string') : [];
  } catch {
    // 名单坏了就当没有，这次启动结束时会重新记。
    return [];
  }
}

function preloadLink(doc, url) {
  const link = doc.createElement('link'), path = url.split('?')[0];
  link.href = url;
  if (/\.m?js$/.test(path)) link.rel = 'modulepreload';
  else {
    link.rel = 'preload';
    link.as = path.endsWith('.css') ? 'style' : 'fetch';
    if (link.as === 'fetch') link.crossOrigin = 'anonymous';
  }
  return link;
}

/** 预取上次用到的文件，并记录这次用到的；返回的 finish 在启动完成后调用，存名单并收走预取标签。 */
export function preloadBootFiles({ doc, win, disabled }) {
  const origin = win.location.origin, began = win.performance.now(), used = new Map();
  const isOff = url => disabled.some(name => url.startsWith(EXTENSION_ROOT + name + '/'));
  const wanted = new Set(readList(win.localStorage).filter(url => !isOff(url)));
  const links = [...wanted].map(url => preloadLink(doc, url));
  doc.head.append(...links);
  const watch = new win.PerformanceObserver(list => {
    for (const entry of list.getEntries()) {
      const url = new URL(entry.name);
      if (entry.startTime < began || url.origin !== origin || !LOADABLE.test(url.pathname)) continue;
      // 预取也会记到这里。卸载或改名的取不到，剔除；升级后 ?ver= 变了，留这次新要的那个。
      if (entry.responseStatus >= 400) continue;
      const file = url.pathname + url.search;
      if (!used.has(url.pathname) || !wanted.has(file)) used.set(url.pathname, file);
    }
  });
  watch.observe({ type: 'resource', buffered: true });
  return function finish() {
    watch.disconnect();
    for (const link of links) link.remove();
    try { win.localStorage.setItem(LIST_KEY, JSON.stringify([...used.values()])); }
    catch (error) { console.warn('[cw3] 启动文件名单没存下来，下次启动不会提速', error); }
  };
}
