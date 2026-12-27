import { copyPlainText } from '../core/clipboard.js';

const COPY_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';

// Decorates plain <pre><code> blocks inside assistant/user messages with a language header & copy button.
export function createCodeBlocks({ doc, win, signal }) {
  const copyTimers = new Map();

  async function copyCode(copy, code) {
    const ok = await copyPlainText(doc, win, code.textContent);
    if (!copy.isConnected) return;
    copy.dataset.cwnCopy = ok ? 'ok' : 'failed';
    copy.setAttribute('aria-label', ok ? '已复制代码' : '复制失败');
    win.clearTimeout(copyTimers.get(copy));
    copyTimers.set(copy, win.setTimeout(() => {
      copyTimers.delete(copy);
      delete copy.dataset.cwnCopy;
      copy.setAttribute('aria-label', '复制代码');
    }, 1350));
  }

  function decorate(row) {
    let added = 0;
    for (const pre of row.querySelectorAll('.mes_text pre')) {
      const code = pre.querySelector(':scope > code');
      if (!code || pre.matches('[id],[style],[data-component]') || pre.closest('[data-component]') || pre.querySelector(':scope > .cwn-code-head')) continue;
      const language = Array.from(code.classList).find(a => a.startsWith('language-'))?.slice(9) || '';
      if (language === 'html' && doc.getElementById('TH-render-enabled')?.checked
        && /^\s*(?:<!doctype\s+html\b|<html\b)/i.test(code.textContent)) continue;
      const tools = doc.createElement('div'); tools.className = 'cwn-code-head';
      const name = doc.createElement('span'); name.textContent = language;
      const copy = doc.createElement('button'); copy.type = 'button'; copy.className = 'cwn-code-copy';
      const icon = doc.createElement('span'); icon.className = 'cwn-svg'; icon.setAttribute('aria-hidden', 'true'); icon.innerHTML = COPY_SVG;
      copy.append(icon);
      copy.setAttribute('aria-label', '复制代码');
      copy.addEventListener('click', () => void copyCode(copy, code), { signal });
      tools.append(name, copy);
      pre.prepend(tools);
      added++;
    }
    return added;
  }

  function dispose() {
    for (const timer of copyTimers.values()) win.clearTimeout(timer);
    for (const node of doc.querySelectorAll('.cwn-code-head')) node.remove();
  }

  return { decorate, dispose };
}
