import {clamp,clawdLimits,groundX,flightPath,trackPoint,throwSpeed,holdPointer,dragTilt} from './clawd-kinetics.js';
// 各动作的动画时长，和 clawd-input-art.css 里的一致。
const clipMs={land:1100,pet:2200,poke1:600,poke2:700,poke3:700,poke4:1100,rage:1500,sulk:3400,poke1Shy:1100,stomp:800,stompSlap:700};
const zero={x:0,y:0},round=n=>Math.round(n*10)/10,round2=n=>Math.round(n*100)/100;
/** One captured gesture, one bounded landing lease, no passive frame loop. */
export function installClawdPointer({button,win,listen,play,resume,isMotionOff,prepare,ride,measure,form,rig,burst}){
 const rigEl=rig??button.querySelector?.('.clawd-rig');
 let session=null,pose={...zero},flight=null,bounds=null,parkedOn=null,boundsDirty=true;
 let hold=0,frame=0,resizeFrame=0,tiltFrame=0,suppress=0,taps=0,lastTap=0,disposed=false,hidden=false,observing=false;
 const now=()=>win.performance.now();
 let resizeKnown=false,throws=0,lastThrow=0,walkTimer=0,tilt=0,lastTiltAt=0,flightSeq=0,rigFx=null;
 const fallbackFx=new Set();
 const busy=()=>!!session||!!flight;
 const physics=()=>!isMotionOff();
 function setTilt(deg){
   const v=Math.abs(deg)<.15?0:round(deg);
   if(v===tilt)return;
   tilt=v;
   if(v)button.style.setProperty('--cwn-clawd-tilt',v+'deg');
   else button.style.removeProperty('--cwn-clawd-tilt');
   if(session?.drag||flight)ride.move(pose.x,pose.y,tilt);
 }
 function stopTilt(){if(tiltFrame)win.cancelAnimationFrame(tiltFrame);tiltFrame=0;}
 function clearTilt(){stopTilt();tilt=0;button.style.removeProperty('--cwn-clawd-tilt');}
 function settleTilt(){
   tiltFrame=0;
   if(!session||!session.drag||disposed||hidden||!physics()){clearTilt();return;}
   const cur=now();
   if(cur-session.lastWallAt>=32){
     const dt=clamp(cur-lastTiltAt,4,64);
     const next=dragTilt(0,tilt,dt);
     setTilt(Math.abs(next)<.3?0:next);
   }
   lastTiltAt=cur;
   if(tilt)tiltFrame=win.requestAnimationFrame(settleTilt);
 }
 function scheduleSettle(){
   if(tiltFrame||!tilt||!physics()||disposed||hidden)return;
   lastTiltAt=now();
   tiltFrame=win.requestAnimationFrame(settleTilt);
 }
 function cancelSquash(){
   rigFx?.cancel?.();rigFx=null;
   for(const fx of [...fallbackFx])fx.cancel?.();
   fallbackFx.clear();
 }
 function squash(frames,duration){
   if(!physics()||disposed||hidden||!rigEl?.animate)return;
   rigFx?.cancel?.();rigFx=null;
   const fx=rigEl.animate(frames,{duration,easing:'ease-out'});
   if(!fx)return;
   rigFx=fx;
   fx.onfinish=fx.oncancel=()=>{if(rigFx===fx)rigFx=null;};
 }
 function emitStars(x,y,opts){
   if(!physics()||disposed||hidden)return;
   if(burst){burst(x,y,opts);return;}
   const doc=button.ownerDocument;if(!doc)return;
   const count=opts?.count??3,dir=opts?.dir??0,down=Boolean(opts?.down);
   for(let i=0;i<count;i++){
     const star=doc.createElement('i');star.className='cwn-clawd-star';
     star.style.left=x+'px';star.style.top=y+'px';
     button.append(star);
     const spread=count===1?0:(i/(count-1)-.5)*2;
     const dx=dir?dir*(14+i*6):spread*20,dy=down?12+Math.abs(spread)*8:-(12+i*4);
     const fx=star.animate?.([{opacity:1,translate:'0 0',scale:.7},{offset:.3,opacity:1,scale:1.25},{opacity:0,translate:`${Math.round(dx)}px ${Math.round(dy)}px`,scale:.45}],{duration:360+i*45,delay:i*25,easing:'ease-out'});
     if(!fx){star.remove();continue;}
     fallbackFx.add(fx);
     fx.onfinish=fx.oncancel=()=>{fallbackFx.delete(fx);star.remove();};
   }
 }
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
     const next=boundsDirty||!bounds?measureNow():bounds;
     if(ride.riders()||!steps--||!next||groundX(next,pose.x+dir*3)!==pose.x+dir*3){resume();return;}
     setPoint(pose.x+dir*3,0);trackSize();
     walkTimer=win.setTimeout(step,300);
   }
   walkTimer=win.setTimeout(step,100);
   return true;
 }
 const sizeObserver=new win.ResizeObserver(()=>{if(resizeKnown)reframe();resizeKnown=true;});
 function clearHold(){if(hold)win.clearTimeout(hold);hold=0;}
 function clearFlight(){
   if(frame)win.cancelAnimationFrame(frame);
   frame=0;flight=null;
   button.removeAttribute('data-fly-flip');
   clearTilt();
 }
 function resetSession(){
   clearHold();clearTilt();const s=session;session=null;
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
   pose={x,y};ride.move(x,y,tilt);
 }
 function finish(x,y=0,id=null,animate=true,quiet=false,impactSpeed=0,hadSkid=false){
   clearFlight();parkedOn=id;button.toggleAttribute('data-c155-seated',Boolean(id));
   setPoint(x,y);ride.finish(pose.x,pose.y,id);
   if(animate&&physics()){
     if(impactSpeed>.08||hadSkid){
       const k=hadSkid?.3:clamp(impactSpeed/1.1,.25,1);
       squash([
         {transform:`scale(${round2(1+.2*k)},${round2(1-.22*k)})`},
         {offset:.52,transform:`scale(${round2(1-.06*k)},${round2(1+.06*k)})`},
         {transform:'scale(1,1)'},
       ],Math.round(160+50*k));
     }
     const next=throws>=5?angry():throws>=3?(Math.random()<.5?'stomp':'stompSlap'):'land';
     if(throws>=5)throws=0;
     play(next,clipMs[next],resume);
   }
   else if(!quiet)resume();
   trackSize();
 }
 function measureNow(){
   const refs=measure(pose);
   boundsDirty=false;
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
   if(!cancelled&&ride.riders?.()>0&&Math.hypot(velocity.x,velocity.y)>=.35){
     ride.eject?.(start.x,start.y,velocity);
   }
   const aim=!cancelled&&Math.abs(velocity.x)<.27?ride.aim(start.x,start.y):null;
   const path=flightPath(start,velocity,bounds,now(),cancelled,aim?.x??null,{bounce:!cancelled&&!aim});
   if(path.duration<=0||(!start.y&&Math.abs(path.end-start.x)<1&&(cancelled||(Math.abs(velocity.x)<.16&&velocity.y>-.16)))){finish(path.end,0,null,!cancelled);return;}
   play('fly',0);
   const flightId=++flightSeq;
   flight={path,previousY:start.y,cancelled,aim,flightId,eventIndex:0,skidDir:0,hadSkid:false,lastVx:velocity.x,lastVy:velocity.y};
   function step(t){
     frame=0;const current=flight;
     if(!current||disposed||hidden)return;
     const clockNow=Number.isFinite(t)&&t>=current.path.clock?t:now();
     const p=current.path.at(clockNow);
     const vx=p.vx??0,vy=p.vy??0;
     const elapsed=Math.max(0,clockNow-current.path.clock);
     const events=current.path.events??[];
     while(current.eventIndex<events.length&&events[current.eventIndex].t<=elapsed){
       const ev=events[current.eventIndex++];
       if(ev.kind==='wall'){
         squash([{transform:'scale(0.76,1.24)'},{offset:.55,transform:'scale(1.06,0.94)'},{transform:'scale(1,1)'}],180);
         emitStars(ev.side<0?2:38,14,{count:3,dir:ev.side<0?1:-1});
       }else if(ev.kind==='ceil'){
         squash([{transform:'scale(1.24,0.74)'},{offset:.55,transform:'scale(0.95,1.05)'},{transform:'scale(1,1)'}],170);
         emitStars(20,2,{count:3,dir:0,down:true});
       }else if(ev.kind==='ground'){
         if(!p.done&&ev.t<current.path.duration-20){
           const k=clamp((ev.speed??.6)/1,.35,1.15);
           squash([
             {transform:`scale(${round2(1+.24*k)},${round2(1-.26*k)})`},
             {offset:.55,transform:`scale(${round2(1-.08*k)},${round2(1+.08*k)})`},
             {transform:'scale(1,1)'},
           ],190);
         }
         if(!current.cancelled&&!current.aim&&(ev.speed??0)>=.45){
           ride.collide?.(ev.x,0,current.lastVx,ev.speed,current.flightId);
         }
       }else if(ev.kind==='skid'){
         current.hadSkid=true;
         current.skidDir=ev.dir||Math.sign(vx)||current.skidDir;
       }
     }
     const speed=Math.hypot(vx,vy);
     if(!current.cancelled&&!current.aim&&speed>=.45){
       ride.collide?.(p.x,p.y,vx,vy,current.flightId);
     }
     if(!current.cancelled&&(current.aim||speed<.45)&&p.y>=current.previousY){
       const seat=ride.contact(p.x,current.previousY,p.y);
       if(seat&&seat.x>=bounds.minX&&seat.x<=bounds.maxX&&seat.y>=bounds.minY){
         finish(seat.x,seat.y,seat.id,true,false,speed);return;
       }
     }
     if(p.done){
       const impact=current.path.impactSpeed??Math.hypot(current.lastVx,current.lastVy);
       if(!current.cancelled&&!current.aim&&impact>=.45){
         ride.collide?.(current.path.end,0,current.lastVx,Math.max(current.lastVy,impact),current.flightId);
       }
       if(current.aim&&Math.abs(groundX(bounds,p.x)-p.x)>1){setPoint(p.x,Math.min(-1,pose.y));startFall(zero,true);return;}
       finish(groundX(bounds,current.path.end),0,null,true,false,impact,current.hadSkid);return;
     }
     current.lastVx=vx;current.lastVy=vy;
     if(vx>.12)button.setAttribute('data-fly-flip','');
     else if(vx<-.12)button.removeAttribute('data-fly-flip');
     if(p.skidding){
       current.hadSkid=true;
       const dir=Math.sign(vx)||current.skidDir;
       if(dir){current.skidDir=dir;setTilt(-dir*clamp(9+Math.abs(vx)*6,9,12));}
     }else{
       const pitch=Math.abs(vx)>.08?Math.sign(vx)*clamp(vy*8,-10,12):0;
       setTilt(clamp(vx*14+pitch,-32,32));
     }
     setPoint(p.x,p.y);current.previousY=p.y;
     frame=win.requestAnimationFrame(step);
   }
   frame=win.requestAnimationFrame(step);trackSize();
 }
 function reframe(force=false){
   boundsDirty=true;
   const forced=force===true;
   if(disposed||hidden||resizeFrame||(!forced&&!session&&!flight&&!pose.x&&!pose.y))return;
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
     const boundsBoxChanged=!prior||Math.max(Math.abs(prior.minX-next.minX),Math.abs(prior.maxX-next.maxX),Math.abs(prior.minY-next.minY))>=1;
     const groundChanged=!prior||JSON.stringify(prior.ground)!==JSON.stringify(next.ground);
     if(!boundsBoxChanged&&!groundChanged)return;
     if(flight){
       if(!boundsBoxChanged)return;
       finish(groundX(next,pose.x),0,null,false,false);
       return;
     }
     if(parkedOn&&pose.x>=next.minX&&pose.x<=next.maxX&&pose.y>=next.minY)return;
     const still=!pose.y; // 站在地上只是被挤开一点，不打断正在播的动作
     if(!still||groundX(next,pose.x)!==pose.x)finish(groundX(next,pose.x),0,null,false,still);
   });
 }
 function interrupt(force=false){
   const had=!!session||!!flight||!!parkedOn;
   if(session)suppress=now()+700;
   resetSession();clearFlight();cancelSquash();
   if(resizeFrame)win.cancelAnimationFrame(resizeFrame);resizeFrame=0;
   if(had||force&&pose.y){
     if(bounds)finish(groundX(bounds,pose.x),0,null,false);
     else finish(0,0,null,false);
   }else trackSize();
 }
 const hasQrBar=()=>{
   const doc=form.ownerDocument;
   const bar=form.isConnected&&doc?.getElementById?doc.getElementById('qr--bar'):form.querySelector?.('#qr--bar');
   return Boolean(bar&&!bar.hidden&&!bar.classList?.contains('displayNone')&&!form.hasAttribute?.('data-cwn-drawer')&&form.dataset?.cwnQrFold!=='closed'&&form.contains?.(bar));
 };
 listen(win,'resize',()=>reframe(hasQrBar()),{passive:true});
 listen(win.visualViewport,'resize',()=>reframe(hasQrBar()),{passive:true});listen(win.visualViewport,'scroll',()=>reframe(false),{passive:true});
 listen(button,'pointerenter',()=>{if(physics()&&!hidden)prepare();},{passive:true});
 for(const t of ['swiped-left','swiped-right'])listen(button,t,e=>e.stopPropagation());
 listen(button,'pointerdown',e=>{
   if(disposed||hidden||session||!e.isPrimary||e.button!==0)return;
   const wasAir=!!flight;const b=measureNow();if(!b)return;
   bounds=b;clearFlight();
   const ts=Number.isFinite(e.timeStamp)?e.timeStamp:now();
   const thresh=e.pointerType==='touch'?11:5;
   session={id:e.pointerId,x:e.clientX,y:e.clientY,from:{...pose},bounds,air:wasAir,drag:false,held:false,thresh,lastMoveAt:ts,lastWallAt:now(),samples:[{at:ts,x:pose.x,y:pose.y}]};
   if(wasAir){
     ride.start(pose.x,pose.y);parkedOn=null;button.removeAttribute('data-c155-seated');
     if(physics()){
       squash([{transform:'scale(0.88,1.14)'},{offset:.55,transform:'scale(1.05,0.96)'},{transform:'scale(1,1)'}],160);
       emitStars(20,10,{count:2});
     }
   }
   prepare();play('press',0);holdPointer(button.ownerDocument,true);
   button.blur?.(); // 之前按过键盘会留着焦点框，用鼠标抓起时去掉
   button.setPointerCapture(e.pointerId);
   if(!wasAir)hold=win.setTimeout(()=>{
     hold=0;if(!session||session.drag)return;
     session.held=true;
     const soothed=throws>0||taps>=3;
     throws=0;taps=0;
     play('pet',clipMs.pet,resume);
     if(physics()){
       squash([{transform:'scale(1.1,0.9)'},{offset:.5,transform:'scale(0.97,1.04)'},{transform:'scale(1,1)'}],240);
       if(soothed)emitStars(20,4,{count:4});
     }
   },480);
   trackSize();
 });
 listen(button,'pointermove',e=>{
   const s=session;if(!s||s.id!==e.pointerId)return;
   const dx=e.clientX-s.x,dy=e.clientY-s.y;
   if(!s.drag&&Math.abs(dx)+Math.abs(dy)<=s.thresh)return;
   const prevX=pose.x;
   if(!s.drag){s.drag=true;clearHold();ride.start(pose.x,pose.y);parkedOn=null;button.removeAttribute('data-c155-seated');play('grab',400,()=>play(Math.random()<.5?'drag':'dragSwing'));}
   const ts=Number.isFinite(e.timeStamp)?e.timeStamp:now();
   setPoint(clamp(s.from.x+dx,s.bounds.minX,s.bounds.maxX),clamp(s.from.y+dy,s.bounds.minY,0));
   // 记手的位置而不是被限住的位置，贴边或举到顶再往外甩才有速度。
   trackPoint(s.samples,{at:ts,x:s.from.x+dx,y:s.from.y+dy});
   if(physics()){
     const dt=clamp(ts-s.lastMoveAt||16,4,64);
     setTilt(dragTilt((pose.x-prevX)/dt,tilt,dt));
     s.lastMoveAt=ts;s.lastWallAt=now();
     scheduleSettle();
   }
 });
 function release(e,aborted){
   const s=session;if(!s||s.id!==e.pointerId)return;
   resetSession();suppress=now()+700;
   if(s.drag||s.air){
     const ts=Number.isFinite(e.timeStamp)?e.timeStamp:now();
     const velocity=aborted?zero:throwSpeed(s.samples,ts);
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
 // 快甩时常常等不到 pointerup，只有这个事件；手上的速度是真的，按松手算。
 listen(button,'lostpointercapture',e=>release(e,false));
 listen(button,'click',e=>{if(!hidden&&(e.detail===0||now()>suppress)){prepare();tap();}});
 return {interrupt,reframe,busy,walk,stopWalk,
   isReframeQueued:()=>Boolean(resizeFrame),
   isMoved:()=>Boolean(pose.x||pose.y||parkedOn),
   resetPosition(){
     stopWalk();resetSession();clearFlight();cancelSquash();
     throws=0;taps=0;
     finish(0,0,null,false);
   },
   cushion(){
     if(!physics()||disposed||hidden||busy())return;
     squash([{transform:'scale(1.13,0.87)'},{offset:.55,transform:'scale(0.97,1.03)'},{transform:'scale(1,1)'}],145);
   },
   suspend(next){if(hidden===next)return;hidden=next;if(next)interrupt(true);else reframe();},
   reduce(){if(!physics()){clearTilt();cancelSquash();if(flight&&bounds)finish(groundX(bounds,pose.x),0,null,false);}},
   supportLost(){if(parkedOn){parkedOn=null;button.removeAttribute('data-c155-seated');ride.start(pose.x,pose.y);startFall(zero,true);}},
   dispose(){disposed=true;stopWalk();interrupt();sizeObserver.disconnect();button.style.removeProperty('--cwn-clawd-x');button.style.removeProperty('--cwn-clawd-y');button.style.removeProperty('--cwn-clawd-tilt');button.removeAttribute('data-fly-flip');}};
}

