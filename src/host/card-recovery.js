// 新备选回复在出字前终止时，酒馆会退回原回复并重画那一楼，却不通知扩展；4.12.0 之前的酒馆助手因此不再渲染状态栏，露出代码。
// 这里等酒馆助手先处理，仍是代码才补发一次 MESSAGE_UPDATED。
const GRACE_MS = 100;
const FRONTEND = /html>|<head>|<body/;

export function attachCardRecovery({ doc, win, chat, port }) {
  let timer = 0;
  const isOn = id => Boolean(doc.getElementById(id)?.checked);

  function exposed(row) {
    return [...row.querySelectorAll('.mes_text pre')].some(pre => FRONTEND.test(pre.textContent)
      && !pre.closest('[data-tt-runtime-slot-id]')
      && !pre.parentElement.querySelector(':scope > iframe'));
  }

  function check() {
    timer = 0;
    const row = port.atLast();
    // 流式渲染模式把界面画在正文之外，正文里的代码块本来就不会被替换。
    if (!row || port.isBusy() || row.getAttribute('is_system') === 'true'
      || !isOn('TH-render-enabled') || isOn('TH-render-allow-streaming') || !exposed(row)) return;
    port.announceUpdated(row);
  }

  // 同一楼在一次更新里先移除再加回，才是重画；打开聊天、收发消息都不会这样。
  const observer = new win.MutationObserver(records => {
    const ids = key => records.flatMap(record => [...record[key]])
      .filter(node => node.classList?.contains('mes')).map(node => node.getAttribute('mesid'));
    const removed = new Set(ids('removedNodes'));
    if (!ids('addedNodes').some(id => removed.has(id))) return;
    win.clearTimeout(timer);
    timer = win.setTimeout(check, GRACE_MS);
  });
  observer.observe(chat, { childList: true });

  return () => { observer.disconnect(); win.clearTimeout(timer); };
}
