import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2] ?? '.';
const allow = {
  core: [], host: ['core'], chat: ['core', 'host'], drawers: ['core', 'host'],
  clawd: ['core', 'host'], themes: ['core'],
  shell: ['core', 'host', 'chat', 'drawers', 'clawd'],
  entry: ['core', 'host', 'chat', 'drawers', 'clawd', 'themes', 'shell'],
};
const area = f => (f.startsWith('src/') ? f.split('/')[1] : 'entry');
const files = ['entry.js', 'shell.css'].concat(
  ['src', 'styles'].filter(d => fs.existsSync(path.join(root, d))).flatMap(d =>
    fs.readdirSync(path.join(root, d), { recursive: true }).map(f => path.posix.join(d, f.replaceAll('\\', '/')))));
let bad = 0;
const fail = msg => { bad++; console.error(msg); };
for (const f of files.filter(f => /\.(js|css)$/.test(f))) {
  const text = fs.readFileSync(path.join(root, f), 'utf8');
  // 字号只用 base-shell.css 里的 --cwn-fs-* 分级；小于 12px 的只剩箭头符号
  if (f.startsWith('styles/')) for (const [, size] of text.matchAll(/(?:font-size\s*:\s*|[\s;{]font\s*:\s*(?:[\w ]+\s)?)([\d.]+)px/g))
    if (Number(size) >= 12) fail(`字号没走分级: ${f} -> ${size}px`);
  // 中文字体没有 510–590 这几档，浏览器会强行描粗，笔画糊在一起
  if (f.endsWith('.css')) for (const [, w] of text.matchAll(/(?:font-weight\s*:\s*|font\s*:\s*(?:italic\s+)?)(5(?:[1-9]\d|0[1-9]))(?!\d)/g))
    fail(`字重会让中文发糊，改用 500 或 600: ${f} -> ${w}`);
  const refs = f.endsWith('.css')
    ? [...text.matchAll(/url\(["']?((?!data:|#|%23)[^"')]+)["']?\)/g)]
    : [...text.matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.[^'"]+)['"]/g),
       ...text.matchAll(/new URL\(['"]([^'"]+)['"](?:\+\w+)?,\s*import\.meta\.url\)/g)];
  for (const [, ref] of refs) {
    const target = path.posix.join(path.posix.dirname(f), ref.split('?')[0]);
    if (!fs.existsSync(path.join(root, target))) fail(`找不到: ${f} -> ${ref}`);
    if (/\.js$/.test(target) && area(f) !== area(target) && !allow[area(f)]?.includes(area(target)))
      fail(`方向不对: ${f} -> ${target}`);
  }
}
console.log(bad ? `${bad} 处问题` : '路径、依赖方向、字号和字重都没问题');
process.exitCode = bad ? 1 : 0;
