// Keep the mask and focus scope local. A document-modal showModal() toggles
// inertness for the entire chat; a manual popover is a top-layer surface
// without reclassifying the 400 mounted rows. Old engines keep native modal.
export function mountFloorLayer({doc,win,pane,dismiss,close,signal}){
 const layer=doc.createElement('div');
 const on=(target,type,fn,options={})=>target.addEventListener(type,fn,{signal,...options});
 // Without a CloseWatcher, keep the native system-dismiss/back behavior.
 if(typeof layer.showPopover==='function'&&typeof win.CloseWatcher==='function'){
   const mask=doc.createElement('div');mask.className='cwn-floor-mask';mask.setAttribute('aria-hidden','true');
   layer.className='cwn-floor-layer';layer.setAttribute('popover','manual');
   pane.setAttribute('aria-modal','true');pane.open=true;
   layer.append(mask,pane);doc.body.append(layer);
   let shown=false,watcher;
   try{watcher=new win.CloseWatcher();layer.showPopover();shown=true;}
   catch{watcher?.destroy();layer.remove();pane.open=false;}
   if(shown){
     let lastFocus=dismiss;
     const focus=node=>node.focus({preventScroll:true});
     const externalModal=node=>node?.closest?.('dialog:modal')&&!pane.contains(node);
     on(mask,'click',()=>close(true));
     on(win,'focusin',e=>{
       if(pane.contains(e.target)){lastFocus=e.target;return;}
       if(externalModal(e.target))return;
       focus(lastFocus.isConnected&&!lastFocus.hidden?lastFocus:dismiss);
     },{capture:true});
     on(win,'keydown',e=>{
       if(e.defaultPrevented||e.isComposing||externalModal(e.target))return;
       if(e.key==='Escape'){
         e.preventDefault();e.stopImmediatePropagation();close(true);return;
       }
       if(e.key!=='Tab')return;
       const stops=[...pane.querySelectorAll('button:not([disabled]),input:not([disabled])')].filter(b=>!b.hidden);
       const first=stops[0]||dismiss,last=stops.at(-1)||dismiss;
       const active=doc.activeElement;
       if(!pane.contains(active)||active===(e.shiftKey?first:last)){
         e.preventDefault();e.stopImmediatePropagation();focus(e.shiftKey?last:first);
       }
     },{capture:true});
     on(layer,'keydown',e=>e.stopPropagation());
     // A backdrop swipe must not reach the host's edge-swipe navigation.
     for(const type of ['touchstart','touchend','touchmove','wheel']){
       on(layer,type,e=>e.stopPropagation(),{passive:true});
     }
     on(watcher,'close',()=>close(true));
     signal.addEventListener('abort',()=>watcher.destroy(),{once:true});
     if(doc.activeElement!==dismiss)focus(dismiss);
     return ()=>{layer.remove();};
   }
 }
 pane.removeAttribute('aria-modal');doc.body.append(pane);pane.showModal();
 on(pane,'cancel',e=>{e.preventDefault();close(true);});
 on(pane,'click',e=>{if(e.target===pane)close(true);});
 return ()=>{pane.close();pane.remove();};
}
