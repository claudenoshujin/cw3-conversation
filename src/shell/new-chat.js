// Orchestrates native "start new chat" confirmation dialog with busy/pending/draft guards.
export function createNewChat({ doc, win, port, getTextarea, runNative }) {
  let releaseNew = null;

  function openNewChat() {
    if (port.isBusy()) { win.toastr?.info?.('正在生成回复，请稍后再试。'); return false; }
    if (doc.querySelector('dialog[open]')) return false;
    if (releaseNew) { win.toastr?.info?.('正在打开新建对话确认，请稍候。'); return false; }
    const textarea = getTextarea?.();
    const draft = textarea?.value?.trim() || doc.getElementById('curEditTextarea') || doc.querySelector('#file_form input[type=file]')?.files?.length;
    if (draft) { win.toastr?.info?.('请先处理草稿、附件或正在编辑的消息。'); return false; }
    let modalAbort, timer;
    const watcher = new win.MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node.nodeType !== 1) continue;
        const d = node.matches('dialog') ? node : node.querySelector('dialog');
        if (!d?.querySelector('#del_chat_checkbox')) continue;
        watcher.disconnect();
        win.clearTimeout(timer);
        d.setAttribute('data-cwn-new-dialog', '');
        const label = d.querySelector('label[for=del_chat_checkbox]');
        const cancel = d.querySelector('.popup-button-cancel');
        const ok = d.querySelector('.popup-button-ok');
        if (cancel) cancel.textContent = '取消';
        if (ok) ok.textContent = '新建';
        const choice = d.querySelector('#del_chat_checkbox');
        choice?.addEventListener('change', () => {
          if (!ok) return;
          ok.textContent = choice.checked ? '新建并删除旧对话' : '新建';
          ok.toggleAttribute('data-cwn-destructive', choice.checked);
        });
        if (label) label.classList.add('c110-delete-choice');
        modalAbort = new AbortController();
        d.addEventListener('close', closeNew, { once: true, signal: modalAbort.signal });
        return;
      }
    });
    function closeNew() {
      modalAbort?.abort();
      watcher.disconnect();
      win.clearTimeout(timer);
      releaseNew = null;
    }
    watcher.observe(doc.body, { childList: true });
    timer = win.setTimeout(closeNew, 6000);
    releaseNew = closeNew;
    if (runNative(port.nativeNew)) return true;
    closeNew();
    return false;
  }

  return {
    open: openNewChat,
    dispose() { releaseNew?.(); },
  };
}
