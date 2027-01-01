// Single source of truth for CW3 settings. Preserves all cw3:* keys and
// legacy claude-web:* fallbacks verbatim; theme/plugin modules register their
// own groups dynamically via registerGroup(). A theme group also passes
// theme: { key, label } so the preferences page can list it.
export const COLOR_LIST = [
 ['bg', '页面'], ['card', '输入框'], ['quote', '气泡'], ['rail', '侧栏'],
 ['ink', '文字'], ['muted', '辅助文字'], ['line', '分隔线'], ['accent', '强调'], ['hover', '悬停'],
];
export const colorOK = s => /^#[a-f\d]{6}$/i.test(s);

// 旧的“输入框高度”按行数存，换算成等高的像素，升级后高度不变。
const LINE_PX = 22.4, ONE_LINE_PX = 38;
function linesToPixels(raw) {
 const lines = Math.min(8, Number(raw('cw3:lines') ?? raw('claude-web:composer-lines')));
 return lines > 1 ? ONE_LINE_PX + (lines - 1) * LINE_PX : null;
}

// 空值表示用默认尺寸；下限和样式里的 --cwn-col、--cwn-input-min 一致。
const asPixels = min => raw => Number(raw) >= min ? String(Math.round(raw)) : '';

const asSpacing = raw => raw >= 1.2 && raw <= 2.2 ? Number(raw).toFixed(1) : '';

const CORE_GROUPS = [
 {
  id: 'appearance', label: '外观', open: true, order: 10,
  fields: [
   ['theme', '明暗切换', 'day', [['day', '日间'], ['night', '夜间'], ['auto', '跟随系统'], ['schedule', '按时段']], {
    legacyRead: raw => raw('claude-web:theme-auto') === 'auto' ? 'auto' : raw('claude-web:variant') === 'night' ? 'night' : null,
   }],
   ['dawn', '日间开始', '07:00', 'time'],
   ['dusk', '夜间开始', '19:00', 'time'],
   ['reading-face', '正文字体', 'system', [['system', '跟随风格'], ['sans', '无衬线'], ['serif', '宋体'], ['kai', '楷体'], ['mono', '等宽'], ['hei', '黑体'], ['custom', '自定义']]],
   ['fontFamily', '本机字体名称', '', 'text'],
   ['quote-tone', '引号内文字变色', false],
   ['weightScope', '文字粗细应用范围', 'chat', [['chat', '聊天正文'], ['all', '正文和界面文字']]],
   ['reading-weight', '文字粗细', '400', [300, 700, 100], {
    validate: raw => {
      const n = Number(raw);
      if (!Number.isFinite(n)) return '400';
      return String(Math.max(300, Math.min(700, Math.round(n / 100) * 100)));
    },
   }],
  ],
  deps: {
   fontFamily: s => s['reading-face'] === 'custom',
   dawn: s => s.theme === 'schedule',
   dusk: s => s.theme === 'schedule',
  },
 },
 {
  id: 'layout', label: '布局', order: 20,
  fields: [
   ['layout', '设备布局', 'auto', [['auto', '自动'], ['desktop', '桌面'], ['mobile', '手机']]],
   ['recentSize', '侧栏「最近」大小', 'l', [['s', '小'], ['m', '中'], ['l', '大'], ['xl', '特大']], { legacy: ['recents-size'] }],
   ['recentDate', '侧栏「最近」日期', 'en', [['en', '英文（Dec 25）'], ['zh', '中文（12月25日）']]],
   ['avatars', '显示头像', true, null, { legacy: ['avatars'] }],
   ['floorNavigation', '楼层导航', true],
   ['sideSwipe', '从屏幕边缘滑动打开侧栏', true, null, { legacy: ['side-swipe'] }],
  ],
 },
 {
  id: 'clawd', label: 'Clawd', order: 30,
  fields: [
   ['clawd', '显示 Clawd', true, null, { legacy: ['clawd'] }],
   ['pile', '小 Clawd 堆叠', true, null, { legacy: ['clawd-pile'] }],
   ['scrollHide', '翻看历史时隐藏 Clawd', false],
   ['motion', '待机动效', true, null, { legacy: ['motion'] }],
   ['decorations', '显示装饰', true, null, { legacy: ['decorations'] }],
   // costume 标记的字段显示在“Clawd → 节日换装”，主题包里的也一样。
   // 主题包可以再带 preview: { 选项值: { label, hat, pile } }，设置页的预览就会画成那个样子。
   ['halloween', '万圣节 Clawd', false, null, { legacy: ['halloween'], costume: true }],
   ['halloweenMotion', '节日动画', true, null, { costume: true }],
  ],
  deps: {
   pile: s => s.clawd === true,
   scrollHide: s => s.clawd === true,
   motion: s => s.clawd === true,
   decorations: s => s.clawd === true,
   halloween: s => s.clawd === true,
   halloweenMotion: s => s.clawd === true && s.halloween === true,
  },
 },
 {
  id: 'components', label: '组件', order: 40,
  fields: [
   ['genTimer', '生成计时', false, null, { legacy: ['genTimer', 'gen-timer'] }],
  ],
 },
 {
  id: 'background', label: '背景', order: 50,
  fields: [
   ['transparent', '使用酒馆背景', false, null, { legacy: ['bg-transparent'] }],
   ['blur', '半透明阅读层', true, null, { legacy: ['bg-blur'] }],
   ['opacity', '阅读层不透明度', '72', [0, 100, 1]],
   ['imageBlur', '模糊背景图', false, null, { legacy: ['bg-image-blur'] }],
   ['radius', '模糊半径', '8', [0, 30, 1]],
   ['dim', '压暗背景', '0', [0, 85, 1]],
   ['effect', '图片效果', 'none', [['none', '不处理'], ['gray', '黑白'], ['soft', '低饱和'], ['warm', '褐色'], ['vivid', '高饱和']]],
  ],
  deps: {
   radius: s => s.imageBlur === true,
   opacity: s => s.blur === true,
  },
 },
];

const STANDALONE = [
 ['enabled', true],
 ['story', true],
 ['reading-spacing', '', null, { legacy: ['readingSpacing'], validate: asSpacing }],
 ['chatWidth', '', null, { validate: asPixels(560) }],
 ['composerHeight', '', null, { validate: asPixels(37), legacyRead: linesToPixels }],
 ...COLOR_LIST.map(([k]) => ['tint-' + k, '', null, { validate: v => (colorOK(v) ? v : '') }]),
];

function normalizeValue({ default: d, type, validate }, value) {
 if (value == null) return d;
 if (validate) return validate(value);
 if (typeof d === 'boolean') {
  if (typeof value === 'boolean') return value;
  return d ? value !== 'off' : value === 'on';
 }
 if (!Array.isArray(type)) return value;
 // 选项改过名或删掉后，旧记录里的值退回默认。
 if (Array.isArray(type[0])) return type.some(([code]) => code === value) ? value : d;
 return String(Math.max(type[0], Math.min(type[1], Number(value))));
}

export function createPrefs(win) {
 const defs = new Map();
 const values = {};
 const groupMap = new Map();
 const listeners = new Set();

 const rawGet = key => win.localStorage.getItem(key);

 function readInitial(def) {
  let raw = rawGet('cw3:' + def.key) ?? def.legacyRead?.(rawGet);
  for (const old of def.legacy ?? []) raw ??= rawGet('claude-web:' + old);
  return normalizeValue(def, raw);
 }

 function registerField(key, label, defaultOrFn, type = null, opts) {
  const def = { key, label, type, ...opts, default: typeof defaultOrFn === 'function' ? defaultOrFn() : defaultOrFn };
  defs.set(key, def);
  values[key] = readInitial(def);
  return def;
 }

 function registerGroup(id, spec) {
  groupMap.set(id, { deps: {}, ...spec, id, fields: spec.fields.map(row => registerField(...row)) });
  return () => groupMap.delete(id);
 }

 function get(key) {
  return values[key];
 }

 function hasStored(key) {
  return rawGet('cw3:' + key) !== null;
 }

 function set(key, value) {
  const next = normalizeValue(defs.get(key), value);
  if (values[key] === next) return false;
  values[key] = next;
  let saved = true;
  try { win.localStorage.setItem('cw3:' + key, typeof next === 'boolean' ? (next ? 'on' : 'off') : next); }
  catch { saved = false; win.toastr.warning('当前更改仅在本页有效。'); }
  for (const { keys, fn } of [...listeners]) {
   if (keys.has('*') || keys.has(key)) fn(key, next);
  }
  return saved;
 }

 function subscribe(keys, fn) {
  const entry = { keys: new Set([keys].flat()), fn };
  listeners.add(entry);
  return () => listeners.delete(entry);
 }

 function all() {
  return { ...values };
 }

 function groups() {
  return [...groupMap.values()].sort((a, b) => a.order - b.order);
 }

 function resetColors() {
  for (const [k] of COLOR_LIST) set('tint-' + k, '');
 }

 for (const group of CORE_GROUPS) registerGroup(group.id, group);
 for (const [key, ...rest] of STANDALONE) registerField(key, '', ...rest);

 return { registerGroup, get, set, hasStored, subscribe, all, groups, resetColors };
}
