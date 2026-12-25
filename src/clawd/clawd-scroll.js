/** Local pet scroll intent: no polling, geometry reads or input interception. */
export const pauseIdleArt=(reading,clip)=>reading&&(!clip||clip==='sleep'||clip==='drowsy');
const LEASE=220; // ms

export function createClawdScroll({win,chat,listen,willHide,notify}){
 // 手势只登记意图，页面真的动了才算滚动；到底后继续往下滑，Clawd 不会再缩一次。
 let timer=0,intent=-Infinity,active=false,above=false,lastHidden=false,lastPaused=false,finger=null,closed=false;
 const interactive='button,input,textarea,select,summary,[role=button],[contenteditable=true]';
 const own=e=>e.isTrusted&&!e.defaultPrevented&&!e.target?.closest?.(interactive);
 function update(){
   const hidden=above&&willHide(),paused=hidden||active;
   if(hidden===lastHidden&&paused===lastPaused)return;
   lastHidden=hidden;lastPaused=paused;notify(paused,hidden);
 }
 function release(){timer=0;active=false;update();}
 const mark=()=>{intent=win.performance.now();};
 function hold(){
   if(timer)win.clearTimeout(timer);
   active=true;timer=win.setTimeout(release,LEASE);update();
 }
 listen(chat,'touchstart',e=>{
   if(!own(e)||e.touches.length!==1){finger=null;return;}
   const t=e.touches[0];finger={x:t.clientX,y:t.clientY,id:t.identifier};
   mark();
 },{capture:true,passive:true});
 listen(chat,'touchmove',e=>{
   if(!finger||!e.isTrusted||e.defaultPrevented||e.touches.length!==1)return;
   const t=e.touches[0];if(t.identifier!==finger.id)return;
   const dy=Math.abs(t.clientY-finger.y),dx=Math.abs(t.clientX-finger.x);
   if(dy>=4&&dy>=dx)mark();
 },{capture:true,passive:true});
 for(const type of ['touchend','touchcancel'])listen(chat,type,()=>{finger=null;},{capture:true,passive:true});
 listen(chat,'wheel',e=>{if(own(e)&&!e.ctrlKey&&e.deltaY&&Math.abs(e.deltaY)>=Math.abs(e.deltaX))mark();},{capture:true,passive:true});
 listen(chat,'keydown',e=>{if(own(e)&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&['PageUp','PageDown','ArrowUp','ArrowDown','Home','End',' '].includes(e.key))mark();});
 return {
   sample(away,moved=false){
     if(closed)return;
     above=away;
     // Only movement right after user input starts a lease; momentum extends it.
     // Reply following does not, so the normal generation clips stay visible.
     if(moved&&(active||win.performance.now()-intent<LEASE))hold();
     else update();
   },
   update,
   state(){return {paused:lastPaused,hidden:lastHidden};},
   dispose(){closed=true;if(timer)win.clearTimeout(timer);timer=0;active=false;finger=null;},
 };
}
