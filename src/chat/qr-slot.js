/** Stock and plugin-owned QR controls are never cloned; only their own slot is sized. */
export function attachQrSlot({win,doc,form,lane,state}){
 const shell=doc.getElementById('form_sheld');if(!shell)return ()=>{};
 const life=new AbortController(),active=life.signal,narrow=win.matchMedia('(max-width:700px)');
 const compact=win.matchMedia('(max-width:700px) and (max-height:500px) and (orientation:landscape)');
 const plug=()=>{const q=win.quickReplyMenu;return typeof q?.applyWhitelistDOMChanges==='function'&&typeof q?.observeBarMutations==='function'?q:null;};
 const pending=':is([id^="script_container_"],.qr--buttons:has(>.qr--button>.qr--button-label)):not(.qrq-whitelisted-original,.qrq-hidden-by-plugin,.qrq-mixed-content,.qrq-wrapper-visible)';
 const toggle=doc.createElement('button');toggle.type='button';toggle.className='cwn-qr-fold';toggle.textContent='QR ▾';toggle.setAttribute('aria-label','快捷栏');toggle.setAttribute('aria-controls','qr--bar');
 let qr=null,inert=null,closed=false;
 function unstash(){
   if(!inert)return;
   if(inert.hasAttribute('data-cwn-qr-inert')){inert.removeAttribute('inert');inert.removeAttribute('data-cwn-qr-inert');}
   inert=null;
 }
 function setSize(value){
   if(shell.style.getPropertyValue('--cwn-qr-space')===value)return;
   if(value)shell.style.setProperty('--cwn-qr-space',value);else shell.style.removeProperty('--cwn-qr-space');
   shell.toggleAttribute('data-cwn-qr',Boolean(value));
 }
 function size(){
   if(active.aborted)return;
   const height=!closed&&qr?.isConnected&&!qr.classList.contains('displayNone')?qr.getBoundingClientRect().height:0;
   setSize(height>0?Math.ceil(height+11)+'px':'');
 }
 function render(){
   if(active.aborted)return;
   const inline=!!qr&&!!plug()&&doc.body.classList.contains('qra-enabled')&&!!doc.getElementById('qrq-auto-shrink-style-tag')?form.querySelector('#leftSendForm'):null;
   const shortKey=compact.matches&&doc.activeElement===form.querySelector('#send_textarea');
   if(!inline){
     closed=false;unstash();toggle.remove();form.removeAttribute('data-cwn-qr-fold');lane.request('qr-slot',size);return;
   }
   if(toggle.parentElement!==inline)inline.append(toggle);
   if(toggle.hidden!==shortKey)toggle.hidden=shortKey;
   const expanded=state.open&&!shortKey;closed=!expanded;
   if(form.dataset.cwnQrFold!==(closed?'closed':'open'))form.dataset.cwnQrFold=closed?'closed':'open';
   if(toggle.getAttribute('aria-expanded')!==String(expanded))toggle.setAttribute('aria-expanded',String(expanded));
   if(inert!==qr||expanded)unstash();
   if(closed&&!qr.hasAttribute('inert')){qr.setAttribute('inert','');qr.setAttribute('data-cwn-qr-inert','');inert=qr;}
   if(closed)setSize('');else lane.request('qr-slot',size);
 }
 function classify(){
   if(active.aborted||!qr||!narrow.matches||!doc.body.classList.contains('qra-enabled')||!qr.querySelector(pending))return;
   const api=plug();if(!api)return;
   try{api.applyWhitelistDOMChanges();}catch{}
   // Layout is scheduled separately; native class mutations in this callback never force a geometry read here.
   lane.request('qr-slot',size);
 }
 const resize=new win.ResizeObserver(()=>lane.request('qr-slot',size));
 const qrChildren=new win.MutationObserver(records=>{
   if(records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches(pending)||n.querySelector(pending)))))lane.request('qr-plugin-classify',classify);
 });
 function bind(){
   const next=form.querySelector(':scope > #qr--bar');
   if(qr===next){render();return;}
   unstash();resize.disconnect();qrChildren.disconnect();qr=next;
   if(qr){resize.observe(qr);qrChildren.observe(qr,{childList:true,subtree:true});lane.request('qr-plugin-classify',classify);}
   render();
 }
 function maybeBinding(records){
   const changed=records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&n.matches('#qr--bar,#leftSendForm,#nonQRFormItems')));
   if(changed)lane.request('qr-shell-bind',bind);
 }
 const mount=new win.MutationObserver(maybeBinding);
 mount.observe(form,{childList:true});
 const inner=form.querySelector('#nonQRFormItems');if(inner)mount.observe(inner,{childList:true});
 const styles=new win.MutationObserver(records=>{
   if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.id==='qrq-auto-shrink-style-tag')))lane.request('qr-shell-bind',bind);
 });
 styles.observe(doc.head,{childList:true});
 toggle.addEventListener('click',()=>{state.open=!state.open;state.choice=state.open;render();},{signal:active});
 for(const m of [narrow,compact])m.addEventListener('change',render,{signal:active});
 form.addEventListener('pointerdown',e=>{
   if(e.isTrusted&&e.target.id==='send_textarea'&&state.choice===null&&!compact.matches&&toggle.isConnected){state.open=true;render();}
 },{signal:active});
 for(const kind of ['focusin','focusout'])form.addEventListener(kind,()=>{if(compact.matches)lane.request('qr-keyboard',render);},{signal:active});
 bind();
 return ()=>{life.abort();mount.disconnect();styles.disconnect();qrChildren.disconnect();resize.disconnect();unstash();toggle.remove();form.removeAttribute('data-cwn-qr-fold');setSize('');};
}
