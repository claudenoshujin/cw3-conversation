import {makeMenu} from '../core/compact.js';
import {drawerNavigation,drawerChoices,slideNavigation} from './drawers.js';
import {icons} from '../core/ui-icons.js';
import {slideMark} from '../core/motion.js';
import {openBatchModal,batchExportPresets,batchDeletePresets} from './batch-manager.js';
import {LUKER_OVERLAY_SELECTOR} from '../host/luker.js';
/** Short-lived presentation lease: the native preset list stays in place. */
// 柏宝箱会重画列表并换掉按钮类名，只有铅笔图标两边都有。
const EDIT='#completion_prompt_manager_list li[data-pm-identifier] .fa-pencil';
export function mountPresetPane({doc,panel,port,from,onClose,onRoute}){
 const target=doc.getElementById('completion_prompt_manager'),select=doc.getElementById('settings_preset_openai');
 let advanced=panel.querySelector(':scope > ap-panel');
 const controller=new AbortController(),active=controller.signal;
 const make=(name,cls,text)=>{const e=doc.createElement(name);e.className=cls;if(text!=null)e.textContent=text;return e;};
 const button=(cls,name,action)=>{const e=make('button',cls,name);e.type='button';e.addEventListener('click',action,{signal:active});return e;};
 const header=make('div','cwn-preset-head'),title=make('strong','','预设');
 const close=button('cwn-preset-close','',onClose);close.innerHTML=icons.close;close.setAttribute('aria-label','关闭预设');
 const tabs=make('div','cwn-preset-tabs'), search=make('input','cwn-preset-filter');
 search.type='search';search.setAttribute('aria-label','搜索提示词名称');search.placeholder='搜索提示词';
 const head=make('div','cwn-preset-top');header.append(title,close);
 const promptTab=button('cwn-preset-tab','提示词',()=>{change('prompts');slideMark(configTab,promptTab)});
 const configTab=button('cwn-preset-tab','参数',()=>{change('parameters');slideMark(promptTab,configTab)});tabs.append(promptTab,configTab);
 tabs.setAttribute('role','tablist');for(const tab of [promptTab,configTab])tab.setAttribute('role','tab');
 head.append(header,tabs,search);panel.prepend(head);
 const win=doc.defaultView, shell=doc.documentElement, editor=doc.getElementById('completion_prompt_manager_popup');
 // TT shrinks its WebView when the IME opens. Scroll only the native prompt drawer.
 let pending=0;
 const reveal=()=>{
   if(pending||shell.dataset.cwnMode!=='mobile'||!editor.classList.contains('openDrawer'))return;
   pending=win.requestAnimationFrame(()=>{
     pending=0;
     const field=editor.querySelector(':is(.tt-codemirror-editor,textarea):focus-within');
     if(!field)return;
     const box=field.getBoundingClientRect(), panelBox=editor.getBoundingClientRect();
     const top=panelBox.top+12, bottom=panelBox.bottom-12;
     if(box.height>bottom-top&&box.top<=top&&box.bottom>=bottom)return;
     if(box.bottom>bottom)editor.scrollTop+=Math.min(box.bottom-bottom,box.top-top);
     else if(box.top<top)editor.scrollTop+=box.top-top;
   });
 };
 editor.addEventListener('focusin',reveal,{signal:active});
 win.addEventListener('resize',reveal,{signal:active,passive:true});
 active.addEventListener('abort',()=>win.cancelAnimationFrame(pending),{once:true});

 const restoreFocus=doc.activeElement, blocked=[];
 if(shell.dataset.cwnMode==='desktop'){
   panel.setAttribute('aria-modal','true');panel.setAttribute('role','dialog');panel.setAttribute('aria-label','预设');
   for(const node of doc.querySelectorAll('#cwn-rail,.cwn-header')){node.inert=true;blocked.push(node)}
   close.focus({preventScroll:true});
 }
 const backdrop=button('cwn-preset-backdrop','',onClose);backdrop.setAttribute('aria-label','关闭预设');for(const event of ['mousedown','touchstart'])backdrop.addEventListener(event,e=>e.stopPropagation(),{signal:active,passive:true});
 const menu=makeMenu(doc);
 const chooser=button('c89-choose','',()=>menu.open(chooser,'切换设置面板',()=>drawerChoices(doc,'presets',onRoute)));
 chooser.setAttribute('aria-label','切换设置面板');chooser.setAttribute('aria-haspopup','menu');
 chooser.innerHTML=icons.list;
 header.prepend(chooser);
 const sidebar=drawerNavigation(doc,'presets',onRoute,active);
 // These two surfaces are desktop-only. A hidden direct body child still
 // invalidates the host's relational rules when removed on a long mobile chat.
 const desktopChrome=[backdrop,sidebar];
 function syncPromptActions(){
   if(shell.dataset.cwnMode!=='mobile')return;
   for(const action of target.querySelectorAll('.prompt-manager-detach-action')){
     if(action.previousElementSibling?.classList.contains('cwn-prompt-more'))continue;
     const trigger=make('button','cwn-prompt-more');
     trigger.type='button';trigger.innerHTML=icons.more;
     trigger.setAttribute('aria-label',action.closest('li').querySelector('[data-pm-name]').dataset.pmName+' 更多操作');
     trigger.setAttribute('aria-haspopup','dialog');
     action.before(trigger);
   }
 }
 const syncDesktopChrome=()=>{
   const desktop=shell.dataset.cwnMode==='desktop';
   syncPromptActions();
   for(const node of desktopChrome)if(node.isConnected!==desktop){if(desktop)doc.body.append(node);else node.remove()}
 };
 const chromeMode=new win.MutationObserver(syncDesktopChrome);
 chromeMode.observe(shell,{attributes:true,attributeFilter:['data-cwn-mode']});
 syncDesktopChrome();
 const query=s=>panel.querySelector(s);
 const invoke=(icon,label,selector,warn=false)=>({icon,label,warn,disabled:!query(selector),run:()=>query(selector).click()});
 // 酒馆只在聊天补全接口下显示提示词列表，其他接口时列表留空或被隐藏。
 const mainApi=doc.getElementById('main_api'),noPrompts=()=>mainApi.value!=='openai';
 let activeBatch=null;
 function openPresetBatch(){
  activeBatch?.close();
  activeBatch=openBatchModal({
   doc,win,title:'批量管理预设',subtitle:'可批量导出 JSON 或删除预设（至少保留 1 个）',
   searchPlaceholder:'搜索预设名称',emptyText:'当前没有可管理的预设',
   getItems:()=>Array.from(select.options,o=>{
    const name=o.textContent.trim();
    const isGui=o.value==='gui';
    return {
     id:name,label:name,value:o.value,current:o.selected,protected:isGui,
     badge:o.selected?'当前':isGui?'内置':'',
     badgeTone:o.selected?'on':'',
    };
   }),
   actions:[
    {
     id:'export',label:'导出 JSON',busyLabel:'导出中…',icon:'download',
     run:async picked=>{await batchExportPresets({doc,win,port,names:picked.map(x=>x.id)});},
    },
    {
     id:'delete',label:'删除',busyLabel:'删除中…',icon:'erase',danger:true,
     disabled:(picked,all)=>{
      const del=picked.filter(x=>!x.protected);
      return del.length===0||all.length-del.length<1;
     },
     hint:(picked,all)=>{
      const del=picked.filter(x=>!x.protected);
      if(picked.length>0&&del.length===0)return '内置预设不可删除';
      if(del.length>0&&all.length-del.length<1)return '至少需保留 1 个预设';
      return '';
     },
     run:async picked=>{await batchDeletePresets({win,port,select,names:picked.map(x=>x.id),reflect});},
    },
   ],
   onDone:()=>{activeBatch=null;reflect();},
  });
 }
 const call=button('cwn-presets-more','',()=>menu.open(call,'预设操作',()=>[
   ...(shell.dataset.cwnMode==='mobile'?[invoke('check','保存当前预设','#update_oai_preset')]:[]),
   ...(query('.tt-request-preview-button')?[invoke('paper','预览请求','.tt-request-preview-button')]:[]),
   ...(query('#workbench_preset_ai_btn')?[invoke('edit','AI 帮改预设','#workbench_preset_ai_btn')]:[]),
   invoke('edit','重命名当前预设','[data-preset-manager-rename="openai"]'),
   invoke('clone','另存为','#new_oai_preset'),
   invoke('fileImport','导入预设','#import_oai_preset'),
   invoke('download','导出预设','#export_oai_preset'),
   invoke('plug','绑定到连接','#bind_preset_to_connection'),
   {icon:'list',label:'批量管理预设',disabled:select.options.length<1,run:openPresetBatch},null,
   {...invoke('erase','删除预设','#delete_oai_preset',true),disabled:select.options.length<2}
 ]));
 call.setAttribute('aria-label','预设操作');call.innerHTML=icons.more;
 function options(){return Array.from(select.options,o=>({label:o.textContent.trim(),checked:o.selected,run:()=>{
  if(!o.selected){select.value=o.value;select.dispatchEvent(new win.Event('change',{bubbles:true}))}
 }}))}
 const pick=button('cwn-preset-pick','',()=>menu.open(pick,'切换预设',options));pick.setAttribute('aria-label','切换预设');
 function reflect(){
   const name=select.selectedOptions[0]?.textContent.trim()||'当前预设';
   if(pick.textContent!==name){pick.replaceChildren(make('span','c89-current',name));pick.title=name;pick.insertAdjacentHTML('beforeend',icons.v)}
   // 顶栏的预设名和保存只管聊天补全预设，其他接口的预设在「参数」里。
   save.hidden=noPrompts();
   const visible=!noPrompts()&&!panel.classList.contains('ap-panel-covering');
   call.hidden=pick.hidden=!visible;
   panel.toggleAttribute('data-cwn-pick',visible);
 }
 const save=button('cwn-preset-save','保存预设',()=>query('#update_oai_preset').click());
 header.insertBefore(save,close);
 header.insertBefore(pick,save);header.insertBefore(call,save);
 panel.addEventListener('change',reflect,{signal:active});reflect();
 const bar=make('div','cwn-query-bar'), status=make('div','cwn-filter-status'), count=make('span','');
 let mode=0;
 const toggle=button('','',()=>{
   const counts=filter();
   menu.open(toggle,'按启用状态筛选',()=>['全部','已启用','已停用'].map((label,n)=>({label,checked:n===mode,detail:counts[n],run:()=>{mode=n;filter();toggle.focus({preventScroll:true})}})));
 });toggle.innerHTML=icons.adjust;toggle.setAttribute('aria-label','按启用状态筛选');
 const nativeSearch=()=>query('#completion_prompt_manager_search');
 function clearNativeSearch(){
   const input=nativeSearch();
   if(!input?.value)return;
   input.value='';
   input.dispatchEvent(new win.Event('input',{bubbles:true}));
 }
 if(nativeSearch()?.value)panel.setAttribute('data-cwn-luker-search','');
 const clear=button('cwn-filter-reset','清除筛选',()=>{mode=0;search.value='';clearNativeSearch();filter();search.focus({preventScroll:true})});
 const add=button('','',()=>query('.completion_prompt_manager_footer .fa-plus-square')?.click());add.innerHTML=icons.plus;add.setAttribute('aria-label','新建提示词');
 const more=button('','',()=>menu.open(more,'提示词操作',()=>[
   {icon:'list',label:panel.hasAttribute('data-cwn-arrange')?'收起排序和插入工具':'排序和插入已有提示词',run:()=>panel.toggleAttribute('data-cwn-arrange')},
   ...(query('.completion_prompt_manager_search')?[{icon:'search',label:panel.hasAttribute('data-cwn-luker-search')?'收起高级搜索':'高级提示词搜索',run:()=>{
     if(!panel.toggleAttribute('data-cwn-luker-search'))clearNativeSearch();
   }}]:[]),
   ...(query('#completion_prompt_manager_group_btn')?[invoke('list','分组与批量编辑','#completion_prompt_manager_group_btn')]:[]),
   invoke('fileImport','导入列表','#prompt-manager-import'),invoke('download','导出列表','#prompt-manager-export'),
   invoke('reset','重置列表','#prompt-manager-reset-character',true),
   ...removeItems(currentPrompt(),'移除当前提示词')
 ]));more.innerHTML=icons.more;more.setAttribute('aria-label','提示词操作');
 const label=make('span','cwn-preset-amount');promptTab.append(label);
 const empty=make('p','cwn-preset-empty','当前接口没有提示词列表，可在「参数」中调整。');
 const live=()=>panel.toggleAttribute('data-cwn-compact-list',!!target.querySelector('.completion_prompt_manager_footer .fa-plus-square'));
 const syncSupport=()=>{const none=noPrompts();empty.hidden=!none;bar.hidden=label.hidden=none;reflect();};
 live();syncSupport();mainApi.addEventListener('change',syncSupport,{signal:active});
 const savePrompt=editor.querySelector('#completion_prompt_manager_popup_entry_form_save');
 function currentPrompt(){
   const id=savePrompt.dataset.pmPrompt;
   if(!id)return;
   return target.querySelector('li[data-pm-identifier="'+win.CSS.escape(id)+'"]');
 }
 // 酒馆移除任意一条都会关闭编辑窗，先保护尚未保存的内容。
 let edited=false;
 editor.addEventListener('input',()=>{edited=true},{signal:active});
 savePrompt?.addEventListener('click',()=>{edited=false},{signal:active});
 function removeItems(row,label){
   const action=row?.querySelector('.prompt-manager-detach-action');
   if(!action)return [];
   const title=row.querySelector('[data-pm-name]').dataset.pmName;
   return [null,{heading:title},{label,warn:true,run:()=>{
     if(shell.dataset.cwnMode==='mobile')showSheet(row);
     else void detach(action,title);
   }}];
 }
 async function detach(action,title){
   if(edited&&editor.classList.contains('openDrawer')){
     const message='移除「'+title+'」会关闭编辑窗，未保存的修改将会丢失。移除后仍可在列表中重新插入。';
     let ok=false;
     if(port?.importHostModule){
       try{
         const {Popup,POPUP_RESULT}=await port.importHostModule('scripts/popup.js');
         ok=await Popup.show.confirm('删除未保存的修改并移除？',message,{okButton:'继续移除',cancelButton:'取消'})===POPUP_RESULT.AFFIRMATIVE;
       }catch{ok=win.confirm(message)}
     }else ok=win.confirm(message);
     if(!ok)return;
   }
   if(action.isConnected)action.click();
 }
 const sheet=make('dialog','cwn-prompt-sheet');
 const sheetTitle=make('h2','','');
 sheetTitle.id='cwn-prompt-title';sheet.setAttribute('aria-labelledby',sheetTitle.id);
 const cancel=button('','取消',()=>sheet.close());
 cancel.autofocus=true;
 const confirm=button('','从预设移除',()=>sheet.close('remove'));
 sheet.append(sheetTitle,make('p','','移除后仍可重新插入这条提示词。'),confirm,cancel);
 // 宿主把抽屉外的按下事件当作关闭设置。
 for(const event of ['mousedown','touchstart'])sheet.addEventListener(event,e=>e.stopPropagation(),{passive:true});
 sheet.addEventListener('click',e=>{
   e.stopPropagation();
   if(e.target!==sheet)return;
   const rect=sheet.getBoundingClientRect();
   if(e.clientY<rect.top||e.clientX<rect.left||e.clientX>rect.right)sheet.close();
 });
 function showSheet(row){
   const action=row.querySelector('.prompt-manager-detach-action');
   if(!action||sheet.open)return;
   const title=row.querySelector('[data-pm-name]').dataset.pmName;
   sheetTitle.textContent=title;
   sheet.returnValue='';
   sheet.onclose=()=>{
     sheet.remove();
     if(!active.aborted&&sheet.returnValue==='remove')void detach(action,title);
   };
   doc.body.append(sheet);sheet.showModal();
 }
 function promptRow(e){
   if(!e.target.closest('.prompt_manager_prompt_controls,.drag-handle'))return e.target.closest('li[data-pm-identifier]:has(.prompt-manager-detach-action)');
 }
 function showRemove(row){
   if(!row.isConnected)return;
   if(shell.dataset.cwnMode==='mobile')return showSheet(row);
   if(row.getAttribute('aria-expanded')!=='true')menu.open(row,'提示词操作',()=>removeItems(row,'从预设移除'));
 }
 let timer,held,startX,startY;
 const cancelHold=()=>{win.clearTimeout(timer);timer=0};
 target.addEventListener('pointerdown',e=>{
   cancelHold();held=null;
   if(e.pointerType!=='touch'||!e.isPrimary)return;
   const row=promptRow(e);if(!row)return;
   startX=e.clientX;startY=e.clientY;
   timer=win.setTimeout(()=>{held=row;showRemove(row)},500);
 },{signal:active});
 target.addEventListener('pointermove',e=>{
   if(timer&&Math.hypot(e.clientX-startX,e.clientY-startY)>9)cancelHold();
 },{signal:active});
 for(const event of ['pointerup','pointercancel','pointerleave'])target.addEventListener(event,cancelHold,{signal:active});
 target.addEventListener('contextmenu',e=>{
   const row=promptRow(e);if(!row)return;
   e.preventDefault();cancelHold();held=row;showRemove(row);
 },{signal:active});
 target.addEventListener('click',e=>{
   const trigger=e.target.closest('.cwn-prompt-more');
   if(trigger){e.stopPropagation();showRemove(trigger.closest('li[data-pm-identifier]'))}
 },{signal:active,capture:true});
 // 挂在 window 上：预设类扩展会在 document 上抢先处理，把“编辑”变成“查看”，没有生成记录时就是一片空白。
 win.addEventListener('click',e=>{
   const name=e.target.closest?.('.prompt-manager-inspect-action');
   if(!name||e.altKey||!target.contains(name)||held?.contains(name)&&e.detail)return;
   const edit=name.closest('[data-pm-identifier]').querySelector(EDIT);
   if(!edit)return;
   e.stopPropagation();e.preventDefault();edit.click();
 },{signal:active,capture:true});
 panel.addEventListener('click',e=>{
   if(held?.contains(e.target)&&e.detail){held=null;e.preventDefault();e.stopPropagation();return}
   if(!e.target.closest(EDIT+',.prompt-manager-inspect-action'))return;
   panel.querySelector('[data-cwn-active-prompt]')?.removeAttribute('data-cwn-active-prompt');
   e.target.closest('li[data-pm-identifier]')?.setAttribute('data-cwn-active-prompt','')
 },{signal:active,capture:true});
 status.append(count,clear);status.hidden=true;bar.append(search,toggle,add,more);head.append(bar,status,empty);

 let frame=0,openedEditor=false;
 function closeNativeEditor(){
   if(!editor.classList.contains('openDrawer')&&editor.style.display==='none')return;
   const live=win.jQuery(editor).stop(true,true);
   // Both stock close controls clear both native forms. Use the same action
   // even if the host's outside click already hid the editor before this lease exits.
   editor.querySelector('#completion_prompt_manager_popup_close_button').click();
   live.stop(true,true);
 }
 function openNativeEditor(){
   if(noPrompts()||frame||openedEditor||shell.dataset.cwnMode!=='desktop'||panel.classList.contains('ap-panel-covering'))return;
   frame=win.requestAnimationFrame(()=>{
     // 等这一帧时可能已经切到「参数」，不再打开，否则原生编辑窗会盖住页面。
     frame=0;if(panel.dataset.cwnPreset!=='prompts')return;
     const trigger=target.querySelector(EDIT);if(!trigger)return;
     openedEditor=true;trigger.click();win.jQuery(editor).stop(true,true);
   });
 }
 const path=new Set();
 function clearPath(){path.forEach(n=>{n.removeAttribute('data-cwn-preset-path');n.removeAttribute('data-cwn-preset-keep');});path.clear();}
 function bindPath(){
   clearPath();
   for(const root of [target,panel.querySelector('#openai_api-presets'),advanced]){
     if(!root)continue;
     for(let n=root;n!==panel;n=n.parentElement)path.add(n);
     root.setAttribute('data-cwn-preset-keep','');
   }
   path.forEach(n=>n.setAttribute('data-cwn-preset-path',''));
 }
 const paramRestores=[];
 function setupPresetParams(){
   const box=panel.querySelector('#range_block_openai');
   if(!box)return;
   const lease=(node,dest)=>{
     if(!node||node.parentElement!==box)return false;
     const anchor=doc.createComment('cwn-param');
     node.before(anchor);dest.append(node);
     paramRestores.push(()=>{if(anchor.parentNode)anchor.replaceWith(node);});
     return true;
   };
   const makeSect=(titleText,cls='')=>{
     const sect=make('section','cwn-param-sect'+(cls?' '+cls:''));
     sect.append(make('h4','cwn-param-head',titleText));
     const card=make('div','cwn-param-card');
     sect.append(card);
     paramRestores.push(()=>sect.remove());
     return {sect,card};
   };
   const unlockCb=box.querySelector('#oai_max_context_unlocked');
   const unlockBlock=unlockCb?.closest('#range_block_openai > .range-block');
   const ctxBlock=box.querySelector('#openai_max_context')?.closest('#range_block_openai > .range-block');
   const maxTokBlock=box.querySelector('#openai_max_tokens')?.closest('#range_block_openai > .range-block');
   const swipesBlock=box.querySelector('#n_openai')?.closest('#range_block_openai > .range-block');
   const streamBlock=box.querySelector('#stream_toggle')?.closest('#range_block_openai > .range-block');
   const seedBlock=box.querySelector('#seed_openai')?.closest('#range_block_openai > .range-block');
   const hr=box.querySelector(':scope > hr');
   const preHr=[];
   if(hr){
     for(let n=box.firstElementChild;n&&n!==hr;n=n.nextElementSibling){
       if(![unlockBlock,ctxBlock,maxTokBlock,swipesBlock].includes(n))preHr.push(n);
     }
   }
   const samplers=[...box.querySelectorAll(':scope > .range-block')].filter(b=>b!==ctxBlock&&b.querySelector(':scope > .range-block-range-and-counter'));
   const drawers=[...box.querySelectorAll(':scope > .inline-drawer')];

   // 卡片 1：上下文与回复长度
   const s1=makeSect('上下文与回复长度','cwn-param-context');
   if(ctxBlock){
     ctxBlock.classList.add('cwn-param-ctx');
     paramRestores.push(()=>ctxBlock.classList.remove('cwn-param-ctx'));
     lease(ctxBlock,s1.card);
     if(unlockCb&&unlockBlock){
       unlockBlock.setAttribute('data-cwn-param-merged','');
       paramRestores.push(()=>unlockBlock.removeAttribute('data-cwn-param-merged'));
       const seg=make('div','cwn-unlock-seg');
       seg.setAttribute('role','group');seg.setAttribute('aria-label','上下文上限模式');
       const bStd=button('','标准上限',()=>{if(unlockCb.checked)unlockCb.click();syncUnlock();});
       const bUnl=button('','不限上限',()=>{if(!unlockCb.checked)unlockCb.click();syncUnlock();});
       seg.append(bStd,bUnl);
       const hintText=unlockBlock.querySelector('.toggle-description')?.textContent.trim()||'移除上下文滑块的最大值限制';
       const hint=make('div','cwn-unlock-hint',hintText);
       const syncUnlock=()=>{
         const on=Boolean(unlockCb.checked);
         bStd.classList.toggle('on',!on);bStd.setAttribute('aria-pressed',String(!on));
         bUnl.classList.toggle('on',on);bUnl.setAttribute('aria-pressed',String(on));
       };
       ctxBlock.querySelector(':scope > .range-block-title')?.after(seg);
       ctxBlock.append(hint);
       paramRestores.push(()=>{seg.remove();hint.remove();});
       unlockCb.addEventListener('change',syncUnlock,{signal:active});
       panel.addEventListener('change',syncUnlock,{signal:active});
       const ctxSlider=ctxBlock.querySelector('#openai_max_context');
       if(ctxSlider){
         const obs=new win.MutationObserver(syncUnlock);
         obs.observe(ctxSlider,{attributes:true,attributeFilter:['max']});
         paramRestores.push(()=>obs.disconnect());
       }
       syncUnlock();
     }
   }
   if(maxTokBlock||swipesBlock){
     const pair=make('div','cwn-param-pair');
     s1.card.append(pair);
     lease(maxTokBlock,pair);
     lease(swipesBlock,pair);
   }
   for(const extra of preHr)lease(extra,s1.card);

   // 卡片 2：输出与采样
   const s2=makeSect('输出与采样','cwn-param-sampling');
   lease(streamBlock,s2.card);
   if(samplers.length){
     const grid=make('div','cwn-param-samplers');
     s2.card.append(grid);
     for(const sp of samplers)lease(sp,grid);
   }
   lease(seedBlock,s2.card);

   // 卡片 3：提示词编辑
   const s3=drawers.length?makeSect('提示词快捷编辑','cwn-param-drawers'):null;
   if(s3)for(const d of drawers)lease(d,s3.card);

   box.prepend(s1.sect,s2.sect,...(s3?[s3.sect]:[]));
   box.setAttribute('data-cwn-param-grouped','');
   paramRestores.push(()=>box.removeAttribute('data-cwn-param-grouped'));
 }
 setupPresetParams();
 bindPath();panel.classList.add('cwn-preset');
 function change(mode){
   panel.dataset.cwnPreset=mode;
   editor.toggleAttribute('data-cwn-inline-editor',mode==='prompts'&&shell.dataset.cwnMode==='desktop');
   if(mode==='parameters'){closeNativeEditor();openedEditor=false;}
   else openNativeEditor();
   search.hidden=mode!=='prompts';
   promptTab.setAttribute('aria-selected',String(mode==='prompts'));configTab.setAttribute('aria-selected',String(mode==='parameters'));
   panel.scrollTop=0;
 }
 let composing=false,committed='';
 const applyQuery=()=>{
   if(composing||committed===search.value)return;
   committed=search.value;filter();
 };
 function filter(){
   if(!composing)committed=search.value;
   const needle=committed.trim().toLocaleLowerCase();
   const totals=[0,0,0];
   const rows=target.querySelectorAll('li[data-pm-identifier]');
   let enabled=0;
   for(const row of rows){
    // Luker 批量编辑时用复选框替换开关，启用状态留在行上。
    const on=row.classList.contains('prompt-manager-group-editing')
     ?!row.classList.contains('completion_prompt_manager_prompt_disabled')
     :!!row.querySelector('.prompt-manager-toggle-action.fa-toggle-on');
    if(on)enabled++;
    const state=on?1:2;
    const found=!needle||row.querySelector('[data-pm-name]').dataset.pmName.toLocaleLowerCase().includes(needle);
    if(found){totals[0]++;totals[state]++}
    row.toggleAttribute('data-cwn-preset-filtered',!found||!!mode&&mode!==state);
   }
   const amount='  '+enabled+' / '+rows.length;
   if(label.textContent!==amount)label.textContent=amount;
   const value=(totals[mode]||'没有')+' 项匹配'+['',' · 已启用',' · 已停用'][mode];
   if(count.textContent!==value)count.textContent=value;
   status.hidden=!(mode||needle);toggle.setAttribute('aria-pressed',String(!!mode));return totals
 }

 // Mutation observers may refresh rows during IME conversion. Keep the last
 // committed query until compositionend, even if blur or input follows it.
 search.addEventListener('compositionstart',()=>{composing=true;},{signal:active});
 search.addEventListener('compositionend',()=>{composing=false;applyQuery();},{signal:active});
 search.addEventListener('input',e=>{if(!e.isComposing)applyQuery();},{signal:active});
 const changeList=new win.MutationObserver(records=>{
   const next=panel.querySelector(':scope > ap-panel');
   if(next!==advanced){advanced=next;bindPath()}
   if(records.some(r=>r.type==='childList'&&target.contains(r.target)))syncPromptActions();
   if(records.some(r=>r.target===savePrompt))edited=false;
   if(records.some(r=>target.contains(r.target))){live();syncSupport();filter();}if(records.some(r=>r.target.closest('#openai_api-presets')))reflect();if(panel.dataset.cwnPreset==='prompts')openNativeEditor();
 });
 changeList.observe(savePrompt,{attributes:true,attributeFilter:['data-pm-prompt']});
 changeList.observe(panel,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
 doc.addEventListener('keydown',e=>{
   if(composing||e.isComposing||e.keyCode===229||e.key!=='Escape'||e.defaultPrevented||panel.classList.contains('ap-panel-covering')||doc.querySelector('dialog[open],.select2-container--open,'+LUKER_OVERLAY_SELECTOR))return;
   if(editor.classList.contains('openDrawer')){closeNativeEditor();search.focus({preventScroll:true});}
   else onClose();
   e.preventDefault();
 },{signal:active});
 filter();
 change(noPrompts()?'parameters':'prompts');
 slideNavigation(sidebar,from,'presets');
 return ()=>{activeBatch?.close();for(let i=paramRestores.length-1;i>=0;i--)paramRestores[i]();chromeMode.disconnect();changeList.disconnect();cancelHold();sheet.remove();menu.close();panel.removeAttribute('data-cwn-pick');controller.abort();if(frame)win.cancelAnimationFrame(frame);closeNativeEditor();editor.removeAttribute('data-cwn-inline-editor');head.remove();backdrop.remove();sidebar.remove();
   for(const node of blocked)node.inert=false;
   if(blocked.length){panel.removeAttribute('aria-modal');panel.removeAttribute('role');panel.removeAttribute('aria-label');}
   if(blocked.length)restoreFocus.focus({preventScroll:true});panel.classList.remove('cwn-preset');delete panel.dataset.cwnPreset;
   for(const n of target.querySelectorAll('.cwn-prompt-more'))n.remove();
   clearPath();panel.removeAttribute('data-cwn-compact-list');panel.removeAttribute('data-cwn-arrange');panel.removeAttribute('data-cwn-luker-search');panel.querySelector('[data-cwn-active-prompt]')?.removeAttribute('data-cwn-active-prompt');
   for(const n of target.querySelectorAll('[data-cwn-preset-filtered]'))n.removeAttribute('data-cwn-preset-filtered');
 };
}
