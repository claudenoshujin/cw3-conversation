export function mountBackground(kit){
 const {$,win,panel,phone,menu,root,heading,simpleAction,native,more,D,field,btn,el,svg,on,watch,row,tab,borrow,resolveButton,many,registerCleanup,trackLocal}=kit;
 const h=heading('背景');simpleAction(h,'plus','添加背景',()=>native('add_background_button_top'));more(h,'背景操作',[['新建文件夹','bg_add_folder_button'],['批量管理',()=>toggleBackgroundBatch()],['回到顶部',()=>panel.scrollTo({top:0,behavior:'instant'})]]);
 const options=D(root,'r6bgoptions'),fit=field(options,'填充方式','background_fitting','','c164-bg-row');
 if(fit&&!phone){
  const openFit=()=>{
   paintFit();if(fit.disabled)return;
   menu.open(trigger,'填充方式',()=>[...fit.options].map(option=>({
    label:option.textContent.trim(),checked:option.selected,disabled:option.disabled,run:()=>{
     if(fit.value!==option.value){
      fit.value=option.value;
      // The original SillyTavern selector persists on input.
      fit.dispatchEvent(new win.Event('input',{bubbles:true}));
      fit.dispatchEvent(new win.Event('change',{bubbles:true}));
     }
     paintFit();trigger.focus({preventScroll:true});
    }
   })));
  };
  const trigger=btn(fit.parentElement,'',openFit,'c164-bg-fit');
  const value=el('span','c164-bg-value','',trigger);svg(trigger,'v');
  trigger.setAttribute('aria-haspopup','menu');trigger.setAttribute('aria-expanded','false');
  const paintFit=()=>{
   const label=fit.selectedOptions[0]?.textContent.trim()||''; if(value.textContent!==label)value.textContent=label;
   trigger.setAttribute('aria-label','填充方式：'+value.textContent);
   trigger.disabled=fit.disabled;
  };
  fit.classList.add('c164-bg-surrogate-source');
  on(trigger,'keydown',e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!menu.visible)openFit()}});
  on(fit,'change',paintFit);on(fit,'input',paintFit);
  const live=win.jQuery?.(fit);
  live?.on('change.cw164Fit input.cw164Fit',paintFit);
  watch(fit,paintFit,{attributes:true,attributeFilter:['disabled'],childList:true,subtree:true});
  registerCleanup(()=>{fit.classList.remove('c164-bg-surrogate-source');live?.off('.cw164Fit')});
  paintFit();
 }else if(fit){
  const prior=fit.getAttribute('aria-label');
  fit.setAttribute('aria-label','填充方式');
  registerCleanup(()=>prior===null?fit.removeAttribute('aria-label'):fit.setAttribute('aria-label',prior));
 }
 const auto=row(options,'按聊天内容自动选择','让 AI 选一张适合的背景');
 btn(auto,'✧  自动选择',()=>native('auto_background'),'r6flat');
 const tools=D(root,'r6flex r6bgtools'),nav=D(tools,'r6flex r6seg'),tabs=$('bg_tabs');
 for(const [i,label] of ['全局','聊天'].entries()){
  const b=tab(nav,label,()=>tabs?.querySelectorAll('[role=tab] a')[i]?.click());b.classList.toggle('on',tabs?.querySelectorAll('[role=tab]')[i]?.classList.contains('ui-tabs-active')??!i)
 }
 borrow(tools,'bg-filter');
 const display=D(root,'c129-bg-display');
 el('span','c129-tools-title','背景显示',display);
 const sort=$('bg-sort');
 if(sort){
  const holder=D(display,'c129-bg-sort');
  el('label','','排序',holder).htmlFor=sort.id;
  borrow(holder,sort);
 }
 const zoom=D(display,'c129-bg-zoom');
 for(const [id,label,g] of [['bg_thumb_zoom_out','缩小缩略图','−'],['bg_thumb_zoom_in','放大缩略图','＋']]){
  const target=$(id);if(!target)continue;
  const b=resolveButton(zoom,id,g,'r6flat');
  b.title=label;b.setAttribute('aria-label',label);
 }
 borrow(root,tabs);
 const control=$('bg_selection_mode_button'),bgcount=$('bg_group_select_count'),modeBar=D(null,'c114-bulk-toolbar');
 tabs?.before(modeBar);
 el('strong','','批量管理',modeBar);
 const tally=el('span','','未选择背景',modeBar);tally.setAttribute('aria-live','polite');
 const add=$('bg_group_add_to_folder_button'),remove=$('bg_folder_remove_selected_button');
 const addBtn=btn(modeBar,'加入文件夹',()=>native(add),'r6flat');
 const removeBtn=btn(modeBar,'移出文件夹',()=>native(remove),'r6flat');
 btn(modeBar,'完成',()=>toggleBackgroundBatch(),'r6flat');
 const syncBatch=()=>{const active=control?.classList.contains('active')&&control.style.display!=='none';
  modeBar.hidden=!active;root.classList.toggle('c114-bg-bulk',!!active);
  tally.textContent=bgcount?.textContent.trim()?'已选 '+bgcount.textContent.trim().replace(/[()]/g,''):'未选择背景';
  addBtn.hidden=!add||add.style.display==='none';removeBtn.hidden=!remove||remove.style.display==='none';
 };
 function toggleBackgroundBatch(){
  if(!control||control.style.display==='none')return;
  native(control);syncBatch();
 }
 syncBatch();watch(control,syncBatch,{attributes:true,attributeFilter:['class','style']});
 for(const node of [add,remove,bgcount])watch(node,syncBatch,{attributes:true,attributeFilter:['style'],childList:true});
 registerCleanup(()=>{if(control?.classList.contains('active'))native(control)});

 on(tabs,'click',e=>{const t=e.target.closest('.r6photo');if(!t)return;e.stopPropagation();e.preventDefault();const n=t.closest('.bg_example');menu.open(t,'背景操作',()=>many(n,'.jg-button').filter(x=>x.title&&!x.classList.contains('displayNone')).map(x=>({label:x.title,icon:'right',run:()=>native(x)})))},{capture:true});
 function decorate(){for(const x of many(tabs,'.bg_example')){if(x.querySelector('.r6photo'))continue;const k=el('button','r6btn r6photo','⋯',x);k.type='button';k.setAttribute('aria-label','背景操作');trackLocal(k)}}
 decorate();for(const n of [$('bg_menu_content'),$('bg_custom_content')])watch(n,decorate);
 return {};
}
