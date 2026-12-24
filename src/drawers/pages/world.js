import {presentWorldEditor} from '../world-editor.js';

export function mountWorld(kit,{remount}={}){
 const {$,doc,win,panel,root,port,bridge,openNative,isVisible,reset,registerCleanup,heading,D,el,section,on,watch,btn,defer,svg,native,filter,borrow}=kit;
 let stopWorld=null,worldReturn=null;

 function render(){
  heading('世界书');
  const top=D(root,'r6flex r6worldtitle');el('h3','','正在生效',top);
  const context=port.context(),scope=section(root,'','r6worldscopes');
  const primary=$('world_info'),pick=$('world_editor_select');
  const values=()=>[...primary?.selectedOptions||[]].map(x=>x.textContent.trim()).filter(Boolean);
  const title=context?.characters?.[context?.characterId]?.name;
  /** 一行：名称在左，当前值在右；返回放值的节点。 */
  const line=(node,name,value='')=>{node.classList.add('c113-world-line');el('span','r6labelText',name,node);return el('span','c113-world-value',value,node)};
  const listbox=el('details','c113-world-picker',null,scope);
  const summary=line(el('summary','',null,listbox),'全局',values().join('、')||'未绑定');
  const fields=D(listbox,'c113-world-options');
  const selectWorlds=()=>{
   fields.replaceChildren();
   if(![...primary?.options||[]].some(o=>o.value&&!o.disabled))el('small','','尚无世界书',fields);
   for(const option of primary?.options||[]){
    if(!option.value||option.disabled)continue;
    const label=el('label','',null,fields),tick=el('input','',null,label);
    tick.type='checkbox';tick.checked=option.selected;
    el('span','',option.textContent,label);
    on(tick,'change',()=>{option.selected=tick.checked;primary.dispatchEvent(new win.Event('change',{bubbles:true}));summary.textContent=values().join('、')||'未绑定';});
   }
   summary.textContent=values().join('、')||'未绑定';
  };
  on(listbox,'toggle',()=>{if(listbox.open)selectWorlds()});
  watch(primary,()=>{if(listbox.open)selectWorlds();else summary.textContent=values().join('、')||'未绑定'});
  /** 打开绑定窗口的一行；没有对象可绑时停用，免得点了弹出宿主的英文报错。 */
  const bind=(kind,name,value,ready)=>{const button=btn(scope,'',()=>bridge.scope(kind),'r6flat');button.disabled=!ready;line(button,name,value||'未绑定')};
  const group=context?.groupId;
  bind('character','当前角色'+(!group&&title?' · '+title:''),group?'按成员设置':title?context.characters[context.characterId].data?.extensions?.world:'未打开角色',group||title);
  bind('chat','当前聊天',context?.chatId?context.chatMetadata?.world_info:'未打开聊天',context?.chatId);
  const activation=$('wiActivationSettings');
  if(activation){
   const details=el('details','c113-world-activation',null,scope);
   line(el('summary','',null,details),'激活设置');borrow(details,activation);
  }
  const settle=()=>{if(isVisible()&&root.isConnected&&panel.dataset.cwnLive==='world'){
   const state={filter:f.value,pos:panel.scrollTop};reset();worldReturn=state;render();panel.scrollTop=state.pos;
  }};
  on(doc,'close',()=>defer(settle,170),{capture:true,once:true});
  const label=el('small','',null,el('h3','','全部世界书',D(root,'r6flex r6worldtitle all')));
  const search=D(root,'r6flex r6search');const list=D(root,'r6books');
  const box=D(search,'c94-drawer-search');svg(box,'search');
  const bookAction=(icon,text,run)=>{
   const button=btn(search,'',run,'c125-book-action');
   svg(button,icon);button.title=text;button.setAttribute('aria-label',text);
   return button;
  };
  bookAction('fileImport','导入世界书',()=>native('world_import_button'));
  bookAction('add','新建世界书',createBook);
  const f=filter(box,'搜索世界书',q=>{for(const n of list.children)n.hidden=!n.dataset.name.includes(q)});
  if(worldReturn){f.value=worldReturn.filter;worldReturn=null}
  function createBook(){native('world_create_button')}
  function editBook(value){
   const saved={filter:f.value,pos:panel.scrollTop,id:value};
   const editor=$('wi-holder');
   if(!editor||!pick){openNative();return}
   reset();root.classList.add('c114-world-edit');registerCleanup(()=>root.classList.remove('c114-world-edit'));
   const toolbar=D(root,'r6flex c114-world-toolbar');
   const leave=()=>{stopWorld?.();stopWorld=null;reset();worldReturn=saved;render();panel.scrollTop=saved.pos;
    const restore=[...root.querySelectorAll('[data-cwn-wi-id]')].find(n=>n.dataset.cwnWiId===saved.id)||root.querySelector('.r6filter');
    restore?.focus({preventScroll:true})};
   const back=btn(toolbar,'‹ 全部世界书',leave,'r6flat c114-world-back');
   borrow(root,editor);panel.scrollTop=0;
   stopWorld=presentWorldEditor(doc,win,panel,pick,back);
   back.textContent='‹ 全部世界书';
   pick.value=value;pick.dispatchEvent(new win.Event('change',{bubbles:true}));
  }
  function paintBooks(){
   const options=[...pick?.options||[]].filter(x=>x.value!==''&&x.value!=='None'&&x.index>=1);
   label.textContent=options.length;list.replaceChildren();
   for(const opt of options){
    const b=btn(list,'',()=>editBook(opt.value),'r6book');b.dataset.cwnWiId=opt.value;
    svg(b,'book');el('span','',opt.textContent,b);b.dataset.name=opt.textContent.trim().toLocaleLowerCase();b.hidden=!b.dataset.name.includes(f.value.toLocaleLowerCase());
   }
  }
  paintBooks();watch(pick,paintBooks);
 }

 render();
 return {
  back(){
   stopWorld?.();stopWorld=null;
   const saved=worldReturn;
   remount?.(()=>render());
   if(saved){
    panel.scrollTop=saved.pos;
    [...root.querySelectorAll('[data-cwn-wi-id]')].find(n=>n.dataset.cwnWiId===saved.id)?.focus({preventScroll:true});
   }
  },
  dispose(){stopWorld?.();stopWorld=null;}
 };
}
