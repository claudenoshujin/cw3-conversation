// 点弹窗外面的空白处就关闭，等同于按 Esc。
const POPUP = 'dialog.popup[open]:not([closing],.transparent_dialogue_popup)'; // 透明的是加载遮罩，不能点掉
const OPEN_LIST = '.cwn-compact:not([inert]),.select2-container--open'; // inert 的正在淡出，不算开着
const NOT_TYPING = '[type=search],[type=checkbox],[type=radio]';

/** 返回点中的是哪个窗口的空白处；点在窗口里面时返回 null。 */
function blankOf(e) {
  const node = e.target;
  if (node.id === 'shadow_select_chat_popup') return node;
  if (!node.matches?.(POPUP)) return null;
  // 弹窗的内边距和遮罩，点中的都是弹窗自己，只能靠坐标区分。
  const box = node.getBoundingClientRect();
  const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
  return inside ? null : node;
}

export function mountOutsideClose({ doc, win, signal }) {
  const typed = new WeakSet();
  let pressed = null;
  const on = (type, fn) => doc.addEventListener(type, fn, { capture: true, passive: true, signal });

  on('input', e => {
    const popup = e.target.closest?.('dialog.popup');
    if (popup && !e.target.matches(NOT_TYPING)) typed.add(popup);
  });
  // 按下和松开都在空白处才算，免得在输入框里拖选文字时误关；下拉列表开着时，这一下只收列表。
  on('pointerdown', e => {
    const blank = blankOf(e);
    pressed = blank?.querySelector(OPEN_LIST) ? null : blank;
  });
  on('click', e => {
    const blank = blankOf(e);
    if (!blank || blank !== pressed) return;
    pressed = null;
    if (!blank.matches('dialog')) doc.getElementById('select_chat_cross').click();
    // 打过字的弹窗不关，误点一下内容就没了。
    else if (!typed.has(blank)) blank.dispatchEvent(new win.Event('cancel', { cancelable: true }));
  });
}
