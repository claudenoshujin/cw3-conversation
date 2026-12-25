/** Local pet scroll intent: no polling, geometry reads or input interception. */
export const pauseIdleArt=(reading,clip)=>reading&&(!clip||clip==='sleep'||clip==='drowsy');
export function createClawdScroll({win,chat,listen,willPause,notify}){
 let timer=0,active=false,above=false,lastPaused=false,finger=null,closed=false;
 const interactive='button,input,textarea,select,summary,[role=button],[contenteditable=true]';
 const own=e=>e.isTrusted&&!e.defaultPrevented&&!e.target?.closest?.(interactive);
 function update(){
   const paused=active||(above&&willPause());
   if(paused===lastPaused)return;
   lastPaused=paused;notify(paused);
 }
 function release(){timer=0;active=false;update();}
 function hold(){
   if(closed)return;
   if(timer)win.clearTimeout(timer);
   active=true;timer=win.setTimeout(release,220);update();
 }
 listen(chat,'touchstart',e=>{
   if(!own(e)||e.touches.length!==1){finger=null;return;}
   const t=e.touches[0];finger={x:t.clientX,y:t.clientY,id:t.identifier};
   // Pause before the first scroll frame. A tap expires without any scroll.
   hold();
 },{capture:true,passive:true});
 listen(chat,'touchmove',e=>{
   if(!finger||!e.isTrusted||e.defaultPrevented||e.touches.length!==1)return;
   const t=e.touches[0];if(t.identifier!==finger.id)return;
   const dy=Math.abs(t.clientY-finger.y),dx=Math.abs(t.clientX-finger.x);
   if(dy>=4&&dy>=dx)hold();
 },{capture:true,passive:true});
 for(const type of ['touchend','touchcancel'])listen(chat,type,()=>{finger=null;},{capture:true,passive:true});
 listen(chat,'wheel',e=>{if(own(e)&&!e.ctrlKey&&e.deltaY&&Math.abs(e.deltaY)>=Math.abs(e.deltaX))hold();},{capture:true,passive:true});
 listen(chat,'keydown',e=>{if(own(e)&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&['PageUp','PageDown','ArrowUp','ArrowDown','Home','End',' '].includes(e.key))hold();});
 return {
   sample(away,moved=false){
     above=away;
     // Momentum extends only an existing user lease. Reply following does
     // not start a lease and keeps the normal visible generation clips.
     if(active&&moved)hold();
     else update();
   },
   state(){return {paused:lastPaused};},
   dispose(){closed=true;if(timer)win.clearTimeout(timer);timer=0;active=false;finger=null;},
 };
}
