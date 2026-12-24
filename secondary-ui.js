// R154: dedicated presentation for three exact stock secondary surfaces.
const q=(n,s)=>n?.querySelector(s);
const all=(n,s)=>[...(n?.querySelectorAll(s)||[])];
const update=(n,name,value,undo)=>{
 if(!n)return;
 const old=n.getAttribute(name);
 n.setAttribute(name,value);
 undo.push(()=>old===null?n.removeAttribute(name):n.setAttribute(name,old));
};
function text(node,value,undo){
 if(!node)return;
 const old=node.textContent;node.textContent=value;undo.push(()=>node.textContent=old);
}
function localizer(doc) {
 const language=q(doc,'#ui_language_select')?.value||doc.defaultView.localStorage.getItem('language')||doc.documentElement.lang;
 return (zh,en)=>/^zh(?:-|_|$)/i.test(language)?zh:en;
}
function add(doc,parent,tag,cl='',label=''){
 const n=doc.createElement(tag);if(cl)n.className=cl;if(label)n.textContent=label;
 parent.append(n);return n;
}
function loan(doc,n,parent,undo){
 const marker=doc.createComment('CW secondary layout');n.before(marker);parent.append(n);
 undo.push(()=>{if(marker.isConnected)marker.replaceWith(n)});
}
function notePane(doc,win,t){
 const pane=doc.getElementById('floatingPrompt'),bar=q(pane,':scope>.panelControlBar');
 const close=q(bar,':scope>#ANClose'),holder=q(pane,':scope>[name=floatingPromptHolder]');
 const specs=[
  ['chat','本聊天','This chat','extension_floating_prompt','#ANBlockToggle'],
  ['character','角色','Character','extension_floating_chara','#charaANBlockToggle'],
  ['default','默认','Default','extension_floating_default','#defaultANBlockToggle'],
 ];
 const blocks=specs.map(([id,zh,en,field,handle])=>{
  const toggle=q(holder,handle),frame=toggle?.parentElement,content=q(frame,':scope>.inline-drawer-content');
  const input=q(content,'textarea#'+field),tokens=q(content,':scope>.extension_token_counter');
  const intro=q(content,':scope>small'),radios=q(content,':scope>.floating_prompt_radio_group');
  return frame&&content&&input&&tokens&&intro&&radios?{id,zh,en,field,frame,content,input,intro,tokens,radios}:null;
 });
 if(!pane||!bar||!close||!holder||blocks.some(x=>!x))return ()=>{};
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
  update(frame,'aria-labelledby',tab.id,undo);update(frame,'data-c154-an-range',id,undo);
  const edit=add(doc,content,'section','c154-an-editor');own.push(edit);
  const label=add(doc,edit,'label','c154-an-label',id==='character'?t('私密角色注释','Private character note'):t('注释','Note'));label.htmlFor=field;
  loan(doc,input,edit,undo);const meta=add(doc,edit,'div','c154-an-meta');
  loan(doc,tokens,meta,undo);loan(doc,intro,meta,undo);
  if(id==='character'){const originalPrivate=q(frame,'#charaANBlockToggle small');if(originalPrivate)loan(doc,originalPrivate,meta,undo);}
  const group=(className,zh,en)=>{
   const group=add(doc,content,'section','c154-an-group '+className);own.push(group);
   add(doc,group,'h3','c154-an-label',t(zh,en));return group;
  };
  if(id==='character'){
   const behavior=group('','使用方式','Application');
   const enable=q(content,'label[for=extension_use_floating_chara]');if(enable)loan(doc,enable,behavior,undo);
   loan(doc,radios,behavior,undo);
  }else{
   const insertion=group('','插入位置','Insertion position');loan(doc,radios,insertion,undo);
   const cadence=group('','频率与扫描','Frequency and scanning');
   const interval=q(content,id==='chat'?'#extension_floating_interval':'#extension_default_interval')?.parentElement;
   if(interval)loan(doc,interval,cadence,undo);
   if(id==='chat'){
    const next=q(content,'#extension_floating_counter')?.parentElement,scan=q(content,'label[for=extension_floating_allow_wi_scan]');
    if(next)loan(doc,next,cadence,undo);if(scan)loan(doc,scan,cadence,undo);
   }
  }
 });
 let current=0,shown=false,origin=null,raf=0,closing=false;
 function choose(n){
  current=n;
  tabItems.forEach((tab,i)=>{tab.setAttribute('aria-selected',String(i===n));tab.tabIndex=i===n?0:-1;blocks[i].frame.classList.toggle('c154-an-current',i===n)});
  holder.scrollTop=0;
 }
 const fit=()=>{if(shown){
  const viewport=win.visualViewport;
  pane.style.setProperty('--c154-available-height',(viewport?.height||win.innerHeight)+'px');
  pane.style.setProperty('--c154-viewport-top',(viewport?.offsetTop||0)+'px');
 }};
 const view=win.visualViewport;
 view?.addEventListener('resize',fit,{signal:sig});
 view?.addEventListener('scroll',fit,{signal:sig});
 const hide=()=>{if(!closing){closing=true;close.click()}};
 close.addEventListener('keydown',e=>{
  if((e.key===' '||e.key==='Enter')&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
   e.preventDefault();e.stopPropagation();if(!e.repeat)hide();
  }
 },{signal:sig});
 close.addEventListener('click',()=>{closing=true;back.hidden=true;},{signal:sig});
 back.addEventListener('click',hide,{signal:sig});
 tabs.addEventListener('keydown',e=>{
  const next=({ArrowLeft:(current+2)%3,ArrowRight:(current+1)%3,Home:0,End:2})[e.key];
  if(next===undefined)return;e.preventDefault();e.stopPropagation();choose(next);tabItems[next].focus();
 },{signal:sig});
 doc.addEventListener('click',e=>{
  if(!e.target.closest?.('#option_toggle_AN')||shown)return;
  origin=doc.activeElement?.closest?.('#options')?doc.getElementById('options_button'):doc.activeElement;
 },{signal:sig,capture:true});
 doc.addEventListener('keydown',e=>{
  if(!shown||e.defaultPrevented||q(doc,'dialog.popup[open]')||!pane.contains(doc.activeElement))return;
  // Macro completions keep their own Escape/Tab handling.
  const focused=doc.activeElement;
  if(focused.matches('[aria-expanded=true]')||q(doc,'.macro-autocomplete-popup:not([hidden]),.select2-container--open'))return;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();hide();}
  if(e.key==='Tab'){
   const stops=all(pane,'button,a,input,textarea,select,[tabindex]').filter(n=>n.tabIndex>=0&&!n.disabled&&n.getClientRects().length);
   const first=stops[0],last=stops.at(-1);
   if((e.shiftKey&&focused===first)||(!e.shiftKey&&focused===last)){
    e.preventDefault();(e.shiftKey?last:first)?.focus();
   }
  }
 },{signal:sig});
 const sync=()=>{
  const style=win.getComputedStyle(pane);
  const visible=pane.style.display==='flex'&&style.display!=='none'&&style.visibility!=='hidden'&&!(closing&&Number(style.opacity)===0);
  if(visible===shown)return;
  shown=visible;closing=false;pane.toggleAttribute('data-c154-author-note',shown);back.hidden=!shown;
  if(shown){
   choose(0);fit();
   raf=win.requestAnimationFrame(()=>{if(shown&&!pane.contains(doc.activeElement))close.focus({preventScroll:true})});
  }else{
   pane.style.removeProperty('--c154-available-height');pane.style.removeProperty('--c154-viewport-top');
   const target=origin?.isConnected&&origin.getClientRects().length?origin:doc.getElementById('options_button');
   target?.focus({preventScroll:true});origin=null;
  }
 };
 const observer=new win.MutationObserver(sync);observer.observe(pane,{attributes:true,attributeFilter:['style','class','hidden']});sync();
 return ()=>{
  observer.disconnect();life.abort();win.cancelAnimationFrame(raf);pane.removeAttribute('data-c154-author-note');
  pane.style.removeProperty('--c154-available-height');pane.style.removeProperty('--c154-viewport-top');
  for(const block of blocks)block.frame.classList.remove('c154-an-current');
  for(const fn of undo.reverse())fn();for(const node of own)node.remove();
 };
}
function decorateDialog(doc,win,dialog,t){
 if(!dialog.matches('dialog.popup')||dialog.hasAttribute('data-c154-dialog'))return;
 const body=q(dialog,'.popup-body'),content=q(body,':scope>.popup-content'),controls=q(body,':scope>.popup-controls');
 const ok=q(controls,':scope>.popup-button-ok');if(!content||!controls||!ok)return;
 const story=q(content,'textarea.maximized_textarea[data-for="context_story_string"]');
 const library=q(content,':scope>.dataBankAttachments');
 const heading=q(library,':scope>h2'),search=q(library,':scope>div>#attachmentSearch'),sort=q(library,':scope>div>#attachmentSort');
 if(!story&&!(library&&heading&&search&&sort))return;
 const scope=new AbortController(),signal=scope.signal,undo=[];
 const role=story?'story':'library';
 update(dialog,'data-c154-dialog',role,undo);
 update(dialog,'aria-labelledby','c154-secondary-'+role+'-title',undo);
 const fit=()=>dialog.style.setProperty('--c154-available-height',(win.visualViewport?.height||win.innerHeight)+'px');
 win.visualViewport?.addEventListener('resize',fit,{signal});fit();
 if(story){
  const title=add(doc,body,'h2','c154-title',t('故事字符串','Story String'));title.id='c154-secondary-story-title';content.before(title);undo.push(()=>title.remove());
  update(story,'aria-label',t('故事字符串','Story String'),undo);update(story,'spellcheck','false',undo);
  const foot=add(doc,controls,'small','c154-writeback',t('改动会直接写回原输入框。','Changes are written back to the original field.'));
  controls.prepend(foot);undo.push(()=>foot.remove());text(ok,t('完成','Done'),undo);
 }else{
  update(heading,'id','c154-secondary-library-title',undo);
  text(q(heading,'span')||heading,t('资料库','Data Bank'),undo);
  update(search,'placeholder',t('搜索文件','Search files'),undo);update(search,'aria-label',t('搜索文件','Search files'),undo);
  update(sort,'aria-label',t('排序文件','Sort files'),undo);
  update(search.parentElement,'data-c154-library-tools','',undo);
  const support=q(library,':scope>h2+div+div'),description=q(library,':scope>h2+div');
  if(support){
   update(support,'data-c154-library-support','',undo);
   const marker=doc.createComment('CW library help');support.before(marker);
   search.parentElement.after(support);undo.push(()=>marker.replaceWith(support));
  }
  if(description)update(description,'data-c154-library-compat-note','',undo);
  for(const [id,name,en] of [['global','全局','Global'],['character','角色','Character'],['chat','聊天','Chat']]){
   const group=q(library,':scope>.'+id+'AttachmentsBlock'),head=q(group,':scope>h3'),span=q(head,':scope>span');
   if(!head||!span)continue;
   update(group,'data-c154-library-scope',id,undo);text(span,t(name,en),undo);
   const identity=q(group,'.'+id+'AttachmentsName');
   if(identity){update(identity,'data-c154-library-identity','',undo);loan(doc,identity,span,undo);}
  }
  update(library,'data-c154-library-locale',t('zh','en'),undo);
  search.addEventListener('input',()=>library.toggleAttribute('data-c154-has-filter',!!search.value.trim()),{signal});
  undo.push(()=>library.removeAttribute('data-c154-has-filter'));
 }
 let disposed=false;
 const dispose=(closed=false)=>{
  if(disposed)return;
  disposed=true;scope.abort();dialog.style.removeProperty('--c154-available-height');
  for(const fn of undo.reverse())fn();
  if(closed&&library)win.requestAnimationFrame(()=>{
   if(!q(doc,'dialog.popup[open]'))doc.getElementById('extensionsMenuButton')?.focus({preventScroll:true});
  });
 };
 dialog.addEventListener('close',()=>dispose(true),{once:true,signal});
 return dispose;
}
export function mountSecondaryUI(doc){
 const win=doc.defaultView,t=localizer(doc),disposeNote=notePane(doc,win,t);
 const dialogs=new Map();
 const observer=new win.MutationObserver(records=>{
  for(const record of records){
   for(const n of record.addedNodes)if(n.nodeType===1&&n.tagName==='DIALOG'){
    const release=decorateDialog(doc,win,n,t);if(release)dialogs.set(n,release);
   }
   for(const n of record.removedNodes)if(dialogs.has(n)&&!n.isConnected){dialogs.get(n)(true);dialogs.delete(n)}
  }
 });
 observer.observe(doc.body,{childList:true});
 return ()=>{observer.disconnect();disposeNote();for(const release of dialogs.values())release();dialogs.clear()};
}
