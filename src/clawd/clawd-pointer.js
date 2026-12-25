import {clamp,clawdLimits,groundX,flightPath,trackPoint,throwSpeed,holdPointer} from './clawd-kinetics.js';
// 各动作的动画时长，和 clawd-input-art.css 里的一致。
const clipMs={land:1100,pet:2200,poke1:600,poke2:700,poke3:700,poke4:1100,rage:1500,sulk:3400,poke1Shy:1100,stomp:800,stompSlap:700};
const zero={x:0,y:0},round=n=>Math.round(n*10)/10;
/** One captured gesture, one bounded landing lease, no passive frame loop. */
export function installClawdPointer({button,win,listen,play,resume,isMotionOff,prepare,ride,measure,form}){
 let session=null,pose={...zero},flight=null,bounds=null,parkedOn=null;
 let hold=0,frame=0,resizeFrame=0,suppress=0,taps=0,lastTap=0,disposed=false,hidden=false,observing=false;
 const now=()=>win.performance.now();
 let resizeKnown=false,throws=0,lastThrow=0,walkTimer=0;
 const busy=()=>!!session||!!flight;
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
 function clearFlight(){if(frame)win.cancelAnimationFrame(frame);frame=0;flight=null;}
 function resetSession(){
   clearHold();const s=session;session=null;
   if(s)holdPointer(button.ownerDocument,false);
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
   pose={x,y};ride.move(x,y);
 }
 function finish(x,y=0,id=null,animate=true,quiet=false){
   clearFlight();parkedOn=id;button.toggleAttribute('data-c155-seated',Boolean(id));
   setPoint(x,y);ride.finish(pose.x,pose.y,id);
   if(animate&&physics()){
     const next=throws>=5?angry():throws>=3?(Math.random()<.5?'stomp':'stompSlap'):'land';
     if(throws>=5)throws=0;
     play(next,clipMs[next],resume);
   }
   else if(!quiet)resume();
   trackSize();
 }
 function measureNow(){
   const refs=measure(pose);
   if(!refs.body.width||!refs.frame.width)return null;
   ride.capture(refs.body,refs.form,pose);
   return clawdLimits({...refs,pose});
 }
 const angry=()=>Math.random()<.5?'rage':'sulk';
 function tap(){
   const t=now();taps=t-lastTap<680?taps+1:1;lastTap=t;
   const next=taps>=5?angry():taps===1&&Math.random()<.5?'poke1Shy':'poke'+taps;
   play(next,clipMs[next],resume);
 }
 function startFall(velocity=zero,cancelled=false){
   if(!bounds){finish(0,0,null,false);return;}
   const start={...pose};
   if(!physics()||hidden){finish(groundX(bounds,start.x),0,null,false);return;}
   const aim=!cancelled&&Math.abs(velocity.x)<.27?ride.aim(start.x,start.y):null;
   const path=flightPath(start,velocity,bounds,now(),cancelled,aim?.x??null);
   if(!start.y&&Math.abs(path.end-start.x)<1&&(cancelled||Math.abs(velocity.x)<.16)){finish(path.end,0,null,!cancelled);return;}
   play('fly',0);flight={path,previousY:start.y,cancelled,aim};
   function step(t){
     frame=0;const current=flight;
     if(!current||disposed||hidden)return;
     const p=current.path.at(t);
     if(!current.cancelled&&p.y>=current.previousY){
       const seat=ride.contact(p.x,current.previousY,p.y);
       if(seat&&seat.x>=bounds.minX&&seat.x<=bounds.maxX&&seat.y>=bounds.minY){finish(seat.x,seat.y,seat.id);return;}
     }
     if(p.done){
       if(current.aim&&Math.abs(groundX(bounds,p.x)-p.x)>1){setPoint(p.x,Math.min(-1,pose.y));startFall(zero,true);return;}
       finish(current.path.end);return;
     }
     setPoint(p.x,p.y);current.previousY=p.y;
     frame=win.requestAnimationFrame(step);
   }
   frame=win.requestAnimationFrame(step);trackSize();
 }
 function reframe(){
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
     if(!flight&&parkedOn&&pose.x>=next.minX&&pose.x<=next.maxX&&pose.y>=next.minY)return;
     const still=!flight&&!pose.y; // 站在地上只是被挤开一点，不打断正在播的动作
     if(!still||groundX(next,pose.x)!==pose.x)finish(groundX(next,pose.x),0,null,false,still);
   });
 }
 function interrupt(force=false){
   const had=!!session||!!flight||!!parkedOn;
   if(session)suppress=now()+700;
   resetSession();clearFlight();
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
   const wasAir=!!flight;const b=measureNow();if(!b)return;
   bounds=b;clearFlight();
   session={id:e.pointerId,x:e.clientX,y:e.clientY,from:{...pose},bounds,air:wasAir,drag:false,held:false,samples:[{at:e.timeStamp,x:pose.x,y:pose.y}]};
   if(wasAir){ride.start(pose.x,pose.y);parkedOn=null;button.removeAttribute('data-c155-seated');}
   prepare();play('press',0);holdPointer(button.ownerDocument,true);
   button.setPointerCapture(e.pointerId);
   if(!wasAir)hold=win.setTimeout(()=>{
     hold=0;if(!session||session.drag)return;
     session.held=true;play('pet',clipMs.pet,resume);
   },600);
   trackSize();
 });
 listen(button,'pointermove',e=>{
   const s=session;if(!s||s.id!==e.pointerId)return;
   const dx=e.clientX-s.x,dy=e.clientY-s.y;
   if(!s.drag&&Math.abs(dx)+Math.abs(dy)<=5)return;
   if(!s.drag){s.drag=true;clearHold();ride.start(pose.x,pose.y);parkedOn=null;button.removeAttribute('data-c155-seated');play('grab',400,()=>play(Math.random()<.5?'drag':'dragSwing'));}
   setPoint(clamp(s.from.x+dx,s.bounds.minX,s.bounds.maxX),clamp(s.from.y+dy,s.bounds.minY,0));
   trackPoint(s.samples,{at:e.timeStamp,x:pose.x,y:pose.y});
 });
 function release(e,aborted){
   const s=session;if(!s||s.id!==e.pointerId)return;
   resetSession();suppress=now()+700;
   if(s.drag||s.air){
     const velocity=aborted?zero:throwSpeed(s.samples,e.timeStamp);
     if(now()-lastThrow>15000)throws=0;
     if(Math.hypot(velocity.x,velocity.y)>.3){throws++;lastThrow=now();}
     startFall(velocity,aborted||!s.drag);return;
   }
   if(aborted)resume();
   else if(!s.held)tap();
   trackSize();
 }
 listen(button,'pointerup',e=>release(e,false));
 listen(button,'pointercancel',e=>release(e,true));
 listen(button,'lostpointercapture',e=>release(e,true));
 listen(button,'click',e=>{if(!hidden&&(e.detail===0||now()>suppress)){prepare();tap();}});
 return {interrupt,reframe,busy,walk,stopWalk,suspend(next){if(hidden===next)return;hidden=next;if(next)interrupt(true);else reframe();},
   reduce(){if(!physics()&&flight&&bounds)finish(groundX(bounds,pose.x),0,null,false);},
   supportLost(){if(parkedOn){parkedOn=null;button.removeAttribute('data-c155-seated');ride.start(pose.x,pose.y);startFall(zero,true);}},
   dispose(){disposed=true;stopWalk();interrupt();sizeObserver.disconnect();button.style.removeProperty('--cwn-clawd-x');button.style.removeProperty('--cwn-clawd-y');}};
}

