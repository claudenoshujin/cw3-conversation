/** Optional clock. No active timers or browser nodes unless starts with opt-in. */
export function makeGenerationClock({doc,win,port}){
 let start=null, tick=0, linger=0, badge=null, off=[];
 const elapsed=()=>((win.performance.now()-start)/1000).toFixed(1)+'s';
 function remove(){win.clearTimeout(tick);win.clearTimeout(linger);start=null;badge?.remove();badge=null;}
 function refresh(){
   badge.textContent=elapsed();
   tick=win.setTimeout(refresh,200);
 }
 function open(type,_,dry){
   if(dry||['quiet','impersonate'].includes(type))return;
   remove();start=win.performance.now();badge=doc.createElement('output');
   badge.className='cwn-generation-clock';badge.setAttribute('aria-hidden','true');
   doc.body.append(badge);refresh();
 }
 function finish(){
   if(start===null)return;
   win.clearTimeout(tick);
   badge.textContent='用时 '+elapsed();badge.setAttribute('data-done','');
   start=null;linger=win.setTimeout(remove,4000);
 }
 function setting(on){
   off.forEach(fn=>fn());off=[];remove();
   if(on)off=[
     port.subscribe(['GENERATION_STARTED'],open),
     port.subscribe(['GENERATION_STOPPED','GENERATION_ENDED'],finish),
     port.subscribe(['CHAT_CHANGED'],remove),
   ];
 }
 return {setting,dispose:()=>setting(false)};
}
