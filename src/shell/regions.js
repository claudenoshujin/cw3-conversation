import { attachCapabilities } from './account.js';
import { createAppearance } from './appearance.js';
import { createNewChat } from './new-chat.js';
import { createDrawerHost } from './drawer-host.js';
import { mountRail } from './rail.js';
import { mountCompactMenus } from './compact-menus.js';
import { mountSelectMenu } from './select-menu.js';
import { mountSuggestList } from './suggest-list.js';
import { mountWelcome } from './welcome.js';
import { mountQuickPeople } from './quick-people.js';
import { makeGenerationClock } from '../chat/generation-clock.js';
import { mountReading } from '../chat/reading.js';
import { mountQuotes } from '../chat/quotes.js';
import { mountMessageActions } from '../chat/message-actions.js';
import { mountStory } from '../chat/story.js';
import { createCodeBlocks } from '../chat/code-blocks.js';
import { mountChatScroll } from '../chat/scroll.js';
import { mountChatRows } from '../chat/rows.js';
import { mountComposer } from '../chat/composer.js';
import { mountClawd } from '../clawd/clawd.js';
import { createClawdScroll } from '../clawd/clawd-scroll.js';
import { retainTavernCards } from '../host/tauritavern.js';

const ICON = {
  menu: '<path d="M5 7h14M5 12h14M5 17h14"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  chat: '<path d="M20 11a7 7 0 1 0-6 7l4 2-1-4a7 7 0 0 0 3-5Z"/>',
};

export function mountRegions({ doc, window: win, port, lane, prefs }) {
  const initial = port.nodes(), { chat, holder } = initial;
  const root = doc.documentElement;
  const chatShell = chat.closest('#sheld');
  const lifetime = new AbortController(), off = [];
  const signal = lifetime.signal;
  const close = () => lifetime.abort();
  const listen = (node, type, callback, cfg = {}) => node.addEventListener(type, callback, { ...cfg, signal });
  const on = (names, callback) => off.push(port.subscribe(names, callback));
  const set = (node, key, value) => { if (node.getAttribute(key) !== value) node.setAttribute(key, value); };
  const make = (tag, cls, value) => { const el = doc.createElement(tag); el.className = cls; if (value != null) el.textContent = value; return el; };
  const svg = code => {
    const node = make('span', 'cwn-svg');
    node.setAttribute('aria-hidden', 'true');
    node.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + ICON[code] + '</svg>';
    return node;
  };
  const button = (label, cls, action, icon) => {
    const el = make('button', cls, label);
    el.type = 'button';
    if (icon) el.prepend(svg(icon));
    listen(el, 'click', action);
    return el;
  };

  const tallies = { rowMounts: 0, rehydrates: 0, nativeInvokes: 0, railOpens: 0, railCloses: 0 };
  const runNative = fn => { const ok = fn(); if (ok) ++tallies.nativeInvokes; return ok; };
  const changePref = (key, value) => prefs.set(key, value);

  const clock = makeGenerationClock({ doc, win, port });
  clock.setting(prefs.get('genTimer'));
  off.push(clock.dispose);

  const appearance = createAppearance({ doc, win, root, prefs, signal });
  off.push(appearance.dispose);

  const header = make('header', 'cwn-header');
  const toggle = button('', 'cwn-toggle', () => rail.setRail(!rail.isOpen()), 'menu');
  set(toggle, 'aria-label', '打开侧栏');

  let menus = null, kit = null, composer = null, scroll = null, rail = null;

  const title = button('', 'cwn-title', () => menus?.title(title), 'down');
  const titleName = make('span', 'cwn-title-text'), titleActor = make('span', 'c91-title-actor');
  const titleLine = make('span', 'c91-title-line'); titleLine.append(titleName, ...title.children);
  title.append(titleActor, titleLine);
  set(title, 'aria-label', '聊天记录');

  const more = button('', 'cwn-head-actions', () => drawerHost.go(drawerHost.currentKey() || 'characters'), 'chat');
  set(more, 'aria-label', '角色卡');

  const drawerHost = createDrawerHost({
    doc, win, root, holder, header,
    getRail: () => rail?.rail,
    port, prefs, changePref, runNative,
    closeRail: () => rail?.setRail(false),
    onPanelChange: key => set(more, 'aria-label', key ? '关闭面板' : '角色卡'),
  });
  off.push(drawerHost.dispose);

  const newChat = createNewChat({
    doc, win, port,
    getTextarea: () => composer?.current().textarea ?? initial.textarea,
    runNative,
  });
  off.push(newChat.dispose);

  const composeNew = button('', 'cwn-compose-new', newChat.open);
  composeNew.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6c-4.75 0-8.6 3.35-8.6 7.5 0 2.15 1.03 4.08 2.7 5.45l-.75 3.85 4.05-2.05c.83.2 1.7.3 2.6.3 4.75 0 8.6-3.35 8.6-7.55S16.75 3.6 12 3.6Z" fill="currentColor"/><path d="M12 7.9v6.4M8.8 11.1h6.4" stroke="white" stroke-width="1.7" stroke-linecap="round"/></svg>';
  set(composeNew, 'aria-label', '新建对话');

  let tempPending = false;
  const temp = button('', 'cwn-temp', async () => {
    const textarea = composer?.current().textarea ?? initial.textarea;
    if (tempPending) { win.toastr?.info?.('正在打开临时聊天，请稍候。'); return; }
    if (port.isBusy()) { win.toastr?.info?.('正在生成回复，请稍后再试。'); return; }
    if (textarea?.value?.trim()) { win.toastr?.info?.('请先处理输入框草稿，再进入临时聊天。'); return; }
    tempPending = true;
    try {
      const ok = await port.temporary();
      if (!ok && !signal.aborted) {
        const curArea = composer?.current().textarea ?? initial.textarea;
        if (port.isBusy()) win.toastr?.info?.('正在生成回复，请稍后再试。');
        else if (curArea?.value?.trim()) win.toastr?.info?.('请先处理输入框草稿，再进入临时聊天。');
        else if (port.canTemporary()) win.toastr?.info?.('当前无法打开临时聊天，请稍后再试。');
      }
    } finally {
      tempPending = false;
      paintHeader();
    }
  }, 'chat');
  set(temp, 'aria-label', '临时聊天');
  temp.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M3.6 20.3V12.05a8.45 8.45 0 1 1 16.9 0V20.3l-2.86-2.05-2.81 2.05-2.81-2.05-2.81 2.05-2.81-2.05z"/><circle cx="8.15" cy="11.9" r="1" fill="currentColor" stroke="none"/><circle cx="15.9" cy="11.9" r="1" fill="currentColor" stroke="none"/></svg>';
  header.append(toggle, title, more, composeNew, temp);

  const reading = mountReading({
    doc, win, chat, port, header, prefs,
    beforeOpen: () => { if (rail?.isOpen() && root.dataset.cwnMode === 'mobile') rail.setRail(false); },
  });
  off.push(() => reading.dispose());

  off.push(mountQuotes({ doc, win, chat, header, port, lane, onNavigate: () => scroll?.userMoved() }));

  async function chooseHistory(item, operation) {
    const prior = port.activeRecent(true), intent = scroll?.epoch() ?? 0;
    const result = await port.openRecent(item, operation);
    if (!result?.ok || signal.aborted) return;
    rail.closeSearch();
    if (root.dataset.cwnMode === 'mobile') rail.setRail(false);
    // Opening from the welcome page may lay out the last row while #chat is still hidden.
    // Honour ST's own follow setting, with no reposition on an already open chat or a new gesture.
    if (!operation) scroll?.followHistory(port.activeRecent(true), prior, intent);
  }

  rail = mountRail({
    doc, win, root, holder, header, chatShell, toggle, small: appearance.small, port, lane, signal,
    go: drawerHost.go,
    openExtra: drawerHost.openExtra,
    openNewChat: newChat.open,
    changePref,
    runNative,
    onChooseHistory: chooseHistory,
    onCloseAccountMenu: () => kit?.close(),
    onRailToggle: open => { if (open) ++tallies.railOpens; else ++tallies.railCloses; },
  });
  off.push(rail.dispose);
  appearance.setThemeShortcut(rail.themeShortcut);

  holder.after(header, rail.rail, rail.veil);

  const people = mountQuickPeople({ doc, win, chat, header, port, root, lane });
  menus = mountCompactMenus({ doc, win, port, chat, people, go: drawerHost.go, openNewChat: newChat.open, header, temp });
  off.push(people.dispose, menus.dispose);
  mountSelectMenu({ doc, signal });
  mountSuggestList({ doc, signal });

  kit = attachCapabilities({
    doc, win, root, rail: rail.rail, chat, persona: rail.persona,
    editRail: rail.editOrder, port, prefs, go: drawerHost.go, setRail: rail.setRail,
    appearance: appearance.apply,
    refreshPersona: rail.refreshPersona,
    paintHeader,
    refreshClawd: appearance.refreshClawd,
    signal,
  });
  off.push(kit.dispose);

  const story = mountStory({ chat, doc, win, port, root, people, prefs, signal });
  off.push(story.dispose);

  const empty = make('p', 'c110-empty-chat', '还没有消息，从一条新消息开始。');
  empty.setAttribute('role', 'status');
  chat.after(empty);

  function paintHeader() {
    const welcome = port.welcomeState().show;
    header.toggleAttribute('data-cwn-welcome-head', welcome);
    const model = port.info();
    const emptyChat = !welcome && !!model.file && !chat.querySelector(':scope>.mes[is_system="false"]');
    chat.parentElement?.toggleAttribute('data-cwn-empty-chat', emptyChat);
    empty.hidden = !emptyChat;
    const text = port.shortTitle(model.file, model.name, model.group) || 'Claude';
    if (titleActor.textContent !== (model.name || 'Claude')) titleActor.textContent = model.name || 'Claude';
    if (titleName.textContent !== text) titleName.textContent = text;
    temp.hidden = !port.canTemporary();
    chat.toggleAttribute('data-cwn-group', !!model.group);
    const { form, textarea, nativePlaceholder } = composer?.current() ?? {
      form: initial.form, textarea: initial.textarea, nativePlaceholder: initial.textarea?.getAttribute('placeholder'),
    };
    const placeholder = form?.classList.contains('no-connection')
      ? (textarea?.getAttribute('no_connection_text') || '未连接 API')
      : model.name
        ? (root.hasAttribute('data-c90') ? '对' + model.name + '说些什么…' : '回复 ' + model.name)
        : welcome ? '回复 Assistant' : nativePlaceholder;
    if (placeholder != null && textarea && textarea.placeholder !== placeholder) textarea.placeholder = placeholder;
    rail.syncPersonaLabel(model.persona);
  }

  off.push(prefs.subscribe(['theme', 'motion', 'pile', 'genTimer', 'halloween', 'layout', 'story'], (key, value) => {
    if (key === 'theme') appearance.apply();
    else if (key === 'motion') { appearance.syncMotion(); appearance.refreshClawd(); }
    else if (key === 'pile') appearance.renderPile();
    else if (key === 'genTimer') clock.setting(value);
    else if (key === 'halloween') { appearance.paintCostume(); paintHeader(); }
    else if (key === 'layout') {
      appearance.apply();
      if (rail.syncMode()) paintHeader();
    } else if (key === 'story') {
      paintHeader();
      scroll?.requestSample();
    }
  }));

  // Lifetime subscriptions emit only their relevant region. No token listener.
  on(['APP_READY', 'CHARACTER_EDITED', 'PERSONA_CHANGED'], () => { rail.refreshPersona(); lane.request('header', paintHeader); });
  on(['CHAT_CHANGED', 'MESSAGE_SENT', 'MESSAGE_RECEIVED', 'GENERATION_ENDED', 'MESSAGE_DELETED'], () => lane.request('header', paintHeader));
  listen(appearance.small, 'change', () => lane.request('header', paintHeader));
  paintHeader();

  let renderClawdScroll = null;
  const petScroll = createClawdScroll({
    win, chat, listen,
    willHide: () => root.hasAttribute('data-c90'),
    notify: (paused, hidden) => {
      header.toggleAttribute('data-cwn-reading', paused);
      renderClawdScroll?.(paused, hidden);
    },
  });
  off.push(petScroll.dispose);
  off.push(retainTavernCards(doc, win, chat));

  const markEditing = el => header.toggleAttribute('data-cwn-editing',
    !!(el?.isContentEditable || el?.matches?.('textarea,input:not([type=checkbox],[type=radio],[type=range],[type=button],[type=submit])')));
  listen(doc, 'focusin', e => markEditing(e.composedPath()[0]));
  listen(doc, 'focusout', e => markEditing(e.relatedTarget));
  markEditing(doc.activeElement);

  scroll = mountChatScroll({
    doc, win, root, chat, anchor: initial.form, port, lane, signal,
    onSample: ({ top, previousTop, away, moved }) => {
      people.scroll(top, previousTop);
      petScroll.sample(away, moved);
    },
  });
  off.push(scroll.dispose);

  composer = mountComposer({
    doc, win, root, chat, port, lane, prefs,
    go: drawerHost.go,
    scrollEpoch: scroll.epoch,
    onRebind: paintHeader,
    mountCompanion: ({ form, textarea, listen: composerListen, owned, signal: composerSignal }) => {
      const clawd = mountClawd({ doc, win, form, textarea, port, listen: composerListen, owned, root, chat, header, rail: rail.rail });
      let pile = null, pileGeneration = 0;
      const updatePile = () => {
        const ticket = ++pileGeneration;
        if (!prefs.get('pile') || !prefs.get('clawd')) { clawd.setPile(null); pile?.dispose(); pile = null; return; }
        if (pile) { pile.setMotion(root.dataset.cwnMotion === 'on'); pile.setAppearance(prefs.get('halloween'), root.dataset.cwnTheme === 'night'); return; }
        void import('../clawd/clawd-pile.js').then(({ mountClawdPile }) => {
          if (composerSignal.aborted || ticket !== pileGeneration || !prefs.get('pile') || !prefs.get('clawd')) return;
          pile = mountClawdPile({
            doc, win, form, lane, large: clawd.button,
            motion: root.dataset.cwnMotion === 'on',
            halloween: prefs.get('halloween'),
            night: root.dataset.cwnTheme === 'night',
            suspended: petScroll.state().hidden,
            onSupportLost: clawd.supportLost,
          });
          clawd.setPile(pile.ride);
        }).catch(() => win.toastr?.warning?.('Clawd companions could not load.'));
      };
      renderClawdScroll = (paused, hidden) => { clawd.setScrollState(paused, hidden); pile?.setSuspended(hidden); };
      const initialPetScroll = petScroll.state();
      renderClawdScroll(initialPetScroll.paused, initialPetScroll.hidden);
      appearance.setClawdHooks({ setCostume: clawd.setCostume, setMotion: clawd.setMotion, updatePile });
      updatePile();
      return () => {
        appearance.setClawdHooks();
        renderClawdScroll = null;
        ++pileGeneration;
        pile?.dispose();
        clawd.dispose();
      };
    },
  });
  off.push(composer.dispose);

  const codeBlocks = createCodeBlocks({ doc, win, signal, onMount: () => ++tallies.rowMounts });
  off.push(codeBlocks.dispose);

  const rows = mountChatRows({ chat, port, lane, story, codeBlocks, scroll, onRehydrate: () => ++tallies.rehydrates });
  off.push(rows.dispose);

  const welcome = mountWelcome({ doc, win, chat, port, lane, active: signal });
  off.push(() => welcome.dispose());
  off.push(mountMessageActions({ doc, chat, port, lane }));

  return {
    inspect: () => ({ version: 'foundation.1-r139', mode: root.dataset.cwnMode, ready: true, scheduled: lane.snapshot(), work: { ...tallies }, assets: true }),
    welcome,
    dispose() {
      close();
      off.forEach(fn => fn());
      lane.dispose();
      header.remove();
      empty.remove();
      chat.parentElement?.removeAttribute('data-cwn-empty-chat');
      chat.removeAttribute('data-cwn-group');
    },
  };
}
