export function mountCharacterList(kit,{openCharacter,openGroup,showCurrentCharacter}){
 const {$,many,doc,win,panel,head,phone,root,port,reset,registerCleanup,native,heading,borrow,el,simpleAction,more,D,btn,defer,watch,glyph,on,section}=kit;

 // Keep the actual right-menu forms in their original DOM and run ST's
 // create-mode transition. Native upload, validation, save and back stay live.
 function stageCreation(type){
  const group=type==='group',form=$(group?'rm_group_chats_block':'rm_ch_create_block');
  reset();native(group?'rm_button_group_chats':'rm_button_create');panel.dataset.c114Creation=type;
  const label=group?'新建群聊':'创建角色',originalLabel=[...head.childNodes].find(n=>n.nodeType===3),old=originalLabel.nodeValue;
  originalLabel.nodeValue=label;registerCleanup(()=>originalLabel.nodeValue=old);
  const title=heading(label,'完成后由酒馆保存');
  const leave=()=>{reset();panel.scrollTop=0;render()};
  btn(title,'‹ 全部角色',leave,'r6flat');
  const card=section(root,group?'群聊设置':'新角色资料','c114-creation-surface');
  borrow(card,form);panel.scrollTop=0;
  registerCleanup(()=>delete panel.dataset.c114Creation);
  const check=()=>{if(form.style.display==='none'||(!group&&$('form_create').getAttribute('actiontype')==='editcharacter'))defer(leave)};
  watch(form,check,{attributes:true,attributeFilter:['style']});
  if(!group)watch($('form_create'),check,{attributes:true,attributeFilter:['actiontype']});
 }

 function render(){
  // Start at the collection, not the edit form of the active conversation.
  if(!$('rm_print_characters_block').getClientRects().length)native('rm_button_characters');
  const h=heading('角色卡'),search=borrow(h,'character_search_bar');search.placeholder='搜索角色名、标签、创作者备注';
  const importer=simpleAction(h,'fileImport','导入角色',()=>native('character_import_button'),'r6desk');
  // 导入和网格按钮在窄屏会隐藏，看不见时才放进菜单，不重复。
  const hidden=n=>!n.getClientRects().length;
  more(h,'角色卡操作',()=>[
   ...(hidden(importer)?[['导入角色','character_import_button','fileImport']]:[]),
   ['从 URL 导入','external_import_button','link'],['批量管理',()=>toggleBulk(),'list'],
   ...(hidden(mode)?[[mode.title,'charListGridToggle',mode.getAttribute('aria-pressed')==='true'?'list':'grid']]:[])
  ]);
  const bar=D(root,'r6charbar r6flex');
  const actor=port.info();
  if(actor.group)btn(bar,'当前群聊 · 成员管理',()=>openGroup(actor.group),'r6primary');
  else if(actor.name)btn(bar,'当前角色',showCurrentCharacter);
  simpleAction(bar,'plus','创建角色',()=>stageCreation('character'));simpleAction(bar,'users','新建群聊',()=>stageCreation('group'));
  const tags=$('rm_characters_block').querySelector('.rm_tag_filter'),filterSyncs=[];
  const syncFilters=()=>{for(const fn of filterSyncs)fn();syncCount()};
  for(const [name,sel,toggle] of [['文件夹','.filterByFolder',true],['标签','.manageTags',false],['收藏','.filterByFavorites',true]]){
   const target=()=>tags.querySelector(sel);
   const b=btn(bar,name,()=>native(target()));
   if(toggle)filterSyncs.push(()=>b.classList.toggle('on',target().matches('.selected,.excluded')));
  }
  const sort=D(bar,'r6flex r6sorting');el('span','','排序',sort);borrow(sort,'character_sort_order');const mode=simpleAction(bar,'grid','切为网格',()=>native('charListGridToggle'),'r6flat c114-grid-toggle');
  const syncGrid=()=>{const onGrid=doc.body.classList.contains('charListGrid');glyph(mode,onGrid?'list':'grid',onGrid?'切为列表':'切为网格');mode.setAttribute('aria-pressed',String(onGrid))};
  syncGrid();watch(doc.body,syncGrid,{attributes:true,attributeFilter:['class']});
  const pagination=$('rm_print_characters_pagination');
  const line=D(root,'r6flex r6worldtitle');const count=el('h3','','全部角色',line);borrow(line,'rm_print_characters_pagination');if(phone)line.append(sort);
  const list=borrow(root,'rm_print_characters_block');
  const bulk=D(null,'c114-bulk-toolbar c155-character-bulk');list.before(bulk);
  // The stock context menu and tag dialog sit outside the drawer; exempt
  // their pointer starts from ST's outside-close without blocking click handlers.
  // BulkEditOverlay inserts its dialog lazily on the first use. A
  // drawer-local capture gate keeps its pointer starts off ST's html listener.
  for(const name of ['mousedown','touchstart'])on(doc,name,e=>{
   if(e.target.closest('#character_context_menu,#bulk_tag_popup'))e.stopPropagation();
  },{capture:true,passive:true});
  el('strong','','批量管理',bulk);
  const status=$('bulkSelectedCount'),feedback=el('span','c155-bulk-count','已选 0 个',bulk);
  feedback.setAttribute('aria-live','polite');feedback.setAttribute('aria-atomic','true');
  btn(bulk,'全选 / 清除',()=>native('bulkSelectAllButton'),'r6flat');
  const actions=btn(bulk,'操作',(_b,e)=>{
   const item=list.querySelector('.character_select:has(.bulk_select_checkbox:checked)');
   if(!item)return;
   const box=actions.getBoundingClientRect(),x=e.clientX||box.left,y=e.clientY||box.bottom;
   item.dispatchEvent(new win.MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:x,clientY:y}));
  },'r6flat');
  btn(bulk,'完成',()=>toggleBulk(),'r6flat');
  const syncBulk=()=>{
   bulk.hidden=!list.classList.contains('bulk_select');
   if(bulk.hidden)return;
   const selected=Number.parseInt(status.textContent,10)||0;
   const label='已选 '+selected+' 个';if(feedback.textContent!==label)feedback.textContent=label;
   actions.disabled=!list.querySelector('.bulk_select_checkbox:checked');
  };
  function toggleBulk(){native('bulkEditButton');syncBulk()}
  syncBulk();watch(list,syncBulk,{attributes:true,attributeFilter:['class']});
  on(list,'click',()=>defer(syncBulk),{capture:true});
  watch(status,syncBulk,{childList:true,subtree:true});
  registerCleanup(()=>{if(list.classList.contains('bulk_select'))native('bulkEditButton')});
  const isFiltered=()=>search.value.trim()||tags.querySelector('.selected,.excluded');
  const isPaginated=()=>pagination.querySelector('li.paginationjs-next:not(.disabled),li.paginationjs-prev:not(.disabled)');
  const updateCount=pageCount=>{
   const {characters,groups}=port.context(),total=characters.length+groups.length;
   if(!isFiltered())count.textContent='全部角色   '+total;
   else if(isPaginated())count.textContent='本页 '+pageCount+'（共 '+total+'）';
   else count.textContent='已筛选 '+pageCount+' / '+total;
  };
  const syncCount=()=>updateCount(many(list,':scope > :is(.character_select,.group_select)').length);
  const decorate=()=>{
   const rows=many(list,':scope > :is(.character_select,.group_select)');
   updateCount(rows.length);
   for(const r of rows){
    const n=r.querySelector('.ch_name');n.title=n.textContent.trim();
    const gid=r.dataset.grid;
    // SillyTavern 1.18 flashes a newly created group using its legacy [grid] selector.
    if(gid)r.setAttribute('grid',gid);
   }
  };
  decorate();watch(list,decorate);
  watch(pagination,syncCount,{childList:true,subtree:true});
  syncFilters();watch(tags,syncFilters,{attributes:true,attributeFilter:['class'],childList:true,subtree:true});
  on(search,'input',()=>defer(syncCount,200));
  on(list,'click',e=>{if(list.classList.contains('bulk_select'))return;const folder=e.target.closest('.bogus_folder_select[tagid]');if(folder){e.preventDefault();e.stopPropagation();const id=folder.getAttribute('tagid');const target=id==='back'?$('rm_characters_block').querySelector('.rm_tag_bogus_drilldown .tag:last-child .tag_remove'):tags.querySelector('.tag[id="'+win.CSS.escape(id)+'"]');if(target){if(id!=='back'&&target.classList.contains('excluded'))native(target);if(id==='back'||!target.classList.contains('selected'))native(target)}return}const group=e.target.closest('.group_select[data-grid]');if(group){e.preventDefault();e.stopPropagation();openGroup(group.dataset.grid);return}const character=e.target.closest('.character_select[data-chid]');if(character){e.preventDefault();e.stopPropagation();openCharacter(Number(character.dataset.chid))}},{capture:true});
 }

 render();
}
