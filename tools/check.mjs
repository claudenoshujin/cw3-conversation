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
console.log(bad ? `${bad} 处问题` : '路径和依赖方向都没问题');
process.exitCode = bad ? 1 : 0;
