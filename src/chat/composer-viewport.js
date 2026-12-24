/** A measured visual-viewport inset belongs to the active mobile chat/composer only. */
export function keyboardInset(layoutHeight, visualHeight, visualTop, scale) {
 if(![layoutHeight,visualHeight,visualTop,scale].every(Number.isFinite)||Math.abs(scale-1)>0.04)return 0;
 const obvious=layoutHeight-visualHeight;
 return obvious>=86?Math.max(0,Math.min(420,Math.round(layoutHeight-visualHeight-visualTop))):0;
}
export function mountComposerViewport({doc,win,area,shell,root,lane}){
 const life=new AbortController(),signal=life.signal, vv=win.visualViewport;
 let tracking=null, release=0, current=0;
 function set(next){
   if(next===current)return;current=next;
   if(next)shell.style.setProperty('--cwn-ime-inset',next+'px');
   else shell.style.removeProperty('--cwn-ime-inset');
 }
 function measure(){
   if(signal.aborted||!tracking)return;
   if(root.dataset.cwnMode!=='mobile'||!shell.contains(area)){stop();return;}
   const next=keyboardInset(win.innerHeight,vv.height,vv.offsetTop,vv.scale);
   set(next);
   if(doc.activeElement!==area&&!next)stop();
 }
 const queue=()=>lane.request('composer-ime',measure);
 function stop(){tracking?.abort();tracking=null;win.clearTimeout(release);release=0;set(0);}
 function enter(){
   if(!vv||root.dataset.cwnMode!=='mobile')return;
   win.clearTimeout(release);release=0;
   if(!tracking){
     tracking=new AbortController();
     for(const event of ['resize','scroll'])vv.addEventListener(event,queue,{passive:true,signal:tracking.signal});
     win.addEventListener('orientationchange',queue,{passive:true,signal:tracking.signal});
   }
   queue();
 }
 function leave(){
   if(!tracking)return;
   win.clearTimeout(release);
   // A click on a native composer menu can blur the draft before the system IME
   // has left the visual viewport. Recheck, but release only when the measured inset
   // is gone (or this mount/mode ends), not because a deadline elapsed.
   if(current){queue();release=win.setTimeout(queue,450);}else stop();
 }
 area.addEventListener('focus',enter,{signal});area.addEventListener('blur',leave,{signal});
 if(doc.activeElement===area)enter();
 return ()=>{life.abort();stop();};
}