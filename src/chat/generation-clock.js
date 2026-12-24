/** Optional clock. No active timers or browser nodes unless starts with opt-in. */
export function makeGenerationClock({doc,win,port}){
 let start=null, tick=0, linger=0, badge=null, off=[], enabled=false;
 const serverClock=()=>win.performance.now();
 function remove(){win.clearTimeout(tick);win.clearTimeout(linger);tick=linger=0;start=null;badge?.remove();badge=null;}
 function refresh(){
   if(start===null||!badge)return;
   const age=serverClock()-start, next=(age/1000).toFixed(1)+'s';
   if(badge.textContent!==next)badge.textContent=next;
   tick=win.setTimeout(refresh,Math.max(50,200-age%200));
 }
 function open(type,_,dry){
   if(dry===true||['quiet','impersonate'].includes(type))return;
   remove();start=serverClock();badge=doc.createElement('output');
   badge.className='cwn-generation-clock';badge.setAttribute('aria-hidden','true');
   doc.body.append(badge);refresh();
 }
 function finish(){
   if(start===null||!badge)return;
   win.clearTimeout(tick);tick=0;
   badge.textContent='用时 '+((serverClock()-start)/1000).toFixed(1)+'s';badge.setAttribute('data-done','');
   start=null;linger=win.setTimeout(remove,4000);
 }
 function setting(on){
   if(on===enabled)return;
   enabled=on;off.forEach(fn=>fn());off=[];remove();
   if(on)off=[
     port.subscribe(['GENERATION_STARTED'],open),
     port.subscribe(['GENERATION_STOPPED','GENERATION_ENDED'],finish),
     port.subscribe(['CHAT_CHANGED'],remove),
   ];
 }
 return {setting,dispose(){setting(false);remove();}};
}
