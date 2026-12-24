import {icons} from '../core/ui-icons.js';
import {makeMenu} from '../core/compact.js';

// Reorganize real settings controls. The host retains all handlers and state.
export function presentWorldEditor(doc,win,panel,picker,back){
 const popup=doc.getElementById('world_popup'),pickRow=picker.parentElement;
 const newEntry=doc.getElementById('world_popup_new'),entryRow=newEntry.parentElement;
 const search=doc.getElementById('world_info_search'),sort=doc.getElementById('world_info_sort_order');
 const life=new AbortController(),signal=life.signal,attrs=[],loans=[],menus=makeMenu(doc);
 const tag=(n,key,value='')=>{const old=n.getAttribute(key);n.setAttribute(key,value);attrs.push(()=>old===null?n.removeAttribute(key):n.setAttribute(key,old))};
 const el=(parent,kind,cl,text)=>{const n=doc.createElement(kind);n.className=cl;if(text)n.textContent=text;parent.append(n);return n};
 const loan=(n,p)=>{const m=doc.createComment('CW world toolbar');n.before(m);p.append(n);loans.push(()=>m.replaceWith(n))};
 const book=[
  ['world_create_button','新建世界书','plus'],['world_import_button','导入世界书','fileImport'],['world_popup_export','导出世界书','download'],
  ['world_popup_name_button','重命名','edit'],['world_duplicate','复制世界书','clone'],['world_popup_delete','删除世界书','erase',true]];
 const entry=[
  ['OpenAllWIEntries','展开全部条目','down'],['CloseAllWIEntries','收起全部条目','up'],['world_refresh','刷新条目','reset'],
  ['world_backfill_memos','用关键词补全空标题','edit'],['world_apply_current_sorting','将当前排序写入条目顺序','list']];
 const rows=items=>items.map(([id,label,icon,warn])=>({label,icon,warn,run:()=>doc.getElementById(id).click()}));
 const overflow=(parent,label,cl)=>{
  const b=el(parent,'button',cl,'⋯');b.type='button';b.title=label;
  b.setAttribute('aria-label',label);b.setAttribute('aria-haspopup','menu');return b;
 };
 tag(panel,'data-cwn-world-editor');tag(panel,'data-c115-world');tag(panel,'data-c116-world');
 tag(pickRow,'data-c115-wi-stock');tag(entryRow,'data-c115-wi-pages');
 tag(back,'aria-label','返回全部世界书');tag(back,'title','返回全部世界书');
 tag(picker,'aria-label','切换世界书');tag(sort,'aria-label','排序方式');tag(search,'aria-label','搜索条目');
 const bar=doc.createElement('section');bar.className='c115-wi-toolbar';
 const hero=el(bar,'div','c115-wi-book'),mark=el(hero,'span','c115-wi-mark');
 mark.setAttribute('aria-hidden','true');mark.innerHTML=icons.book;
 const slot=el(hero,'div','c115-wi-picker');
 loan(picker,slot);
 // 宿主只在桌面端把这个下拉框换成 Select2；样式只认它自己的弹层。
 const select2=win.jQuery(picker).data('select2');
 if(select2){
  loan(select2.$container[0],slot);
  const drop=select2.dropdown.$dropdown[0],field=drop.querySelector('.select2-search__field');
  const lang=doc.getElementById('ui_language_select').value||win.localStorage.getItem('language')||doc.documentElement.lang;
  const text=/^zh(?:-|_|$)/i.test(lang)?'搜索世界书':'Search world books';
  tag(drop,'data-c154-world-single');tag(field,'placeholder',text);tag(field,'aria-label',text);
  drop.addEventListener('keydown',e=>{
   if(e.key!=='Escape')return;
   e.preventDefault();e.stopPropagation();select2.close();
  },{capture:true,signal});
 }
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
 mag.innerHTML=icons.search;mag.setAttribute('aria-hidden','true');loan(search,query);
 const order=el(filters,'div','c115-wi-order');el(order,'span','','排序').setAttribute('aria-hidden','true');loan(sort,order);
 const addEntry=el(filters,'button','c125-wi-add');addEntry.type='button';addEntry.innerHTML=icons.add;
 addEntry.setAttribute('aria-label','新建条目');addEntry.title='新建条目';
 addEntry.addEventListener('click',()=>newEntry.click(),{signal});
 popup.prepend(bar);
 const entries=doc.getElementById('world_popup_entries_list');
 const entryLayouts=new WeakMap();
 const arrangeEntry=edit=>{
  const body=edit.querySelector('[name=contentAndCharFilterBlock]');
  const recursion=body.querySelector('input[name=excludeRecursion]');
  // ST-BaiBai-Tools 在手机上会先把这份表单拆开重排，排版就让给它。
  if(!recursion)return;
  const flags=recursion.closest('label.checkbox').parentElement.parentElement;
  const keys=edit.querySelector('[name=keywordsAndLogicBlock]'),options=edit.querySelector('[name=perEntryOverridesBlock]');
  const group=edit.querySelector('input[name=group]').closest('.wide100p.flexGap10');
  const filters=edit.querySelector('select[name=triggers]').closest('.wide100p.flexGap10');
  const bottom=edit.querySelector('[name=WIEntryBottomControls]'),source=edit.querySelector(':scope > .inline-drawer');
  const undo=[], made=[];
  const move=(node,to)=>{const marker=doc.createComment('CW entry layout');node.before(marker);to.append(node);undo.push(()=>marker.replaceWith(node))};
  const cn=/[\u3400-\u9FFF]/.test(body.querySelector('[data-i18n=Content]').textContent);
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
 // 宿主每次展开条目都新建一份表单，收起就丢弃。
 const formObserver=new win.MutationObserver(changes=>{
  for(const change of changes)for(const node of change.addedNodes)if(node.nodeType===1&&node.matches('.world_entry_edit'))arrangeEntry(node);
 });
 for(const edit of entries.querySelectorAll('.world_entry_edit'))arrangeEntry(edit);
 formObserver.observe(entries,{childList:true,subtree:true});
 const cardOps=[['.move_entry_button','移动或复制到其他书','book'],['.duplicate_entry_button','复制此条目','clone'],['.delete_entry_button','删除此条目','erase',true]];
 const dressCards=()=>{
  for(const head of entries.querySelectorAll('.wi-card-entry > .inline-drawer > .inline-drawer-header:not(.c116-entry-head)')){
   const n=overflow(head,'此条目操作','c116-card-more');
   head.classList.add('c116-entry-head');
   n.addEventListener('click',()=>menus.open(n,'此条目操作',()=>cardOps.map(([selector,label,icon,warn])=>({label,icon,warn,run:()=>head.querySelector(selector).click()}))));
  }
 };
 dressCards();
 const cards=new win.MutationObserver(dressCards);
 cards.observe(entries,{childList:true});
 return ()=>{select2?.close();life.abort();cards.disconnect();formObserver.disconnect();menus.close();
  for(const edit of entries.querySelectorAll('[data-c126-entry]'))entryLayouts.get(edit)();
  for(const head of entries.querySelectorAll('.c116-entry-head')){head.classList.remove('c116-entry-head');head.querySelector('.c116-card-more').remove()}
  for(const undo of loans.reverse())undo();bar.remove();for(const undo of attrs.reverse())undo()
 };
}
