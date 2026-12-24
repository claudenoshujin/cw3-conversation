export function mountBackground(kit){
 const {$,win,panel,menu,root,phone,heading,simpleAction,native,more,D,field,btn,el,on,watch,row,tab,borrow,resolveButton,many,registerCleanup,trackLocal}=kit;
 const h=heading('背景');simpleAction(h,'plus','添加背景',()=>native('add_background_button_top'));more(h,'背景操作',[['新建文件夹','bg_add_folder_button'],['批量管理',()=>toggleBackgroundBatch()],['回到顶部',()=>panel.scrollTo({top:0,behavior:'instant'})]]);
 const options=D(root,'r6card r6bgoptions');field(options,'填充方式','background_fitting');
 btn(row(options,'按聊天内容自动选择','让 AI 选一张适合的背景'),'自动选择',()=>native('auto_background'));
 const tools=D(root,'r6flex r6bgtools'),nav=D(tools,'r6flex r6seg'),tabs=$('bg_tabs');
 for(const [i,label] of ['全局','聊天'].entries()){
  const b=tab(nav,label,()=>native(many(tabs,'[role=tab] a')[i]));b.classList.toggle('on',many(tabs,'[role=tab]')[i].classList.contains('ui-tabs-active'))
 }
 borrow(tools,'bg-filter');
 borrow(tools,'bg-sort');
 // 手机固定两列，缩放按钮用不上。
 if(!phone)for(const [id,label,g] of [['bg_thumb_zoom_out','缩小缩略图','−'],['bg_thumb_zoom_in','放大缩略图','＋']]){
  const b=resolveButton(tools,id,g,'r6zoom');
  b.title=label;b.setAttribute('aria-label',label);
 }
 borrow(root,tabs);
 const control=$('bg_selection_mode_button'),bgcount=$('bg_group_select_count'),modeBar=D(null,'c114-bulk-toolbar');
 tabs.before(modeBar);
 el('strong','','批量管理',modeBar);
 const tally=el('span','','未选择背景',modeBar);tally.setAttribute('aria-live','polite');
 const add=$('bg_group_add_to_folder_button'),remove=$('bg_folder_remove_selected_button');
 const addBtn=btn(modeBar,'加入文件夹',()=>native(add),'r6flat');
 const removeBtn=btn(modeBar,'移出文件夹',()=>native(remove),'r6flat');
 btn(modeBar,'完成',()=>toggleBackgroundBatch(),'r6flat');
 const syncBatch=()=>{const active=control.classList.contains('active'),n=bgcount.textContent.trim();
  modeBar.hidden=!active;root.classList.toggle('c114-bg-bulk',active);
  tally.textContent=n?'已选 '+n.replace(/[()]/g,''):'未选择背景';
  addBtn.hidden=add.style.display==='none';removeBtn.hidden=remove.style.display==='none';
 };
 function toggleBackgroundBatch(){
  if(control.style.display==='none')return;
  native(control);syncBatch();
 }
 syncBatch();watch(control,syncBatch,{attributes:true,attributeFilter:['class']});
 for(const node of [add,remove,bgcount])watch(node,syncBatch,{attributes:true,attributeFilter:['style'],childList:true});
 registerCleanup(()=>{if(control.classList.contains('active'))native(control)});

 on(tabs,'click',e=>{const t=e.target.closest('.r6photo');if(!t)return;e.stopPropagation();e.preventDefault();const n=t.closest('.bg_example');menu.open(t,'背景操作',()=>many(n,'.jg-button').filter(x=>win.getComputedStyle(x).display!=='none').map(x=>({label:x.title,run:()=>native(x)})))},{capture:true});
 function decorate(){for(const x of many(tabs,'.bg_example')){if(x.querySelector('.r6photo'))continue;const k=el('button','r6btn r6photo','⋯',x);k.type='button';k.setAttribute('aria-label','背景操作');trackLocal(k)}}
 decorate();for(const n of [$('bg_menu_content'),$('bg_custom_content')])watch(n,decorate);
}
