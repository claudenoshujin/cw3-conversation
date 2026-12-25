import {clamp,clawdLimits,groundX,sampleThrow,releaseThrow,dragTilt,beginBallistic,advanceBallistic} from './clawd-kinetics.js';
import {createClawdEmotion} from './clawd-emotion.js';
import {createClawdGaze} from './clawd-gaze.js';
// 各动作的动画时长，和 clawd-input-art.css 里的一致。
const clipMs={land:1100,pet:2200,poke1:600,poke2:700,poke3:700,poke4:1100,rage:1500,sulk:3400,poke1Shy:1100,stomp:800,stompSlap:700};
const zero={x:0,y:0},round=n=>Math.round(n*10)/10;
/** One captured gesture, one bounded landing lease, no passive frame loop. */
export function installClawdPointer({button,win,listen,play,resume,isMotionOff,prepare,ride,measure,form,isWriting=()=>false,onInteraction=()=>{},canLook=()=>false,getClip=()=>""}){
 let session=null,pose={...zero},flight=null,bounds=null,parkedOn=null;
 let hold=0,frame=0,resizeFrame=0,suppress=0,disposed=false,hidden=false,observing=false;
 const now=()=>win.performance.now();
 const emotion=createClawdEmotion(now);
 const rig=button.querySelector(':scope > .clawd-rig');
 let tilt=0,squash=0;
 // Visual only: geometry and the pointer hit target stay untransformed.
 function deform(rot=0,q=0){
   rot=round(rot);q=Math.round(q*1000)/1000;
   if(rot===tilt&&q===squash)return;
   tilt=rot;squash=q;
   if(!rig)return;
   if(rot||q)rig.style.transform='rotate('+rot+'deg) scale('+(1+q)+','+(1-q)+')';
   else rig.style.removeProperty('transform');
 }
 let resizeKnown=false,walkTimer=0;
 const busy=()=>!!session||!!flight;
 const gaze=createClawdGaze({win,button,form,listen,allowed:()=>!disposed&&!hidden&&!busy()&&!isMotionOff()&&canLook()});
 function stopWalk(){
   win.clearTimeout(walkTimer);walkTimer=0;
   button.removeAttribute('data-walk-right');
 }
 function walk(){
   if(busy()||parkedOn||hidden||!physics())return false;
   bounds=measureNow();
   const lane=bounds?.ground.find(([a,b])=>a<=pose.x&&pose.x<=b);
   if(!lane)return false;
   const [a,b]=lane,dir=b-pose.x>pose.x-a?1:-1;
   let steps=Math.floor(Math.min(Math.max(b-pose.x,pose.x-a),(b-a)*(.2+Math.random()*.2))/3);
   if(steps<8)return false;
   play('walkLoop');button.toggleAttribute('data-walk-right',dir>0);
   function step(){
     const next=measureNow();
     if(ride.riders()||!steps--||!next||groundX(next,pose.x+dir*3)!==pose.x+dir*3){resume();return;}
     setPoint(pose.x+dir*3,0);trackSize();
     walkTimer=win.setTimeout(step,300);
   }
   walkTimer=win.setTimeout(step,100);
   return true;
 }
 const sizeObserver=new win.ResizeObserver(()=>{if(resizeKnown)reframe();resizeKnown=true;});
 const physics=()=>!isMotionOff();
 function clearHold(){if(hold)win.clearTimeout(hold);hold=0;}
 function clearFlight(){if(frame)win.cancelAnimationFrame(frame);frame=0;flight=null;button.removeAttribute('data-clawd-ballistic');}
 function resetSession(){
   clearHold();const s=session;session=null;
   if(s&&button.hasPointerCapture(s.id))button.releasePointerCapture(s.id);
 }
 function trackSize(){
   const active=!hidden&&!disposed&&(!!session||!!flight||!!pose.x||!!pose.y);
   if(active===observing)return;observing=active;
   if(!active){sizeObserver.disconnect();return;}
   resizeKnown=false;sizeObserver.observe(form);
 }
 function setPoint(x,y){
   x=round(x);y=round(y);
   if(x===pose.x&&y===pose.y)return;
   if(x!==pose.x){if(x)button.style.setProperty('--cwn-clawd-x',x+'px');else button.style.removeProperty('--cwn-clawd-x');}
   if(y!==pose.y){if(y)button.style.setProperty('--cwn-clawd-y',y+'px');else button.style.removeProperty('--cwn-clawd-y');}
   pose={x,y};gaze.invalidate();ride.move(x,y);
 }
 function finish(x,y=0,id=null,animate=true,quiet=false,react=true){
   clearFlight();deform();parkedOn=id;button.toggleAttribute('data-c155-seated',Boolean(id));
   setPoint(x,y);ride.finish(pose.x,pose.y,id);
   if(animate&&physics()){
     // Land starts at first contact. Keep that clip; only queue an emotional
     // response after physical motion settles. A new press owns play().
     play('land',840,()=>{
       const next=react&&emotion.landed();
       if(next)play(next,clipMs[next],resume);
       else resume();
     });
   }else if(!quiet)resume();
   trackSize();
 }
 function measureNow(){
   const refs=measure(pose);
   if(!refs.body.width||!refs.frame.width)return null;
   ride.capture(refs.body,refs.form,pose);
   return clawdLimits({...refs,pose});
 }
 function tap(){
   onInteraction();
   const next=emotion.poke(isWriting());
   if(next)play(next,clipMs[next],resume);
 }
 function pet(){
   if(!emotion.pet())return false;
   onInteraction();play('pet',clipMs.pet,resume);return true;
 }
 function startFall(velocity=zero,cancelled=false){
   if(!bounds){finish(0,0,null,false);return;}
   const start={...pose,rot:tilt},rest=groundX(bounds,start.x);
   if(!physics()||hidden){finish(rest,0,null,false);return;}
   if(!start.y&&Math.abs(rest-start.x)<1&&Math.hypot(velocity.x,velocity.y)<.01){
     finish(rest,0,null,!cancelled,false,false);return;
   }
   button.setAttribute('data-clawd-ballistic','');play('fly',0);
   flight={body:beginBallistic(start,cancelled?zero:velocity),last:now(),cancelled,slide:null};
   function step(t){
     frame=0;const current=flight;
     if(!current||disposed||hidden)return;
     const dt=Math.max(0,t-current.last);current.last=t;
     if(current.slide){
       const {seat,x,at}=current.slide;
       // A support can be removed while we are centering. Re-enter free fall
       // from the current point, not the previous anticipated seat.
       const live=seat&&ride.contact(pose.x,pose.y,pose.y);
       if(seat&&(!live||live.id!==seat.id||live.x<bounds.minX||live.x>bounds.maxX||live.y<bounds.minY)){
         current.slide=null;current.body=beginBallistic({x:clamp(pose.x,bounds.minX,bounds.maxX),y:clamp(pose.y,bounds.minY,0)},zero);
         current.body.landed=true;
       }else{
         const target=seat?live.x:groundX(bounds,x),u=clamp((t-at)/240,0,1);
         setPoint(clamp(x+(target-x)*(1-(1-u)**2),bounds.minX,bounds.maxX),pose.y);
         if(u===1){finish(target,pose.y,seat?.id??null,true,false,!current.cancelled);return;}
         frame=win.requestAnimationFrame(step);return;
       }
     }
     const p=current.body,wasLanded=p.landed;
     advanceBallistic(p,dt,bounds,ride.contact);
     if(!wasLanded&&p.landed)play('land',0);
     setPoint(p.x,p.y);deform(p.rot,p.squash);
     if(p.done){
       const target=p.seat?.x??groundX(bounds,p.x);
       // Hold the final contact surface until the bounce decays; only then
       // ease into the valid composer lane or center of the live companion.
       if(Math.abs(target-p.x)<1){finish(target,p.y,p.seat?.id??null,true,false,!current.cancelled);return;}
       current.slide={seat:p.seat,x:p.x,at:t};
     }
     frame=win.requestAnimationFrame(step);
   }
   frame=win.requestAnimationFrame(step);trackSize();
 }
 function reframe(){
   gaze.invalidate();
   if(disposed||hidden||resizeFrame||(!session&&!flight&&!pose.x&&!pose.y))return;
   resizeFrame=win.requestAnimationFrame(()=>{
     resizeFrame=0;if(disposed||hidden)return;
     const next=measureNow();if(!next)return;
     if(session){
       const old=session.bounds;
       if(Math.max(Math.abs(old.minX-next.minX),Math.abs(old.maxX-next.maxX),Math.abs(old.minY-next.minY))<1)return;
       const dragged=session.drag||!!flight||pose.y<0;
       bounds=next;resetSession();suppress=now()+700;
       if(dragged)finish(groundX(bounds,pose.x),0,null,false);else resume();
       return;
     }
     const prior=bounds;
     bounds=next;
     if(prior&&Math.max(Math.abs(prior.minX-next.minX),Math.abs(prior.maxX-next.maxX),Math.abs(prior.minY-next.minY))<1&&JSON.stringify(prior.ground)===JSON.stringify(next.ground))return;
     if(flight){
       // Bounds are refreshed only on the existing geometry events; let a
       // bounce continue within the new space instead of teleporting home.
       const p=flight.body,x=clamp(p.x,next.minX,next.maxX);
       if(p.x!==x){p.x=x;p.vx*=-.45;}
       if(p.y<next.minY){p.y=next.minY;p.vy*=-.45;}
       if(!flight.slide)setPoint(p.x,p.y);
       return;
     }
     if(parkedOn&&pose.x>=next.minX&&pose.x<=next.maxX&&pose.y>=next.minY)return;
     const still=!flight&&!pose.y; // 站在地上只是被挤开一点，不打断正在播的动作
     if(!still||groundX(next,pose.x)!==pose.x)finish(groundX(next,pose.x),0,null,false,still);
   });
 }
 function interrupt(force=false){
   const had=!!session||!!flight||!!parkedOn;
   if(session)suppress=now()+700;
   resetSession();clearFlight();deform();
   if(resizeFrame)win.cancelAnimationFrame(resizeFrame);resizeFrame=0;
   if(had||force&&pose.y){
     if(bounds)finish(groundX(bounds,pose.x),0,null,false);
     else finish(0,0,null,false);
   }else trackSize();
 }
 listen(win,'resize',reframe,{passive:true});
 listen(win.visualViewport,'resize',reframe,{passive:true});listen(win.visualViewport,'scroll',reframe,{passive:true});
 listen(button,'pointerenter',()=>{if(physics()&&!hidden)prepare();},{passive:true});
 for(const t of ['swiped-left','swiped-right'])listen(button,t,e=>e.stopPropagation());
 listen(button,'pointerdown',e=>{
   if(disposed||hidden||session||!e.isPrimary||e.button!==0)return;
   onInteraction();
   if(emotion.locked()){e.preventDefault?.();return;}
   const woke=getClip()==='sleep'||getClip()==='wake',wasAir=!!flight;const b=measureNow();if(!b)return;
   bounds=b;clearFlight();
   deform();
   session={id:e.pointerId,x:e.clientX,y:e.clientY,from:{...pose},bounds,air:wasAir,drag:false,held:false,woke,sample:{at:e.timeStamp,x:e.clientX,y:e.clientY,vx:0,vy:0}};
   if(wasAir){ride.start(pose.x,pose.y);parkedOn=null;button.removeAttribute('data-c155-seated');}
   prepare();gaze.sync();if(!woke||wasAir)play('press',0);
   button.setPointerCapture(e.pointerId);
   if(!wasAir)hold=win.setTimeout(()=>{
     hold=0;if(!session||session.drag)return;
     session.held=pet();
   },600);
   trackSize();
 });
 let petX=null,petDir=0,petFlips=[];
 function clearPet(){petX=null;petDir=0;petFlips=[];}
 listen(button,'pointerleave',clearPet);
 listen(button,'pointermove',e=>{
   const s=session;
   if(!s){
     if(disposed||hidden||e.pointerType!=='mouse'||e.buttons||flight){clearPet();return;}
     if(petX!==null){
       const dx=e.clientX-petX;
       if(Math.abs(dx)>=2){
         const dir=Math.sign(dx);
         if(petDir&&dir!==petDir){
           const t=now();petFlips=petFlips.filter(x=>t-x<1000).concat(t);
           if(petFlips.length>=3){petFlips=[];prepare();pet();}
         }
         petDir=dir;
       }
     }
     petX=e.clientX;return;
   }
   clearPet();
   if(s.id!==e.pointerId)return;
   const dx=e.clientX-s.x,dy=e.clientY-s.y;
   if(!s.drag&&Math.abs(dx)+Math.abs(dy)<=5)return;
   if(!s.drag){s.drag=true;clearHold();ride.start(pose.x,pose.y);parkedOn=null;button.removeAttribute('data-c155-seated');play('grab',400,()=>play(Math.random()<.5?'drag':'dragSwing'));}
   setPoint(clamp(s.from.x+dx,s.bounds.minX,s.bounds.maxX),clamp(s.from.y+dy,s.bounds.minY,0));
   s.sample=sampleThrow(s.sample,{at:e.timeStamp,x:e.clientX,y:e.clientY});
   if(physics())deform(dragTilt(s.sample.vx));
 });
 function release(e,aborted){
   const s=session;if(!s||s.id!==e.pointerId)return;
   resetSession();suppress=now()+700;
   if(s.drag||s.air){
     const velocity=aborted||!s.drag?zero:releaseThrow(s.sample,e.timeStamp);
     if(!aborted&&s.drag)emotion.thrown();
     startFall(velocity,aborted||!s.drag);return;
   }
   if(aborted)resume();
   else if(!s.held&&!s.woke)tap();
   trackSize();gaze.sync();
 }
 listen(button,'pointerup',e=>release(e,false));
 listen(button,'pointercancel',e=>release(e,true));
 listen(button,'lostpointercapture',e=>release(e,true));
 listen(button,'click',e=>{if(!hidden&&(e.detail===0||now()>suppress)){prepare();tap();}});
 return {interrupt,reframe,busy,walk,stopWalk,syncLook:gaze.sync,cancelReaction:emotion.cancel,suspend(next){if(hidden===next)return;hidden=next;gaze.sync();if(next)interrupt(true);else reframe();},
   reduce(){if(!physics()){deform();if(flight&&bounds)finish(groundX(bounds,pose.x),0,null,false);}},
   supportLost(){if(parkedOn){parkedOn=null;button.removeAttribute('data-c155-seated');ride.start(pose.x,pose.y);startFall(zero,true);}},
   dispose(){disposed=true;gaze.dispose();stopWalk();interrupt();deform();sizeObserver.disconnect();button.style.removeProperty('--cwn-clawd-x');button.style.removeProperty('--cwn-clawd-y');}};
}

