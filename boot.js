// 扩展入口。排在其他扩展前面，把首屏核心样式/脚本及上次用到的文件并行预取；界面等其他扩展装完再挂，和原来的先后一致。
import { hostExtensions } from './src/host/version-gate.js';
import { preloadBootFiles } from './src/host/boot-files.js';

const LATE_ORDER = 100, SETTLE_MS = 5000, FALLBACK_SETTLE_MS = 15000;
const SHELL_CSS = new URL('./shell.css', import.meta.url).pathname;
// 冷启动兜底清单：直接摊平 shell.css 的 16 张子表与首屏主干模块，消除二级 @import 串行发现瀑布。
const CORE_FILES = [
  SHELL_CSS,
  new URL('./styles/base-shell.css', import.meta.url).pathname,
  new URL('./styles/chat-reading.css', import.meta.url).pathname,
  new URL('./styles/drawers-core.css', import.meta.url).pathname,
  new URL('./styles/world.css', import.meta.url).pathname,
  new URL('./styles/character.css', import.meta.url).pathname,
  new URL('./styles/group.css', import.meta.url).pathname,
  new URL('./styles/popups-menus.css', import.meta.url).pathname,
  new URL('./styles/settings-api.css', import.meta.url).pathname,
  new URL('./styles/extensions.css', import.meta.url).pathname,
  new URL('./styles/controls.css', import.meta.url).pathname,
  new URL('./styles/late-fixes.css', import.meta.url).pathname,
  new URL('./styles/background-glass.css', import.meta.url).pathname,
  new URL('./styles/auto-rewrite.css', import.meta.url).pathname,
  new URL('./styles/littlewhitebox.css', import.meta.url).pathname,
  new URL('./styles/qr-drawer.css', import.meta.url).pathname,
  new URL('./styles/st-mate.css', import.meta.url).pathname,
  new URL('./entry.js', import.meta.url).pathname,
  new URL('./src/core/prefs.js', import.meta.url).pathname,
  new URL('./src/core/lane.js', import.meta.url).pathname,
  new URL('./src/host/native-port.js', import.meta.url).pathname,
  new URL('./src/shell/regions.js', import.meta.url).pathname,
];

const doc = document, disabled = hostExtensions.extension_settings.disabledExtensions;
const finish = preloadBootFiles({ doc, win: window, disabled, coreFiles: CORE_FILES });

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
  setTimeout(finish, FALLBACK_SETTLE_MS);
  const sheet = doc.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = SHELL_CSS;
  const styled = new Promise(resolve => { sheet.onload = sheet.onerror = resolve; });
  doc.head.insertBefore(sheet, styleAnchor());
  await Promise.all([import('./entry.js'), styled]);
}

const { eventSource, eventTypes } = window.SillyTavern.getContext();
eventSource.on(eventTypes.EXTENSION_SETTINGS_LOADED, mount);
// 酒馆就绪后才启用本扩展时，前一个事件已经过去，靠这个补挂。
eventSource.on(eventTypes.APP_READY, mount);
eventSource.on(eventTypes.APP_READY, () => setTimeout(finish, SETTLE_MS));
