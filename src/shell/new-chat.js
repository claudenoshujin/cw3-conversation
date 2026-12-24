// Orchestrates native "start new chat" confirmation dialog with busy/pending/draft guards.
export function createNewChat({ doc, win, port, canLeaveChat }) {
  let releaseNew = null;

  function openNewChat() {
    if (!canLeaveChat()) return false;
    if (releaseNew) { win.toastr.info('正在打开新建对话确认，请稍候。'); return false; }
    // 欢迎页没有旧对话，酒馆直接新建，不弹确认。
    if (port.canTemporary()) { port.nativeNew(); return true; }
    const watcher = new win.MutationObserver(() => {
      const choice = doc.getElementById('del_chat_checkbox');
      if (!choice) return;
      releaseNew();
      const d = choice.closest('dialog');
      d.setAttribute('data-cwn-new-dialog', '');
      d.querySelector('.popup-button-cancel').textContent = '取消';
      const ok = d.querySelector('.popup-button-ok');
      ok.textContent = '新建';
      choice.addEventListener('change', () => {
        ok.textContent = choice.checked ? '新建并删除旧对话' : '新建';
        ok.toggleAttribute('data-cwn-destructive', choice.checked);
      });
      d.querySelector('label[for=del_chat_checkbox]').classList.add('c110-delete-choice');
    });
    watcher.observe(doc.body, { childList: true });
    const timer = win.setTimeout(() => releaseNew(), 6000);
    releaseNew = () => {
      watcher.disconnect();
      win.clearTimeout(timer);
      releaseNew = null;
    };
    port.nativeNew();
    return true;
  }

  return {
    open: openNewChat,
    dispose() { releaseNew?.(); },
  };
}
