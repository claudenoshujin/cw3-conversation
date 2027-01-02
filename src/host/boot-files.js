// 酒馆逐个加载扩展，每个都要来回等几次文件。先按核心清单兜底冷启动，再结合上次记录的名单以低抢占优先级并行预取。
const LIST_KEY = 'cw3:boot-files';
const EXTENSION_ROOT = '/scripts/extensions/';
const LOADABLE = /^\/scripts\/.*\.(?:m?js|css|html)$/;
// 抽屉页、次级弹窗、Clawd 像素美术与主题包均属按需/空闲加载资产，禁止挤占首屏预取带宽。
const DEFERRED_ASSET = /\/src\/(?:drawers|clawd|themes)\/|\/src\/host\/extension-sources\.js$/;
const MAX_PRELOADS = 64;
const MAX_SAVED_FILES = 80;
// 预取本身也会产生资源请求；每用旧名单预取两轮后跳过一轮，重采真实加载资源以淘汰废弃项。
const MAX_PRELOAD_RUNS = 2;

function cleanPath(url) {
  const noHash = url.split('#')[0];
  const q = noHash.indexOf('?');
  return q < 0 ? noHash : noHash.slice(0, q);
}

function readState(storage) {
  try {
    const raw = JSON.parse(storage.getItem(LIST_KEY));
    if (Array.isArray(raw)) {
      return { runs: 1, files: raw.filter(url => typeof url === 'string') };
    }
    if (raw && typeof raw === 'object' && Array.isArray(raw.files)) {
      const runs = Number.isInteger(raw.runs) && raw.runs >= 0 ? raw.runs : 1;
      return { runs, files: raw.files.filter(url => typeof url === 'string') };
    }
  } catch {
    // 名单坏了就当没有，这次启动结束时会重新记。
  }
  return { runs: 0, files: [] };
}

function preloadLink(doc, url) {
  const link = doc.createElement('link'), path = cleanPath(url);
  link.href = url;
  // 降低预取网络抢占级别，利用扩展串行间隙填满空闲连接，不阻塞酒馆首屏 /api/settings/get 与聊天读取。
  link.fetchPriority = 'low';
  if (/\.m?js$/.test(path)) link.rel = 'modulepreload';
  else {
    link.rel = 'preload';
    link.as = path.endsWith('.css') ? 'style' : 'fetch';
    if (link.as === 'fetch') link.crossOrigin = 'anonymous';
  }
  return link;
}

/** 预取核心与上次用到的首屏文件，并记录这次实际用到的；返回的 finish 在启动稳定后调用，存名单并收走预取标签。 */
export function preloadBootFiles({ doc, win, disabled = [], coreFiles = [] }) {
  const origin = win.location.origin, began = win.performance.now(), used = new Map();
  const isOff = path => disabled.some(name => path.startsWith(EXTENSION_ROOT + name + '/'));
  const eligible = path => LOADABLE.test(path) && !DEFERRED_ASSET.test(path) && !isOff(path);

  const state = readState(win.localStorage);
  const refreshing = state.files.length > 0 && state.runs >= MAX_PRELOAD_RUNS;
  const savedByPath = new Map();
  if (!refreshing) {
    for (const url of state.files) {
      const path = cleanPath(url);
      if (eligible(path) && !savedByPath.has(path)) savedByPath.set(path, url);
    }
  }

  const coreSet = new Set(), wantedByPath = new Map();
  for (const url of coreFiles) {
    if (typeof url !== 'string') continue;
    const path = cleanPath(url);
    if (!eligible(path) || wantedByPath.has(path)) continue;
    coreSet.add(path);
    wantedByPath.set(path, savedByPath.get(path) ?? url);
    if (wantedByPath.size >= MAX_PRELOADS) break;
  }
  for (const [path, url] of savedByPath) {
    if (wantedByPath.size >= MAX_PRELOADS) break;
    if (!wantedByPath.has(path)) wantedByPath.set(path, url);
  }

  const wanted = new Set(wantedByPath.values());
  const links = [...wanted].map(url => preloadLink(doc, url));
  if (links.length) doc.head.append(...links);

  const scriptPrefix = origin + '/scripts/';
  const watch = win.PerformanceObserver ? new win.PerformanceObserver(list => {
    for (const entry of list.getEntries()) {
      if (entry.startTime < began || entry.responseStatus >= 400) continue;
      const raw = entry.name;
      // 字符串前缀短路：跳过 data:/blob:/跨源与非 /scripts/ 资源，避免对大图 base64 构造 URL 或因异常地址抛错。
      if (typeof raw !== 'string' || !raw.startsWith(scriptPrefix)) continue;
      const file = raw.slice(origin.length).split('#')[0];
      const path = cleanPath(file);
      if (!eligible(path)) continue;
      // 预取也会记到这里。卸载或改名的取不到，剔除；升级后 ?ver= 变了，留这次新要的那个。
      if (!used.has(path) || !wanted.has(file)) used.set(path, file);
    }
  }) : null;
  try { watch?.observe({ type: 'resource', buffered: true }); }
  catch { /* 旧内核不支持 buffered resource 观察时仅保留静态核心预取 */ }

  const didPreloadSaved = !refreshing && savedByPath.size > 0;
  let finished = false;
  return function finish() {
    if (finished) return;
    finished = true;
    watch?.disconnect();
    for (const link of links) link.remove();
    const nextList = [];
    for (const [path, file] of used) {
      if (coreSet.has(path)) continue;
      nextList.push(file);
      if (nextList.length >= MAX_SAVED_FILES) break;
    }
    const nextRuns = nextList.length && didPreloadSaved ? state.runs + 1 : 0;
    try { win.localStorage.setItem(LIST_KEY, JSON.stringify({ runs: nextRuns, files: nextList })); }
    catch (error) { console.warn('[cw3] 启动文件名单没存下来，下次启动不会提速', error); }
  };
}
