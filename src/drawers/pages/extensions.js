import {hostExtensions} from '../../host/version-gate.js';
import {mountDragSort} from '../../core/drag-sort.js';
import {icons} from '../../core/ui-icons.js';
import {requestUpdate,updateAll,updatingAll,uninstallExtensions} from '../extension-updates.js';
import {resolveExtensionSource,nativeStandaloneComponents,nativeExtensionLabels} from '../../host/extension-sources.js';
import {createBatchBar,confirmBatch,applyRangeSelect,formatNamePreview} from '../batch-manager.js';

// 每天会用到的原生扩展：配专属图标，单独排在最前。
const nativeIcons={regex:'terminal','quick-reply':'reply','connection-manager':'plug',workbench:'grid','memory-graph':'book',orchestrator:'branch','card-app':'card','search-tools':'search'},pinnedIds=Object.keys(nativeIcons);

const selfId='third-party/'+decodeURIComponent(new URL('../../../',import.meta.url).pathname.split('/').at(-2));

export function mountExtensions(kit){
 const {$,by,many,doc,win,panel,phone,menu,root,port,go,bridge,reset,registerCleanup,D,el,svg,btn,section,borrow,native,switcher,row,heading,filter,cols,checkbox,tab,simpleAction,backward,on,watch}=kit;
 let listState;
 const updateHost={win,port,isGlobal:id=>hostExtensions.extensionTypes[id]==='global'};

 function reopenExtensionList(){reset();extensions(listState)}
 function extHeading(hostNode,title,note,item){
  const h=D(hostNode,'c130-ext-heading');
  if(item){
   const badge=D(h,'c130-ext-badge');const ico=item.id===selfId?'branch':item.third?'plug':'gear';svg(badge,ico);badge.setAttribute('aria-hidden','true');
  }
  const text=D(h,'c130-ext-heading-text');
  const titleNode=el('h2','',title,text);titleNode.tabIndex=-1;
  el('span','c130-ext-note',note,text);
  if(item?.version)el('span','c130-ext-version','v'+item.version,h);
  return titleNode;
 }

 // Keyboard activation goes to the original native controls; nothing writes regex state independently.
 function wireRegexKeys(nativeNode){
  const pane=nativeNode.querySelector('.regex_settings');
  const controls='.menu_button:not(button,input,select,textarea,a),.regex-toggle-on,.regex-toggle-off';
  const bulk='input.regex_bulk_checkbox';
  const names=['role','tabindex','aria-label','data-c178-regex-key'];
  const saved=new Map();
  const restore=(node,attrs)=>attrs.forEach((v,i)=>{if(v===null)node.removeAttribute(names[i]);else node.setAttribute(names[i],v);});
  function sync(){
   for(const n of saved.keys())if(!pane.contains(n))saved.delete(n);
   for(const n of pane.querySelectorAll(controls+','+bulk)){
    if(!saved.has(n)){
     saved.set(n,names.map(k=>n.getAttribute(k)));
     if(!n.matches(bulk)){
      if(!n.hasAttribute('role'))n.setAttribute('role','button');
      if(!n.hasAttribute('tabindex'))n.tabIndex=0;
      n.setAttribute('data-c178-regex-key','');
     }
    }
    const title=n.matches(bulk)?n.closest('.regex-script-label').querySelector('.regex_script_name').textContent:n.getAttribute('title');
    if(saved.get(n)[2]===null&&title&&n.getAttribute('aria-label')!==title)n.setAttribute('aria-label',title);
   }
  }
  sync();watch(pane,sync,{childList:true,subtree:true,attributes:true,attributeFilter:['title']});
  registerCleanup(()=>{for(const [n,a] of saved)restore(n,a)});
  on(pane,'keydown',e=>{
   if(e.defaultPrevented||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!['Enter',' '].includes(e.key))return;
   const n=e.target.closest('[data-c178-regex-key]');
   if(!n||n.closest('[disabled],.disabled,.not_focusable,[aria-disabled=true]'))return;
   // The host also handles Enter on .menu_button at document level.
   e.preventDefault();e.stopPropagation();
   const more=n.matches('.regex_script_expand')?n.closest('.regex-script-label'):null;
   n.click();
   if(more)win.requestAnimationFrame(()=>{
    if(!more.querySelector('input[name="regex_expand"]:checked'))return;
    for(const action of more.querySelectorAll('.regex_script_buttons [data-c178-regex-key]')){
     if(!action.getClientRects().length||action.matches('[disabled],.disabled,[aria-disabled=true]'))continue;
     action.focus({preventScroll:true});break;
    }
   });
  });
 }

 function pluginDetail(item,visit){
  const source=item.id===visit.core?{node:by('.cwn-local-settings')}:
   item.component?{node:item.node}:resolveExtensionSource(doc,panel,item);
  reset();
  const stage=D(root,'c130-ext-subpage c153-detail');stage.dataset.extensionDetail=item.id;
  const header=D(stage,'c153-detail-header');
  backward(header,'返回扩展',reopenExtensionList);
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
    if(item.id==='regex')wireRegexKeys(n);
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
   actionLine(settings,'打开智绘姬设置','gear',()=>{go('extensions');win.showChatuSettingsPanel()});
  }else if(source.openWorkbench){
   el('p','c153-note r6status','工作台以独立浮窗打开，也可从侧栏「更多」或扩展工具栏进入。',settings);
   actionLine(settings,'打开工作台','grid',()=>{
    go('extensions');
    const api=port.context?.()?.getExtensionApi?.('workbench');
    if(typeof api?.open==='function')void api.open();
    else(doc.getElementById('workbench_topbar_drawer')||doc.getElementById('luker_workbench_wand_item'))?.click();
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
  const side=(item.manifest||item.third)&&section(D(grid,'c130-ext-detail-actions'),'此扩展','c130-ext-options');
  // Claude Web 的启停只用左侧那一个开关：关掉后在酒馆原生扩展页还能开回来。
  if(item.manifest&&item.id!==visit.core){
   const sw=switcher(row(side,'启用这个扩展','重新加载后生效'),'启用 '+item.label,!extensionDisabled(item),enabled=>changeExtension(item,enabled,sw));
   switcher(row(side,'在扩展列表显示','只影响列表，不会停用扩展'),'在扩展列表显示',!visit.isHidden(item),shown=>visit.setHidden(item.id,!shown));
  }
  if(item.third)actionLine(side,'更新 '+item.label,'fileImport',button=>updateExtension(item,button));
  if(item.id===visit.core)void showNotice(grid);
  panel.scrollTop=0;title.focus({preventScroll:true});
 }
 /** 把扩展自带的 NOTICE.md 直接显示在详情页里。 */
 async function showNotice(grid){
  let html='';
  try{
   const response=await win.fetch(new URL('../../../NOTICE.md',import.meta.url),{cache:'no-cache'});
   if(!response.ok)throw Error('HTTP '+response.status);
   const {showdown,DOMPurify}=await port.importHostModule('lib.js');
   // 文件的大标题和分区标题重复，去掉；其余标题降到分区标题之下。
   const text=(await response.text()).replace(/^# .*/,'');
   html=DOMPurify.sanitize(new showdown.Converter({noHeaderId:true,headerLevelStart:3}).makeHtml(text));
  }catch(error){console.warn('[CW] 更新公告读取失败',error)}
  if(!grid.isConnected)return;
  const card=section(grid,'更新公告');
  if(html)D(card,'cwn-notice').innerHTML=html;
  else el('p','c153-note r6status','更新公告没有加载出来，请刷新页面重试。',card);
 }
 async function updateExtension(item,button){
  const {label:name}=item,label=button.querySelector('span:not(.r6svg)');
  button.disabled=true;
  label.textContent='正在更新…';
  try{
   const result=await requestUpdate(updateHost,item);
   if(result==='forbidden')win.toastr.error(name+' 是全局扩展，只有管理员可以更新。');
   else win.toastr.success(name+(result==='current'?' 已是最新版本。':' 已更新，刷新页面后生效。'));
  }catch(error){
   console.warn('[CW] 更新失败',error);
   win.toastr.error(name+' 更新失败，请检查网络和安装方式后重试。');
  }finally{
   button.disabled=false;
   label.textContent='更新 '+name;
  }
 }
 function extensionDisabled(item){
  return hostExtensions.extension_settings.disabledExtensions.includes(item.id);
 }
 async function changeExtension(item,enabled,input){
  input.checked=!extensionDisabled(item);
  const {Popup,POPUP_RESULT}=await port.importHostModule('scripts/popup.js');
  const action=enabled?'启用':'停用';
  if(await Popup.show.confirm(action+'扩展','「'+item.label+'」将在酒馆重新加载后'+action+'。',{okButton:action})!==POPUP_RESULT.AFFIRMATIVE)return;
  await (enabled?hostExtensions.enableExtension:hostExtensions.disableExtension)(item.id,true);
 }
 function actionLine(parent,label,icon,fn,cls=''){
  const b=btn(parent,'',fn,'r6flat c130-ext-action '+cls);
  svg(b,icon);el('span','',label,b);svg(b,'r');return b;
 }
 function extensionCatalog(){
  const orderId='cw3:plugins:order',hiddenKey='cw3:drawer:hidden-extensions',shownKey='cw3:drawer:shown-extensions',core=selfId;
  const readArray=k=>JSON.parse(win.localStorage.getItem(k)||'[]');
  const write=(k,value)=>{try{win.localStorage.setItem(k,JSON.stringify(value))}catch{win.toastr.warning('当前更改仅在本页有效。')}};
  const hidden=new Set(readArray(hiddenKey)),shown=new Set(readArray(shownKey));
  // 酒馆自带的组件默认收进“已隐藏”，常用的几个除外；用户自己选过的以用户为准。
  const isHidden=item=>hidden.has(item.id)||!item.third&&!item.component&&!nativeIcons[item.id]&&!shown.has(item.id);
  function setHidden(id,value){
   hidden[value?'add':'delete'](id);shown[value?'delete':'add'](id);
   write(hiddenKey,[...hidden]);write(shownKey,[...shown]);
  }
  const m=hostExtensions,ranked=readArray(orderId);
  const localAliases={'third-party/st-chatu8':'智绘姬 文生图','third-party/Extension-TypingIndicator':'正在输入 输入提示','quick-reply':'快捷回复 QR quick replies','third-party/JS-Slash-Runner':'酒馆助手 Tavern Helper JS Slash Runner',workbench:'工作台 Workbench','memory-graph':'记忆图谱 Memory Graph',orchestrator:'多 Agent 编排 Orchestrator','card-app':'角色卡应用 CardApp','search-tools':'搜索工具 Search Tools','hook-order':'钩子顺序 Hook Order'};
  const stockList=m.extensionNames.map(id=>{
   const manifest=m.getExtensionManifest(id),a=manifest||{},name=a.display_name||id.split('/').at(-1);
   return{id,label:id===core?'Claude Web':nativeExtensionLabels[id]||name,sourceName:name,manifest,aliases:[name,localAliases[id]],version:a.version,third:id.startsWith('third-party/')};
  });
  const labels=new Map(),labelKey=s=>s.trim().toLocaleLowerCase();
  for(const item of stockList){const key=labelKey(item.sourceName);labels.set(key,(labels.get(key)||0)+1)}
  for(const item of stockList)item.sourceNameUnique=labels.get(labelKey(item.sourceName))===1;
  const rank=id=>{const at=ranked.indexOf(id);return at>=0?at:id===core?0:pinnedIds.includes(id)?1e5+pinnedIds.indexOf(id):1e6};
  stockList.sort((a,b)=>Number(b.third)-Number(a.third)||rank(a.id)-rank(b.id)||a.label.localeCompare(b.label,'zh-CN'));
  return {m,core,orderId,write,isHidden,setHidden,stockList};
 }
 function extensions({query='',mode=0,pos=0,focus}={}){
  const desktopLayout=phone?null:D(D(root,'c130-ext-list'),'c130-ext-layout c132-ext-layout');
  const main=phone?root:D(desktopLayout,'c132-ext-main');
  const h=phone?heading('扩展'):D(main,'r6heading r6flex c132-ext-head');
  if(!phone)el('h2','','扩展',h);
  const tabs=D(main,'r6tabs');
  const box=D(h,'c94-drawer-search');svg(box,'search');
  const search=filter(box,'搜索扩展',()=>refresh());search.value=query;
  let sortMode=false,batchMode=false,batchBusy=false,activeBatchAction=null,anchorId=null;
  const selected=new Set();
  let visibleSelectable=[];
  const setSort=on=>{
   sortMode=on;
   if(on){batchMode=false;selected.clear();anchorId=null;batchBar.el.hidden=true;}
   paintSort();refresh();
  };
  const setBatch=on=>{
   batchMode=on;
   if(on)sortMode=false;
   else{selected.clear();anchorId=null;}
   batchBar.el.hidden=!batchMode;
   paintSort();refresh();
  };
  // 平时是“⋯”菜单，排序或批量管理时变成“完成”按钮。
  const sortBtn=btn(h,'',()=>sortMode?setSort(false):batchMode?setBatch(false):menu.open(sortBtn,'扩展选项',()=>[
   {icon:'check',label:'批量管理',run:()=>{setBatch(true);sortBtn.focus({preventScroll:true})}},
   {icon:'list',label:'排序和隐藏',run:()=>{setSort(true);sortBtn.focus({preventScroll:true})}},
   {icon:'download',label:updatingAll()?'正在更新全部扩展…':'更新全部扩展',disabled:updatingAll(),run:()=>updateAll(updateHost,stockList.filter(item=>item.third))},
   {icon:'plug',label:'管理扩展',run:()=>native('extensions_details')}
  ]),'c87-sort-toggle c94-drawer-sort');
  function paintSort(){
   const active=sortMode||batchMode;
   sortBtn.title=sortMode?'完成排序':batchMode?'完成批量管理':'扩展选项';
   sortBtn.setAttribute('aria-label',sortBtn.title);
   sortBtn.classList.toggle('c94-sorting',active);
   if(active){sortBtn.textContent='完成';sortBtn.removeAttribute('aria-haspopup');sortBtn.removeAttribute('aria-expanded')}
   else{sortBtn.replaceChildren();svg(sortBtn,'more');sortBtn.setAttribute('aria-haspopup','menu')}
  }
  paintSort();

  const {m,core,orderId,write,isHidden,setHidden,stockList}=extensionCatalog();
  const itemById=new Map(stockList.map(it=>[it.id,it]));
  const selectedObjects=()=>[...selected].map(id=>itemById.get(id)).filter(Boolean);

  async function batchToggleEnabled(enable){
   if(batchBusy)return;
   const disabledList=m.extension_settings.disabledExtensions;
   const targets=selectedObjects().filter(it=>it.manifest&&it.id!==core&&(enable?disabledList.includes(it.id):!disabledList.includes(it.id)));
   if(!targets.length)return;
   const verb=enable?'启用':'停用';
   const msg=formatNamePreview(targets.map(x=>x.label))+' 将在重新加载后'+verb+'。';
   if(!await confirmBatch(port,win,{title:verb+' '+targets.length+' 个扩展？',message:msg,okText:verb,danger:!enable}))return;
   batchBusy=true;activeBatchAction=enable?'enable':'disable';syncBatchBar();
   let changed=0;
   try{
    for(const item of targets){
     await (enable?hostExtensions.enableExtension:hostExtensions.disableExtension)(item.id,false);
     changed++;
    }
   }finally{
    batchBusy=false;activeBatchAction=null;refresh();
   }
   if(changed&&await confirmBatch(port,win,{
    title:'已'+verb+' '+changed+' 个扩展',
    message:'需要重新加载酒馆才能让扩展状态生效，现在重新加载吗？',
    okText:'立即重新加载',cancelText:'稍后刷新',
   })){
    win.location.reload();
   }
  }
  function batchToggleHidden(hide){
   if(batchBusy)return;
   const targets=selectedObjects().filter(it=>!it.component&&it.id!==core&&(hide?!isHidden(it):isHidden(it)));
   if(!targets.length)return;
   for(const item of targets){setHidden(item.id,hide);selected.delete(item.id);}
   anchorId=null;
   win.toastr?.success((hide?'已隐藏 ':'已显示 ')+targets.length+' 个扩展。');
   refresh();
  }
  async function batchUpdateSelected(){
   if(batchBusy||updatingAll())return;
   const targets=selectedObjects().filter(it=>it.third&&it.id!==core);
   if(!targets.length)return;
   batchBusy=true;activeBatchAction='update';syncBatchBar();
   try{await updateAll(updateHost,targets,{scope:'selected'});}
   finally{batchBusy=false;activeBatchAction=null;syncBatchBar();}
  }
  async function batchUninstallSelected(){
   if(batchBusy)return;
   const targets=selectedObjects().filter(it=>it.third&&it.id!==core);
   if(!targets.length)return;
   const msg=formatNamePreview(targets.map(x=>x.label))+' 将被卸载，此操作不可撤销。卸载完成后页面将重新加载。';
   if(!await confirmBatch(port,win,{title:'卸载 '+targets.length+' 个第三方扩展？',message:msg,okText:'卸载',danger:true}))return;
   batchBusy=true;activeBatchAction='uninstall';syncBatchBar();
   try{await uninstallExtensions(updateHost,targets);}
   finally{batchBusy=false;activeBatchAction=null;refresh();}
  }

  const batchBar=createBatchBar({
   doc,
   actions:[
    {id:'enable',label:'启用',busyLabel:'启用中…',run:()=>void batchToggleEnabled(true)},
    {id:'disable',label:'停用',busyLabel:'停用中…',run:()=>void batchToggleEnabled(false)},
    {id:'hide',label:'隐藏',run:()=>batchToggleHidden(true)},
    {id:'show',label:'显示',run:()=>batchToggleHidden(false)},
    {id:'update',label:'更新',busyLabel:'更新中…',run:()=>void batchUpdateSelected()},
    {id:'uninstall',label:'卸载',busyLabel:'卸载中…',danger:true,run:()=>void batchUninstallSelected()},
   ],
   onToggleAll:checked=>{
    if(batchBusy)return;
    for(const item of visibleSelectable){
     if(checked)selected.add(item.id);else selected.delete(item.id);
    }
    syncBatchRows();syncBatchBar();
   },
   onExit:()=>setBatch(false),
  });
  batchBar.el.hidden=true;
  main.append(batchBar.el);

  const [L,R]=phone?cols(root,'r6ratio'):[D(main,'r6col'),D(desktopLayout,'c130-ext-aside c132-ext-management')];
  const ctl=section(R,'选项',phone?'':'c130-ext-options');
  checkbox(ctl,'扩展有更新时通知我','extensions_notify_updates','打开酒馆时检查一次');
  function snapshot(focus){listState={query:search.value,mode,pos:panel.scrollTop,focus}}
  function extras(){
   snapshot('.c131-old-extras');reset();
   const frame=D(root,'c130-ext-subpage c153-detail'),header=D(frame,'c153-detail-header');
   backward(header,'返回扩展',reopenExtensionList);
   const title=extHeading(header,'Extras API','酒馆内置的旧版扩展服务连接。');
   const fields=section(frame,'连接参数','c113-extras');
   for(const [id,cl] of [['extensions_url','c164-extras-fields'],['extensions_status','c164-extras-status']]){
    const hostRow=$(id)?.parentElement;if(!hostRow)continue;
    const n=borrow(fields,hostRow);n.classList.add(cl);registerCleanup(()=>n.classList.remove(cl));
   }
   panel.scrollTop=0;title.focus({preventScroll:true});
  }
  if(phone){
   btn(row(ctl,'旧版 Extras API'),'打开',extras,'r6flat c131-old-extras').setAttribute('aria-label','旧版 Extras API');
  }else actionLine(ctl,'旧版 Extras API','plug',extras,'c131-old-extras');
  const names=['全部','已停用','已隐藏'];
  const tabsButtons=names.map((name,i)=>tab(tabs,name,()=>{mode=i;selected.clear();anchorId=null;paintTabs();refresh()}));
  const install=simpleAction(h,'plus','安装扩展',()=>native('third_party_extension_button'),phone?'c187-install':'c132-ext-install');
  install.setAttribute('aria-label','安装扩展');
  function paintTabs(){tabsButtons.forEach((b,i)=>{b.classList.toggle('on',i===mode);b.setAttribute('aria-pressed',String(i===mode))})}

  function syncBatchRows(){
   for(const row of many(L,'.r6app[data-batch-row]')){
    const id=row.dataset.extensionId,isSel=selected.has(id);
    row.dataset.selected=String(isSel);
    const cb=row.querySelector('input.cwn-batch-check');
    if(cb&&row.dataset.disabled!=='true'){cb.checked=isSel;cb.disabled=batchBusy}
   }
  }
  function syncBatchBar(){
   if(!batchMode)return;
   const disabledList=m.extension_settings.disabledExtensions;
   const picked=selectedObjects();
   const selInVis=visibleSelectable.filter(it=>selected.has(it.id)).length;
   batchBar.sync({
    selectedCount:picked.length,visibleCount:visibleSelectable.length,
    allVisibleSelected:visibleSelectable.length>0&&selInVis===visibleSelectable.length,
    someVisibleSelected:selInVis>0,
    busy:batchBusy,activeId:activeBatchAction,
    actionStates:{
     enable:{disabled:!picked.some(it=>it.manifest&&it.id!==core&&disabledList.includes(it.id))},
     disable:{disabled:!picked.some(it=>it.manifest&&it.id!==core&&!disabledList.includes(it.id))},
     hide:{disabled:!picked.some(it=>!it.component&&it.id!==core&&!isHidden(it))},
     show:{disabled:!picked.some(it=>!it.component&&it.id!==core&&isHidden(it))},
     update:{disabled:updatingAll()||!picked.some(it=>it.third)},
     uninstall:{disabled:!picked.some(it=>it.third&&it.id!==core)},
    },
   });
  }

  const components=nativeStandaloneComponents(doc,panel,stockList);
  function openItem(item){
   snapshot(item.id);pluginDetail(item,{core,isHidden,setHidden});
  }
  const grouped=(items,pin=true)=>{
   const pinned=item=>pin&&!item.third&&pinnedIds.includes(item.id);
   return [[items.filter(pinned),'常用原生'],[items.filter(x=>x.third),'我添加的'],
    [items.filter(x=>!x.third&&!x.component&&!pinned(x)),'酒馆原生扩展组件'],[items.filter(x=>x.component),'其他宿主设置']].filter(([list])=>list.length);
  };
  function refresh(){
   menu.close();L.replaceChildren();
   const disabled=m.extension_settings.disabledExtensions;
   if(sortMode){
    const sorted=D(L,'r6col c87-sort'),nameOf=row=>row.firstElementChild.textContent;
    const commit=()=>{
     const ids=many(sorted,'.r6row').map(n=>n.dataset.extensionId);
     stockList.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id));write(orderId,ids);
    };
    // 只能在自己那一组里换位置：列表就是按这几组显示的。
    const drag=mountDragSort({win,list:sorted,commit,cancel:refresh,groups:row=>[row.parentElement],scroller:panel,head:tabs,
     closeMenu:()=>menu.close(),openMenu:(grip,row)=>menu.open(grip,nameOf(row),()=>drag.moves(row))});
    for(const [items,title] of grouped(stockList)){
     const card=section(sorted,title);
     for(const item of items){
      const cell=D(card,'r6row');cell.dataset.extensionId=item.id;el('span','',item.label,cell);
      if(item.id!==core)btn(cell,isHidden(item)?'显示':'隐藏',b=>{setHidden(item.id,!isHidden(item));b.textContent=isHidden(item)?'显示':'隐藏'},'r6flat');
      const grip=el('button','r6btn r6flat cwn-sort-grip',null,cell);grip.type='button';grip.innerHTML=icons.grip;
      grip.setAttribute('aria-label','调整 '+item.label);grip.setAttribute('aria-haspopup','menu');
     }
    }
    return;
   }
   const q=search.value.trim().toLocaleLowerCase();
   const matches=[...stockList,...components].filter(r=>(!q||[r.label,r.id,r.version,...r.aliases].some(v=>String(v||'').trim().toLocaleLowerCase().includes(q)))&&(mode===0?q||!isHidden(r):mode===1?disabled.includes(r.id):isHidden(r)));
   const groups=grouped(matches,!q&&mode===0);
   visibleSelectable=groups.flatMap(([items])=>items).filter(it=>!it.component&&it.id!==core);
   const validInTab=new Set([...stockList].filter(r=>mode===0?true:mode===1?disabled.includes(r.id):isHidden(r)).map(r=>r.id));
   for(const id of [...selected])if(!validInTab.has(id)||id===core)selected.delete(id);
   const visIds=visibleSelectable.map(it=>it.id);

   function list(items,title){
    const parent=section(L,title,'r6apps c153-group');
    el('span','c153-count',String(items.length),parent.previousElementSibling);
    for(const item of items){
     const b=D(parent,'r6row r6app');b.dataset.extensionId=item.id;
     if(batchMode){
      const locked=item.id===core||Boolean(item.component);
      b.dataset.batchRow='';
      b.dataset.selected=String(!locked&&selected.has(item.id));
      if(locked)b.dataset.disabled='true';
      const cb=el('input','cwn-batch-check',null,b);cb.type='checkbox';
      cb.checked=!locked&&selected.has(item.id);cb.disabled=locked||batchBusy;
      cb.setAttribute('aria-label','选择 '+item.label);
      const icon=D(b,'r6appicon');icon.setAttribute('aria-hidden','true');
      if(nativeIcons[item.id])svg(icon,nativeIcons[item.id]);
      else icon.textContent=item.label.slice(0,1);
      const textWrap=D(b,'r6apptitle c153-identity');
      el('span','',item.label,textWrap);if(item.version)el('small','','v'+item.version,textWrap);
      const badges=D(b,'cwn-batch-badges');
      if(item.id===core)el('span','cwn-batch-badge cwn-batch-badge-on','当前界面',badges);
      else if(item.component)el('span','cwn-batch-badge','宿主组件',badges);
      else{
       if(disabled.includes(item.id))el('span','cwn-batch-badge','已停用',badges);
       if(isHidden(item))el('span','cwn-batch-badge','已隐藏',badges);
      }
      if(!locked){
       const toggleRow=(checked,shiftKey)=>{
        if(batchBusy)return;
        anchorId=applyRangeSelect({visibleIds:visIds,selected,anchorId,targetId:item.id,checked,shiftKey});
        syncBatchRows();syncBatchBar();
       };
       let cbShift=false;
       on(cb,'click',e=>{e.stopPropagation();cbShift=e.shiftKey});
       on(cb,'change',()=>{const s=cbShift;cbShift=false;toggleRow(cb.checked,s)});
       on(b,'click',e=>{
        if(e.target===cb)return;
        toggleRow(!selected.has(item.id),e.shiftKey);
       });
      }
      continue;
     }
     const icon=D(b,'r6appicon');icon.setAttribute('aria-hidden','true');
     if(nativeIcons[item.id])svg(icon,nativeIcons[item.id]);
     else icon.textContent=item.label.slice(0,1);
     const goTo=btn(b,'',()=>openItem(item),'r6flat r6apptitle c153-identity');
     el('span','',item.label,goTo);if(item.version)el('small','','v'+item.version,goTo);
     if(!item.component&&item.id!==core){
      const label=isHidden(item)?'显示':'隐藏';
      const toggle=btn(b,label,()=>{
       const at=many(L,'.c153-visibility').indexOf(toggle);
       setHidden(item.id,!isHidden(item));refresh();
       // 这一行可能已从当前列表移走，把焦点交给顶上来的那一行。
       many(L,'.c153-visibility').slice(0,at+1).at(-1)?.focus({preventScroll:true});
      },'r6flat c153-visibility');
      toggle.setAttribute('aria-label','在列表'+label+' '+item.label);
     }
     on(b,'click',()=>goTo.click());
    }
   }
   for(const group of groups)list(...group);
   if(!groups.length)el('small','r6status','没有符合条件的扩展。',L);
   if(batchMode)syncBatchBar();
  }
  paintTabs();refresh();if(pos)panel.scrollTop=pos;
  if(focus)(focus.startsWith('.')?root.querySelector(focus):
   many(L,'.r6app').find(n=>n.dataset.extensionId===focus)?.querySelector('.r6apptitle'))?.focus({preventScroll:true});
  return id=>openItem(stockList.find(x=>x.id===id));
 }

 return {launchExtension:extensions()};
}
