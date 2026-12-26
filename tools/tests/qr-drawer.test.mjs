import test from 'node:test';
import assert from 'node:assert/strict';
import { createFakeDom } from './fake-dom.mjs';
import { collectGroups } from '../../src/chat/qr-drawer.js';

test('合并显示的 QR 仍按集合分组，重名按钮独立，重绘后常用标识稳定', () => {
  const { doc } = createFakeDom();
  const bar = doc.createElement('div');
  const combined = doc.createElement('div');
  combined.className = 'qr--buttons';
  bar.append(combined);
  function makeSet(name) {
    const dom = doc.createElement('div');
    dom.className = 'qr--buttons';
    const node = doc.createElement('div');
    node.className = 'qr--button';
    node.textContent = '继续';
    dom.append(node);
    combined.append(dom);
    return { set: { name, dom, qrList: [{ id: 1, dom: node }] } };
  }
  const settings = { config: { setList: [makeSet('剧情')] }, chatConfig: { setList: [makeSet('工具')] } };
  const groups = collectGroups(bar, settings);
  assert.deepEqual(groups.map(group => group.name), ['剧情', '工具']);
  const key = groups[0].entries[0].key;
  assert.notEqual(key, groups[1].entries[0].key);
  combined.replaceChildren();
  settings.config.setList = [makeSet('剧情')];
  assert.equal(collectGroups(bar, settings)[0].entries[0].key, key);
  settings.config.setList[0].set.dom.classList.add('displayNone');
  assert.deepEqual(collectGroups(bar, settings), []);
});
