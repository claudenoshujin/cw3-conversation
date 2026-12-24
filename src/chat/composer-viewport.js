/** A measured visual-viewport inset belongs to the active mobile chat/composer only. */
export function mountComposerViewport({doc,win,area,shell,root,lane,listen}){
 const vv=win.visualViewport;
 let tracking=null, release=0, current=0;
 function set(next){
   current=next;
   if(next)shell.style.setProperty('--cwn-ime-inset',next+'px');
   else shell.style.removeProperty('--cwn-ime-inset');
 }
 function measure(){
   if(!tracking)return;
   if(root.dataset.cwnMode!=='mobile'){stop();return;}
   const hidden=win.innerHeight-vv.height;
   set(Math.abs(vv.scale-1)<=0.04&&hidden>=86?Math.max(0,Math.min(420,Math.round(hidden-vv.offsetTop))):0);
   if(doc.activeElement!==area&&!current)stop();
 }
 const queue=()=>lane.request('composer-ime',measure);
 function stop(){tracking?.abort();tracking=null;win.clearTimeout(release);set(0);}
 function enter(){
   if(root.dataset.cwnMode!=='mobile')return;
   win.clearTimeout(release);
   if(!tracking){
     tracking=new AbortController();
     for(const event of ['resize','scroll'])vv.addEventListener(event,queue,{passive:true,signal:tracking.signal});
   }
   queue();
 }
 function leave(){
   if(!tracking)return;
   // A click on a native composer menu can blur the draft before the system IME
   // has left the visual viewport. Recheck, but release only when the measured inset
   // is gone (or this mount/mode ends), not because a deadline elapsed.
   if(current){queue();release=win.setTimeout(queue,450);}else stop();
 }
 listen(area,'focus',enter);listen(area,'blur',leave);
 if(doc.activeElement===area)enter();
 return stop;
}
