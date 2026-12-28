import {presentWorldEditor} from '../world-editor.js';
import {createBatchBar,confirmBatch,applyRangeSelect,formatNamePreview} from '../batch-manager.js';

export function mountWorld(kit){
 const {$,doc,win,panel,root,port,bridge,reset,registerCleanup,heading,D,el,section,on,watch,btn,defer,svg,native,filter,borrow,backward}=kit;

 function render(query=''){
  heading('世界书');
  const top=D(root,'r6flex r6worldtitle');el('h3','','正在生效',top);
  const context=port.context(),scope=section(root,'','r6worldscopes');
  const primary=$('world_info'),pick=$('world_editor_select');
  const values=()=>[...primary.selectedOptions].map(x=>x.textContent.trim()).join('、')||'未绑定';
  const enabledNames=()=>new Set([...primary.selectedOptions].map(o=>o.textContent));
  /** 全局启用的排在前面，其余保持酒馆原来的顺序。增删会重排下拉框索引，批量选择用书名。 */
  const enabledFirst=select=>{
   const enabled=enabledNames();
   return [...select.options].filter(o=>o.value).sort((a,b)=>enabled.has(b.textContent)-enabled.has(a.textContent));
  };
  const title=context.characters[context.characterId]?.name;
  /** 一行：名称在左，当前值在右；返回放值的节点。 */
  const line=(node,name,value='')=>{node.classList.add('c113-world-line');el('span','r6labelText',name,node);return el('span','c113-world-value',value,node)};
  const listbox=el('details','',null,scope);
  const summary=line(el('summary','',null,listbox),'全局',values());
  const fields=D(listbox,'c113-world-options');
  const selectWorlds=()=>{
   fields.replaceChildren();
   const options=enabledFirst(primary),rows=new Map();
   if(!options.length)el('small','','尚无世界书',fields);
   for(const option of options){
    const label=el('label','',null,fields),tick=el('input','',null,label);
    tick.type='checkbox';tick.role='switch';tick.checked=option.selected;
    el('span','',option.textContent,label);rows.set(option,label);
    on(tick,'change',()=>{
     option.selected=tick.checked;primary.dispatchEvent(new win.Event('change',{bubbles:true}));summary.textContent=values();
     const order=enabledFirst(primary);
     fields.insertBefore(label,rows.get(order[order.indexOf(option)+1])??null);
     tick.focus({preventScroll:true}); // 挪动节点会丢焦点
     paintBooks();
    });
   }
   summary.textContent=values();
  };
  on(listbox,'toggle',()=>{if(listbox.open)selectWorlds()});
  watch(primary,()=>{if(listbox.open)selectWorlds();else summary.textContent=values();if(batchMode)paintBooks()});
  /** 打开绑定窗口的一行；没有对象可绑时停用，免得点了弹出宿主的英文报错。 */
  const bind=(kind,name,value,ready)=>{const button=btn(scope,'',()=>bridge.scope(kind),'r6flat');button.disabled=!ready;line(button,name,value||'未绑定')};
  const group=context.groupId;
  bind('character','当前角色'+(!group&&title?' · '+title:''),group?'按成员设置':title?context.characters[context.characterId].data?.extensions?.world:'未打开角色',group||title);
  bind('chat','当前聊天',context.chatId?context.chatMetadata.world_info:'未打开聊天',context.chatId);
  const details=el('details','c113-world-activation',null,scope);
  line(el('summary','',null,details),'激活设置');borrow(details,'wiActivationSettings');
  let batchMode=false,batchBusy=false,activeBatchAction=null,anchorId=null;
  const selected=new Set();
  const settle=()=>{const pos=panel.scrollTop;reset();render(f.value);panel.scrollTop=pos};
  on(doc,'close',()=>{if(!batchMode&&!batchBusy)defer(settle,170)},{capture:true});
  const allHead=D(root,'r6flex r6worldtitle all');
  const label=el('small','',null,el('h3','','全部世界书',allHead));
  const batchBtn=btn(allHead,'',()=>setBatch(true),'r6flat cwn-world-batch-trigger');
  svg(batchBtn,'list');el('span','','批量管理',batchBtn);
  const search=D(root,'r6flex r6search');
  const box=D(search,'c94-drawer-search');svg(box,'search');
  const bookAction=(icon,text,run)=>{
   const button=btn(search,'',run,'c125-book-action');
   svg(button,icon);button.title=text;button.setAttribute('aria-label',text);
   return button;
  };
  if($('workbench_world_ai_btn'))bookAction('edit','AI 帮改世界书',()=>native('workbench_world_ai_btn'));
  bookAction('fileImport','导入世界书',()=>native('world_import_button'));
  bookAction('add','新建世界书',()=>native('world_create_button'));

  function visibleBookRows(){return [...list.children].filter(n=>!n.hidden&&n.dataset.cwnWiId)}
  function applyGlobal(enable){
   if(batchBusy||!selected.size)return;
   let changed=0;
   for(const opt of primary.options){
    if(opt.value&&selected.has(opt.textContent)&&opt.selected!==enable){
     opt.selected=enable;changed++;
    }
   }
   if(!changed)return;
   primary.dispatchEvent(new win.Event('change',{bubbles:true}));
   summary.textContent=values();
   if(listbox.open)selectWorlds();
   paintBooks();
   win.toastr?.success(enable?'已全局启用 '+changed+' 本世界书。':'已关闭 '+changed+' 本世界书的全局启用。');
  }
  async function deleteSelectedBooks(){
   if(batchBusy||!selected.size)return;
   const targets=[...pick.options].filter(o=>o.value&&selected.has(o.textContent)).map(o=>o.textContent);
   if(!targets.length)return;
   const msg=formatNamePreview(targets)+' 将被永久删除，此操作不可撤销。';
   if(!await confirmBatch(port,win,{title:'删除 '+targets.length+' 本世界书？',message:msg,okText:'删除',danger:true}))return;
   batchBusy=true;activeBatchAction='delete';syncBatchBar();
   let deleted=0,failed=0;
   try{
    const {deleteWorldInfo,world_info}=await port.importHostModule('scripts/world-info.js');
    const removed=new Set();
    for(const name of targets){
     try{
      const ok=await deleteWorldInfo(name);
      if(ok){deleted++;removed.add(name);selected.delete(name);}else failed++;
     }catch(error){
      console.warn('[CW] 批量删除世界书失败',name,error);
      failed++;
     }
    }
    if(removed.size&&world_info?.charLore){
     world_info.charLore=world_info.charLore.filter(link=>{
      if(!link.extraBooks?.some(book=>removed.has(book)))return true;
      link.extraBooks=link.extraBooks.filter(book=>!removed.has(book));
      return link.extraBooks.length>0;
     });
     context.saveSettingsDebounced?.();
    }
   }finally{
    batchBusy=false;activeBatchAction=null;
    summary.textContent=values();
    if(listbox.open)selectWorlds();
    paintBooks();
   }
   if(deleted)win.toastr?.success('已删除 '+deleted+' 本世界书。');
   if(failed)win.toastr?.warning('有 '+failed+' 本世界书未能删除。');
  }

  const batchBar=createBatchBar({
   doc,
   actions:[
    {id:'enable',label:'全局启用',run:()=>applyGlobal(true)},
    {id:'disable',label:'关闭全局',run:()=>applyGlobal(false)},
    {id:'delete',label:'删除',busyLabel:'删除中…',danger:true,run:()=>void deleteSelectedBooks()},
   ],
   onToggleAll:checked=>{
    if(batchBusy)return;
    for(const row of visibleBookRows()){
     if(checked)selected.add(row.dataset.cwnWiId);else selected.delete(row.dataset.cwnWiId);
    }
    syncBatchRows();syncBatchBar();
   },
   onExit:()=>setBatch(false),
  });
  batchBar.el.hidden=true;
  root.append(batchBar.el);
  const list=D(root,'r6books');

  function syncBatchRows(){
   for(const row of list.children){
    const id=row.dataset.cwnWiId;if(!id)continue;
    const isSel=selected.has(id);
    row.dataset.selected=String(isSel);
    const cb=row.querySelector('input.cwn-batch-check');
    if(cb){cb.checked=isSel;cb.disabled=batchBusy}
   }
  }
  function syncBatchBar(){
   if(!batchMode)return;
   const vis=visibleBookRows(),enabled=enabledNames();
   const selInVis=vis.filter(r=>selected.has(r.dataset.cwnWiId)).length;
   const pickedIds=[...selected];
   const canEnable=pickedIds.some(id=>!enabled.has(id));
   const canDisable=pickedIds.some(id=>enabled.has(id));
   batchBar.sync({
    selectedCount:selected.size,visibleCount:vis.length,
    allVisibleSelected:vis.length>0&&selInVis===vis.length,
    someVisibleSelected:selInVis>0,
    busy:batchBusy,activeId:activeBatchAction,
    actionStates:{
     enable:{disabled:!canEnable},
     disable:{disabled:!canDisable},
     delete:{disabled:selected.size===0},
    },
   });
  }
  function setBatch(onMode){
   batchMode=onMode;
   if(!onMode){selected.clear();anchorId=null;}
   batchBar.el.hidden=!batchMode;
   batchBtn.hidden=batchMode;
   list.classList.toggle('cwn-batch-active',batchMode);
   paintBooks();
   if(!onMode)batchBtn.focus({preventScroll:true});
  }

  const f=filter(box,'搜索世界书',q=>{
   for(const n of list.children)n.hidden=!n.dataset.name.includes(q);
   if(batchMode)syncBatchBar();
  });
  f.value=query;
  function editBook(value){
   const pos=panel.scrollTop;
   reset();root.classList.add('c114-world-edit');registerCleanup(()=>root.classList.remove('c114-world-edit'));
   const toolbar=D(root,'r6flex c114-world-toolbar');
   const leave=()=>{reset();render(f.value);panel.scrollTop=pos;
    ([...root.querySelectorAll('[data-cwn-wi-id]')].find(n=>n.dataset.cwnWiId===value)||root.querySelector('.r6filter')).focus({preventScroll:true})};
   const back=backward(toolbar,'全部世界书',leave);
   borrow(root,'wi-holder');panel.scrollTop=0;
   registerCleanup(presentWorldEditor(doc,win,panel,pick,back));
   pick.value=value;pick.dispatchEvent(new win.Event('change',{bubbles:true}));
  }
  function paintBooks(){
   const options=enabledFirst(pick),enabled=enabledNames();
   const valid=new Set(options.map(o=>o.textContent));
   for(const id of [...selected])if(!valid.has(id))selected.delete(id);
   if(!valid.has(anchorId))anchorId=null;
   label.textContent=options.length;batchBtn.disabled=options.length===0;list.replaceChildren();
   const needle=f.value.trim().toLocaleLowerCase();
   for(const opt of options){
    const nameText=opt.textContent.trim();
    if(batchMode){
     const row=el('div','r6book',null,list);
     row.dataset.cwnWiId=opt.textContent;row.dataset.name=nameText.toLocaleLowerCase();
     row.dataset.selected=String(selected.has(opt.textContent));
     row.hidden=!row.dataset.name.includes(needle);
     const cb=el('input','cwn-batch-check',null,row);cb.type='checkbox';
     cb.checked=selected.has(opt.textContent);cb.disabled=batchBusy;
     cb.setAttribute('aria-label','选择 '+nameText);
     el('span','',opt.textContent,row);
     if(enabled.has(opt.textContent))el('span','cwn-batch-badge cwn-batch-badge-on','全局',row);
     const toggleRow=(checked,shiftKey)=>{
      if(batchBusy)return;
      const visIds=visibleBookRows().map(r=>r.dataset.cwnWiId);
      anchorId=applyRangeSelect({visibleIds:visIds,selected,anchorId,targetId:opt.textContent,checked,shiftKey});
      syncBatchRows();syncBatchBar();
     };
     let cbShift=false;
     on(cb,'click',e=>{e.stopPropagation();cbShift=e.shiftKey});
     on(cb,'change',()=>{const s=cbShift;cbShift=false;toggleRow(cb.checked,s)});
     on(row,'click',e=>{
      if(e.target===cb)return;
      toggleRow(!selected.has(opt.textContent),e.shiftKey);
     });
    }else{
     const b=btn(list,'',()=>editBook(opt.value),'r6book');b.dataset.cwnWiId=opt.value;
     svg(b,'book');el('span','',opt.textContent,b);b.dataset.name=nameText.toLocaleLowerCase();b.hidden=!b.dataset.name.includes(needle);
    }
   }
   if(batchMode)syncBatchBar();
  }
  paintBooks();watch(pick,paintBooks);
 }

 render();
}
