// Single source of truth for CW3 settings. Preserves all cw3:* keys and
// legacy claude-web:* fallbacks verbatim; theme/plugin modules register their
// own groups dynamically via registerGroup(). A theme group also passes
// theme: { key, label } so the preferences page can list it.
export const COLOR_LIST = [
 ['bg', '页面'], ['card', '输入框'], ['quote', '气泡'], ['rail', '侧栏'],
 ['ink', '文字'], ['muted', '辅助文字'], ['line', '分隔线'], ['accent', '强调'], ['hover', '悬停'],
];
export const colorOK = s => /^#[a-f\d]{6}$/i.test(String(s ?? ''));

const asSpacing = raw => {
 const s = String(raw ?? '').trim();
 if (!s) return '';
 const n = Number(s);
 return n >= 1.2 && n <= 2.2 && Math.abs(n * 10 - Math.round(n * 10)) < 1e-6 ? n.toFixed(1) : '';
};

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
   ['reading-weight', '文字粗细', '400', [300, 700, 50]],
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
   ['lines', '输入框高度', '1', [1, 8, 1], { legacy: ['composer-lines'] }],
   ['recentSize', '侧栏「最近」大小', 'l', [['s', '小'], ['m', '中'], ['l', '大'], ['xl', '特大']], { legacy: ['recents-size'] }],
   ['avatars', '显示头像', true, null, { legacy: ['avatars'] }],
   ['sideSwipe', '从屏幕边缘滑动打开侧栏', true, null, { legacy: ['side-swipe'] }],
  ],
 },
 {
  id: 'clawd', label: 'Clawd', order: 30,
  fields: [
   ['clawd', '显示 Clawd', true, null, { legacy: ['clawd'] }],
   ['pile', '小 Clawd 堆叠', true, null, { legacy: ['clawd-pile'] }],
   ['motion', '待机动效', true, null, { legacy: ['motion'] }],
   ['decorations', '显示装饰', true, null, { legacy: ['decorations'] }],
   ['halloween', '万圣节 Clawd', false, null, { legacy: ['halloween'] }],
   ['halloweenMotion', '节日动画', true],
  ],
  deps: {
   halloweenMotion: s => s.halloween === true,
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
   ['blur', '半透明阅读层', false, null, { legacy: ['bg-blur'] }],
   ['opacity', '阅读层不透明度', '68', [0, 100, 1]],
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
 ['surface', 'classic', [['classic', '官网'], ['plain', '纯白']]],
 ['story', true],
 ['reading-spacing', '', null, { legacy: ['readingSpacing'], validate: asSpacing }],
 ...COLOR_LIST.map(([k]) => ['tint-' + k, '', null, { validate: v => (colorOK(v) ? String(v) : '') }]),
];

function normalizeValue(def, value, fromStorage) {
 const d = def.default;
 if (value == null) return d;
 if (def.validate) return def.validate(value, d);
 if (typeof d === 'boolean') {
  if (typeof value === 'boolean') return value;
  return d ? value !== 'off' : value === 'on';
 }
 const str = String(value);
 if (def.type === 'time') return /^([01]\d|2[0-3]):[0-5]\d$/.test(str) ? str : d;
 if (def.type === 'text') return str.slice(0, 64);
 if (Array.isArray(def.type) && typeof def.type[0] === 'number') {
  const trimmed = str.trim();
  const num = trimmed && Number.isFinite(Number(trimmed)) ? Number(trimmed) : Number(d);
  return String(Math.max(def.type[0], Math.min(def.type[1], num)));
 }
 if (Array.isArray(def.type) && Array.isArray(def.type[0])) {
  return def.type.some(([code]) => code === str) ? str : d;
 }
 return fromStorage ? str : value;
}

export function createPrefs(win = typeof window !== 'undefined' ? window : null) {
 const defs = new Map();
 const values = Object.create(null);
 const groupMap = new Map();
 const listeners = new Set();

 const rawGet = key => {
  try { return win?.localStorage?.getItem(key) ?? null; }
  catch { return null; }
 };
 const rawSet = (key, val) => {
  try { win?.localStorage?.setItem(key, val); return true; }
  catch { return false; }
 };

 function readInitial(def) {
  let raw = rawGet('cw3:' + def.key);
  if (raw == null && def.legacyRead) raw = def.legacyRead(rawGet);
  if (raw == null && def.legacy) {
   for (const old of def.legacy) {
    const hit = rawGet('claude-web:' + old);
    if (hit != null) { raw = hit; break; }
   }
  }
  return normalizeValue(def, raw, true);
 }

 function registerField(key, label, defaultOrFn, type = null, opts = {}) {
  const def = {
   key,
   label,
   default: typeof defaultOrFn === 'function' ? defaultOrFn() : defaultOrFn,
   type,
   legacy: opts.legacy || null,
   legacyRead: opts.legacyRead || null,
   validate: opts.validate || null,
  };
  defs.set(key, def);
  if (!Object.hasOwn(values, key)) values[key] = readInitial(def);
  return def;
 }

 function registerGroup(id, spec) {
  const fields = [];
  for (const row of spec.fields || []) {
   const [key, label, defVal, type = null, opts = {}] = row;
   fields.push(registerField(key, label, defVal, type, opts));
  }
  groupMap.set(id, {
   id,
   label: spec.label,
   open: !!spec.open,
   className: spec.className || '',
   theme: spec.theme || null,
   order: spec.order ?? 100,
   fields,
   deps: spec.deps || {},
  });
  return () => unregisterGroup(id);
 }

 function unregisterGroup(id) {
  groupMap.delete(id);
 }

 function get(key) {
  return values[key];
 }

 function hasStored(key) {
  return rawGet('cw3:' + key) !== null;
 }

 function set(key, value) {
  const def = defs.get(key);
  if (!def) return false;
  const next = normalizeValue(def, value, false);
  if (Object.is(values[key], next)) return false;
  values[key] = next;
  const serialized = typeof next === 'boolean' ? (next ? 'on' : 'off') : String(next);
  const saved = rawSet('cw3:' + key, serialized);
  if (!saved) win?.toastr?.warning?.('当前更改仅在本页有效。');
  for (const entry of [...listeners]) {
   if (entry.all || entry.keys.has(key)) entry.fn(key, next, store);
  }
  return saved;
 }

 function subscribe(keys, fn) {
  const all = keys === '*' || keys == null;
  const setKeys = all ? null : new Set(Array.isArray(keys) ? keys : [keys]);
  const entry = { all, keys: setKeys, fn };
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
 for (const [key, defVal, type = null, opts = {}] of STANDALONE) registerField(key, '', defVal, type, opts);

 const store = { registerGroup, unregisterGroup, get, set, hasStored, subscribe, all, groups, resetColors };
 return store;
}
