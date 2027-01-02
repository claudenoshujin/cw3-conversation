import { routeIcon } from '../core/route-icons.js';
import { attachCapabilities } from './account.js';
import { createAppearance } from './appearance.js';
import { createNewChat } from './new-chat.js';
import { createDrawerHost } from './drawer-host.js';
import { mountRail } from './rail.js';
import { mountCompactMenus } from './compact-menus.js';
import { mountSelectMenu } from './select-menu.js';
import { mountSuggestList } from './suggest-list.js';
import { mountColorPanel } from './color-panel.js';
import { mountDeleteConfirm } from './delete-confirm.js';
import { mountOutsideClose } from './outside-close.js';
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
import { retainTavernCards, attachDeleteAnchor } from '../host/tauritavern.js';
import { attachLukerThemeSync, trackLukerRows } from '../host/luker.js';

const halloweenDress = () => import('../clawd/pile-costume-art.js').then(art => art.halloweenPileCells);

const ICON = {
  menu: '<path d="M5 7h14M5 12h14M5 17h14"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
};

export function mountRegions({ doc, window: win, port, lane, prefs }) {
  const { chat, holder } = port.nodes();
  const root = doc.documentElement;
  const chatShell = chat.closest('#sheld');
  const lifetime = new AbortController(), off = [];
  const signal = lifetime.signal;
  const listen = (node, type, callback, cfg = {}) => node.addEventListener(type, callback, { ...cfg, signal });
  const on = (names, callback) => off.push(port.subscribe(names, callback));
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

  const clock = makeGenerationClock({ doc, win, port });
  clock.setting(prefs.get('genTimer'));
  off.push(clock.dispose);

  const appearance = createAppearance({ doc, win, root, prefs, signal });
  off.push(appearance.dispose, attachLukerThemeSync({ win, root }));
  off.push(trackLukerRows(win, chat));

  const header = make('header', 'cwn-header');
  const toggle = button('', 'cwn-toggle', () => rail.setRail(!rail.isOpen()), 'menu');
  toggle.setAttribute('aria-label', '打开侧栏');

  const title = button('', 'cwn-title', () => menus.title(title), 'down');
  const titleName = make('span', 'cwn-title-text'), titleActor = make('span', 'c91-title-actor');
  const titleLine = make('span', 'c91-title-line'); titleLine.append(titleName, ...title.children);
  title.append(titleActor, titleLine);
  title.setAttribute('aria-label', '聊天记录');

  const more = button('', 'cwn-head-actions', () => drawerHost.go(drawerHost.currentKey() || 'characters'));
  more.append(routeIcon(doc, 'characters'));
  const nameMore = text => { more.title = text; more.setAttribute('aria-label', text); };
  nameMore('角色卡');

  const closeMobileRail = () => { if (root.dataset.cwnMode === 'mobile') rail.setRail(false); };

  let clawdReset = null;
  const clawdActions = {
    isMoved: () => Boolean(clawdReset?.isMoved()),
    resetPosition: () => Boolean(clawdReset?.resetPosition()),
  };
  const drawerHost = createDrawerHost({
    doc, win, root, holder, header,
    getRail: () => rail.rail,
    port, prefs, clawdActions,
    closeRail: closeMobileRail,
    onPanelChange: key => nameMore(key ? '关闭面板' : '角色卡'),
  });
  off.push(drawerHost.dispose);

  const canLeaveChat = () => {
    const reason = port.isBusy() ? '正在生成回复，请稍后再试。' : port.draftOrEdit() ? '请先处理草稿、附件或正在编辑的消息。' : '';
    if (reason) win.toastr.info(reason);
    return !reason;
  };
  const newChat = createNewChat({ doc, win, port, canLeaveChat });
  off.push(newChat.dispose);

  const temp = button('', 'cwn-temp', () => {
    if (canLeaveChat()) return port.inTemporary() ? port.leaveTemporary() : port.temporary();
  });
  temp.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M3.6 20.3V12.05a8.45 8.45 0 1 1 16.9 0V20.3l-2.86-2.05-2.81 2.05-2.81-2.05-2.81 2.05-2.81-2.05z"/><circle cx="8.15" cy="11.9" r="1" fill="currentColor" stroke="none"/><circle cx="15.9" cy="11.9" r="1" fill="currentColor" stroke="none"/></svg>';
  header.append(toggle, title, more, temp);

  const reading = mountReading({
    doc, win, chat, port, header, prefs,
    beforeOpen: closeMobileRail,
  });
  off.push(reading.dispose);

  off.push(mountQuotes({ doc, win, chat, header, port, lane, landOn: row => scroll.landOn(row) }));

  async function chooseHistory(item, manage) {
    const prior = port.activeRecent(true), intent = scroll.epoch();
    if (!(await port.followRecent(item, manage)).ok) return;
    rail.closeSearch();
    closeMobileRail();
    // Opening from the welcome page may lay out the last row while #chat is still hidden.
    // Honour ST's own follow setting, with no reposition on an already open chat or a new gesture.
    scroll.followHistory(port.activeRecent(true), prior, intent);
  }

  // 首次显示侧栏时个人菜单还没装好。
  let kit = null;
  const rail = mountRail({
    doc, win, root, holder, header, chatShell, toggle, small: appearance.small, port, lane, signal,
    go: drawerHost.go,
    openExtra: drawerHost.openExtra,
    openNewChat: newChat.open,
    prefs,
    onChooseHistory: chooseHistory,
    onCloseAccountMenu: () => kit?.close(),
  });
  off.push(rail.dispose);
  appearance.setThemeShortcut(rail.themeShortcut);

  holder.after(header, rail.rail, rail.veil);

  const people = mountQuickPeople({ doc, win, chat, header, port, root, lane });
  const menus = mountCompactMenus({ doc, win, port, chat, people, go: drawerHost.go, openNewChat: newChat.open, header, temp });
  off.push(people.dispose, menus.dispose);
  mountSelectMenu({ doc, signal });
  mountSuggestList({ doc, signal });
  mountColorPanel({ doc, signal });
  mountOutsideClose({ doc, win, signal });
  mountDeleteConfirm({ doc, win, signal });

  kit = attachCapabilities({
    doc, win, root, rail: rail.rail, chat, persona: rail.persona,
    editRail: rail.editOrder, port, prefs, go: drawerHost.go, setRail: rail.setRail,
    appearance: appearance.apply,
    refreshClawd: appearance.refreshClawd,
    signal,
  });
  off.push(kit.dispose);

  const story = mountStory({ chat, root, prefs, signal });
  off.push(story.dispose);

  const empty = make('p', 'c110-empty-chat', '还没有消息，从一条新消息开始。');
  empty.setAttribute('role', 'status');
  chat.after(empty);

  function paintHeader() {
    const welcome = port.welcomeState().show;
    header.toggleAttribute('data-cwn-welcome-head', welcome);
    const model = port.info();
    const emptyChat = !welcome && !!model.file && !chat.querySelector(':scope>.mes[is_system="false"]');
    chat.parentElement.toggleAttribute('data-cwn-empty-chat', emptyChat);
    empty.hidden = !emptyChat;
    const actor = model.name || 'Claude';
    const full = port.shortTitle(model.file, model.name, model.group) || 'Claude';
    const prefix = model.name ? model.name + ' · ' : '';
    // 角色名只在长文排版里单独占一行，关掉时要留在标题里。
    const sub = !root.hasAttribute('data-c90') ? full : full === actor ? '' : full.startsWith(prefix) ? full.slice(prefix.length) : full;
    if (titleActor.textContent !== actor) titleActor.textContent = actor;
    if (titleName.textContent !== sub) titleName.textContent = sub;
    temp.hidden = !port.canTemporary();
    const inTemp = port.inTemporary();
    temp.setAttribute('aria-label', inTemp ? '退出临时聊天' : '临时聊天');
    temp.toggleAttribute('data-cwn-on', inTemp);
    chat.toggleAttribute('data-cwn-group', !!model.group);
    paintPlaceholder();
    rail.syncPersonaLabel(model.persona);
  }

  function paintPlaceholder() {
    const { form, textarea } = port.nodes(), { name } = port.info();
    const text = form.classList.contains('no-connection')
      ? textarea.getAttribute('no_connection_text')
      : name
        ? (root.hasAttribute('data-c90') ? '对' + name + '说些什么…' : '回复 ' + name)
        : port.welcomeState().show ? '回复 Assistant' : textarea.getAttribute('connected_text');
    if (textarea.placeholder !== text) textarea.placeholder = text;
  }
  // API 状态一变，酒馆就会改回自己的提示文字，而且不发事件。
  const placeholderWatch = new win.MutationObserver(paintPlaceholder);
  placeholderWatch.observe(port.nodes().textarea, { attributes: true, attributeFilter: ['placeholder'] });
  off.push(() => placeholderWatch.disconnect());

  off.push(prefs.subscribe(['genTimer', 'halloween', 'layout', 'story'], (key, value) => {
    if (key === 'genTimer') clock.setting(value);
    else if (key === 'halloween') appearance.paintCostume();
    else if (key === 'layout') rail.syncMode();
    else {
      paintHeader();
      scroll.requestSample();
    }
  }));

  // Lifetime subscriptions emit only their relevant region. No token listener.
  on(['APP_READY', 'CHARACTER_EDITED', 'PERSONA_CHANGED'], () => { rail.refreshPersona(); lane.request('header', paintHeader); });
  on(['CHAT_CHANGED', 'MESSAGE_SENT', 'MESSAGE_RECEIVED', 'GENERATION_ENDED', 'MESSAGE_DELETED'], () => lane.request('header', paintHeader));

  let renderClawdScroll = null;
  const petScroll = createClawdScroll({
    win, chat, listen,
    willHide: () => prefs.get('scrollHide') && root.hasAttribute('data-c90'),
    notify: (paused, hidden) => {
      header.toggleAttribute('data-cwn-reading', paused);
      renderClawdScroll?.(paused, hidden);
    },
  });
  off.push(petScroll.dispose, prefs.subscribe('scrollHide', petScroll.update));
  off.push(retainTavernCards(doc, win, chat));
  off.push(attachDeleteAnchor({ doc, win, chat, port }));

  // 用轻量 DOM 属性同步立绘和 QR 助手可见状态，替代 body:has()，避免拉伸窗口时触发整页样式重算。
  {
    const hiddenStyle = el => /display\s*:\s*none/i.test(el?.getAttribute('style') || '');
    let spriteEl = null, qrEl = null;
    const syncSprite = () => {
      const shown = Boolean(spriteEl && !hiddenStyle(spriteEl) &&
        [...spriteEl.querySelectorAll('img[src]')].some(img => img.getAttribute('src') && !hiddenStyle(img)));
      root.toggleAttribute('data-cwn-sprite', shown);
    };
    const syncQr = () => root.toggleAttribute('data-cwn-qr-assistant', Boolean(qrEl?.classList.contains('visible')));
    const spriteObs = new win.MutationObserver(syncSprite);
    const qrObs = new win.MutationObserver(syncQr);
    const bindHost = () => {
      const nextSprite = doc.getElementById('expression-holder');
      if (nextSprite !== spriteEl) {
        spriteObs.disconnect(); spriteEl = nextSprite;
        if (spriteEl) spriteObs.observe(spriteEl, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'src'] });
        syncSprite();
      }
      const nextQr = doc.getElementById('qr-assistant');
      if (nextQr !== qrEl) {
        qrObs.disconnect(); qrEl = nextQr;
        if (qrEl) qrObs.observe(qrEl, { attributes: true, attributeFilter: ['class'] });
        syncQr();
      }
    };
    const bodyWatch = new win.MutationObserver(records => {
      for (const r of records) {
        for (const n of [...r.addedNodes, ...r.removedNodes]) {
          if (n.id === 'expression-holder' || n.id === 'qr-assistant') { bindHost(); return; }
        }
      }
    });
    bodyWatch.observe(doc.body, { childList: true });
    bindHost();
    off.push(() => {
      bodyWatch.disconnect(); spriteObs.disconnect(); qrObs.disconnect();
      root.removeAttribute('data-cwn-sprite'); root.removeAttribute('data-cwn-qr-assistant');
    });
  }

  const markEditing = el => header.toggleAttribute('data-cwn-editing',
    !!(el?.isContentEditable || el?.matches('textarea,input:not([type=checkbox],[type=radio],[type=range],[type=button],[type=submit])')));
  listen(doc, 'focusin', e => markEditing(e.composedPath()[0]));
  listen(doc, 'focusout', e => markEditing(e.relatedTarget));
  markEditing(doc.activeElement);

  const scroll = mountChatScroll({
    doc, win, root, chat, anchor: port.nodes().form, port, lane, signal, prefs,
    onSample: ({ top, previousTop, away, moved }) => {
      people.scroll(top, previousTop);
      petScroll.sample(away, moved);
    },
  });
  off.push(scroll.dispose);

  // 万圣节是用户自己打开的，优先于主题带的装扮。
  let themeDress = null, themeTrick = null;
  const pileDress = () => prefs.get('halloween') ? halloweenDress : themeDress;

  const composer = mountComposer({
    doc, win, root, chat, port, lane, prefs,
    scrollEpoch: scroll.epoch,
    mountCompanion: ({ form, textarea, listen: composerListen, owned }) => {
      const clawd = mountClawd({ doc, win, form, textarea, port, listen: composerListen, owned, root, chat, header, rail: rail.rail, trick: () => themeTrick });
      let pile = null, pileGeneration = 0;
      const updatePile = () => {
        const ticket = ++pileGeneration;
        if (!prefs.get('pile') || !prefs.get('clawd')) { clawd.setPile(null); pile?.dispose(); pile = null; return; }
        if (pile) { pile.setMotion(root.dataset.cwnMotion === 'on'); pile.setAppearance(pileDress(), root.dataset.cwnTheme === 'night'); return; }
        void import('../clawd/clawd-pile.js').then(({ mountClawdPile }) => {
          if (ticket !== pileGeneration) return;
          pile = mountClawdPile({
            doc, win, form, lane, large: clawd.button,
            motion: root.dataset.cwnMotion === 'on',
            dress: pileDress(),
            night: root.dataset.cwnTheme === 'night',
            suspended: petScroll.state().hidden,
            onSupportLost: clawd.supportLost,
            onBonk: clawd.bonk,
            onCushion: clawd.cushion,
          });
          clawd.setPile(pile.ride);
          pile.setReading(petScroll.state().paused && !petScroll.state().hidden);
        }).catch(() => win.toastr.warning('Clawd companions could not load.'));
      };
      clawdReset = {
        isMoved: () => clawd.isMoved() || Boolean(pile?.isCustomized?.()),
        resetPosition: () => {
          clawd.resetPosition();
          pile?.resetPosition?.();
          return true;
        },
      };
      renderClawdScroll = (paused, hidden) => { clawd.setScrollState(paused, hidden); pile?.setSuspended(hidden); pile?.setReading(paused && !hidden); };
      const { paused, hidden } = petScroll.state();
      renderClawdScroll(paused, hidden);
      appearance.setClawdHooks({ setCostume: clawd.setCostume, setMotion: clawd.setMotion, updatePile });
      updatePile();
      return () => {
        clawdReset = null;
        appearance.setClawdHooks();
        renderClawdScroll = null;
        ++pileGeneration;
        pile?.dispose();
        clawd.dispose();
      };
    },
  });
  off.push(composer.dispose);

  const codeBlocks = createCodeBlocks({ doc, win, signal });
  off.push(codeBlocks.dispose);

  const rows = mountChatRows({ chat, port, lane, story, codeBlocks, scroll });
  off.push(rows.dispose);

  const welcome = mountWelcome({ doc, win, chat, port, lane });
  off.push(welcome.dispose, welcome.onPaint(paintHeader));
  off.push(mountMessageActions({ doc, chat, port, lane }));

  return {
    welcome,
    dressPile(load) { themeDress = load; appearance.refreshClawd(); },
    /** 主题给 Clawd 加一个待机动作 { clip, ms, weight, minutes, run(button) }，传 null 收回。 */
    teachClawd(trick) { themeTrick = trick; },
    dispose() {
      lifetime.abort();
      off.forEach(fn => fn());
      lane.dispose();
      header.remove();
      empty.remove();
      chat.parentElement.removeAttribute('data-cwn-empty-chat');
      chat.removeAttribute('data-cwn-group');
    },
  };
}
