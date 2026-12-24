import {icons} from '../core/ui-icons.js';
import {makeMenu} from '../core/compact.js';

// The native select remains single-select. Tag only Select2's own open dropdown.
function worldSingleChrome(doc,win,picker){
 const $=win.jQuery;if(!$?.fn.select2||picker.id!=='world_editor_select'||picker.multiple)return ()=>{};
 const node=$(picker);let popup=null,search=null,placeholder=null,title=null;
 function escape(e){
  if(e.key!=='Escape'||!node.data('select2')?.isOpen())return;
  e.preventDefault();e.stopPropagation();node.select2('close');
 }
 function clear(){
  if(popup){popup.removeAttribute('data-c154-world-single');popup.removeEventListener('keydown',escape,true);}
  if(search){
   if(placeholder===null)search.removeAttribute('placeholder');else search.setAttribute('placeholder',placeholder);
   if(title===null)search.removeAttribute('aria-label');else search.setAttribute('aria-label',title);
  }
  popup=null;search=null;
 }
 function tag(){
  clear();
  const host=node.data('select2'),drop=host?.dropdown?.$dropdown?.[0],results=host?.results?.$results?.[0];
  if(!host?.$element?.is(picker)||host.options?.get('multiple')||!drop?.classList.contains('select2-dropdown')||
    results?.id!=='select2-world_editor_select-results'||!drop.contains(results))return;
  popup=drop;popup.setAttribute('data-c154-world-single','');popup.addEventListener('keydown',escape,true);
  search=drop.querySelector('.select2-search__field');
  if(search){
   placeholder=search.getAttribute('placeholder');title=search.getAttribute('aria-label');
   const lang=doc.getElementById('ui_language_select')?.value||win.localStorage.getItem('language')||doc.documentElement.lang;
   const text=/^zh(?:-|_|$)/i.test(lang)?'搜索世界书':'Search world books';
   search.setAttribute('placeholder',text);search.setAttribute('aria-label',text);
  }
 }
 node.on('select2:open.cwR154',tag).on('select2:close.cwR154',clear);
 return ()=>{if(node.data('select2')?.isOpen())node.select2('close');node.off('.cwR154');clear()};
}


// Reorganize real settings controls. The host retains all handlers and state.
export function presentWorldEditor(doc,win,panel,picker,back){
 const popup=panel.querySelector('#world_popup'),pickRow=picker?.closest('#world_popup > div');
 const newEntry=popup?.querySelector('#world_popup_new'),entryRow=newEntry?.closest('#world_popup > div');
 const search=popup?.querySelector('#world_info_search'),sort=popup?.querySelector('#world_info_sort_order');
 if(!popup||!pickRow||!entryRow||!search||!sort||!panel.contains(picker))return ()=>{};
 const life=new AbortController(),signal=life.signal,attrs=[],loans=[],menus=makeMenu(doc);
 const tag=(n,key,value='')=>{if(!n)return;const old=n.getAttribute(key);n.setAttribute(key,value);attrs.push(()=>old===null?n.removeAttribute(key):n.setAttribute(key,old))};
 const el=(parent,kind,cl,text)=>{const n=doc.createElement(kind);if(cl)n.className=cl;if(text)n.textContent=text;parent.append(n);return n};
 const loan=(n,p)=>{if(!n)return;const m=doc.createComment('CW world toolbar');n.before(m);p.append(n);loans.push(()=>{if(m.isConnected)m.replaceWith(n)})};
 const book=[
  ['world_create_button','新建世界书','plus'],['world_import_button','导入世界书','upload'],['world_popup_export','导出世界书','download'],
  ['world_popup_name_button','重命名','edit'],['world_duplicate','复制世界书','duplicate'],['world_popup_delete','删除世界书','trash',true]];
 const entry=[
  ['OpenAllWIEntries','展开全部条目','down'],['CloseAllWIEntries','收起全部条目','up'],['world_refresh','刷新条目','refresh'],
  ['world_backfill_memos','用关键词补全空标题','edit'],['world_apply_current_sorting','将当前排序写入条目顺序','list']];
 const valid=(n)=>n&&!n.disabled&&!n.hidden&&n.style.display!=='none'&&!n.classList.contains('displayNone');
 const rows=(items)=>items.flatMap(([id,label,icon,warn])=>{
  const n=popup.querySelector('#'+id);
  return valid(n)?[{label,icon:icons[icon]?icon:'right',warn,run:()=>n.click()}]:[];
 });
 const overflow=(parent,label,cl)=>{
  const b=el(parent,'button',cl,'⋯');b.type='button';b.title=label;
  b.setAttribute('aria-label',label);b.setAttribute('aria-haspopup','menu');return b;
 };
 tag(panel,'data-cwn-world-editor');tag(panel,'data-c115-world');tag(panel,'data-c116-world');
 tag(pickRow,'data-c115-wi-stock');tag(entryRow,'data-c115-wi-pages');
 tag(back,'aria-label','返回全部世界书');tag(back,'title','返回全部世界书');
 tag(picker,'aria-label','切换世界书');tag(sort,'aria-label','排序方式');tag(search,'aria-label','搜索条目');
 const old=popup.parentElement?.previousElementSibling;
 if(old?.querySelector('[href*="/worldinfo/"]'))tag(old,'data-cwn-wi-obsolete-title');
 const bar=doc.createElement('section');bar.className='c115-wi-toolbar';
 const hero=el(bar,'div','c115-wi-book'),mark=el(hero,'span','c115-wi-mark');
 mark.setAttribute('aria-hidden','true');mark.innerHTML=icons.book||'';
 const slot=el(hero,'div','c115-wi-picker');
 const enhanced=picker.nextElementSibling?.classList.contains('select2-container')?picker.nextElementSibling:null;
 loan(picker,slot);loan(enhanced,slot);
 const stopWorldChoice=worldSingleChrome(doc,win,picker);
 const chevron=el(slot,'span','c117-wi-chevron');
 chevron.setAttribute('aria-hidden','true');chevron.innerHTML=icons.v;
 const all=overflow(hero,'世界书与条目操作','c116-wi-more');
 all.innerHTML=icons.more;all.setAttribute('aria-expanded','false');
 all.addEventListener('click',()=>menus.open(all,'世界书与条目操作',()=>[
  {label:'书籍操作',icon:'book',menu:()=>rows(book)},
  {label:'条目操作',icon:'list',menu:()=>rows(entry)}
 ]),{signal});
 const filters=el(bar,'div','c115-wi-filter');
 const query=el(filters,'div','c115-wi-query');const mag=el(query,'span','c115-wi-search');
 mag.innerHTML=icons.search||'';mag.setAttribute('aria-hidden','true');loan(search,query);
 const order=el(filters,'div','c115-wi-order');el(order,'span','','排序').setAttribute('aria-hidden','true');loan(sort,order);
 const items=el(bar,'div','c115-wi-entries');
 el(items,'span','c116-section-label','条目');
 const addEntry=el(items,'button','c125-wi-add');addEntry.type='button';addEntry.innerHTML=icons.add;
 addEntry.setAttribute('aria-label','新建条目');addEntry.title='新建条目';
 addEntry.addEventListener('click',()=>{if(valid(newEntry))newEntry.click()},{signal});
 popup.prepend(bar);
 const entries=popup.querySelector('#world_popup_entries_list');
 const entryLayouts=new Map();
 const arrangeEntry=edit=>{
  if(entryLayouts.has(edit))return;
  const body=edit.querySelector('[name=contentAndCharFilterBlock]'),text=body?.querySelector('textarea[name=content]');
  const flags=body?.querySelector('input[name=excludeRecursion]')?.closest('label.checkbox')?.parentElement?.parentElement;
  const keys=edit.querySelector('[name=keywordsAndLogicBlock]'),options=edit.querySelector('[name=perEntryOverridesBlock]');
  const group=edit.querySelector('input[name=group]')?.closest('.wide100p.flexGap10');
  const filters=edit.querySelector('select[name=triggers]')?.closest('.wide100p.flexGap10');
  const bottom=edit.querySelector('[name=WIEntryBottomControls]'),source=edit.querySelector(':scope > .inline-drawer');
  if(!text||!flags||!keys||!options||!group||!filters||!bottom||!source)return;
  const undo=[], made=[];
  const move=(node,to)=>{const marker=doc.createComment('CW entry layout');node.before(marker);to.append(node);undo.push(()=>marker.replaceWith(node))};
  const cn=/[\u3400-\u9FFF]/.test(body.querySelector('[data-i18n=Content]')?.textContent||'');
  const section=(key,zh,en)=>{
   const n=el(edit,'section','c126-entry-section');n.dataset.c126EntrySection=key;
   if(zh)el(n,'h4','c126-entry-label',cn?zh:en);made.push(n);return n;
  };
  const writing=section('writing');move(body,writing);
  const match=section('match','关键词与匹配','Keywords and matching');move(keys,match);move(options,match);
  const strategy=section('strategy','激活策略','Activation strategy');move(flags,strategy);move(bottom,strategy);
  const timing=section('timing','包含组与时序','Inclusion group and timing');move(group,timing);
  const targets=section('targets','角色与生成触发','Characters and generation triggers');move(filters,targets);
  const extra=section('extra');move(source,extra);
  edit.dataset.c126Entry='';
  entryLayouts.set(edit,()=>{for(const fn of undo.reverse())fn();for(const n of made)n.remove();delete edit.dataset.c126Entry});
 };
 const formObserver=new win.MutationObserver(changes=>{
  let detached=false;
  for(const change of changes){
   for(const node of change.addedNodes){
    if(node.nodeType===1&&node.matches('.world_entry_edit'))arrangeEntry(node);
   }
   if(!detached)for(const node of change.removedNodes){
    if(node.nodeType===1&&(node.matches('.world_entry_edit[data-c126-entry]')||node.querySelector('.world_entry_edit[data-c126-entry]'))){detached=true;break}
   }
  }
  if(detached)for(const [edit,restore] of entryLayouts)if(!entries?.contains(edit)){restore();entryLayouts.delete(edit)}
 });
 if(entries){for(const edit of entries.querySelectorAll('.world_entry_edit'))arrangeEntry(edit);formObserver.observe(entries,{childList:true,subtree:true})}



 const cardOps=[['.move_entry_button','移动或复制到其他书','right'],['.duplicate_entry_button','复制此条目','duplicate'],['.delete_entry_button','删除此条目','trash',true]];
 const dressCards=()=>{
  for(const head of entries?.querySelectorAll('.wi-card-entry > .inline-drawer > .inline-drawer-header:not(.c116-entry-head)')||[]){
   if(!head.querySelector('.WIEnteryHeaderControls'))continue;
   const n=overflow(head,'此条目操作','c116-card-more');
   head.classList.add('c116-entry-head');
   n.addEventListener('click',()=>menus.open(n,'此条目操作',()=>cardOps.flatMap(([selector,label,icon,warn])=>{
    const real=head.querySelector(selector);return valid(real)?[{label,icon:icons[icon]?icon:'right',warn,run:()=>real.click()}]:[];
   })));
  }
 };
 dressCards();
 const cards=new win.MutationObserver(dressCards);
 if(entries)cards.observe(entries,{childList:true});
 return ()=>{stopWorldChoice();life.abort();cards.disconnect();formObserver.disconnect();for(const restore of entryLayouts.values())restore();entryLayouts.clear();menus.close();
  for(const head of entries?.querySelectorAll('.c116-entry-head')||[]){head.classList.remove('c116-entry-head');head.querySelector('.c116-card-more')?.remove()}
  for(const undo of loans.reverse())undo();bar.remove();for(const undo of attrs.reverse())undo()
 };

}
