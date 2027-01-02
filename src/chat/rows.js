// Coordinates message-row decoration across initial history, incremental updates, and generation completion.
export function mountChatRows({ chat, port, lane, story, codeBlocks, scroll }) {
  let hydrated = new WeakSet();

  function decorateRow(row) {
    if (!row) return 0;
    hydrated.add(row);
    story.mark(row);
    return codeBlocks.decorate(row);
  }

  function findRow(id) {
    const target = String(id), kids = chat.children;
    for (let i = kids.length - 1; i >= 0; i--) {
      const row = kids[i];
      if (row.getAttribute('mesid') === target && row.classList.contains('mes')) return row;
    }
    return null;
  }

  function refreshLast() {
    scroll.follow(port.atLast(), decorateRow);
  }

  function hydrateMountedMessages(reset = false) {
    if (reset) hydrated = new WeakSet();
    // Visit direct ST-owned message rows without querySelectorAll subtree/NodeList overhead.
    for (const row of chat.children) {
      if (!hydrated.has(row) && row.classList.contains('mes')) decorateRow(row);
    }
  }

  function refreshRow(id) {
    lane.request('message-' + id, () => decorateRow(findRow(id)));
  }

  const off = [
    // 装饰会改变楼层高度，赶在酒馆滚动和跳楼层定位之前做完，不等下一帧。
    port.subscribe(['CHAT_CHANGED'], () => hydrateMountedMessages(true)),
    port.subscribe(['MORE_MESSAGES_LOADED'], () => hydrateMountedMessages(false)),
    port.subscribe(['CHARACTER_MESSAGE_RENDERED', 'GENERATION_ENDED', 'GENERATION_STOPPED'], () => lane.request('current-message', refreshLast)),
    port.subscribe(['USER_MESSAGE_RENDERED', 'MESSAGE_EDITED', 'MESSAGE_UPDATED', 'MESSAGE_SWIPED'], refreshRow),
  ];

  hydrateMountedMessages(true);
  return { dispose() { off.forEach(fn => fn()); } };
}
