// 扩展入口。排在其他扩展前面，把大家要用的文件并行取好；界面等其他扩展装完再挂，和原来的先后一致。
import { hostExtensions } from './src/host/version-gate.js';
import { preloadBootFiles } from './src/host/boot-files.js';

const LATE_ORDER = 100, SETTLE_MS = 5000;
const doc = document, disabled = hostExtensions.extension_settings.disabledExtensions;
const finish = preloadBootFiles({ doc, win: window, disabled });

// 样式表放回老位置：排在加载顺序大于 100 的扩展前面，免得盖过它们的样式。
function styleAnchor() {
  const late = hostExtensions.extensionNames.filter(name => !disabled.includes(name) && hostExtensions.getExtensionManifest?.(name)?.loading_order > LATE_ORDER);
  const sheets = [...doc.querySelectorAll('link[rel=stylesheet][href^="/scripts/extensions/"]')];
  return sheets.find(sheet => late.some(name => sheet.getAttribute('href').startsWith(`/scripts/extensions/${name}/`))) ?? null;
}

let mounted = false;
async function mount() {
  if (mounted) return;
  mounted = true;
  const sheet = doc.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = new URL('shell.css', import.meta.url).pathname;
  const styled = new Promise(resolve => { sheet.onload = sheet.onerror = resolve; });
  doc.head.insertBefore(sheet, styleAnchor());
  await Promise.all([import('./entry.js'), styled]);
}

const { eventSource, eventTypes } = window.SillyTavern.getContext();
eventSource.on(eventTypes.EXTENSION_SETTINGS_LOADED, mount);
// 酒馆就绪后才启用本扩展时，前一个事件已经过去，靠这个补挂。
eventSource.on(eventTypes.APP_READY, mount);
eventSource.on(eventTypes.APP_READY, () => setTimeout(finish, SETTLE_MS));
