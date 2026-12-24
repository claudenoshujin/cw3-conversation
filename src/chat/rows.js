// Coordinates message-row decoration across initial history, incremental updates, and generation completion.
export function mountChatRows({ chat, port, lane, story, codeBlocks, scroll }) {
  function decorateRow(row) {
    if (!row) return 0;
    story.mark(row);
    return codeBlocks.decorate(row);
  }

  function refreshLast() {
    scroll.follow(port.atLast(), decorateRow);
  }

  function hydrateMountedMessages() {
    // This one-time history pass visits only visible ST-owned message rows.
    for (const row of chat.querySelectorAll(':scope > .mes')) decorateRow(row);
  }

  function refreshRow(id) {
    lane.request('message-' + id, () => decorateRow(chat.querySelector(':scope > .mes[mesid="' + id + '"]')));
  }

  const off = [
    port.subscribe(['CHAT_CHANGED', 'MORE_MESSAGES_LOADED'], () => lane.request('history-adornments', hydrateMountedMessages)),
    port.subscribe(['CHARACTER_MESSAGE_RENDERED', 'GENERATION_ENDED', 'GENERATION_STOPPED'], () => lane.request('current-message', refreshLast)),
    port.subscribe(['USER_MESSAGE_RENDERED', 'MESSAGE_EDITED', 'MESSAGE_UPDATED', 'MESSAGE_SWIPED'], refreshRow),
  ];

  hydrateMountedMessages();
  return { dispose() { off.forEach(fn => fn()); } };
}
