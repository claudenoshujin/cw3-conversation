// Dedicated presentation for three exact stock secondary surfaces.
const q=(n,s)=>n.querySelector(s);
const update=(n,name,value,undo)=>{
 const old=n.getAttribute(name);
 n.setAttribute(name,value);
 undo.push(()=>old===null?n.removeAttribute(name):n.setAttribute(name,old));
};
function text(node,value,undo){
 const old=node.textContent;node.textContent=value;undo.push(()=>node.textContent=old);
}
function localizer(doc) {
 const language=q(doc,'#ui_language_select')?.value||doc.defaultView.localStorage.getItem('language')||doc.documentElement.lang;
 return (zh,en)=>/^zh(?:-|_|$)/i.test(language)?zh:en;
}
function add(doc,parent,tag,cl='',label=''){
 const n=doc.createElement(tag);n.className=cl;n.textContent=label;
 parent.append(n);return n;
}
function loan(doc,n,parent,undo){
 const marker=doc.createComment('CW secondary layout');n.before(marker);parent.append(n);
 undo.push(()=>marker.replaceWith(n));
}
function notePane(doc,win,t){
 const pane=doc.getElementById('floatingPrompt');
 if(!pane)return ()=>{};
 const bar=q(pane,'.panelControlBar');
 const close=q(bar,'#ANClose'),holder=q(pane,'[name=floatingPromptHolder]');
 const blocks=[
  ['chat','本聊天','This chat','extension_floating_prompt'],
  ['character','角色','Character','extension_floating_chara'],
  ['default','默认','Default','extension_floating_default'],
 ].map(([id,zh,en,field])=>{
  const input=doc.getElementById(field),content=input.parentElement;
  return {id,zh,en,field,frame:content.parentElement,content,input,intro:q(content,':scope>small'),
   tokens:q(content,'.extension_token_counter'),radios:q(content,'.floating_prompt_radio_group')};
 });
 const undo=[],life=new AbortController(),sig=life.signal;
 const back=add(doc,doc.body,'div','c154-an-backdrop');back.hidden=true;back.setAttribute('aria-hidden','true');
 const title=add(doc,bar,'h2','c154-title',t('作者注释',"Author's Note"));title.id='c154-author-note-title';bar.prepend(title);
 update(close,'aria-label',t('关闭作者注释','Close author’s note'),undo);
 update(close,'title',t('关闭作者注释','Close author’s note'),undo);
 update(close,'role','button',undo);update(close,'tabindex','0',undo);
 update(pane,'role','dialog',undo);update(pane,'aria-modal','true',undo);update(pane,'aria-labelledby',title.id,undo);
 const tabs=add(doc,pane,'div','c154-an-tabs');holder.before(tabs);
 tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label',t('注释范围','Note scope'));
 const tabItems=[],own=[title,tabs,back];
 blocks.forEach((b,index)=>{
  const {id,zh,en,field,frame,content,input,intro,tokens,radios}=b;
  const tab=add(doc,tabs,'button','c154-an-tab',t(zh,en));tab.type='button';tab.id='c154-an-tab-'+id;
  tab.setAttribute('role','tab');tab.setAttribute('aria-controls','c154-an-block-'+id);
  tabItems.push(tab);
  tab.addEventListener('click',()=>choose(index),{signal:sig});
  update(frame,'role','tabpanel',undo);update(frame,'id','c154-an-block-'+id,undo);
  update(frame,'aria-labelledby',tab.id,undo);
  const edit=add(doc,content,'section','c154-an-editor');own.push(edit);
  const label=add(doc,edit,'label','c154-an-label',id==='character'?t('私密角色注释','Private character note'):t('注释','Note'));label.htmlFor=field;
  loan(doc,input,edit,undo);const meta=add(doc,edit,'div','c154-an-meta');
  loan(doc,tokens,meta,undo);loan(doc,intro,meta,undo);
  if(id==='character')loan(doc,q(frame,'#charaANBlockToggle small'),meta,undo);
  const group=(zh,en)=>{
   const group=add(doc,content,'section','c154-an-group');own.push(group);
   add(doc,group,'h3','c154-an-label',t(zh,en));return group;
  };
  if(id==='character'){
   const behavior=group('使用方式','Application');
   loan(doc,q(content,'label[for=extension_use_floating_chara]'),behavior,undo);
   loan(doc,radios,behavior,undo);
  }else{
   const insertion=group('插入位置','Insertion position');loan(doc,radios,insertion,undo);
   const cadence=group('频率与扫描','Frequency and scanning');
   loan(doc,q(content,id==='chat'?'#extension_floating_interval':'#extension_default_interval').parentElement,cadence,undo);
   if(id==='chat'){
    loan(doc,q(content,'#extension_floating_counter').parentElement,cadence,undo);
    loan(doc,q(content,'label[for=extension_floating_allow_wi_scan]'),cadence,undo);
   }
  }
 });
 let current=0,shown=false,origin=null,raf=0;
 function choose(n){
  current=n;
  tabItems.forEach((tab,i)=>{tab.setAttribute('aria-selected',String(i===n));tab.tabIndex=i===n?0:-1;blocks[i].frame.classList.toggle('c154-an-current',i===n)});
  holder.scrollTop=0;
 }
 const view=win.visualViewport;
 const fit=()=>{if(shown){
  pane.style.setProperty('--c154-available-height',view.height+'px');
  pane.style.setProperty('--c154-viewport-top',view.offsetTop+'px');
 }};
 view.addEventListener('resize',fit,{signal:sig});
 view.addEventListener('scroll',fit,{signal:sig});
 const hide=()=>close.click();
 close.addEventListener('keydown',e=>{
  if((e.key===' '||e.key==='Enter')&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
   e.preventDefault();e.stopPropagation();if(!e.repeat)hide();
  }
 },{signal:sig});
 close.addEventListener('click',()=>{back.hidden=true},{signal:sig});
 back.addEventListener('click',hide,{signal:sig});
 tabs.addEventListener('keydown',e=>{
  const next=({ArrowLeft:(current+2)%3,ArrowRight:(current+1)%3,Home:0,End:2})[e.key];
  if(next===undefined)return;e.preventDefault();e.stopPropagation();choose(next);tabItems[next].focus();
 },{signal:sig});
 doc.addEventListener('click',e=>{
  if(!e.target.closest('#option_toggle_AN')||shown)return;
  origin=doc.activeElement.closest('#options')?doc.getElementById('options_button'):doc.activeElement;
 },{signal:sig,capture:true});
 doc.addEventListener('keydown',e=>{
  if(!shown||e.defaultPrevented||q(doc,'dialog.popup[open]')||!pane.contains(doc.activeElement))return;
  // Macro completions keep their own Escape/Tab handling.
  const focused=doc.activeElement;
  if(focused.matches('[aria-expanded=true]')||q(doc,'.select2-container--open'))return;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();hide();}
  if(e.key==='Tab'){
   const stops=[...pane.querySelectorAll('button,a,input,textarea,select,[tabindex]')].filter(n=>n.tabIndex>=0&&!n.disabled&&n.getClientRects().length);
   const first=stops[0],last=stops.at(-1);
   if((e.shiftKey&&focused===first)||(!e.shiftKey&&focused===last)){
    e.preventDefault();(e.shiftKey?last:first).focus();
   }
  }
 },{signal:sig});
 const sync=()=>{
  const visible=pane.style.display==='flex';
  if(visible===shown)return;
  shown=visible;pane.toggleAttribute('data-c154-author-note',shown);back.hidden=!shown;
  if(shown){
   choose(0);fit();
   raf=win.requestAnimationFrame(()=>{if(shown&&!pane.contains(doc.activeElement))close.focus({preventScroll:true})});
  }else{
   pane.style.removeProperty('--c154-available-height');pane.style.removeProperty('--c154-viewport-top');
   (origin?.getClientRects().length?origin:doc.getElementById('options_button')).focus({preventScroll:true});origin=null;
  }
 };
 const observer=new win.MutationObserver(sync);observer.observe(pane,{attributes:true,attributeFilter:['style']});sync();
 return ()=>{
  observer.disconnect();life.abort();win.cancelAnimationFrame(raf);pane.removeAttribute('data-c154-author-note');
  pane.style.removeProperty('--c154-available-height');pane.style.removeProperty('--c154-viewport-top');
  for(const block of blocks)block.frame.classList.remove('c154-an-current');
  for(const fn of undo.reverse())fn();for(const node of own)node.remove();
 };
}
/** 手机上酒馆不给“附加世界书”套标签框，露出的是原生多选列表；把已选的名字写到外层，由样式画成一行下拉框。 */
function pickedLine(select,t){
 const host=select.parentElement;
 const paint=()=>{host.dataset.cwnPicked=[...select.selectedOptions].filter(o=>o.value).map(o=>o.label).join('、')||t('未选择','None')};
 select.addEventListener('change',paint);paint();
 return closed=>{if(closed)return;select.removeEventListener('change',paint);delete host.dataset.cwnPicked};
}
function decorateDialog(doc,win,dialog,t){
 const extra=q(dialog,'.character_extra_world_info_selector');
 if(extra)return pickedLine(extra,t);
 const story=q(dialog,'textarea.maximized_textarea[data-for="context_story_string"]'),library=q(dialog,'.popup-content>.dataBankAttachments');
 if(!story&&!library)return;
 const scope=new AbortController(),signal=scope.signal,undo=[];
 const role=story?'story':'library';
 update(dialog,'data-c154-dialog',role,undo);
 update(dialog,'aria-labelledby','c154-secondary-'+role+'-title',undo);
 const fit=()=>dialog.style.setProperty('--c154-available-height',win.visualViewport.height+'px');
 win.visualViewport.addEventListener('resize',fit,{signal});fit();undo.push(()=>dialog.style.removeProperty('--c154-available-height'));
 if(story){
  const content=q(dialog,'.popup-content'),controls=q(dialog,'.popup-controls');
  const title=add(doc,content,'h2','c154-title',t('故事字符串','Story String'));title.id='c154-secondary-story-title';content.before(title);undo.push(()=>title.remove());
  update(story,'aria-label',t('故事字符串','Story String'),undo);update(story,'spellcheck','false',undo);
  const foot=add(doc,controls,'small','c154-writeback',t('改动会直接写回原输入框。','Changes are written back to the original field.'));
  controls.prepend(foot);undo.push(()=>foot.remove());text(q(controls,'.popup-button-ok'),t('完成','Done'),undo);
 }else{
  const heading=q(library,'h2'),search=q(library,'#attachmentSearch'),sort=q(library,'#attachmentSort');
  update(heading,'id','c154-secondary-library-title',undo);
  text(q(heading,'span'),t('资料库','Data Bank'),undo);
  update(search,'placeholder',t('搜索文件','Search files'),undo);update(search,'aria-label',t('搜索文件','Search files'),undo);
  update(sort,'aria-label',t('排序文件','Sort files'),undo);
  update(search.parentElement,'data-c154-library-tools','',undo);
  const description=heading.nextElementSibling,support=description.nextElementSibling;
  update(support,'data-c154-library-support','',undo);
  const marker=doc.createComment('CW library help');support.before(marker);
  search.parentElement.after(support);undo.push(()=>marker.replaceWith(support));
  update(description,'data-c154-library-compat-note','',undo);
  for(const [id,name,en] of [['global','全局','Global'],['character','角色','Character'],['chat','聊天','Chat']]){
   const group=q(library,'.'+id+'AttachmentsBlock'),span=q(group,'h3>span');
   update(group,'data-c154-library-scope',id,undo);text(span,t(name,en),undo);
   const identity=q(group,'.'+id+'AttachmentsName');
   if(identity){update(identity,'data-c154-library-identity','',undo);loan(doc,identity,span,undo);}
  }
  update(library,'data-c154-library-locale',t('zh','en'),undo);
  search.addEventListener('input',()=>library.toggleAttribute('data-c154-has-filter',!!search.value.trim()),{signal});
  undo.push(()=>library.removeAttribute('data-c154-has-filter'));
 }
 return closed=>{
  scope.abort();
  if(!closed)for(const fn of undo.reverse())fn();
  else if(library)win.requestAnimationFrame(()=>{
   if(!q(doc,'dialog.popup[open]'))doc.getElementById('extensionsMenuButton')?.focus({preventScroll:true});
  });
 };
}
export function mountSecondaryUI(doc){
 const win=doc.defaultView,t=localizer(doc),disposeNote=notePane(doc,win,t);
 const dialogs=new Map();
 const observer=new win.MutationObserver(records=>{
  for(const record of records){
   for(const n of record.addedNodes)if(n.nodeType===1&&n.matches('dialog.popup')){
    const release=decorateDialog(doc,win,n,t);if(release)dialogs.set(n,release);
   }
   for(const n of record.removedNodes)if(dialogs.has(n)){dialogs.get(n)(true);dialogs.delete(n)}
  }
 });
 observer.observe(doc.body,{childList:true});
 for(const n of doc.body.children)if(n.nodeType===1&&n.matches('dialog.popup')){
  const release=decorateDialog(doc,win,n,t);if(release)dialogs.set(n,release);
 }
 return ()=>{observer.disconnect();disposeNote();for(const release of dialogs.values())release()};
}
