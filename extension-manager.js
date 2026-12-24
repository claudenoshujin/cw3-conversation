import {nativeExtensionLabels} from './extension-sources.js?v=r189';
// Style only the real host Popup, including the host's replace-on-sort cycles.
export function mountExtensionManager(doc) {
 const tag='data-cwn-ext-manager',root=doc.documentElement;
 const liveLabel=()=>!/^en(?:-|$)/i.test(doc.defaultView.localStorage.getItem('language')||root.lang);
 function decorate(dialog) {
  if(!root.hasAttribute('data-cwn')||dialog.tagName!=='DIALOG'||dialog.hasAttribute(tag))return;
  const sheet=dialog.querySelector('.popup-content>.extensions_info');
  const toolbar=sheet?.querySelector(':scope>.extensions_toolbar');
  const buttons=toolbar?.querySelectorAll(':scope>button');
  if(!sheet||buttons?.length!==3)return;
  dialog.setAttribute(tag,'');
  const title=doc.createElement('h2');title.className='c153-manager-title';title.id='c153-manager-title';
  title.textContent=liveLabel()?'管理扩展':'Manage Extensions';toolbar.prepend(title);
  const priorLabel=dialog.getAttribute('aria-labelledby');dialog.setAttribute('aria-labelledby',title.id);
  buttons.forEach((b,i)=>b.classList.add(['c153-update-all','c153-update-enabled','c153-sort'][i]));
  const groups=[...sheet.children].filter(n=>n.querySelector(':scope>.extension_block')||n.querySelector('.third_party_toolbar'));
  const counts=[],cleanup=[];
  for(const n of sheet.querySelectorAll('.third_party_toolbar > div.menu_button')){
   const oldRole=n.getAttribute('role'),index=n.getAttribute('tabindex');
   if(oldRole!==null)continue;
   n.setAttribute('role','button');n.tabIndex=0;
   const key=e=>{if((e.key===' '||e.key==='Enter')&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();e.stopPropagation();if(!e.repeat)n.click()}};
   n.addEventListener('keydown',key);
   cleanup.push(()=>{n.removeEventListener('keydown',key);n.removeAttribute('role');if(index===null)n.removeAttribute('tabindex');else n.setAttribute('tabindex',index)});
  }
  if(liveLabel())for(const n of sheet.querySelectorAll('.extension_block')){
   const text=n.querySelector('.extension_name'),label=nativeExtensionLabels[n.dataset.name];
   if(!label||!text)continue;
   const old=text.textContent,oldTitle=text.getAttribute('title');text.textContent=label;text.title=old;
   cleanup.push(()=>{text.textContent=old;if(oldTitle===null)text.removeAttribute('title');else text.setAttribute('title',oldTitle)});
  }
  for(const group of groups){
   const heading=group.querySelector(':scope>h3,:scope>div>h3');if(!heading)continue;
   group.classList.add('c153-manager-group');
   const count=doc.createElement('small');count.className='c153-manager-count';
   count.textContent=String(group.querySelectorAll(':scope>.extension_block').length);
   heading.append(count);counts.push(count);
  }
  dialog.cwExtensionManagerCleanup=()=>{
   dialog.removeAttribute(tag);title.remove();cleanup.forEach(fn=>fn());
   if(priorLabel===null)dialog.removeAttribute('aria-labelledby');else dialog.setAttribute('aria-labelledby',priorLabel);
   buttons.forEach((b,i)=>b.classList.remove(['c153-update-all','c153-update-enabled','c153-sort'][i]));
   groups.forEach(x=>x.classList.remove('c153-manager-group'));counts.forEach(x=>x.remove());delete dialog.cwExtensionManagerCleanup;
  };
 }
 // Native SillyTavern/TT Popup.show() appends a dialog directly to body.
 // Scope to direct child additions and the native manage markup; no page-wide selector invalidation.
 const observer=new doc.defaultView.MutationObserver(records=>{
  for(const {addedNodes} of records)for(const n of addedNodes)if(n.nodeType===1&&n.tagName==='DIALOG')decorate(n);
 });
 observer.observe(doc.body,{childList:true});
 return ()=>{observer.disconnect();for(const n of doc.querySelectorAll('dialog['+tag+']'))n.cwExtensionManagerCleanup?.()};
}
