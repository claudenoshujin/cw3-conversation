// 键是酒馆背景按钮的 data-action。
const TILE_ICONS={lock:'pin',unlock:'pin',copy:'clone',edit:'edit',delete:'erase',folder:'plus','set-cover':'image','rename-folder':'edit','delete-folder':'erase'};

export function mountBackground(kit){
 const {$,win,host,panel,menu,root,phone,prefs,changePref,heading,simpleAction,native,more,D,section,field,btn,choice,switcher,el,on,watch,row,tab,borrow,resolveButton,many,registerCleanup,trackLocal}=kit;
 const h=heading('背景'),control=$('bg_selection_mode_button');
 simpleAction(h,'plus','添加背景',()=>native('add_background_button_top'));
 const actions=[];
 if($('bg_add_folder_button'))actions.push(['新建文件夹','bg_add_folder_button','plus']);
 const options=D(root,'r6card r6bgoptions');field(options,'填充方式','background_fitting');
 btn(row(options,'按聊天内容自动选择','让 AI 选一张适合的背景'),'自动选择',()=>native('auto_background'));

 const bgGroup=prefs.groups().find(g=>g.id==='background');
 if(bgGroup){
  const cwCard=section(root,'CW 背景层','c192-bg-cw');
  const cwGrid=D(cwCard,'c192-bg-grid');
  const bindings=new Map();
  const depChecks=[];
  const unitFor=k=>k==='opacity'||k==='dim'?'%':k==='radius'?'px':'';
  for(const def of bgGroup.fields){
   const {key:k,label,default:d,type:t}=def;
   let control,output=null,line;
   if(typeof d==='boolean'){
    line=row(cwGrid,label,'','r6check');
    control=switcher(line,label,Boolean(prefs.get(k)),v=>changePref(k,v));
    const hostRow=line.closest('.r6row');
    on(hostRow,'click',e=>{if(!e.target.closest('input,button,a,select,textarea,label'))control.click()});
   }else if(Array.isArray(t)&&Array.isArray(t[0])){
    line=row(cwGrid,label);
    control=choice(line,label,t,prefs.get(k),v=>changePref(k,v));
   }else if(Array.isArray(t)){
    line=row(cwGrid,label,'','c192-range-row');
    control=el('input','',null,line);
    control.type='range';control.min=String(t[0]);control.max=String(t[1]);control.step=String(t[2]);
    control.value=String(prefs.get(k));control.setAttribute('aria-label',label);
    const unit=unitFor(k);
    output=el('output','c192-range-val',control.value+unit,line);
    const livePreview=()=>{
     output.value=control.value+unit;
     if(k==='opacity')host.style.setProperty('--c87-opacity',control.value+'%');
     else if(k==='dim')host.style.setProperty('--c87-dim',control.value+'%');
     else if(k==='radius'){
      const on=prefs.get('imageBlur')&&Number(control.value)>0;
      if(on)host.dataset.c87BgBlur='on';else delete host.dataset.c87BgBlur;
      host.style.setProperty('--c87-radius',(prefs.get('imageBlur')?control.value:0)+'px');
     }
    };
    on(control,'input',livePreview);
    on(control,'change',()=>changePref(k,control.value));
   }else{
    line=row(cwGrid,label);
    control=el('input','',null,line);
    control.type=t||'text';control.value=String(prefs.get(k));control.setAttribute('aria-label',label);
    on(control,'change',()=>changePref(k,control.value));
   }
   bindings.set(k,{control,output,unit:unitFor(k)});
   const dep=bgGroup.deps?.[k];
   const hostRow=line.closest('.r6row');
   if(dep)depChecks.push(state=>{hostRow.hidden=!dep(state)});
  }
  const syncDeps=()=>{const state=prefs.all();for(const fn of depChecks)fn(state)};
  syncDeps();
  const offPrefs=prefs.subscribe('*',(key,val)=>{
   const item=bindings.get(key);
   if(item){
    if(item.control.type==='checkbox')item.control.checked=Boolean(val);
    else{item.control.value=String(val);if(item.output)item.output.value=String(val)+item.unit;}
   }
   syncDeps();
  });
  registerCleanup(offPrefs);
 }

 const tools=D(root,'r6flex r6bgtools'),nav=D(tools,'r6flex r6seg'),nativeTabs=$('bg_tabs');
 borrow(tools,'bg-filter');
 if($('bg-sort'))borrow(tools,'bg-sort');
 // 手机固定两列，缩放按钮用不上。
 if(!phone)for(const [id,label,g] of [['bg_thumb_zoom_out','缩小缩略图','−'],['bg_thumb_zoom_in','放大缩略图','＋']]){
  const b=resolveButton(tools,id,g,'r6zoom');
  b.title=label;b.setAttribute('aria-label',label);
 }
 const tabs=nativeTabs?borrow(root,nativeTabs):D(root);
 const labels=['全局','聊天'];
 if(nativeTabs){
  for(const [i,label] of labels.entries()){
   const b=tab(nav,label,()=>native(many(tabs,'[role=tab] a')[i]));
   b.classList.toggle('on',many(tabs,'[role=tab]')[i].classList.contains('ui-tabs-active'));
  }
 }else{
  // ST 1.14 将两个列表上下排列。只切换外层，保留酒馆的搜索、选中和空列表提示。
  tabs.id='bg_tabs';
  const pages=[D(tabs),D(tabs)];
  borrow(pages[0],'bg_menu_content');
  borrow(pages[1],'bg_chat_hint');
  borrow(pages[1],'bg_custom_content');
  pages[1].hidden=true;
  labels.forEach((label,i)=>tab(nav,label,()=>pages.forEach((p,j)=>{p.hidden=i!==j})).classList.toggle('on',i===0));
 }
 if(control){
  function toggleBatch(){
   if(control.style.display==='none')return;
   native(control);syncBatch();
  }
  const bgcount=$('bg_group_select_count'),modeBar=D(null,'c114-bulk-toolbar');
  tabs.before(modeBar);
  el('strong','','批量管理',modeBar);
  const tally=el('span','','未选择背景',modeBar);tally.setAttribute('aria-live','polite');
  const add=$('bg_group_add_to_folder_button'),remove=$('bg_folder_remove_selected_button');
  const addBtn=btn(modeBar,'加入文件夹',()=>native(add),'r6flat');
  const removeBtn=btn(modeBar,'移出文件夹',()=>native(remove),'r6flat');
  btn(modeBar,'完成',toggleBatch,'r6flat');
  const syncBatch=()=>{const active=control.classList.contains('active'),n=bgcount.textContent.trim();
   modeBar.hidden=!active;root.classList.toggle('c114-bg-bulk',active);
   tally.textContent=n?'已选 '+n.replace(/[()]/g,''):'未选择背景';
   addBtn.hidden=add.style.display==='none';removeBtn.hidden=remove.style.display==='none';
  };
  actions.push(['批量管理',toggleBatch,'list']);
  syncBatch();watch(control,syncBatch,{attributes:true,attributeFilter:['class']});
  for(const node of [add,remove,bgcount])watch(node,syncBatch,{attributes:true,attributeFilter:['style'],childList:true});
  registerCleanup(()=>{if(control.classList.contains('active'))native(control)});
 }

 actions.push(['回到顶部',()=>panel.scrollTo({top:0,behavior:'instant'}),'up']);
 more(h,'背景操作',actions);
 on(tabs,'click',e=>{const t=e.target.closest('.r6photo');if(!t)return;e.stopPropagation();e.preventDefault();const n=t.closest('.bg_example');menu.open(t,'背景操作',()=>many(n,'.jg-button').filter(x=>win.getComputedStyle(x).display!=='none').map(x=>({label:x.title,icon:TILE_ICONS[x.dataset.action],warn:/^delete/.test(x.dataset.action),run:()=>native(x)})))},{capture:true});
 function decorate(){for(const x of many(tabs,'.bg_example')){if(x.querySelector('.r6photo'))continue;const k=el('button','r6btn r6photo','⋯',x);k.type='button';k.setAttribute('aria-label','背景操作');trackLocal(k)}}
 decorate();for(const n of [$('bg_menu_content'),$('bg_custom_content')])watch(n,decorate);
}
