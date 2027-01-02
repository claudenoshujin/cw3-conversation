import {nativeExtensionLabels} from '../host/extension-sources.js';
// Style only the real host Popup, including the host's replace-on-sort cycles.
export function mountExtensionManager(doc) {
 const tag='data-cwn-ext-manager',liveLabel=()=>!/^en(?:-|$)/i.test(doc.defaultView.localStorage.getItem('language')||doc.documentElement.lang);
 let cleanup=[];
 function decorate(dialog) {
  const sheet=dialog.querySelector('.popup-content>.extensions_info');
  if(!sheet)return;
  const toolbar=sheet.querySelector('.extensions_toolbar'),buttons=[...toolbar.querySelectorAll('button')];
  dialog.setAttribute(tag,'');
  const title=doc.createElement('h2');title.className='c153-manager-title';title.id='c153-manager-title';
  title.textContent=liveLabel()?'管理扩展':'Manage Extensions';toolbar.prepend(title);
  dialog.setAttribute('aria-labelledby',title.id);
  buttons.forEach((b,i)=>b.classList.add(['c153-update-all','c153-update-enabled','c153-sort'][i]));
  cleanup=[()=>{
   dialog.removeAttribute(tag);dialog.removeAttribute('aria-labelledby');title.remove();
   buttons.forEach(b=>b.classList.remove('c153-update-all','c153-update-enabled','c153-sort'));
  }];
  for(const n of sheet.querySelectorAll('.third_party_toolbar > div.menu_button')){
   const key=e=>{if((e.key===' '||e.key==='Enter')&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();e.stopPropagation();if(!e.repeat)n.click()}};
   n.addEventListener('keydown',key);
   cleanup.push(()=>n.removeEventListener('keydown',key));
  }
  if(liveLabel())for(const n of sheet.querySelectorAll('.extension_block')){
   const text=n.querySelector('.extension_name'),label=nativeExtensionLabels[n.dataset.name];
   if(!label)continue;
   const old=text.textContent;text.textContent=label;text.title=old;
   cleanup.push(()=>{text.textContent=old;text.removeAttribute('title')});
  }
  for(const group of sheet.children){
   if(!group.querySelector(':scope>.extension_block,.third_party_toolbar'))continue;
   group.classList.add('c153-manager-group');
   const count=doc.createElement('small');count.className='c153-manager-count';
   count.textContent=String(group.querySelectorAll(':scope>.extension_block').length);
   group.querySelector('h3').append(count);
   cleanup.push(()=>{group.classList.remove('c153-manager-group');count.remove()});
  }
 }
 // Native SillyTavern/TT Popup.show() appends a dialog directly to body.
 // Scope to direct child additions and the native manage markup; no page-wide selector invalidation.
 const observer=new doc.defaultView.MutationObserver(records=>{
  for(const {addedNodes} of records)for(const n of addedNodes)if(n.nodeType===1&&n.tagName==='DIALOG')decorate(n);
 });
 observer.observe(doc.body,{childList:true});
 for(const n of doc.body.children)if(n.nodeType===1&&n.tagName==='DIALOG')decorate(n);
 return ()=>{observer.disconnect();cleanup.forEach(fn=>fn())};
}
