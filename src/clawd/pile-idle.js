/** Owned, event-deadline choreography. No DOM reads, global sampling or idle polling. */
export function createPileIdle({ids,clock,rand=Math.random,visual,choose,step,arrive,persist,disturb,descend,climb,carrier,ready,puff}){
 const actors=new Map(ids.map(id=>[id,{pose:'crouch',eyes:'shut',face:0,mode:'sleep',rev:0}]));
 const held=new Set();
 const jobs=new Map();let active=false,wakeTimer=null;
 const now=()=>clock.now();
 const range=(lo,hi)=>Math.floor(lo+(hi-lo)*rand());
 const sign=()=>rand()<.5?-1:1;
 function arm(){
   if(wakeTimer!==null)clock.cancel(wakeTimer);
   wakeTimer=null;if(!active||!jobs.size)return;
   const until=Math.min(...[...jobs.values()].map(j=>j.due));
   wakeTimer=clock.after(()=>{wakeTimer=null;const t=now();
     for(const [key,job] of [...jobs]){
       if(jobs.get(key)!==job||job.due>t)continue;
       jobs.delete(key);if(!job.id||job.rev===actors.get(job.id).rev)job.run();
     }
     arm();
   },Math.max(0,until-now()));
 }
 function later(id,kind,delay,run){
   if(!active||held.has(id))return;jobs.set(id+':'+kind,{id,rev:actors.get(id).rev,due:now()+delay,run});arm();
 }
 function state(id,patch){Object.assign(actors.get(id),patch);visual(id,actors.get(id));}
 function invalidate(id){actors.get(id).rev++;for(const [key,j] of jobs)if(j.id===id)jobs.delete(key);arm();}
 function schedulePuff(){
   if(!puff||!active)return;
   jobs.set('puff',{due:now()+5000,run(){
     if(ready()){
       const free=ids.filter(id=>!held.has(id)&&actors.get(id).mode==='sleep'&&!carrier(id));
       if(free.length)puff(free[range(0,free.length)]);
     }
     schedulePuff();
   }});
   arm();
 }
 function sleep(id,first=false){
   invalidate(id);state(id,{pose:'crouch',eyes:'shut',face:0,mode:'sleep'});
   later(id,'mode',first?range(3000,20000):range(12000,40000),()=>wake(id));
 }
 function blink(id,count){
   if(!count)return;
   later(id,'blink',range(1200,2600),()=>{
     state(id,{eyes:'shut'});
     later(id,'blink',140,()=>{state(id,{eyes:'open'});blink(id,count-1);});
   });
 }
 function doze(id){
   invalidate(id);state(id,{eyes:'half',mode:'sit'});
   later(id,'mode',900,()=>sleep(id));
 }
 function wake(id){
   if(!ready())return sleep(id,true);
   state(id,{eyes:'half',mode:'sit'});
   later(id,'eyes',700,()=>{state(id,{eyes:'open'});blink(id,3);});
   later(id,'mode',range(1200,2500),()=>stroll(id));
 }
 function stroll(id){
   invalidate(id);
   const move=carrier(id)?'stay':descend(id);
   if(move==='stay'){state(id,{eyes:'open',face:0,mode:'sit'});blink(id,3);later(id,'mode',range(5000,9000),()=>doze(id));return;}
   if(move==='defer'){later(id,'mode',1500,()=>stroll(id));return;}
   if(move==='none'){doze(id);return;}
   if(move==='hop'){state(id,{pose:'stand',eyes:'open',face:0,mode:'sit'});later(id,'mode',700,()=>wander(id,range(2,5)));return;}
   wander(id,range(2,5));
 }
 function wander(id,left){
   invalidate(id);
   if(left<=0){climb(id);state(id,{pose:'crouch',mode:'sit',face:0});persist();later(id,'mode',range(1200,2500),()=>doze(id));return;}
   const target=choose(id,()=>sign()*range(30,101));
   if(!target){pause(id,0);return;}
   state(id,{eyes:'open',face:target.direction,mode:'walk'});
   const standing=actors.get(id).pose==='stand';
   if(!standing)later(id,'stand',300,()=>state(id,{pose:'stand'}));
   later(id,'mode',standing?300:650,()=>walk(id,target,left,0));
 }
 function walk(id,target,left,n){
   const movement=step(id,target);
   if(movement.kind!=='step'){
     if(movement.hit)disturb(movement.hit);
     arrive(id,movement);state(id,{pose:'stand',face:0});
     later(id,'mode',movement.kind==='blocked'?750:600,()=>pause(id,left-1));return;
   }
   state(id,{pose:n%2?'walkB':'walkA'});
   later(id,'mode',160,()=>walk(id,target,left,n+1));
 }
 function pause(id,left){
   invalidate(id);state(id,{pose:'stand',eyes:'open',mode:'sit',face:0});blink(id,2);
   if(rand()<.5){
     const face=sign();later(id,'look',range(500,1200),()=>{state(id,{face});later(id,'look',range(900,1200),()=>state(id,{face:0}));});
   }
   later(id,'mode',range(1500,4000),()=>wander(id,left));
 }
 return {
   start(){if(active)return;active=true;held.clear();schedulePuff();for(const id of ids)sleep(id,true);},
   stop(){if(!active&&!held.size)return;active=false;held.clear();jobs.clear();if(wakeTimer!==null)clock.cancel(wakeTimer);wakeTimer=null;
     for(const id of ids)state(id,{pose:'crouch',eyes:'shut',face:0,mode:'sleep'});},
   hold(id){if(!actors.has(id))return;held.add(id);invalidate(id);},
   release(id,{asleep=false}={}){
     if(!actors.has(id))return;
     held.delete(id);
     if(!active){if(asleep)state(id,{pose:'crouch',eyes:'shut',face:0,mode:'sleep'});return;}
     if(asleep)sleep(id,true);
     else if(actors.get(id).mode==='sleep')later(id,'mode',range(3000,20000),()=>wake(id));
     else later(id,'mode',range(1200,2500),()=>stroll(id));
   },
   pet(id){
     if(!actors.has(id))return false;
     held.delete(id);invalidate(id);
     state(id,{pose:'crouch',eyes:'half',face:0,mode:'sit'});
     if(active)later(id,'mode',1400,()=>doze(id));
     return true;
   },
   poke(id){if(!active)return false;
     held.delete(id);
     const was=actors.get(id), sleeping=was.mode==='sleep', pose=was.pose==='crouch'?'crouch':'stand';
     invalidate(id);state(id,{pose,eyes:'open',face:0,mode:'sit'});
     later(id,'mode',1000,()=>sleeping?doze(id):stroll(id));return true;},
   glance(id){if(!active||held.has(id)||actors.get(id)?.mode!=='sleep')return;state(id,{eyes:'half'});later(id,'glance',700,()=>{if(actors.get(id).mode==='sleep')state(id,{eyes:'shut'});});},
 };
}
