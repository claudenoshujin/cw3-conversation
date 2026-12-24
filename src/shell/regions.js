import { icons as menuGlyphs } from '../core/ui-icons.js';
import { readMore } from '../drawers/local-settings.js';
import { attachCapabilities, scheduleDay } from './account.js';
import { mountCompactMenus } from '../core/compact.js';
import { mountDrawerSurface } from '../drawers/drawers.js';
import { mountWelcome } from './welcome.js';
import { copyPlainText } from '../core/clipboard.js';
import { makeGenerationClock } from '../chat/generation-clock.js';
import { mountLocalSettings } from '../drawers/local-settings.js';
import { createTailLease } from '../chat/tail-lease.js';
import { mountQuickPeople } from './quick-people.js';
import { mountRailSearch } from './rail-search.js';
import { mountRailOrdering } from './rail-order.js';
import { mountFloorNavigation } from '../chat/floor-navigation.js';
import { mountQuotes } from '../chat/quotes.js';
import { mountMessageActions } from '../chat/message-actions.js';
import { mountStory } from '../chat/story.js';
import { mountReading } from '../chat/reading.js';
import { mountPresetPane } from '../drawers/preset-pane.js';
import { mountRecents } from './recents.js';
import { attachQrSlot } from '../chat/qr-slot.js';
import { mountClawd } from '../clawd/clawd.js';
import { createClawdScroll } from '../clawd/clawd-scroll.js';
import { mountComposerViewport } from '../chat/composer-viewport.js';
const ICON = {
  menu: '<path d="M5 7h14M5 12h14M5 17h14"/>',
  panel: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M9 5v14"/>',
  plus: '<path d="M6 12h12m-6-6v12"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  magnify: '<circle cx="10.5" cy="10.5" r="5.2"/><path d="m15 15 4 4"/>',
  chat: '<path d="M20 11a7 7 0 1 0-6 7l4 2-1-4a7 7 0 0 0 3-5Z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
};
export function mountRegions({ doc, window:win, port, lane }) {
  const initial=port.nodes(), {chat,holder}=initial;
  let form=initial.form,textarea=initial.textarea,nativePlaceholder=initial.textarea.getAttribute('placeholder');const mountOriginal=new WeakMap([[initial.textarea,nativePlaceholder]]);
  const root = doc.documentElement;
  const chatShell=chat.closest('#sheld');
  const lifetime = new AbortController(), off = [];
  const owned = new Set(), decorations = new Set();
  const close = () => lifetime.abort();
  const listen = (node, type, callback, cfg = {}) => node.addEventListener(type, callback, {...cfg, signal:lifetime.signal});
  const on = (names, callback) => off.push(port.subscribe(names, callback));
  const set = (node, key, value) => { if (node.getAttribute(key) !== value) node.setAttribute(key, value); };
  const make = (tag, cls, value) => { const el=doc.createElement(tag); el.className=cls;if(value!=null)el.textContent=value;return el; };
  const svg = code => { const node=make('span','cwn-svg'); node.setAttribute('aria-hidden','true');node.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+ICON[code]+'</svg>';return node; };
  const button = (label, cls, action, icon) => {
    const el=make('button',cls,label); el.type='button';
    if(icon)el.prepend(svg(icon));
    listen(el,'click',action);
    return el;
  };
  const safeGet = key => { try{return win.localStorage.getItem(key)}catch{return null} };
  const prefs={
    theme:safeGet('cw3:theme')||(safeGet('claude-web:theme-auto')==='auto'?'auto':safeGet('claude-web:variant')==='night'?'night':'day'),
    motion:(safeGet('cw3:motion')??safeGet('claude-web:motion'))!=='off',
    pile:(safeGet('cw3:pile')??safeGet('claude-web:clawd-pile'))!=='off',
    halloween:(safeGet('cw3:halloween')??safeGet('claude-web:halloween'))==='on',
    genTimer:(safeGet('cw3:genTimer')??safeGet('claude-web:genTimer'))==='on',
  };
  readMore(safeGet,prefs);let kit=null;
  const clock=makeGenerationClock({doc,win,port});clock.setting(prefs.genTimer);
  off.push(clock.dispose);
  const dark = win.matchMedia('(prefers-color-scheme:dark)');
  const small = win.matchMedia('(max-width:700px)');
  const isPhone = /Android.+Mobile|iPhone|iPod/i.test(win.navigator.userAgent);
  let costumeLink=null, renderClawdCostume=null, renderClawdMotion=null, renderPile=null;
  root.dataset.cwn = 'on';
  let themeShortcut=null;
  function appearance() {
    const previousTheme=root.dataset.cwnTheme;
    root.dataset.cwnTheme = (prefs.theme==='schedule'?!scheduleDay(prefs):prefs.theme==='auto'?dark.matches:prefs.theme==='night')?'night':'day';
    root.dataset.cwnMode = prefs.layout!=='auto'?prefs.layout:small.matches||isPhone?'mobile':'desktop';
    if(previousTheme!==root.dataset.cwnTheme){syncThemeShortcut();if(prefs.halloween)renderPile?.()}
  }
  root.dataset.cwnFont=safeGet('cw3:reading-face')||'system';root.dataset.cwnPaper=safeGet('cw3:surface')||'classic';root.dataset.cwnQuoteTone=safeGet('cw3:quote-tone')||'off';const weight=safeGet('cw3:reading-weight');if(weight&&/^[3-7][05]0$/.test(weight))root.style.setProperty('--cwn-weight',weight);
  appearance();
  listen(dark,'change',appearance);listen(small,'change',appearance);

  root.dataset.cwnMotion=prefs.motion&&prefs.clawd&&(!prefs.halloween||prefs.halloweenMotion)?'on':'off';
  function paintCostume(){
    if(!prefs.halloween){delete root.dataset.cwnHalloween;renderClawdCostume?.(false);renderPile?.();return;}
    if(!costumeLink){
      costumeLink=doc.createElement('link');costumeLink.rel='stylesheet';costumeLink.href=new URL('../clawd/clawd-halloween-art.css',import.meta.url);
      doc.head.append(costumeLink);owned.add(costumeLink);
    }
    root.dataset.cwnHalloween='on';renderClawdCostume?.(true);renderPile?.();
  }
  paintCostume();

  const tallies={rowMounts:0,rehydrates:0,nativeInvokes:0,railOpens:0,railCloses:0};
  const runNative = fn => { const ok=fn(); if(ok)++tallies.nativeInvokes; return ok; };
  const header=make('header','cwn-header');
  const rail=make('aside','cwn-rail');rail.setAttribute('aria-label','侧栏');rail.id='cwn-rail';
  const veil=button('','cwn-veil',()=>setRail(false));set(veil,'aria-label','关闭侧栏');veil.hidden=true;
  const toggle=button('','cwn-toggle',()=>setRail(rail.hidden),'menu');set(toggle,'aria-controls',rail.id);set(toggle,'aria-label','打开侧栏');
  const title=button('','cwn-title',()=>menus.title(title),'down');
  const titleName=make('span','cwn-title-text'), titleActor=make('span','c91-title-actor');
  const titleLine=make('span','c91-title-line');titleLine.append(titleName,...title.children);
  title.append(titleActor,titleLine);
  set(title,'aria-label','聊天记录');
  let releaseSurface=null,panelKey=null,panelWatch=null,presetOff=null,extensionLease=null,settingsOff=null,nativeClose=null,nativeCloseLife=null;
  // The preset overlay changes only its host/header/rail. Avoid marking the body or chat subtree.
  function paintPresetSurface(open){
    header.toggleAttribute('data-cwn-preset-overlay',open);
    holder.toggleAttribute('data-cwn-preset-overlay',open);
    rail.toggleAttribute('data-cwn-preset-overlay',open);
  }
  const more=button('','cwn-head-actions',()=>go(panelKey||'characters'),'chat');set(more,'aria-label','角色卡');
  off.push(()=>{releaseSurface?.();panelWatch?.disconnect();presetOff?.();extensionLease?.abort();settingsOff?.();holder.removeAttribute('data-cwn-native-open');nativeCloseLife?.abort();nativeClose?.remove();paintPresetSurface(false);chatShell?.removeAttribute('data-cwn-rail-shift');});
  let releaseNew=null;
  function openNewChat(){
    if(port.isBusy()){win.toastr?.info?.('正在生成回复，请稍后再试。');return false;}
    if(doc.querySelector('dialog[open]'))return false;
    if(releaseNew){win.toastr?.info?.('正在打开新建对话确认，请稍候。');return false;}
    const draft=textarea?.value?.trim()||doc.getElementById('curEditTextarea')||doc.querySelector('#file_form input[type=file]')?.files?.length;
    if(draft){win.toastr?.info?.('请先处理草稿、附件或正在编辑的消息。');return false;}
    let modalAbort,timer;
    const watcher=new win.MutationObserver(records=>{
      for(const record of records)for(const node of record.addedNodes){
        if(node.nodeType!==1)continue;
        const d=node.matches('dialog')?node:node.querySelector('dialog');
        if(!d?.querySelector('#del_chat_checkbox'))continue;
        watcher.disconnect();win.clearTimeout(timer);
        d.setAttribute('data-cwn-new-dialog','');
        const label=d.querySelector('label[for=del_chat_checkbox]'), cancel=d.querySelector('.popup-button-cancel'), ok=d.querySelector('.popup-button-ok');
        if(cancel)cancel.textContent='取消';
        if(ok)ok.textContent='新建';
        const choice=d.querySelector('#del_chat_checkbox');
        choice?.addEventListener('change',()=>{if(!ok)return;ok.textContent=choice.checked?'新建并删除旧对话':'新建';ok.toggleAttribute('data-cwn-destructive',choice.checked);});
        if(label)label.classList.add('c110-delete-choice');
        modalAbort=new AbortController();d.addEventListener('close',closeNew,{once:true,signal:modalAbort.signal});return;
      }
    });
    function closeNew(){modalAbort?.abort();watcher.disconnect();win.clearTimeout(timer);releaseNew=null;}
    watcher.observe(doc.body,{childList:true});timer=win.setTimeout(closeNew,6000);releaseNew=closeNew;
    if(runNative(port.nativeNew))return true;
    closeNew();return false;
  }
  off.push(()=>releaseNew?.());
  const composeNew=button('','cwn-compose-new',openNewChat);
  composeNew.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6c-4.75 0-8.6 3.35-8.6 7.5 0 2.15 1.03 4.08 2.7 5.45l-.75 3.85 4.05-2.05c.83.2 1.7.3 2.6.3 4.75 0 8.6-3.35 8.6-7.55S16.75 3.6 12 3.6Z" fill="currentColor"/><path d="M12 7.9v6.4M8.8 11.1h6.4" stroke="white" stroke-width="1.7" stroke-linecap="round"/></svg>';set(composeNew,'aria-label','新建对话');
  let tempPending=false;
  const temp=button('','cwn-temp',async()=>{
    if(tempPending){win.toastr?.info?.('正在打开临时聊天，请稍候。');return;}
    if(port.isBusy()){win.toastr?.info?.('正在生成回复，请稍后再试。');return;}
    if(textarea?.value?.trim()){win.toastr?.info?.('请先处理输入框草稿，再进入临时聊天。');return;}
    tempPending=true;
    try{
      const ok=await port.temporary();
      if(!ok&&!lifetime.signal.aborted){
        if(port.isBusy())win.toastr?.info?.('正在生成回复，请稍后再试。');
        else if(textarea?.value?.trim())win.toastr?.info?.('请先处理输入框草稿，再进入临时聊天。');
        else if(port.canTemporary())win.toastr?.info?.('当前无法打开临时聊天，请稍后再试。');
      }
    }finally{tempPending=false;paintHeader();}
  },'chat');
  set(temp,'aria-label','临时聊天');
  temp.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M3.6 20.3V12.05a8.45 8.45 0 1 1 16.9 0V20.3l-2.86-2.05-2.81 2.05-2.81-2.05-2.81 2.05-2.81-2.05z"/><circle cx="8.15" cy="11.9" r="1" fill="currentColor" stroke="none"/><circle cx="15.9" cy="11.9" r="1" fill="currentColor" stroke="none"/></svg>';
  header.append(toggle,title,more,composeNew,temp);
  const reading=mountReading({doc,win,chat,port,header,beforeOpen:()=>{if(!rail.hidden&&root.dataset.cwnMode==='mobile')setRail(false);}});
  off.push(()=>reading.dispose());
  off.push(mountQuotes({doc,win,chat,header,port,lane,onNavigate:()=>{inputScrollGeneration++;tail.stop();}}));

  const brand=make('div','cwn-brand');
  const focusRail=(target,from,open)=>{
    lane.request('rail-focus',()=>{
      if(lifetime.signal.aborted||root.dataset.cwnMode!=='desktop'||rail.hidden===open||!target?.isConnected)return;
      const focused=doc.activeElement;
      if(focused===from||focused===doc.body||!focused?.isConnected)target.focus({preventScroll:true});
    });
  };
  const railClose=button('','cwn-rail-close',()=>{setRail(false);focusRail(toggle,railClose,false);},'panel');
  railClose.setAttribute('aria-label','关闭侧栏');railClose.setAttribute('aria-controls',rail.id);
  const brandLabel=make('span','cwn-brand-label','Claude');brand.append(railClose,brandLabel);
  // The same close/open action remains available after the desktop control moves.
  listen(toggle,'click',()=>{if(!rail.hidden&&root.dataset.cwnMode==='desktop')focusRail(railClose,toggle,true);});
  async function chooseHistory(item, operation) {
    const prior=port.activeRecent(true),intent=inputScrollGeneration;
    const result=await port.openRecent(item,operation);
    if (!result?.ok || lifetime.signal.aborted) return;
    search.close();
    if(root.dataset.cwnMode==='mobile')setRail(false);
    // Opening from the welcome page may lay out the last row while #chat is still hidden.
    // Honour ST's own follow setting, with no reposition on an already open chat or a new gesture.
    const target=port.activeRecent(true),prefs=win.SillyTavern?.getContext?.()?.powerUserSettings;
    if(operation||!target||prior===target||!prefs?.auto_scroll_chat_to_bottom||prefs.waifuMode)return;
    lane.request('open-record-tail',()=>{
      if(lifetime.signal.aborted||intent!==inputScrollGeneration||port.activeRecent(true)!==target||port.isBusy())return;
      const row=port.atLast();
      if(!row?.isConnected)return;
      chat.scrollTo({top:chat.scrollHeight,behavior:'instant'});
      tail.hold(row,true,true);paintScroll();
    });
  }
  const search=mountRailSearch({doc,win,port,rail,brand,lane,onChoose:chooseHistory});
  const railHotkey=e=>{if(!rail.hidden&&!e.defaultPrevented&&(e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='k'&&!doc.querySelector('.openDrawer,.cwn-compact,[role=dialog]:not([hidden])')&&!e.target.closest?.('input,textarea,[contenteditable=true]')){e.preventDefault();brand.querySelector('.cwn-search')?.click()}};listen(doc,'keydown',railHotkey);
  off.push(()=>search.dispose());
  const nav=make('nav','cwn-nav');
  const routes=[
    ['presets','预设','01-presets.svg'],['api','API 连接','02-api-connections.svg'],
    ['world','世界书','04-world-book.svg'],['characters','角色卡','08-character-card.svg'],
  ];
  const changePref=(key,value)=>{
      if(prefs[key]===value)return;
      prefs[key]=value;
      try{win.localStorage.setItem('cw3:'+key,typeof value==='boolean'?(value?'on':'off'):value);}catch{win.toastr?.warning?.('当前更改仅在本页有效。');}
      if(['noel','noelIcons','noelDrift','noelMid','noelLights','noelSnow','noelClawd'].includes(key)){doc.dispatchEvent(new win.Event('cw3:noel-settings'));return;}
      if(key==='theme')appearance();else if(key==='motion'){root.dataset.cwnMotion=value?'on':'off';renderClawdMotion?.();renderPile?.();}else if(key==='pile')renderPile?.();else if(key==='genTimer')clock.setting(value);else if(key==='halloween'){paintCostume();paintHeader();}else paintHeader();
      kit?.apply(key);
      if(key==='layout'&&root.dataset.cwnMode!==lastRailMode){lastRailMode=root.dataset.cwnMode;placeNew();setRail(lastRailMode==='desktop');paintHeader()}
    };
  function explainExtensionLease(panel){
    if(extensionLease||!panel)return;
    extensionLease=new AbortController();
    settingsOff=mountLocalSettings({doc,panel,state:prefs,onChange:changePref});
    function nativeAdvancedPreset(e){
      if(e.defaultPrevented||(e.type==='keydown'&&e.key!=='Enter'))return;
      const node=e.target.closest?.('#advanced_preset_settings .menu_button[role="button"]');
      const target=port.drawerPanel('presets');
      if(!node?.querySelector('.fa-layer-group')||!target?.querySelector(':scope>ap-panel')||target.classList.contains('openDrawer'))return;
      port.closeOtherDrawers('presets');go('presets');
    }
    for(const type of ['click','keydown'])panel.addEventListener(type,nativeAdvancedPreset,{capture:true,signal:extensionLease.signal});
  }
  function go(key,initialPlugin='') {
    if(presetOff&&panelKey==='presets'){presetOff();presetOff=null;paintPresetSurface(false);}
    if(key!==panelKey&&panelKey)port.closeOtherDrawers(key);else if(root.dataset.cwnMode==='mobile')port.closeOtherDrawers(key);
    if (!(initialPlugin&&panelKey===key)&&!runNative(()=>port.drawer(key)))return;
    const panel=port.drawerPanel(key);
    panelWatch?.disconnect();releaseSurface?.();releaseSurface=null;
    if(presetOff&&key!=='presets'){presetOff();presetOff=null;paintPresetSurface(false);}
    nativeCloseLife?.abort();nativeClose?.remove();nativeClose=null;
    function reflect(){panelKey=panel?.classList.contains('openDrawer')?key:null;holder.toggleAttribute('data-cwn-native-open',!!panelKey);if(panelKey==='extensions')explainExtensionLease(panel);else{extensionLease?.abort();extensionLease=null;settingsOff?.();settingsOff=null;}set(more,'aria-label',panelKey?'关闭面板':'角色卡');
            if(panelKey&&panelKey!=='presets'&&!nativeClose){
        nativeCloseLife=new AbortController();nativeClose=make('button','cwn-native-drawer-close','×');nativeClose.type='button';
        nativeClose.addEventListener('click',()=>go(key),{signal:nativeCloseLife.signal});nativeClose.setAttribute('aria-label','关闭当前设置面板');panel.prepend(nativeClose);
      }
      if(!panelKey&&nativeClose){nativeCloseLife?.abort();nativeClose.remove();nativeClose=null;}
      if(panelKey&&key!=='presets'&&!releaseSurface)releaseSurface=mountDrawerSurface({doc,win,port,panel,key,go,prefs,changePref,initialPlugin});
      if(!panelKey&&releaseSurface){releaseSurface();releaseSurface=null;}
      if(panelKey==='presets'&&!presetOff){presetOff=mountPresetPane({doc,panel,onClose:()=>go('presets'),onRoute:go});paintPresetSurface(!!presetOff);}
      if(panelKey!=='presets'&&presetOff){presetOff();presetOff=null;paintPresetSurface(false);}
    }
    if(panel){panelWatch=new win.MutationObserver(reflect);panelWatch.observe(panel,{attributes:true,attributeFilter:['class']});reflect();}
    if (root.dataset.cwnMode==='mobile') setRail(false);
  }
  function navItem(key, label) {
    const b=button(label,'cwn-navitem',()=>go(key)); b.dataset.cwnAction=key;return b;
  }
  const visibleActions=make('div','cwn-main-list'), extra=make('div','cwn-more-list');extra.hidden=true;
  const moreRoutes=[['preferences','偏好设置','05-preferences.svg'],['extensions','扩展','07-extensions.svg'],['formatting','格式化','03-format.svg'],['background','背景','06-background.svg']];
  const actionNodes=new Map();
  for (const [key,label,asset] of [...routes,...moreRoutes]) {
    const item=navItem(key,label);
    const im=make('img','cwn-icon');im.alt='';im.src=new URL('../../icons/'+asset,import.meta.url);item.prepend(im);actionNodes.set(key,item);
  }
  const sub=button('更多','cwn-navitem cwn-more',()=>{extra.hidden=!extra.hidden;set(sub,'aria-expanded',String(!extra.hidden));},'down');
  const orderBar=make('div','cwn-order-bar');orderBar.append(sub);
  set(sub,'aria-expanded','false');nav.append(visibleActions,orderBar,extra);
  const order=mountRailOrdering({doc,win,rail,primary:visibleActions,secondary:extra,port,actionNodes,defaults:[...routes.map(([k,label])=>[k,label,'main']),...moreRoutes.map(([k,label])=>[k,label,'more'])]});
  off.push(()=>order.dispose());
  const history=button('最近对话','cwn-history',()=>{if(runNative(port.nativeHistory)&&root.dataset.cwnMode==='mobile')setRail(false);});
  const bottom=make('footer','cwn-footer');
  const persona=button('','cwn-persona',()=>{});set(persona,'aria-label','用户角色设置');
  const personaAvatar=make('img','cwn-persona-avatar'), personaLabel=make('span','cwn-persona-label');personaAvatar.alt='';personaAvatar.hidden=true;persona.append(personaAvatar,personaLabel);
  let personaDirty=true,personaLoading=false;
  async function showPersona(){
    if(rail.hidden||!personaDirty||personaLoading)return;
    personaLoading=true;
    try{
      const url=await port.personaImage();if(lifetime.signal.aborted||rail.hidden||!url)return;
      if(personaAvatar.src!==url)personaAvatar.src=url;personaAvatar.hidden=false;personaDirty=false;
    }finally{personaLoading=false;}
  }
  const newChat=button('新建对话','cwn-foot-new',()=>{if(openNewChat()&&root.dataset.cwnMode==='mobile')setRail(false);},'plus');
  const recentHost=make('section','cwn-recents');
  const recent=mountRecents({doc,win,container:recentHost,port,onNativeChoice:chooseHistory});
  off.push(()=>recent.dispose(),port.closeArchiveHint);
  // R11 glyphs. The same preference path drives the editor, the menu and this key.
  const glyphs={"moon": "M20.8 14.4A9 9 0 0 1 9.6 3.2a9 9 0 1 0 11.2 11.2Z", "sun": "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"};
  function syncThemeShortcut(){
    if(!themeShortcut)return;
    const night=root.dataset.cwnTheme==='night',next=night?'切换日间':'切换夜间';
    themeShortcut.title=next;themeShortcut.setAttribute('aria-label',next);
    themeShortcut.firstElementChild.firstElementChild.setAttribute('d',night?glyphs.sun:glyphs.moon)
  }
  themeShortcut=button('','c88-theme',()=>changePref('theme',root.dataset.cwnTheme==='night'?'day':'night'));
  themeShortcut.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path/></svg>';
  syncThemeShortcut();
  const shortcut=button('','c89-order',()=>order.edit(shortcut));
  shortcut.title='编辑侧栏';shortcut.setAttribute('aria-label',shortcut.title);
  shortcut.setAttribute('aria-haspopup','dialog');
  shortcut.innerHTML=menuGlyphs.edit;
  bottom.append(persona,shortcut,themeShortcut);rail.append(brand,nav,history,recentHost,bottom);
  holder.after(header,rail,veil);[header,rail,veil].forEach(n=>owned.add(n));
  const people=mountQuickPeople({doc,win,chat,header,port,root,lane});
  const menus=mountCompactMenus({doc,win,port,chat,people,go,openNewChat,header,temp});
  off.push(people.dispose,menus.dispose);
  function setRail(open) {
    const changed=rail.hidden===open;if(changed){if(open)++tallies.railOpens;else ++tallies.railCloses;}
    if(!open)kit?.close();rail.hidden=!open;order.show(open);if(!open){order.close(false);search.close();}recent.show(open);if(open)void showPersona();
    set(toggle,'aria-expanded',String(open));set(railClose,'aria-expanded',String(open));
    const mobile=root.dataset.cwnMode==='mobile';
    // Keep the desktop partition contract. Mobile only shifts the two visible siblings.
    root.toggleAttribute('data-cwn-rail',open&&!mobile);
    header.toggleAttribute('data-cwn-rail-shift',open&&mobile);
    chatShell?.toggleAttribute('data-cwn-rail-shift',open&&mobile);
    veil.hidden=!(open&&mobile);
  }
  const placeNew=()=>{nav.prepend(newChat);};
  placeNew();setRail(root.dataset.cwnMode==='desktop');
  let lastRailMode=root.dataset.cwnMode;
  listen(small,'change',()=>{
    const next=root.dataset.cwnMode;
    if(next===lastRailMode)return;
    lastRailMode=next;placeNew();setRail(next==='desktop');
  });
  listen(rail,'keydown',e=>{if(e.key==='Escape'&&root.dataset.cwnMode==='mobile'){e.stopPropagation();setRail(false);toggle.focus();}});
  kit=attachCapabilities({doc,win,root,rail,chat,persona,editRail:order.edit,port,prefs,go,setRail,change:changePref,appearance,reading,refreshPersona:()=>{personaDirty=true;void showPersona()},paintHeader,refreshClawd:()=>{renderClawdMotion?.();renderPile?.()},signal:lifetime.signal});
  listen(chat,'cw3-avatars',e=>{prefs.avatars=!!e.detail});
  off.push(kit.dispose);
  const story=mountStory({chat,doc,win,port,root,people,signal:lifetime.signal});
  off.push(story.dispose);
  listen(chat,'cw3-story',paintHeader);
  const empty=make('p','c110-empty-chat','还没有消息，从一条新消息开始。');
  empty.setAttribute('role','status');chat.after(empty);owned.add(empty);
  function paintHeader() {
    const welcome=port.welcomeState().show;header.toggleAttribute('data-cwn-welcome-head',welcome);
    const model=port.info();
    const emptyChat=!welcome&&!!model.file&&!chat.querySelector(':scope>.mes[is_system="false"]');
    chat.parentElement?.toggleAttribute('data-cwn-empty-chat',emptyChat);
    empty.hidden=!emptyChat;
    const text=port.shortTitle(model.file,model.name,model.group)||'Claude';
    if(titleActor.textContent!==(model.name||'Claude'))titleActor.textContent=model.name||'Claude';
    if(titleName.textContent!==text)titleName.textContent=text;temp.hidden=!port.canTemporary();
    chat.toggleAttribute('data-cwn-group',!!model.group);
    const placeholder=form?.classList.contains('no-connection')?(textarea?.getAttribute('no_connection_text')||'未连接 API'):model.name?(root.hasAttribute('data-c90')?'对'+model.name+'说些什么…':'回复 '+model.name):welcome?'回复 Assistant':nativePlaceholder;
    if(placeholder!=null&&textarea&&textarea.placeholder!==placeholder)textarea.placeholder=placeholder;
    if(personaLabel.textContent!==model.persona)personaLabel.textContent=model.persona;
  }
  // Lifetime subscriptions emit only their relevant region. No token listener.
  on(['APP_READY','CHARACTER_EDITED','PERSONA_CHANGED'],()=>{personaDirty=true;void showPersona();lane.request('header',paintHeader);});
  on(['CHAT_CHANGED'],()=>{lane.request('header',paintHeader);lane.request('history-adornments',hydrateMountedMessages);lane.request('scroll-affordance',paintScroll);});
  paintHeader();
  listen(small,'change',()=>lane.request('header',paintHeader));
  on(['MESSAGE_SENT','MESSAGE_RECEIVED','GENERATION_ENDED','MESSAGE_DELETED'],()=>lane.request('header',paintHeader));
  let renderClawdScroll=null;
  const petScroll=createClawdScroll({win,chat,listen,willHide:()=>root.hasAttribute('data-c90'),notify:(paused,hidden)=>{
    header.toggleAttribute('data-cwn-reading',paused);
    renderClawdScroll?.(paused,hidden);
  }});
  off.push(petScroll.dispose);
  off.push(retainTavernCards(doc,win,chat));
  const markEditing=el=>header.toggleAttribute('data-cwn-editing',
    !!(el?.isContentEditable||el?.matches?.('textarea,input:not([type=checkbox],[type=radio],[type=range],[type=button],[type=submit])')));
  listen(doc,'focusin',e=>markEditing(e.composedPath()[0]));
  listen(doc,'focusout',e=>markEditing(e.relatedTarget));
  markEditing(doc.activeElement);
  listen(chat,'cw3-story',()=>lane.request('scroll-affordance',paintScroll));
  let inputScrollGeneration=0, tail=null, nativeFollow=null, observedTop=chat.scrollTop, observedHeight=chat.scrollHeight, observedGap=observedHeight-chat.clientHeight-observedTop;
  const jump=button('','cwn-bottom-jump',()=>{
    const intent=++inputScrollGeneration,current=port.info().file;
    const pin=()=>{if(port.info().file===current&&inputScrollGeneration===intent)chat.scrollTo({top:chat.scrollHeight,behavior:'instant'});};
    pin();lane.request('explicit-return-bottom',pin);if(!port.isBusy())tail.hold(port.atLast(),true);
  },'down');
  set(jump,'aria-label','回到底部');jump.hidden=true;form.before(jump);owned.add(jump);
  off.push(mountFloorNavigation({doc,win,chat,anchor:form,jump,port,onIntent:()=>{inputScrollGeneration++;tail.stop();}}));
  // Own only the affordance; the host's scroll policy and its reads stay in the host.
  function paintScroll() {
    const top=chat.scrollTop,height=chat.scrollHeight,gap=height-chat.clientHeight-top;
    if(nativeFollow&&!tail?.isSettling()&&top<observedTop-8&&gap>32&&Math.abs(height-observedHeight)<3){nativeFollow=null;inputScrollGeneration++;}
    const moved=top!==observedTop;
    people.scroll(top,observedTop);observedTop=top;observedGap=gap;observedHeight=height;tail?.notice(top,gap,height);const away=gap>90;
    if(jump.hidden===away)jump.hidden=!away;
    petScroll.sample(away,moved);
  }
  listen(chat,'scroll',()=>lane.request('scroll-affordance',paintScroll),{passive:true});
  function paintComposer() {
    if(!form||!textarea)return;
    form.toggleAttribute('data-cwn-busy',port.isBusy());
    form.toggleAttribute('data-cwn-draft',!!textarea.value.trim());
  }
  const composerShell=doc.getElementById('form_sheld'),qrState={choice:null,open:false};
  let releaseComposer=null, observedForm=null, observedRow=null, activeArea=null;
  function refreshComposer(){
    const next=port.nodes();
    const nextForm=composerShell?.contains(next.form)?next.form:null;
    const row=nextForm?.querySelector(':scope>#nonQRFormItems')??null;
    const area=nextForm?.contains(next.textarea)?next.textarea:null;
    if(nextForm===observedForm&&row===observedRow&&activeArea===area)return;
    releaseComposer?.();releaseComposer=null;
    form=observedForm=nextForm;observedRow=row;textarea=activeArea=area;
    composerWatch.disconnect();
    if(composerShell)composerWatch.observe(composerShell,{childList:true});
    if(nextForm)composerWatch.observe(nextForm,{childList:true});
    if(row)composerWatch.observe(row,{childList:true});
    if(!nextForm||!area)return;
    if(!mountOriginal.has(area))mountOriginal.set(area,area.getAttribute('placeholder'));nativePlaceholder=mountOriginal.get(area);
    const lastPlaceholder=nativePlaceholder;
    const composerLife=new AbortController(), composerOwned=new Set();
    const composerListen=(node,event,fn,options={})=>node.addEventListener(event,fn,{...options,signal:composerLife.signal});
    const offline=make('button','c109-offline','API');
    offline.type='button';offline.title='未连接，打开 API 连接';offline.setAttribute('aria-label',offline.title);
    composerListen(offline,'click',()=>go('api'));
    nextForm.querySelector('#rightSendForm')?.append(offline);composerOwned.add(offline);
    composerListen(area,'input',()=>lane.request('composer',paintComposer));
    area.classList.toggle('c87-lines',Number(prefs.lines)>1);
    const clawd=mountClawd({doc,win,form:nextForm,textarea:area,port,listen:composerListen,owned:composerOwned,root,chat,header,rail});renderClawdCostume=clawd.setCostume;renderClawdMotion=clawd.setMotion;
    const releaseQr=attachQrSlot({win,doc,form:nextForm,lane,state:qrState});
    const releaseViewport=mountComposerViewport({doc,win,area,shell:chat.parentElement,root,lane});
    // On TT the last IME resize can be followed by a second scroll offset.
    // A deliberate scroll, navigation, changed tail or new focus cancels the pin.
    if(win.__TAURITAVERN_EMBEDDED_RUNTIME__||win.location.hostname==='tauri.localhost'){
      let pin=null;
      function rememberBottom(){
        if(root.dataset.cwnMode!=='mobile'||pin?.reduced&&pin.epoch===inputScrollGeneration)return;
        const row=port.atLast();
        pin=row&&chat.scrollHeight-chat.scrollTop-chat.clientHeight<=6
          ?{row,epoch:inputScrollGeneration,w:win.innerWidth,h:win.innerHeight,reduced:false}:null;
      }
      composerListen(area,'pointerdown',rememberBottom,{passive:true});
      composerListen(area,'focus',rememberBottom);
      composerListen(area,'blur',()=>{pin=null;});
      composerListen(win,'resize',()=>{
        const p=pin;
        if(!p)return;
        if(p.epoch!==inputScrollGeneration||win.innerWidth!==p.w||doc.activeElement!==area){pin=null;return;}
        if(win.innerHeight<p.h-86){p.reduced=true;return;}
        if(!p.reduced||win.innerHeight<p.h-4)return;
        // Let native resize observers adjust first. Only repair a remaining gap.
        lane.request('tt-ime-return',()=>lane.request('tt-ime-settle',()=>{
          if(pin!==p||composerLife.signal.aborted)return;
          pin=null;
          if(p.epoch!==inputScrollGeneration||win.innerWidth!==p.w||win.innerHeight<p.h-4||
             doc.activeElement!==area||root.dataset.cwnMode!=='mobile'||!p.row.isConnected||
             port.atLast()!==p.row||port.isBusy()||doc.querySelector('dialog[open]'))return;
          if(chat.scrollHeight-chat.scrollTop-chat.clientHeight>6)
            chat.scrollTo({top:chat.scrollHeight,behavior:'instant'});
        }));
      },{passive:true});
    }
    const menuMarks=new Set();
    // Native controls keep their own open/close/selection semantics. Measure
    // only when either real mobile menu is requested, never while the user types.
    composerListen(nextForm,'click',event=>{
      if(root.dataset.cwnMode!=='mobile')return;
      const trigger=event.target.closest?.('#extensionsMenuButton,#options_button');
      if(!trigger||!nextForm.contains(trigger))return;
      const button=nextForm.querySelector('#extensionsMenuButton');
      const menu=doc.getElementById(trigger.id==='options_button'?'options':'extensionsMenu');
      if(!button||!menu)return;
      const left=button.getBoundingClientRect(),source=trigger===button?left:trigger.getBoundingClientRect();
      const visualTop=win.visualViewport?.offsetTop??0;
      const room=Math.max(120,Math.floor(source.top-visualTop-26));
      menu.style.setProperty('--cwn-native-menu-cap',room+'px');
      if(trigger!==button)menu.style.setProperty('--cwn-native-menu-x',Math.round(left.left-source.left)+'px');
      menuMarks.add(menu);
    },{capture:true});
    let pile=null,pileGeneration=0;
    const updatePile=()=>{
      const ticket=++pileGeneration;
      if(!prefs.pile||!prefs.clawd){clawd.setPile(null);pile?.dispose();pile=null;return;}
      if(pile){pile.setMotion(root.dataset.cwnMotion==='on');pile.setAppearance(prefs.halloween,root.dataset.cwnTheme==='night');return;}
      void import('../clawd/clawd-pile.js').then(({mountClawdPile})=>{
        if(composerLife.signal.aborted||ticket!==pileGeneration||!prefs.pile||!prefs.clawd)return;
        pile=mountClawdPile({doc,win,form:nextForm,lane,large:clawd.button,motion:root.dataset.cwnMotion==='on',halloween:prefs.halloween,night:root.dataset.cwnTheme==='night',suspended:petScroll.state().hidden,onSupportLost:clawd.supportLost});clawd.setPile(pile.ride);
      }).catch(()=>win.toastr?.warning?.('Clawd companions could not load.'));
    };
    renderClawdScroll=(paused,hidden)=>{clawd.setScrollState(paused,hidden);pile?.setSuspended(hidden);};
    const initialPetScroll=petScroll.state();renderClawdScroll(initialPetScroll.paused,initialPetScroll.hidden);
    renderPile=updatePile;updatePile();
    
    releaseComposer=()=>{
      composerLife.abort();renderClawdCostume=null;renderClawdMotion=null;renderPile=null;renderClawdScroll=null;++pileGeneration;pile?.dispose();clawd.dispose();releaseViewport();releaseQr();
      for(const menu of menuMarks){menu.style.removeProperty('--cwn-native-menu-cap');menu.style.removeProperty('--cwn-native-menu-x');}menuMarks.clear();
      for(const node of composerOwned)node.remove();composerOwned.clear();
      for(const mark of ['data-cwn-busy','data-cwn-draft'])nextForm.removeAttribute(mark);
      if(lastPlaceholder==null)area.removeAttribute('placeholder');else area.setAttribute('placeholder',lastPlaceholder);
    };
    paintComposer();paintHeader();
  }
  const composerWatch=new win.MutationObserver(()=>lane.request('composer-rebind',refreshComposer));
  on(['GENERATION_STARTED','GENERATION_ENDED','GENERATION_STOPPED'],()=>lane.request('composer',paintComposer));
  refreshComposer();off.push(()=>{composerWatch.disconnect();releaseComposer?.();});
  const copyTimers=new Map();
  off.push(()=>{for(const timer of copyTimers.values())win.clearTimeout(timer);copyTimers.clear();});
  async function copyCode(copy,code){
    const ok=await copyPlainText(doc,win,code.textContent);
    if(lifetime.signal.aborted||!copy.isConnected)return;
    copy.dataset.cwnCopy=ok?'ok':'failed';copy.setAttribute('aria-label',ok?'已复制代码':'复制失败');
    win.clearTimeout(copyTimers.get(copy));
    copyTimers.set(copy,win.setTimeout(()=>{
      copyTimers.delete(copy);delete copy.dataset.cwnCopy;copy.setAttribute('aria-label','复制代码');
    },1350));
  }
  function addCode(row) {
    if (!row) return;
    story.mark(row);
    for (const pre of row.querySelectorAll('.mes_text > pre')) {
      const code=pre.querySelector(':scope > code');
      if (!code||pre.matches('[id],[style],[data-component]')||pre.querySelector(':scope > .cwn-code-head')) continue;
      const language=Array.from(code.classList).find(a=>a.startsWith('language-'))?.slice(9)||'';
      if(language==='html'&&typeof win.TavernHelper?.getChatMessages==='function'&&doc.getElementById('TH-render-enabled')?.checked&&/^\s*(?:<!doctype\s+html\b|<html\b)/i.test(code.textContent))continue;
      const tools=make('div','cwn-code-head');
      const name=make('span','cwn-code-language',language);
      name.setAttribute('aria-label','代码语言');
      const copy=button('','cwn-code-copy',()=>void copyCode(copy,code),'copy');set(copy,'aria-label','复制代码');
      tools.append(name,copy);
      pre.prepend(tools);decorations.add(tools);
      ++tallies.rowMounts;
    }
  }

  tail=createTailLease({win,chat,port,lane,epoch:()=>inputScrollGeneration,paintScroll});
  off.push(tail.stop);
  on(['CHAT_CHANGED'],()=>{
    tail.stop();nativeFollow=null;lane.request('scroll-affordance',paintScroll);
    const epoch=inputScrollGeneration,token=port.chatToken(),ctx=win.SillyTavern?.getContext?.();
    if(!ctx?.powerUserSettings?.auto_scroll_chat_to_bottom)return;
    // ST schedules a further scroll when moving between profiles. Check once, only
    // on desktop when still near the end and with the same chat and no user intent.
    if(root.dataset.cwnMode==='desktop'){
      const file=port.info().file;
      win.setTimeout(()=>{
        if(lifetime.signal.aborted||epoch!==inputScrollGeneration||port.isBusy()||!chat.isConnected||file!==port.info().file)return;
        const gap=chat.scrollHeight-chat.scrollTop-chat.clientHeight;
        if(gap>0&&gap<=88&&port.atLast()?.isConnected)chat.scrollTo({top:chat.scrollHeight,behavior:'instant'});
      },280);
    }
    // Align only after ST has opened a chat at the tail. Leave jump targets and manual scroll alone.
    lane.request('chat-entry-tail',()=>{
      const row=port.atLast();
      if(!row?.isConnected||port.isBusy()||port.chatToken()!==token||inputScrollGeneration!==epoch)return;
      if(chat.scrollHeight-chat.scrollTop-chat.clientHeight>Math.min(230,chat.clientHeight*.36))return;
      tail.hold(row,true,true);
      lane.request('chat-entry-after-frame',()=>{
        if(!lifetime.signal.aborted&&inputScrollGeneration===epoch&&row.isConnected&&port.atLast()===row&&port.chatToken()===token&&!port.isBusy()&&chat.scrollHeight-chat.scrollTop-chat.clientHeight<190)chat.scrollTo({top:chat.scrollHeight,behavior:'instant'});
      });
    });
  });
  on(['GENERATION_STARTED'],(type,_,dry)=>{
    if(dry===true||['quiet','impersonate'].includes(type))return;
    tail.stop();
    nativeFollow={epoch:inputScrollGeneration,chat:port.chatToken(),wasNear:observedGap<=90,beganAtBottom:observedGap<=6};
  });
  for(const type of ['wheel','touchmove','pointerdown']) listen(chat,type,()=>{inputScrollGeneration++;tail.stop();},{passive:true});
  listen(chat,'keydown',e=>{if(['PageUp','PageDown','ArrowUp','ArrowDown','Home','End'].includes(e.key)){inputScrollGeneration++;tail.stop();}},{passive:true});
  function refreshLast() {
    const row=port.atLast();
    if(!row){paintScroll();return;}
    const before=tallies.rowMounts;
    const pinned=chat.scrollHeight-chat.scrollTop-chat.clientHeight<=6||(nativeFollow?.wasNear&&nativeFollow.epoch===inputScrollGeneration&&nativeFollow.chat===port.chatToken());
    const guard=inputScrollGeneration, current=port.chatToken();
    addCode(row);
    if(pinned&&tallies.rowMounts!==before)lane.request('terminal-scroll',()=>{
      if(guard===inputScrollGeneration&&row.isConnected&&current===port.chatToken())chat.scrollTop=chat.scrollHeight;
      paintScroll();
    });
    else paintScroll();
    if(!port.isBusy()){
      const ownsTerminal=root.dataset.cwnMode==='mobile'&&nativeFollow?.beganAtBottom&&nativeFollow.epoch===guard&&nativeFollow.chat===current;
      tail.hold(row,pinned,ownsTerminal);
    }
  }
  let noelFolio=null;
  function setNoelFolio(row){
    if(noelFolio===row)return;
    noelFolio?.removeAttribute('data-n179-letter');noelFolio=row;row?.setAttribute('data-n179-letter','');
  }
  function hydrateMountedMessages() {
    ++tallies.rehydrates;
    for(const item of decorations) if(!item.isConnected)decorations.delete(item);
    // This one-time history pass visits only visible ST-owned message rows.
    let first=null;
    for (const row of chat.querySelectorAll(':scope > .mes')){
      if(!first&&row.matches('[is_user="false"][is_system="false"]'))first=row;
      addCode(row);
    }
    setNoelFolio(first);
  }
  on(['MORE_MESSAGES_LOADED'],()=>lane.request('history-adornments',hydrateMountedMessages));
  on(['CHARACTER_MESSAGE_RENDERED','GENERATION_ENDED','GENERATION_STOPPED'],()=>lane.request('current-message',refreshLast));
  function refreshRow(id) {
    if (!Number.isInteger(Number(id))) return;
    lane.request('message-'+id,()=>addCode(chat.querySelector(':scope > .mes[mesid="'+Number(id)+'"]')));
  }
  on(['USER_MESSAGE_RENDERED','MESSAGE_EDITED','MESSAGE_UPDATED','MESSAGE_SWIPED'],refreshRow);
  on(['MESSAGE_DELETED','CHARACTER_MESSAGE_RENDERED'],()=>{
    if(!noelFolio?.isConnected)lane.request('noel-folio',()=>setNoelFolio(chat.querySelector(':scope > .mes[is_user="false"][is_system="false"]')));
  });
  hydrateMountedMessages();
  off.push(mountWelcome({doc,win,chat,port,lane,active:lifetime.signal}));
  off.push(mountMessageActions({doc,chat,port,lane}));
  return {
    inspect:()=>({version:'foundation.1-r139', mode:root.dataset.cwnMode, ready:true, scheduled:lane.snapshot(), work:{...tallies}, assets:true}),
    noelPreferences:{prefs,change:changePref},
    dispose() {
      setNoelFolio(null);close();off.forEach(fn=>fn());lane.dispose();
      for(const node of [...owned,...decorations])node.remove();
      delete root.dataset.cwnTheme;delete root.dataset.cwnMode;delete root.dataset.cwn;delete root.dataset.cwnRail;delete root.dataset.cwnVis;delete root.dataset.cwnMotion;delete root.dataset.cwnHalloween;
      chat.parentElement?.removeAttribute('data-cwn-empty-chat');chat.removeAttribute('data-cwn-group');
    },
  };
}






// TT 2.5 soft parking uses replaceWith + append. A detached iframe loses
// its browsing context. Only adapt the managed ghost swap, never hard eviction.
function retainTavernCards(doc,win,chat){
  const lotId='tt-embedded-runtime-iframe-parking-lot';
  const slot='.TH-render[data-tt-runtime-slot-id^="jsr:"]';
  const card='iframe.w-full[id^="TH-message--"]';
  const ghost='.tt-runtime-ghost[aria-hidden="true"]';
  const native=win.Element.prototype;
  if(typeof native.moveBefore!=='function'||!win.ResizeObserver||
     (!win.__TAURITAVERN_EMBEDDED_RUNTIME__&&win.location.hostname!=='tauri.localhost'))return ()=>{};
  let closed=false;
  const width='--cwn-tt-card-width';
  const sheet=doc.createElement('style');
  sheet.textContent=`
    html[data-cwn] #chat ${slot} > ${card}{display:block}
    html[data-cwn] #${lotId} > ${card}[data-cwn-tt-width]{width:var(${width})!important}
  `;
  doc.head.append(sheet);
  function untrack(frame){
    if(frame.replaceWith!==park&&!frame.hasAttribute('data-cwn-tt-width'))return;
    sizes.unobserve(frame);
    release(frame,'replaceWith',park);
    frame.style.removeProperty(width);
    frame.removeAttribute('data-cwn-tt-width');
  }
  const sizes=new win.ResizeObserver(entries=>{
    for(const {target,contentRect} of entries){
      if(!target.isConnected){untrack(target);continue;}
      if(contentRect.width<=0||!chat.contains(target)||!target.parentElement?.matches(slot))continue;
      const value=contentRect.width+'px';
      if(target.style.getPropertyValue(width)===value)continue;
      target.style.setProperty(width,value);
      target.setAttribute('data-cwn-tt-width','');
    }
  });
  const free=(node,key)=>!Object.hasOwn(node,key)&&node[key]===native[key]&&Object.isExtensible(node);
  function release(node,key,fn){
    if(node[key]===fn)delete node[key];
  }
  function restore(...args){
    const frame=args[0],host=this.parentElement;
    if(!closed&&args.length===1&&this.matches(ghost)&&host?.matches(slot)&&chat.contains(host)
       &&frame?.matches?.(card)&&frame.dataset.ttRuntimeManaged==='1'
       &&frame.parentElement===doc.getElementById(lotId)&&frame.isConnected){
      try{
        host.moveBefore(frame,this);
        this.remove();
        release(this,'replaceWith',restore);
        return;
      }catch{/* Let TT use the normal replacement below. */}
    }
    return native.replaceWith.apply(this,args);
  }
  function park(...args){
    const frame=this,mark=args[0],host=frame.parentElement,lot=doc.getElementById(lotId);
    if(closed||args.length!==1||frame.dataset.ttRuntimeManaged!=='1'||!host?.matches(slot)
       ||!chat.contains(host)||!mark?.matches?.(ghost)||mark.parentElement!==host
       ||!lot?.inert||!frame.hasAttribute('data-cwn-tt-width')||doc.activeElement===frame
       ||!free(mark,'replaceWith')||!free(lot,'append')
       ||!(win.__TAURITAVERN_EMBEDDED_RUNTIME__?.profileConfig?.maxSoftParkedIframes>0)){
      return native.replaceWith.apply(frame,args);
    }
    // The ghost is already in the host. Keep the frame attached until TT's
    // synchronous park call. No changes to Element.prototype or TT budgets.
    let pending=true;
    function append(...nodes){
      if(this!==lot||nodes.length!==1||nodes[0]!==frame)return native.append.apply(this,nodes);
      release(lot,'append',append);
      pending=false;
      if(!closed&&mark.parentElement===host&&frame.parentElement===host&&frame.isConnected&&lot.isConnected){
        try{
          lot.moveBefore(frame,null);
          Object.defineProperty(mark,'replaceWith',{configurable:true,writable:true,value:restore});
          return;
        }catch{/* Native append remains available on unsupported documents. */}
      }
      return native.append.call(lot,frame);
    }
    Object.defineProperty(lot,'append',{configurable:true,writable:true,value:append});
    // If the host skips parking (for example, a captured blob URL),
    // complete its original detach and leave the placeholder to TT.
    win.queueMicrotask(()=>{
      if(!pending)return;
      release(lot,'append',append);
      if(frame.parentElement===host&&mark.parentElement===host)native.replaceWith.call(frame,mark);
    });
  }
  function track(frame){
    if(!frame.isConnected||!frame.matches(card)||!frame.parentElement?.matches(slot)||!free(frame,'replaceWith'))return;
    sizes.observe(frame);
    Object.defineProperty(frame,'replaceWith',{configurable:true,writable:true,value:park});
  }
  chat.querySelectorAll(slot+' > '+card).forEach(track);
  const changes=new win.MutationObserver(records=>{
    for(const record of records)for(const node of record.addedNodes){
      if(node.nodeName==='IFRAME')track(node);
      else if(node.classList?.contains('TH-render'))node.querySelectorAll(card).forEach(track);
    }
  });
  changes.observe(chat,{childList:true,subtree:true});
  return ()=>{
    closed=true;changes.disconnect();sizes.disconnect();sheet.remove();
    for(const frame of doc.querySelectorAll(card)){
      untrack(frame);
    }
    for(const mark of chat.querySelectorAll(ghost))release(mark,'replaceWith',restore);
  };
}

