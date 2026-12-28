import {presentWorldEditor} from '../world-editor.js';

export function mountWorld(kit){
 const {$,doc,win,panel,root,port,bridge,reset,registerCleanup,heading,D,el,section,on,watch,btn,defer,svg,native,filter,borrow,backward}=kit;

 function render(query=''){
  heading('世界书');
  const top=D(root,'r6flex r6worldtitle');el('h3','','正在生效',top);
  const context=port.context(),scope=section(root,'','r6worldscopes');
  const primary=$('world_info'),pick=$('world_editor_select');
  const values=()=>[...primary.selectedOptions].map(x=>x.textContent.trim()).join('、')||'未绑定';
  /** 全局启用的排在前面，其余保持酒馆原来的顺序。两个下拉框里同一本书的 value 相同。 */
  const enabledFirst=select=>{
   const enabled=new Set([...primary.selectedOptions].map(o=>o.value));
   return [...select.options].filter(o=>o.value).sort((a,b)=>enabled.has(b.value)-enabled.has(a.value));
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
  watch(primary,()=>{if(listbox.open)selectWorlds();else summary.textContent=values()});
  /** 打开绑定窗口的一行；没有对象可绑时停用，免得点了弹出宿主的英文报错。 */
  const bind=(kind,name,value,ready)=>{const button=btn(scope,'',()=>bridge.scope(kind),'r6flat');button.disabled=!ready;line(button,name,value||'未绑定')};
  const group=context.groupId;
  bind('character','当前角色'+(!group&&title?' · '+title:''),group?'按成员设置':title?context.characters[context.characterId].data?.extensions?.world:'未打开角色',group||title);
  bind('chat','当前聊天',context.chatId?context.chatMetadata.world_info:'未打开聊天',context.chatId);
  const details=el('details','c113-world-activation',null,scope);
  line(el('summary','',null,details),'激活设置');borrow(details,'wiActivationSettings');
  const settle=()=>{const pos=panel.scrollTop;reset();render(f.value);panel.scrollTop=pos};
  on(doc,'close',()=>defer(settle,170),{capture:true,once:true});
  const label=el('small','',null,el('h3','','全部世界书',D(root,'r6flex r6worldtitle all')));
  const search=D(root,'r6flex r6search');const list=D(root,'r6books');
  const box=D(search,'c94-drawer-search');svg(box,'search');
  const bookAction=(icon,text,run)=>{
   const button=btn(search,'',run,'c125-book-action');
   svg(button,icon);button.title=text;button.setAttribute('aria-label',text);
  };
  bookAction('fileImport','导入世界书',()=>native('world_import_button'));
  bookAction('add','新建世界书',()=>native('world_create_button'));
  const f=filter(box,'搜索世界书',q=>{for(const n of list.children)n.hidden=!n.dataset.name.includes(q)});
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
   const options=enabledFirst(pick);
   label.textContent=options.length;list.replaceChildren();
   for(const opt of options){
    const b=btn(list,'',()=>editBook(opt.value),'r6book');b.dataset.cwnWiId=opt.value;
    svg(b,'book');el('span','',opt.textContent,b);b.dataset.name=opt.textContent.trim().toLocaleLowerCase();b.hidden=!b.dataset.name.includes(f.value.toLocaleLowerCase());
   }
  }
  paintBooks();watch(pick,paintBooks);
 }

 render();
}
