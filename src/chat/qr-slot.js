import { createQrDrawer } from './qr-drawer.js';
import { createQrPopout } from './qr-popout.js';

export function attachQrSlot({win,doc,form,lane}){
 const shell=doc.getElementById('form_sheld'),textarea=doc.getElementById('send_textarea');
 const leftForm=form.querySelector('#leftSendForm');
 const life=new AbortController(),active=life.signal,narrow=win.matchMedia('(max-width:700px)');
 const drawer=createQrDrawer({win,doc,form,signal:active});
 const popout=createQrPopout({win,doc,signal:active});
 const compact=win.matchMedia('(max-width:700px) and (max-height:500px) and (orientation:landscape)');
 // QR 助手还没分类过的按钮：等它自己处理要 200 毫秒，窄屏上会先闪出来。
 const pending=':is([id^="script_container_"],.qr--buttons:has(>.qr--button>.qr--button-label)):not(.qrq-whitelisted-original,.qrq-hidden-by-plugin,.qrq-mixed-content,.qrq-wrapper-visible)';
 const toggle=doc.createElement('button');toggle.type='button';toggle.className='cwn-qr-fold';toggle.textContent='QR ▾';toggle.setAttribute('aria-label','快捷栏');toggle.setAttribute('aria-controls','qr--bar');
 let qr=null,open=null,closed=false;
 const resize=new win.ResizeObserver(()=>lane.request('qr-slot',size));
 function size(){
   const height=!closed&&!form.hasAttribute('data-cwn-drawer')&&qr?.getBoundingClientRect().height||0;
   shell.toggleAttribute('data-cwn-qr',height>0);
   if(height)shell.style.setProperty('--cwn-qr-space',Math.ceil(height+11)+'px');else shell.style.removeProperty('--cwn-qr-space');
 }
 function render(){
   const plugin=qr&&doc.body.classList.contains('qra-enabled');
   drawer.sync(plugin ? null : qr);
   const rocket=form.isConnected?doc.getElementById('quick-reply-rocket-button'):form.querySelector('#quick-reply-rocket-button');
   if(!plugin||!doc.getElementById('qrq-auto-shrink-style-tag')||rocket&&form.contains(rocket)){
     closed=false;toggle.remove();form.removeAttribute('data-cwn-qr-fold');
   }else{
     if(!toggle.isConnected)(leftForm||form.querySelector('#leftSendForm'))?.append(toggle);
     toggle.hidden=compact.matches&&doc.activeElement===textarea;
     closed=!open||toggle.hidden;
     form.dataset.cwnQrFold=closed?'closed':'open';
     toggle.setAttribute('aria-expanded',String(!closed));
   }
   lane.request('qr-slot',size);
 }
 function classify(){
   if(narrow.matches&&doc.body.classList.contains('qra-enabled')&&qr?.querySelector(pending))win.quickReplyMenu?.applyWhitelistDOMChanges?.();
 }
 const qrChildren=new win.MutationObserver(records=>{
   if(records.every(r=>drawer.head.contains(r.target)))return;
   if(doc.body.classList.contains('qra-enabled')){
     if(records.some(r=>r.type==='childList'))lane.request('qr-plugin-classify',classify);
   }else lane.request('qr-render',render);
 });
 // 酒馆会记住浮窗位置，窗口移出视口时仍可从输入栏收回。
 const restore=doc.createElement('button');
 restore.type='button';
 restore.className='cwn-qr-restore';
 restore.textContent='收回快捷回复';
 restore.addEventListener('click',()=>doc.querySelector('#qr--popout .qr--close')?.click(),{signal:active});
 function bind(){
   const popoutNode=doc.getElementById('qr--popout');
   const floating=!!popoutNode?.querySelector('.qr--close');
   popout.sync(floating?popoutNode:null);
   if(floating&&!restore.isConnected)(leftForm||form.querySelector('#leftSendForm'))?.after(restore);
   if(!floating)restore.remove();
   let next=null;
   for(const c of form.children)if(c.id==='qr--bar'){next=c;break;}
   if(qr===next)return;
   resize.disconnect();qrChildren.disconnect();qr=next;
   if(qr){resize.observe(qr);qrChildren.observe(qr,{childList:true,subtree:true,characterData:true,attributeFilter:['hidden','class','style']});lane.request('qr-plugin-classify',classify);}
   render();
 }
 const touchesQr=records=>!Array.isArray(records)||!records.length||records.some(r=>{
   for(const n of r.addedNodes||[])if(n.id==='qr--bar'||n.id==='qr--popout')return true;
   for(const n of r.removedNodes||[])if(n.id==='qr--bar'||n.id==='qr--popout')return true;
   return false;
 });
 const mount=new win.MutationObserver(records=>{if(touchesQr(records))bind();});
 mount.observe(form,{childList:true});
 mount.observe(doc.body,{childList:true});
 active.addEventListener('abort',()=>restore.remove());
 const styles=new win.MutationObserver(records=>{
   if(!qr)return;
   const enabled=doc.body.classList.contains('qra-enabled');
   if(enabled||records.some(r=>r.target===doc.body&&r.oldValue?.split(/\s+/).includes('qra-enabled')))lane.request('qr-render',render);
 });
 styles.observe(doc.head,{childList:true});
 styles.observe(doc.body,{attributeFilter:['class'],attributeOldValue:true});
 const rightForm=form.querySelector('#rightSendForm');
 if(rightForm)styles.observe(rightForm,{childList:true});
 life.signal.addEventListener('abort',drawer.detach);
 toggle.addEventListener('click',()=>{open=!open;render();},{signal:active});
 for(const m of [narrow,compact])m.addEventListener('change',render,{signal:active});
 textarea.addEventListener('pointerdown',()=>{
   if(open===null&&!compact.matches&&toggle.isConnected){open=true;render();}
 },{signal:active});
 for(const kind of ['focusin','focusout'])textarea.addEventListener(kind,()=>{if(compact.matches)lane.request('qr-render',render);},{signal:active});
 bind();
 return ()=>{life.abort();mount.disconnect();styles.disconnect();qrChildren.disconnect();resize.disconnect();toggle.remove();form.removeAttribute('data-cwn-qr-fold');shell.removeAttribute('data-cwn-qr');shell.style.removeProperty('--cwn-qr-space');};
}
