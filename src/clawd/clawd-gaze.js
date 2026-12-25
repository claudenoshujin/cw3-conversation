// Four-direction gaze with the original 70/45px hysteresis. No permanent rAF,
// no geometry sampling while dragging or browsing settings/history.
export function createClawdGaze({win,button,form,listen,allowed,rand=Math.random}){
 let rect=null,measuredAt=-Infinity,lastMove=win.performance.now(),direction='',timer=0,glancing=false,closed=false;
 const now=()=>win.performance.now();
 function paint(next){
   if(direction===next)return;
   direction=next;
   if(next)button.setAttribute('data-cwn-look',next);else button.removeAttribute('data-cwn-look');
 }
 function cancel(){if(timer)win.clearTimeout(timer);timer=0;}
 function arm(){
   if(timer||closed||!allowed()||direction)return;
   timer=win.setTimeout(scan,Math.max(1,8000-(now()-lastMove)));
 }
 function scan(){
   timer=0;if(closed||!allowed()||direction)return;
   if(now()-lastMove<8000){arm();return;}
   glancing=true;paint(rand()<.5?'l':'r');
   timer=win.setTimeout(()=>{
     timer=0;if(!glancing)return;glancing=false;paint('');lastMove=now();arm();
   },900);
 }
 function sync(){
   if(!allowed()){cancel();paint('');glancing=false;return;}
   arm();
 }
 function invalidate(){rect=null;}
 function move(e){
   if(e.pointerType!=='mouse'||e.buttons||!allowed()||closed)return;
   lastMove=now();
   if(glancing){glancing=false;cancel();paint('');}
   // Resize invalidation covers composer changes. The one-second cache also
   // covers a position-only host layout change that does not resize it.
   if(!rect||lastMove-measuredAt>=1000){rect=button.getBoundingClientRect();measuredAt=lastMove;}
   if(!rect.width)return;
   const dx=e.clientX-(rect.left+rect.width/2),dy=e.clientY-(rect.top+rect.height/2);
   const reach=Math.max(Math.abs(dx),Math.abs(dy));
   const next=reach>(direction?45:70)?Math.abs(dx)>=Math.abs(dy)?dx<0?'l':'r':dy<0?'u':'d':'';
   paint(next);
   if(next)cancel();else arm();
 }
 const observer=new win.ResizeObserver(invalidate);observer.observe(form);
 listen(win,'pointermove',move,{passive:true});
 return {sync,invalidate,dispose(){closed=true;cancel();observer.disconnect();paint('');}};
}
