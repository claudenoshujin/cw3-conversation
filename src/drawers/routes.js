// Companion commands for host panels. Never reimplement persistence or
// duplicate the form control. An anchor resolves the live node on each visit.
export function hostActions({doc,win,port,panel,go,showNative}){
 function reveal(node){
   showNative();
   for(let p=node.parentElement;p!==panel;p=p.parentElement){
     if(p.tagName==='DETAILS')p.open=true;
     if(p.classList.contains('inline-drawer-content')&&!p.getClientRects().length)p.closest('.inline-drawer')?.querySelector('.inline-drawer-toggle')?.click()
   }
   node.focus({preventScroll:true});
   win.requestAnimationFrame(()=>node.scrollIntoView({block:'center',behavior:'instant'}));
 }
 function scope(kind){
   if(kind==='character'&&port.context().groupId){go('characters');return}
   const n=kind==='character'?doc.getElementById('world_button'):doc.querySelector('#rightNavHolder .chat_lorebook_button');
   // A plain click jumps to a currently attached book. Shift is the host
   // action for choosing or unlinking a book instead, even when one exists.
   n.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,shiftKey:true,view:win}))
 }
 return {scope,reveal}
}
