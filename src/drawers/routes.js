import {resolveExtensionSource} from '../host/extension-sources.js';
// Companion commands for host panels. Never reimplement persistence or
// duplicate the form control. An anchor resolves the live node on each visit.
export function hostActions({doc,win,port,key,panel,go,showNative=()=>{},close=()=>{},presentPlugin}){
 const ctx=()=>win.SillyTavern.getContext();
 const id=x=>doc.getElementById(x),find=s=>doc.querySelector(s);
 const when=fn=>win.requestAnimationFrame(()=>{if(panel.isConnected&&panel.classList.contains('openDrawer'))fn()});
 function reveal(node,action='focus'){
   if(!node)return false;showNative();
   for(let p=node.parentElement;p&&p!==panel;p=p.parentElement){
     if(p.tagName==='DETAILS')p.open=true;
     if(p.classList.contains('inline-drawer-content')&&!p.getClientRects().length)p.closest('.inline-drawer')?.querySelector('.inline-drawer-toggle')?.click()
   }
   if(action==='click')node.click();
   if(action==='picker'&&node.classList.contains('select2-hidden-accessible')&&win.jQuery?.fn.select2)win.jQuery(node).select2('open');
   if(action==='focus'||action==='picker'&&!node.classList.contains('select2-hidden-accessible'))node.focus({preventScroll:true});
   when(()=>node.isConnected&&node.scrollIntoView({block:'center',behavior:'instant'}));return true
 }

 function plugin(name,label){
   if(presentPlugin?.(name))return true;
   if(name==='third-party/cw3-conversation'){
     const n=find('.cwn-local-settings');showNative();if(n){n.open=true;when(()=>n.scrollIntoView({block:'start'}));return true}return false
   }
   // The stock view can still open an exact, named component; never open the total manager as a fallback.
   if(!name)return false;
   const source=resolveExtensionSource(doc,panel,{id:name,third:name.startsWith('third-party/'),sourceName:label});
   const trigger=source.node?.matches('.inline-drawer-toggle')?source.node:
    source.node?.querySelector('.inline-drawer-toggle');
   if(!trigger)return false;
   const contents=trigger.closest('.inline-drawer')?.querySelector(':scope>.inline-drawer-content');
   return reveal(trigger,contents&&win.getComputedStyle(contents).display==='none'?'click':'focus');
 }
 function scope(kind){
   if(kind==='global')return reveal(id('world_info'),'picker');
   if(kind==='activation')return reveal(id('world_info_depth'));
   if(kind==='character'&&ctx().groupId){go('characters');return true}
   const n=kind==='character'?id('world_button'):find('#rightNavHolder .chat_lorebook_button')||find('.chat_lorebook_button');
   if(!n)return false;
   // A plain click jumps to a currently attached book. Shift is the host
   // action for choosing or unlinking a book instead, even when one exists.
   n.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,shiftKey:true,view:win}));return true
 }
 return {plugin,scope,reveal}
}