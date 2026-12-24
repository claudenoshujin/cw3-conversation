// 页面入口的统一图标：侧栏、个人菜单、设置导航共用。主题按 data-cwn-route 换图。
import { icons } from './ui-icons.js';

export const ROUTE_FILES = Object.freeze({
  presets: 'presets.svg',
  api: 'api-connections.svg',
  formatting: 'format.svg',
  world: 'world-book.svg',
  characters: 'character-card.svg',
  background: 'background.svg',
  extensions: 'extensions.svg',
  preferences: 'preferences.svg',
});
// 没有图标文件的入口，用通用线条图标。
const ROUTE_GLYPHS = { persona: 'card' };

export function routeIcon(doc, key) {
  const file = ROUTE_FILES[key];
  const node = doc.createElement(file ? 'img' : 'span');
  node.className = file ? 'cwn-icon' : 'cwn-svg';
  node.dataset.cwnRoute = key;
  if (file) {
    node.alt = '';
    node.src = new URL('../../icons/' + file, import.meta.url).href;
  } else {
    node.innerHTML = icons[ROUTE_GLYPHS[key]];
  }
  return node;
}
