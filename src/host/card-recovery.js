// 新备选回复在出字前终止时，酒馆会退回原回复并重画那一楼，却不通知扩展，酒馆助手因此不再渲染状态栏，露出代码。
// 酒馆助手 4.12.0、4.13.1 会自己补救，4.11.3 及更早没有，4.13.2 默认关闭（「启用渲染恢复」）。
// 这里等酒馆助手先处理，仍是代码才让它单独重新渲染这一楼。
// 不能广播 MESSAGE_UPDATED：酒馆翻译扩展收到后会删掉手动译文并保存聊天。
const GRACE_MS = 100;
const FRONTEND = /html>|<head>|<body/;
// 4.12.0 起酒馆助手自用的补渲染事件，补救选项关着也在监听；别的扩展不听它。
const HELPER_EVENT = 'TH_REQUEST_RENDER_MESSAGE';
// 更早的版本没有这个事件，只能按源码从 MESSAGE_UPDATED 的监听函数里认出它的三个。这些版本不会再改动，写法固定。
const HELPER_RENDER = /^[\w$]+=>\{if\([\w$]+\.settings\.render\.enabled\)\{let [\w$]+=Number\([\w$]+\);[\w$]+\.value=[\w$]+\([\w$]+\.reject\([\w$]+\.value,[\w$]+=>[\w$]+\.message_id===/;
const HELPER_MACROS = /^[\w$]+=>\{[\w$]+\.value&&[\w$]+\(Number\([\w$]+\)\)\}$/;
const HELPER_FOLD = /^[\w$]+=>\{[\w$]+\.value!==`none`&&[\w$]+\(Number\([\w$]+\),[\w$]+\.value,[\w$]+\.value\)\}$/;

export function attachCardRecovery({ doc, win, chat, port }) {
  let timer = 0;
  const isOn = id => Boolean(doc.getElementById(id)?.checked);

  function exposed(row) {
    return [...row.querySelectorAll('.mes_text pre')].some(pre => FRONTEND.test(pre.textContent)
      && !pre.closest('[data-tt-runtime-slot-id]')
      && !pre.parentElement.querySelector(':scope > iframe'));
  }

  /** 优先走酒馆助手自用的事件；旧版按登记顺序替换宏、渲染界面、折叠代码块，认不出渲染函数就什么都不做。 */
  function rerender(row) {
    const id = Number(row.getAttribute('mesid'));
    const own = port.listenersOf(HELPER_EVENT);
    if (own.length) { for (const fn of own) fn(id); return; }
    const listeners = port.listenersOf('MESSAGE_UPDATED');
    if (!listeners.some(fn => HELPER_RENDER.test(fn))) return;
    for (const fn of listeners) if ([HELPER_MACROS, HELPER_RENDER, HELPER_FOLD].some(shape => shape.test(fn))) fn(id);
  }

  function check() {
    timer = 0;
    const row = port.atLast();
    // 流式渲染模式把界面画在正文之外，正文里的代码块本来就不会被替换。
    if (!row || port.isBusy() || row.getAttribute('is_system') === 'true'
      || !isOn('TH-render-enabled') || isOn('TH-render-allow-streaming') || !exposed(row)) return;
    rerender(row);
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
