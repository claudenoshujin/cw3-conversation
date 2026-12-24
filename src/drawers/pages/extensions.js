import {hostExtensions} from '../../host/version-gate.js';
import {resolveExtensionSource,nativeStandaloneComponents,nativeExtensionLabels} from '../../host/extension-sources.js';

export function mountExtensions(kit,{remount,initial={}}={}){
 const {$,by,many,doc,win,panel,phone,menu,root,port,go,bridge,reset,registerCleanup,D,el,svg,btn,section,borrow,native,switcher,row,heading,filter,cols,checkbox,tab,simpleAction,on}=kit;
 let extensionReturn=null,launchExtension=null;

 function reopenExtensionList(){
  const backTo=extensionReturn;reset();if(backTo)backTo();else extensions();
 }
 function extHeading(hostNode,title,note='',item=null){
  const h=D(hostNode,'c130-ext-heading');
  if(item){
   const badge=D(h,'c130-ext-badge');const ico=item.id==='third-party/cw3-conversation'?'branch':item.third?'plug':'gear';svg(badge,ico);badge.setAttribute('aria-hidden','true');
  }
  const text=D(h,'c130-ext-heading-text');
  const titleNode=el('h2','',title,text);titleNode.tabIndex=-1;
  if(note)el('span','c130-ext-note',note,text);
  if(item?.version)el('span','c130-ext-version','v'+item.version,h);
  return titleNode;
 }
 function extSubpage(title,note='',item=null){
  const frame=D(root,'c130-ext-subpage'),backWrap=D(frame,'c130-ext-backline');
  const backBtn=btn(backWrap,'',reopenExtensionList,'r6flat c130-ext-back');
  svg(backBtn,'l');el('span','','返回扩展',backBtn);
  const titleNode=extHeading(frame,title,note,item);
  panel.scrollTop=0;titleNode.focus({preventScroll:true});
  return frame;
 }

 // Keyboard activation goes to the original native controls; nothing writes regex state independently.
 function wireRegexKeys(nativeNode){
  const pane=nativeNode.querySelector('.regex_settings');
  if(!pane)return ()=>{};
  const controls='.menu_button:not(button,input,select,textarea,a),.regex-toggle-on,.regex-toggle-off';
  const bulk='input.regex_bulk_checkbox';
  const names=['role','tabindex','aria-label','data-c178-regex-key'];
  const saved=new Map(),keyLife=new win.AbortController();
  const restore=(node,attrs)=>attrs.forEach((v,i)=>{if(v===null)node.removeAttribute(names[i]);else node.setAttribute(names[i],v);});
  function sync(){
   for(const [n,attrs] of saved)if(!pane.contains(n)){restore(n,attrs);saved.delete(n);}
   for(const n of pane.querySelectorAll(controls+','+bulk)){
    if(!saved.has(n)){
     saved.set(n,names.map(k=>n.getAttribute(k)));
     if(!n.matches(bulk)){
      if(!n.hasAttribute('role'))n.setAttribute('role','button');
      if(!n.hasAttribute('tabindex'))n.tabIndex=0;
      n.setAttribute('data-c178-regex-key','');
     }
    }
    const title=n.matches(bulk)?n.closest('.regex-script-label')?.querySelector('.regex_script_name')?.textContent:n.getAttribute('title');
    if(saved.get(n)[2]===null&&title&&n.getAttribute('aria-label')!==title)n.setAttribute('aria-label',title);
   }
  }
  sync();
  const watcher=new win.MutationObserver(sync);
  watcher.observe(pane,{childList:true,subtree:true,attributes:true,attributeFilter:['title']});
  pane.addEventListener('keydown',e=>{
   if(e.defaultPrevented||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!['Enter',' '].includes(e.key))return;
   const n=e.target.closest('[data-c178-regex-key]');
   if(!n||!pane.contains(n)||n.closest('[disabled],.disabled,.not_focusable,[aria-disabled=true]'))return;
   // The host also handles Enter on .menu_button at document level.
   e.preventDefault();e.stopPropagation();
   const more=n.matches('.regex_script_expand')?n.closest('.regex-script-label'):null;
   n.click();
   if(more)win.requestAnimationFrame(()=>{
    if(keyLife.signal.aborted||!pane.contains(more)||!more.querySelector('input[name="regex_expand"]:checked'))return;
    for(const action of more.querySelectorAll('.regex_script_buttons [data-c178-regex-key]')){
     if(!action.getClientRects().length||action.matches('[disabled],.disabled,[aria-disabled=true]'))continue;
     action.focus({preventScroll:true});break;
    }
   });
  },{signal:keyLife.signal});
  return ()=>{keyLife.abort();watcher.disconnect();for(const [n,a] of saved)restore(n,a);saved.clear();};
 }

 function pluginDetail(item,visit){
  const source=item.id===visit.core?{node:by('.cwn-local-settings')}:
   item.component?{node:item.node}:resolveExtensionSource(doc,panel,item);
  reset();
  const stage=D(root,'c130-ext-subpage c130-ext-detail c153-detail');stage.dataset.extensionDetail=item.id;
  const header=D(stage,'c153-detail-header');
  const backBtn=btn(header,'',reopenExtensionList,'r6flat c130-ext-back');
  backBtn.setAttribute('aria-label','返回扩展');svg(backBtn,'l');el('span','c153-detail-back-label','返回扩展',backBtn);
  const origin=item.component?'酒馆宿主组件':item.third?'第三方扩展':'酒馆原生扩展组件';
  const title=extHeading(header,item.label,origin,item);
  const grid=D(stage,'c130-ext-detail-grid'),main=D(grid,'c130-ext-detail-main');
  const settings=section(main,'扩展设置','c114-plugin-pane c153-settings');
  if(source.node?.isConnected){
   const n=source.node;
   if(n.tagName==='DETAILS'){
    const was=n.open;registerCleanup(()=>{n.open=was});borrow(settings,n);n.open=true;
   }else{
    borrow(settings,n);
    if(item.id==='regex'&&n.id==='regex_container')registerCleanup(wireRegexKeys(n));
    const drawer=n.matches('.inline-drawer')?n:n.querySelector('.inline-drawer');
    const region=drawer?.querySelector(':scope>.inline-drawer-content');
    const trigger=drawer?.querySelector(':scope>.inline-drawer-toggle');
    if(trigger&&region&&win.getComputedStyle(region).display==='none')native(trigger);
   }
  }else if(item.component||!item.manifest){
   el('p','c153-note r6status','这个组件的设置当前未加载。',settings);
  }else if(extensionDisabled(item)){
   el('p','c153-note r6status','此扩展已停用。启用并重新加载后再查看设置。',settings);
  }else if(source.openChatu){
   actionLine(settings,'打开智绘姬设置','gear',()=>{
    if(typeof win.showChatuSettingsPanel==='function'&&$('ch-settings-modal')){go('extensions');win.showChatuSettingsPanel();}
    else win.toastr?.warning?.('智绘姬设置还未加载，请稍后再试。');
   });
  }else if(source.route){
   el('p','c153-note r6status','这个扩展的设置由酒馆对应页面管理。',settings);
   const [id,label,to]=source.route;
   actionLine(settings,label,'gear',()=>to?go(to):native(id));
  }else if(!item.manifest.js||item.id==='token-counter'){
   el('p','c153-note r6status','这个扩展没有独立设置。',settings);
  }else{
   el('p','c153-note r6status','当前没能接入这个扩展的设置。',settings);
   actionLine(settings,'查看酒馆原生扩展设置','gear',()=>bridge.reveal(source.native||$('extensions_settings')));
  }
  const side=section(D(grid,'c130-ext-detail-actions'),'此扩展','c130-ext-options');
  if(!item.component&&item.manifest){
   const sw=switcher(row(side,'启用这个扩展','重新加载后生效'),'启用 '+item.label,!extensionDisabled(item),enabled=>changeExtension(item,enabled,sw));
   if(item.id!==visit.core){
    switcher(row(side,'在扩展列表显示','只影响列表，不会停用扩展'),'在扩展列表显示',!visit.hidden.has(item.id),shown=>visit.setHidden(item.id,!shown));
   }
  }
  actionLine(side,'管理扩展','gear',()=>native('extensions_details'));
  panel.scrollTop=0;title.focus({preventScroll:true});
  return true;
 }
 function extensionDisabled(item){
  return (hostExtensions.extension_settings.disabledExtensions||[]).includes(item.id);
 }
 async function changeExtension(item,enabled,input){
  input.checked=!extensionDisabled(item);
  try{
   const {Popup,POPUP_RESULT}=await port.importHostModule('scripts/popup.js');
   const action=enabled?'启用':'停用';
   if(await Popup.show.confirm(action+'扩展','「'+item.label+'」将在酒馆重新加载后'+action+'。',{okButton:action})!==POPUP_RESULT.AFFIRMATIVE)return;
  }catch{win.toastr?.warning?.('无法打开扩展确认窗。未修改扩展。');return}
  await (enabled?hostExtensions.enableExtension:hostExtensions.disableExtension)(item.id,true);
 }
 function actionLine(parent,label,icon,fn,cls=''){
  const b=btn(parent,'',fn,'r6flat c130-ext-action '+cls);
  if(icon)svg(b,icon);
  el('span','',label,b);svg(b,'r');return b;
 }
 function extensionCatalog(){
  const orderId='cw3:plugins:order',hiddenKey='cw3:drawer:hidden-extensions',core='third-party/cw3-conversation';
  function readArray(k){try{const a=JSON.parse(win.localStorage.getItem(k)||'[]');return Array.isArray(a)?a:[]}catch{return []}}
  const write=(k,value)=>{try{win.localStorage.setItem(k,JSON.stringify(value))}catch{}};
  const hidden=new Set(readArray(hiddenKey));hidden.delete(core);
  function setHidden(id,value){if(id===core)return;if(value)hidden.add(id);else hidden.delete(id);write(hiddenKey,[...hidden])}
  const m=hostExtensions,ranked=readArray(orderId);
  const nativeLabels=nativeExtensionLabels;
  const localAliases={'third-party/st-chatu8':'智绘姬 文生图','third-party/Extension-TypingIndicator':'正在输入 输入提示','quick-reply':'快捷回复 QR quick replies','third-party/JS-Slash-Runner':'酒馆助手 Tavern Helper JS Slash Runner'};
  const stockList=m.extensionNames.map(id=>{
   const a=m.getExtensionManifest(id)||{},name=a.display_name||id.split('/').at(-1);
   return{id,label:id===core?'Claude Web':nativeLabels[id]||name,sourceName:name,manifest:m.getExtensionManifest(id),aliases:[name,localAliases[id]],version:a.version,third:id.startsWith('third-party/'),update:a.isUpToDate===false};
  });
  const labels=new Map(),labelKey=s=>s.trim().toLocaleLowerCase();
  for(const item of stockList){const key=labelKey(item.sourceName);labels.set(key,(labels.get(key)||0)+1)}
  for(const item of stockList)item.sourceNameUnique=labels.get(labelKey(item.sourceName))===1;
  const rank=id=>ranked.indexOf(id)<0?(id===core?0:1e6):ranked.indexOf(id);
  stockList.sort((a,b)=>Number(b.third)-Number(a.third)||rank(a.id)-rank(b.id)||a.label.localeCompare(b.label,'zh-CN'));
  return {m,core,orderId,write,hidden,setHidden,stockList};
 }
 function extensions(seed={}){
  let query=String(seed.query||''),mode=seed.mode||0;
  const desktopPage=phone?null:D(root,'c130-ext-list c132-ext-page');
  const desktopLayout=desktopPage?D(desktopPage,'c130-ext-layout c132-ext-layout'):null;
  const main=desktopLayout?D(desktopLayout,'c132-ext-main'):root;
  const h=phone?heading('扩展'):D(main,'r6heading r6flex c132-ext-head');
  if(!phone)el('h2','','扩展',h);
  const tabs=D(main,'r6tabs');
  const box=D(h,'c94-drawer-search');svg(box,'search');
  const search=filter(box,'搜索扩展',v=>{query=v;refresh()});search.value=query;
  el('span','r6help','点击名称打开扩展的设置。',h);
  let sortMode=false;
  const sortBtn=btn(h,'',()=>{sortMode=!sortMode;paintSort();refresh()},'c87-sort-toggle c94-drawer-sort');
  function paintSort(){
   sortBtn.setAttribute('aria-pressed',String(sortMode));
   sortBtn.setAttribute('aria-label',sortMode?'完成排序':'排序和隐藏');
   sortBtn.title=sortBtn.getAttribute('aria-label');
   if(sortMode)sortBtn.textContent='完成';else sortBtn.innerHTML='<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 8 3-3 3 3m-6 4 3 3 3-3"/></svg>';
  }
  paintSort();

  const [L,R]=phone?cols(root,'r6ratio'):[D(main,'r6col'),D(desktopLayout,'c130-ext-aside c132-ext-management')];
  if(phone)L.classList.add('c153-ext-rows');
  if(!phone){
   const shortcuts=section(R,'管理','c130-ext-launch');
   actionLine(shortcuts,'管理扩展','gear',()=>native('extensions_details'),'c130-ext-manage');
  }
  const ctl=section(R,'选项',phone?'':'c130-ext-options');
  checkbox(ctl,'扩展有更新时通知我','extensions_notify_updates','打开酒馆时检查一次');
  const catalog=extensionCatalog(),{m,core,orderId,write,hidden,setHidden,stockList}=catalog;
  function snapshot(focus=null){
   const state={query:search.value,mode,pos:panel.scrollTop,focus};
   extensionReturn=()=>extensions(state);
  }
  function extras(){
   snapshot('.c131-old-extras');reset();
   const frame=extSubpage('Extras API','酒馆内置的旧版扩展服务连接。');
   const fields=section(frame,'连接参数','c113-extras');
   const carrier=$('extensions_url')?.parentElement;
   if(carrier&&panel.contains(carrier)){
    borrow(fields,carrier);carrier.classList.add('c164-extras-fields');
    registerCleanup(()=>carrier.classList.remove('c164-extras-fields'));
   }
   const status=$('extensions_status')?.parentElement;
   if(status&&panel.contains(status)){
    borrow(fields,status);status.classList.add('c164-extras-status');
    registerCleanup(()=>status.classList.remove('c164-extras-status'));
   }
   if(!carrier)el('small','r6status','当前酒馆未提供 Extras API。',fields);
   panel.scrollTop=0;
  }
  if(phone){
   btn(row(ctl,'旧版 Extras API'),'打开',extras,'r6flat c131-old-extras').setAttribute('aria-label','旧版 Extras API');
   btn(row(ctl,'管理扩展','使用酒馆原生启停与版本管理。'),'打开',()=>native('extensions_details'),'r6flat').setAttribute('aria-label','管理扩展');
  }else actionLine(ctl,'旧版 Extras API','plug',extras,'c131-old-extras');
  const names=['全部','有更新','已停用','已隐藏'];
  const tabsButtons=names.map((name,i)=>tab(tabs,name,()=>{mode=i;paintTabs();refresh()}));
  const install=simpleAction(h,'plus','安装扩展',()=>native('third_party_extension_button'),phone?'c187-install':'c132-ext-install');
  install.setAttribute('aria-label','安装扩展');
  function paintTabs(){tabsButtons.forEach((b,i)=>{b.classList.toggle('on',i===mode);b.setAttribute('aria-pressed',String(i===mode))})}
  let paintLife;registerCleanup(()=>paintLife?.abort());
  function mbtn(p,text,run,cl=''){
   const b=el('button','r6btn '+cl,text,p);b.type='button';
   on(b,'click',e=>{e.preventDefault();e.stopPropagation();run?.(b,e)},{signal:paintLife.signal});return b;
  }

  const components=nativeStandaloneComponents(doc,panel,stockList);
  function openItem(item){
   snapshot(item.id);return pluginDetail(item,{core,hidden,setHidden});
  }
  launchExtension=id=>{
   const item=stockList.find(x=>x.id===id);return item?openItem(item):false;
  };
  function refresh(){
   paintLife?.abort();paintLife=new AbortController();menu.close();L.replaceChildren();
   const disabled=m.extension_settings.disabledExtensions||[];
   if(sortMode){
    const sorted=section(L,'排序和隐藏','c87-sort');
    for(const [i,item] of stockList.entries()){
     const cell=D(sorted,'r6row');el('span','',item.label,cell);
     const move=step=>{const j=i+step;if(j<0||j>=stockList.length||stockList[j].third!==item.third)return;
      [stockList[i],stockList[j]]=[stockList[j],stockList[i]];write(orderId,stockList.map(r=>r.id));refresh()};
     for(const [v,text] of [[-1,'↑'],[1,'↓']]){
      const action=mbtn(cell,text,()=>move(v),'r6flat');action.disabled=i+v<0||i+v>=stockList.length||stockList[i+v].third!==item.third;
      action.setAttribute('aria-label',item.label+(v<0?' 上移':' 下移'));
     }
     if(item.id!==core)mbtn(cell,hidden.has(item.id)?'显示':'隐藏',()=>{setHidden(item.id,!hidden.has(item.id));refresh()},'r6flat');
    }
    return;
   }
   const q=String(query||'').trim().toLocaleLowerCase();
   const matches=[...stockList,...components].filter(r=>(!q||[r.label,r.id,r.version,...r.aliases].some(v=>String(v||'').trim().toLocaleLowerCase().includes(q)))&&(mode===0?!hidden.has(r.id):mode===1?r.update:mode===2?disabled.includes(r.id):hidden.has(r.id)));
   function list(items,title,kind){
    const parent=section(L,title,'r6apps c153-group');parent.parentElement.dataset.extensionGroup=kind;
    el('span','c153-count',String(items.length),parent.previousElementSibling);
    if(!items.length){el('small','r6status',mode===1?'没有已知更新。可在原生管理中检查。':'没有符合条件的扩展。',parent);return}
    const pinned=kind==='native-pinned';
    const pinIcons={regex:'terminal','quick-reply':'reply','connection-manager':'plug'};
    for(const item of items){
     const b=D(parent,'r6row r6app');b.dataset.extensionId=item.id;
     if(!pinned){
      const icon=D(b,'r6appicon');icon.textContent=item.label.slice(0,1);
      if(item.third&&item.id!==core)icon.style.background=item.label.includes('QR')?'#9c6836':'#388362';
      icon.setAttribute('aria-hidden','true');
     }
     const goTo=mbtn(b,'',()=>openItem(item),'r6flat r6apptitle c153-identity'+(pinned?' c178-native-open':''));
     if(pinned){
      const mark=el('span','c178-native-mark',null,goTo);mark.setAttribute('aria-hidden','true');svg(mark,pinIcons[item.id]);
      goTo.setAttribute('aria-label','打开 '+item.label+' 设置');
     }
     el('span',pinned?'c178-native-name':'',item.label,goTo);if(item.version)el('small',pinned?'c178-native-version':'','v'+item.version,goTo);
     if(pinned){const cue=svg(goTo,'r');cue.classList.add('c178-native-cue');cue.setAttribute('aria-hidden','true');}
     if(!item.component&&item.id!==core){
      const tail=mbtn(b,'⋯',anchor=>menu.open(anchor,'扩展操作',()=>[
       {label:hidden.has(item.id)?'在列表显示':'在列表隐藏',icon:'right',run:()=>{setHidden(item.id,!hidden.has(item.id));refresh()}},
       {label:'管理扩展',icon:'right',run:()=>native('extensions_details')}
      ]),'r6more');
      tail.title=item.label+' 操作';tail.setAttribute('aria-label',tail.title);
     }
     if(!item.component&&item.manifest){
      const hit=pinned?el('label','c178-native-switch',null,b):b;
      const cb=el('input','',null,hit);cb.type='checkbox';cb.role='switch';cb.setAttribute('aria-label',item.label);cb.checked=!disabled.includes(item.id);
      on(cb,'change',()=>changeExtension(item,cb.checked,cb),{signal:paintLife.signal});
      if(pinned&&hit.previousElementSibling?.classList.contains('r6more'))b.insertBefore(hit,hit.previousElementSibling);
     }
     if(!pinned){const access=mbtn(b,'',()=>openItem(item),'r6flat c153-go');access.setAttribute('aria-label','打开 '+item.label+' 设置');svg(access,'r');}
    }
   }
   const nativeItems=matches.filter(x=>!x.third&&!x.component);
   const firstNative=['regex','quick-reply','connection-manager'];
   const pinned=!q&&mode===0?firstNative.flatMap(id=>nativeItems.filter(x=>x.id===id)):[];
   if(pinned.length)list(pinned,'常用原生','native-pinned');
   list(matches.filter(x=>x.third),'我添加的','third-party');
   list(nativeItems.filter(item=>!pinned.includes(item)),'酒馆原生扩展组件','system');
   if(matches.some(x=>x.component))list(matches.filter(x=>x.component),'其他宿主设置','host');
  }
  paintTabs();refresh();if(seed.pos)panel.scrollTop=seed.pos;
  if(seed.focus){
   const focus=seed.focus.startsWith('.')?root.querySelector(seed.focus):
    [...many(L,'.r6app')].find(n=>n.dataset.extensionId===seed.focus)?.querySelector('.r6apptitle');
   focus?.focus({preventScroll:true});
  }
 }

 extensions(initial);
 return {
  launchExtension:id=>launchExtension?.(id),
  back(){remount?.(()=>extensions())},
  dispose(){extensionReturn=null;launchExtension=null;}
 };
}
