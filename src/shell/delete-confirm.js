// 酒馆的删除确认大多只写“是”，和普通确认长得一样；认出来后把确认按钮标红。
const DELETE = /^\s*([你您]?确[定认]要?)?\s*(删除|解散)|^\s*(are you sure you want to )?delete\b|永久删除|permanently delete/i;
const VAGUE = /^(你确定吗？|are you sure\?)?$/i; // 标题没说清要做什么，得看正文

export function isDeletePrompt(title, body) {
  return DELETE.test(VAGUE.test(title) ? body : title);
}

export function mountDeleteConfirm({ doc, win, signal }) {
  const watcher = new win.MutationObserver(records => {
    for (let i = 0; i < records.length; i++) {
      const added = records[i].addedNodes;
      for (let j = 0; j < added.length; j++) {
        const popup = added[j];
        if (popup.tagName !== 'DIALOG' || !popup.classList?.contains('popup')) continue;
        // 没有“取消”的只是提示，不是确认。
        if (popup.querySelector('.popup-button-cancel')?.style.display === 'none') continue;
        const content = popup.querySelector('.popup-content');
        if (!content) continue;
        const title = content.querySelector('h3')?.textContent.trim() ?? '';
        if (isDeletePrompt(title, content.textContent.replace(title, '')))
          popup.querySelector('.popup-button-ok')?.setAttribute('data-cwn-destructive', '');
      }
    }
  });
  watcher.observe(doc.body, { childList: true });
  signal.addEventListener('abort', () => watcher.disconnect(), { once: true });
}
