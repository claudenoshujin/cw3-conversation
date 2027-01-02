import {ids,home,clamp,loadPile,savePile,depth,above,perch,align,unseat,dropPile} from './pile-layout.js';
import {pileArt} from './pile-sprites.js';
import {createPileIdle} from './pile-idle.js';
import {flightPath,trackPoint,throwSpeed,ballistics,holdPointer,dragTilt} from './clawd-kinetics.js';

// 亲手叠好的至少保持这么久，才会自己跳下来。
const STACK_REST=120000;
// 同一只小 Clawd 在此时间窗内被连甩 3 次后会扭头躲开。
const FLING_WINDOW=12000;
const clampNum=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const round=n=>Math.round(n*10)/10;

/** Local companion stack. Only an enabled stack observes its own width/QR edge. */
export function mountClawdPile({doc,win,form,lane,large,motion=true,dress=null,night=false,suspended=false,onSupportLost,onBonk,onCushion}){
 const life=new AbortController(),signal=life.signal,root=doc.createElement('div');
 root.className='cwn-pile';root.setAttribute('aria-label','Clawd companions');form.append(root);
 root.toggleAttribute('data-cwn-scroll-hidden',suspended);
 const cache=new Map(), key='cw3:clawd-pile-positions',base='claude-web-clawd-pile-v3', media=win.matchMedia('(prefers-reduced-motion: reduce)');
 const readState=()=>{try{return JSON.parse(win.localStorage.getItem(key)??win.localStorage.getItem(base)??'null');}catch{return null;}};
 let size=0,state=null,customized=false,drag=null,qr=null,qrRects=[],bigRect=null,largeX=0,largeY=0,largeTilt=0,seat=null,largeStart=null;
 const temporary=new Map(),poses=new Map(),effects=new Map(),artEffects=new Map(),starEffects=new Map(),fleeTimers=new Map(),flingStats=new Map(),tapStats=new Map();
 let costume=null,wearing=null,stacked=-Infinity,reading=false,kickFrame=false,kickTimer=0,tiltFrame=0,geomFrame=0,petTimer=0,lastFlightId=null;
 const collided=new Set();
 const on=(node,events,handler,options={})=>events.forEach(t=>node?.addEventListener(t,handler,{...options,signal}));
 const reduced=()=>suspended||!motion||media.matches||doc.hidden;
 const set=(el,key,value)=>{if(el.style.getPropertyValue(key)!==value)el.style.setProperty(key,value);};
 const nowMs=()=>win.performance?.now?.()??0;

 function clearPet(){if(petTimer){win.clearTimeout(petTimer);petTimer=0;}}

 function clearArt(id){
   const fx=artEffects.get(id);
   if(fx){artEffects.delete(id);fx.cancel();}
 }
 function clearAllArt(){for(const id of [...artEffects.keys()])clearArt(id);}
 function clearStars(id){
   const bag=starEffects.get(id);
   if(!bag)return;
   starEffects.delete(id);
   for(const fx of bag)fx.cancel();
 }
 function clearAllStars(){for(const id of [...starEffects.keys()])clearStars(id);}
 function clearFlee(id){
   const timers=fleeTimers.get(id);
   if(!timers)return;
   fleeTimers.delete(id);
   for(const t of timers)win.clearTimeout(t);
 }
 function clearAllFlee(){for(const id of [...fleeTimers.keys()])clearFlee(id);}
 function stopTilt(){
   if(tiltFrame){win.cancelAnimationFrame?.(tiltFrame);tiltFrame=0;}
 }
 function stopGeometry(){
   if(geomFrame){win.cancelAnimationFrame?.(geomFrame);geomFrame=0;}
 }
 function clearTiltStyles(){
   for(const {shell} of cache.values())if(shell.style.getPropertyValue('--cwn-pile-tilt'))shell.style.removeProperty('--cwn-pile-tilt');
 }
 const needsKick=()=>!reduced()&&!signal.aborted&&(Boolean(drag?.live)||temporary.size>0||Boolean(largeStart&&state&&ids.some(id=>rides(id))));
 function stopKick(){
   if(kickTimer){win.clearTimeout(kickTimer);kickTimer=0;}
   kickFrame=false;
 }
 function syncKick(){
   if(!needsKick()){stopKick();return;}
   if(kickTimer)return;
   const tick=()=>{
     kickTimer=0;
     if(!needsKick()){kickFrame=false;return;}
     kickFrame=!kickFrame;
     for(const id of ids)if((drag?.id===id&&drag.live)||temporary.has(id)||(largeStart&&rides(id)))paint(id);
     kickTimer=win.setTimeout(tick,130);
   };
   kickTimer=win.setTimeout(tick,130);
 }
 function queueTiltSettle(){
   if(tiltFrame||reduced()||signal.aborted||!drag?.live||typeof win.requestAnimationFrame!=='function')return;
   let prev=nowMs();
   const step=ts=>{
     tiltFrame=0;
     if(!drag?.live||reduced()||signal.aborted)return;
     const cur=Number.isFinite(ts)?ts:nowMs();
     const dt=clampNum(cur-prev,1,48);prev=cur;
     if(cur-drag.lastPerf>=45){
       drag.tilt=dragTilt(0,drag.tilt,dt);
       if(!Number.isFinite(drag.tilt)||Math.abs(drag.tilt)<.25){
         drag.tilt=0;paint(drag.id);return;
       }
       paint(drag.id);
     }
     if(Math.abs(drag.tilt)>=.25)tiltFrame=win.requestAnimationFrame(step);
   };
   tiltFrame=win.requestAnimationFrame(step);
 }

 function hit(id,x,y){
   const {grip}=cache.get(id),l=x,t=-36-y;let segments=[[0,0,44,36]];
   for(const q of qrRects){
     const left=q.left-l,top=q.top-t,right=q.right-l,bottom=q.bottom-t;
     segments=segments.flatMap(a=>{
       const [x1,y1,x2,y2]=a,h1=Math.max(left,x1),h2=Math.min(right,x2),v1=Math.max(top,y1),v2=Math.min(bottom,y2);
       if(h1>=h2||v1>=v2)return [a];
       return [[x1,y1,x2,v1],[x1,v2,x2,y2],[x1,v1,h1,v2],[h2,v1,x2,v2]].filter(p=>p[0]<p[2]&&p[1]<p[3]);
     });
   }
   const trim=segments.length===1&&segments[0].join(',')==='0,0,44,36'?'':segments.length?
      'path("'+segments.map(([l,t,r,b])=>'M'+l+' '+t+'H'+r+'V'+b+'H'+l+'Z').join('')+'")':'inset(100%)';
   set(grip,'clip-path',trim);
 }
 function rides(id,seen=new Set()){
   if(seen.has(id))return false;seen.add(id);
   return state[id].on.some(s=>s==='big'||rides(s,new Set(seen)));
 }
 /** 大只站定时，和它对正的小只该在的 x；在空中时为 null。 */
 const bigX=()=>bigRect&&!largeStart?bigRect.l+largeX+3:null;
 const ride={
   riders:()=>state?ids.filter(id=>rides(id)).length:0,
   capture(body,board,pos){
     if(!large||!state)return;
     bigRect={l:body.left-board.left-pos.x,r:body.right-board.left-pos.x};
   },
   start(x,y){
     if(!large||!state)return;
     if(!largeStart)largeStart={x};
     seat=null;largeX=x;largeY=y;largeTilt=0;
     if(ids.some(id=>rides(id))){
       for(const id of ids)if(rides(id)){wild.hold(id);paint(id);}
       syncKick();
     }
   },
   move(x,y,tilt=0){
     largeX=x;largeY=y;largeTilt=tilt;
     if(!largeStart||!state)return;
     // 当帧同步更新骑乘者坐标与倾角，避免经 lane.request 晚一帧造成拖影抖动。
     const lean=!reduced()&&Math.abs(tilt)>=.15?round(tilt*.72)+'deg':'';
     for(const id of ids){
       if(!rides(id))continue;
       const node=cache.get(id),{x:px,y:py}=place(id);
       set(node.shell,'--cwn-pile-x',px+'px');
       set(node.shell,'--cwn-pile-y',(-py)+'px');
       if(lean)set(node.shell,'--cwn-pile-tilt',lean);
       else if(node.shell.style.getPropertyValue('--cwn-pile-tilt'))node.shell.style.removeProperty('--cwn-pile-tilt');
     }
   },
   eject(bigXOffset,bigY,velocity={x:0,y:0}){
     if(!state||!largeStart||suspended||signal.aborted)return false;
     const riders=ids.filter(id=>drag?.id!==id&&rides(id)).sort((a,b)=>depth(state,a)-depth(state,b));
     if(!riders.length)return false;
     largeX=bigXOffset;largeY=bigY;largeTilt=0;
     const minW=clamp(0,size),maxW=clamp(size,size),ceilH=ceiling();
     const vx0=Number(velocity?.x)||0,vy0=Number(velocity?.y)||0;
     const origins=new Map(riders.map(id=>[id,place(id)]));
     const plans=new Map();
     fall(()=>{
       for(const id of riders)state[id].on=[];
       riders.forEach((id,idx)=>{
         clearFlee(id);wild.hold(id);
         const orig=origins.get(id);
         const sx=clamp(orig.x,size),sy=Math.max(0,orig.y);
         const spread=riders.length===1?0:(idx/(riders.length-1)-.5)*.38;
         const rVel={
           x:clampNum(vx0*(.92+idx*.12)+spread,-2.1,2.1),
           y:clampNum(Math.min(-.34,vy0-.18-idx*.08),-1.45,-.24),
         };
         const worldBounds={minX:minW,maxX:maxW,minY:-Math.max(sy,ceilH),ground:[[minW,maxW]]};
         const sim=flightPath({x:sx,y:-sy},rVel,worldBounds,0,false,null,{bounce:true});
         dropPile(state,id,clamp(sim.end,size),0,size,{big:null});
         plans.set(id,{speed:rVel,bounce:true,sim});
       });
       customized=true;save();
     },plans);
     for(const id of riders){spark(id);wild.release(id,{asleep:true});}
     syncKick();
     return true;
   },
   groundBlocks(deck){
     if(!state||suspended)return [];
     return ids.filter(id=>!rides(id)).map(id=>{
       const left=deck.left+state[id].x, bottom=deck.top-depth(state,id);
       return {left,right:left+44,top:bottom-36,bottom};
     });
   },
   aim(x,y){
     if(!largeStart||!state||!bigRect)return;
     return ids.filter(id=>drag?.id!==id&&!rides(id)).map(id=>({
       id,x:state[id].x-bigRect.l-3,y:-(depth(state,id)+14),
     })).filter(t=>Math.abs(t.x-x)<=28&&t.y>y+5)
       .sort((a,b)=>a.y-b.y||Math.abs(a.x-x)-Math.abs(b.x-x))[0];
   },
   contact(x,previousY,y){
     if(!largeStart||!state||!bigRect)return;
     const hits=ids.filter(id=>drag?.id!==id&&!rides(id)).map(id=>({
       id,x:state[id].x-bigRect.l-3,y:-(depth(state,id)+14),
     })).filter(t=>Math.abs(t.x-x)<=16&&previousY<=t.y&&y>=t.y)
       .sort((a,b)=>a.y-b.y||Math.abs(a.x-x)-Math.abs(b.x-x));
     return hits[0];
   },
   collide(bigXOffset,bigY,vx=0,vy=0,flightId=null){
     if(!state||!bigRect||suspended||signal.aborted)return false;
     if(flightId!==lastFlightId){lastFlightId=flightId;collided.clear();}
     const bx=bigRect.l+bigXOffset+3,bigH=-bigY;
     const hits=ids.filter(id=>drag?.id!==id&&!rides(id)&&!collided.has(id)
       &&Math.abs(state[id].x-bx)<42&&Math.abs(depth(state,id)-bigH)<38);
     if(!hits.length)return false;
     for(const id of hits)collided.add(id);
     const speedMag=Math.hypot(vx||0,vy||0);
     const baseDist=Math.round(44+clampNum((speedMag-.45)/1.1,0,1)*32);
     const specs=new Map();
     fall(()=>{
       if(seat&&hits.some(id=>above(state,seat,id))){seat=null;onSupportLost?.();}
       for(const id of hits)unseat(state,id,size,null);
       hits.forEach((id,idx)=>{
         clearFlee(id);
         const oldX=state[id].x;
         let dir=Math.abs(vx)>=.35?Math.sign(vx):(Math.sign(oldX-bx)||(oldX>size/2?-1:1));
         const dist=Math.min(76,baseDist+idx*10);
         let target=clamp(oldX+dir*dist,size);
         if(Math.abs(target-oldX)<30){dir=-dir;target=clamp(oldX+dir*dist,size);}
         dropPile(state,id,target,0,size,{big:bx});
         specs.set(id,{kind:'knock',dir,delay:0,hopHeight:Math.round(26+clampNum(speedMag/1.4,0,1)*18)});
       });
       customized=true;save();
     },specs);
     for(const id of hits){spark(id);wild.glance(id);}
     return true;
   },
   finish(x,y,id){
     if(!state)return;
     const previous=largeStart?.x??largeX;
     const hadRiders=Boolean(largeStart&&ids.some(name=>rides(name)));
     largeX=x;largeY=y;largeTilt=0;seat=id;largeStart=null;
     if(previous!==x&&ids.some(name=>rides(name))){
       for(const name of ids)if(rides(name))state[name].x=clamp(state[name].x+x-previous,size);
       customized=true;save();
     }
     if(ids.some(name=>rides(name))){
       for(const name of ids)if(rides(name)){
         paint(name);
         if(hadRiders){
           wild.release(name,{asleep:true});
           animateArt(name,[{scale:'1.14 .86'},{offset:.55,scale:'.96 1.04'},{scale:'1 1'}],{duration:155,easing:'ease-out'});
         }
       }
       syncKick();
     }
   },
   dismount(){
     if(!state)return;
     if(seat){seat=null;onSupportLost?.();}
     fall(()=>{for(const id of ids)if(state[id].on.includes('big'))dropPile(state,id,state[id].x,0,size,{big:bigX()});});
   },
 };
 function place(id){
   if(drag?.id===id&&drag.live)return {held:true,x:drag.x,y:drag.y};
   const onBig=rides(id);
   return {held:false,x:state[id].x+(onBig&&largeStart?largeX-largeStart.x:0),y:depth(state,id)+(onBig?-largeY:0)};
 }
 /** 此刻画面上的位置，飞行途中和落点不同。 */
 function shown(id){
   const at=place(id);
   if(effects.get(id)?.playState!=='running')return at;
   const [x,y=0]=win.getComputedStyle(cache.get(id).shell).translate.split(' ').map(parseFloat);
   return {...at,x,y:-y};
 }
 function paint(id){
   if(suspended||!state)return;
   const node=cache.get(id),{held,x,y}=place(id);
   const onBig=rides(id),bigAir=onBig&&Boolean(largeStart);
   set(node.shell,'--cwn-pile-x',x+'px');set(node.shell,'--cwn-pile-y',(-y)+'px');
   const tilt=held&&!reduced()&&Math.abs(drag.tilt)>=.1?round(drag.tilt)+'deg'
     :bigAir&&!reduced()&&Math.abs(largeTilt)>=.15?round(largeTilt*.72)+'deg':'';
   if(tilt)set(node.shell,'--cwn-pile-tilt',tilt);
   else if(node.shell.style.getPropertyValue('--cwn-pile-tilt'))node.shell.style.removeProperty('--cwn-pile-tilt');
   const flying=effects.get(id)?.playState==='running';
   node.shell.toggleAttribute('data-airborne',flying||bigAir);
   // 大只平时在第 4 层，拎起或飞行时在第 10 层：驮着它的画在它后面，骑着它的画在它前面。
   set(node.shell,'z-index',String(held?9:flying||temporary.has(id)?8:onBig?Math.round(depth(state,id)/14)+(largeStart?9:3):Math.round(y/14)+1));
   if(node.shell.hasAttribute('data-held')!==held)node.shell.toggleAttribute('data-held',held);
   node.shell.toggleAttribute('data-riding',onBig);
   node.shell.toggleAttribute('data-ground',!held&&!y);
   const local=poses.get(id), supported=!held&&state[id].on.length>0, dangling=held||temporary.has(id)||bigAir;
   const danglePose=dangling&&kickFrame&&!reduced()?'dangleB':'dangleA';
   const art=pileArt(id,dangling?{eyes:'open',pose:danglePose}:supported&&local?.pose==='stand'?{...local,pose:'dangleA'}:local,costume,night);
   if(node.shell.hasAttribute('data-costume')!==Boolean(costume))node.shell.toggleAttribute('data-costume',Boolean(costume));
   const pose=held?'held':(temporary.has(id)||bigAir)?'fly':local?.mode??'sleep';
   if(pose!=='sleep')node.shell.removeAttribute('data-puff');
   if(node.shell.dataset.pose!==pose)node.shell.dataset.pose=pose;
   if(node.art.getAttribute('src')!==art)node.art.src=art;
   hit(id,x,y);
 }
 function all(){for(const id of ids)paint(id);}
 function queuePaint(){lane.request('pile-paint',()=>{if(!signal.aborted)all();});}
 function save(){if(!state||!size)return;try{win.localStorage.setItem(key,JSON.stringify(savePile(state,size)));}catch{}}
 const isQrBarExposed=bar=>Boolean(bar&&!bar.hidden&&!bar.classList?.contains('displayNone')&&!form.hasAttribute('data-cwn-drawer')&&form.dataset?.cwnQrFold!=='closed');
 const isQrItemVisible=n=>!n.hidden&&!n.classList?.contains('displayNone')&&!n.classList?.contains('qrq-hidden-by-plugin');
 // Measure once per layout change, never during an idle animation step.
 function geometry(){
   if(suspended||signal.aborted||!root.isConnected)return;
   const area=root.getBoundingClientRect(),w=Math.round(area.width);
   if(!w)return;
   const resized=w!==size;
   if(resized){
     // 从存的位置算，窗口变窄再变宽才能回到原处。
     const saved=state&&!customized?null:readState()??(state&&savePile(state,size));
     if(!state)customized=Boolean(saved);
     size=w;state=saved?loadPile(saved,w):home(w);
   }
   const nextQr=[];
   const bar=qr?.isConnected?qr:(form.isConnected&&doc.getElementById?doc.getElementById('qr--bar'):form.querySelector('#qr--bar'));
   if(isQrBarExposed(bar)&&form.contains(bar)){
     const barBox=bar.getBoundingClientRect();
     if(barBox.width&&barBox.height){
       for(const e of bar.querySelectorAll('.qr--button,#qr--popoutTrigger')){
         if(!isQrItemVisible(e))continue;
         const r=e.getBoundingClientRect();
         if(r.width&&r.height)nextQr.push({left:r.left-area.left,top:r.top-area.top,right:r.right-area.left,bottom:r.bottom-area.top});
       }
     }
   }
   const rocket=form.isConnected&&doc.getElementById?doc.getElementById('quick-reply-rocket-button'):form.querySelector('#quick-reply-rocket-button');
   if(rocket&&isQrItemVisible(rocket)&&form.contains(rocket)){
     const r=rocket.getBoundingClientRect();
     if(r.width&&r.height)nextQr.push({left:r.left-area.left,top:r.top-area.top,right:r.right-area.left,bottom:r.bottom-area.top});
   }
   qrRects=nextQr;
   bigRect=large?.isConnected?(()=>{const b=large.getBoundingClientRect();return {l:b.left-area.left-largeX,r:b.right-area.left-largeX};})():null;
   if(resized)align(state,size,bigX());
   all();
 }
 function queueGeometry(){if(!suspended)lane.request('pile-geometry',geometry);}
 function scheduleGeometry(){
   if(suspended||signal.aborted||geomFrame)return;
   if(typeof win.requestAnimationFrame==='function'){
     geomFrame=win.requestAnimationFrame(()=>{geomFrame=0;geometry();});
   }else queueGeometry();
 }
 function animate(id,keyframes,options){
   const old=effects.get(id);
   if(old){effects.delete(id);old.cancel();}
   if(reduced()||signal.aborted)return;
   // 动的是外壳，点按区域跟着一起走；叠加在原位置上，不影响布局里记的落点。
   // 关键帧仅保留纯 translate（不写 zIndex），让抛物线飞行走 GPU 合成器避免掉帧。
   const shell=cache.get(id)?.shell;
   const effect=shell?.animate?.(keyframes,{...options,composite:'add'});if(!effect)return;
   shell.setAttribute('data-airborne','');
   effects.set(id,effect);
   effect.onfinish=effect.oncancel=()=>{
     if(effects.get(id)===effect){
       effects.delete(id);
       if(!signal.aborted&&!suspended&&state)paint(id);
       else if(!(largeStart&&rides(id)))shell.removeAttribute('data-airborne');
     }
   };
 }
 function animateArt(id,keyframes,options){
   clearArt(id);
   if(reduced()||signal.aborted)return;
   const effect=cache.get(id)?.art.animate?.(keyframes,options);if(!effect)return;
   artEffects.set(id,effect);effect.onfinish=effect.oncancel=()=>{if(artEffects.get(id)===effect)artEffects.delete(id);};
 }
 function dangle(id,ms){
   if(temporary.has(id))win.clearTimeout(temporary.get(id));
   temporary.set(id,win.setTimeout(()=>{temporary.delete(id);paint(id);syncKick();},ms));
   paint(id);syncKick();
 }
 /** 小 Clawd 最高能飞到顶栏下方。 */
 const ceiling=()=>Math.max(0,root.getBoundingClientRect().top-100);
 function spark(id,points=[[36,6,0],[40,10,120],[34,10,220],[38,2,320]],baseDelay=0){
   if(reduced()||signal.aborted)return;
   const shell=cache.get(id)?.shell;
   if(!shell)return;
   const themed=Boolean(costume)||doc.documentElement?.dataset?.cwnHalloween==='on';
   let bag=starEffects.get(id);
   if(!bag){bag=new Set();starEffects.set(id,bag);}
   points.forEach(([x,y,delay],idx)=>{
     const star=doc.createElement('i');
     star.className='cwn-pile-star';star.style.left=x+'px';star.style.top=y+'px';
     if(themed&&idx%2===1)star.setAttribute('data-accent','');
     shell.append(star);
     const fx=star.animate?.([{opacity:1,scale:1},{opacity:0,scale:1.6}],{duration:500,delay:Math.max(0,baseDelay+delay),easing:'steps(4)'});
     if(!fx){star.remove();return;}
     bag.add(fx);
     const done=()=>{bag.delete(fx);if(!bag.size&&starEffects.get(id)===bag)starEffects.delete(id);star.remove();};
     fx.onfinish=fx.oncancel=done;
   });
 }
 function sampleTimes(duration,events=[]){
   if(duration<=0)return [0];
   const count=Math.max(2,Math.ceil(duration/16));
   const raw=[];
   for(let i=0;i<=count;i++)raw.push(duration*i/count);
   for(const ev of events)if(ev&&ev.t>0&&ev.t<duration)raw.push(ev.t);
   raw.sort((a,b)=>a-b);
   const times=[];
   for(const t of raw)if(!times.length||t-times.at(-1)>.5)times.push(t);
   if(times[0]!==0)times.unshift(0);
   times[times.length-1]=duration;
   return times;
 }
 function buildBounceArt(id,path,initialSpeed){
   const dur=path.duration,events=path.events??[];
   const impacts=events.filter(ev=>ev.kind==='wall'||ev.kind==='ceil'||ev.kind==='ground');
   const skidEv=events.find(ev=>ev.kind==='skid');
   const lastGround=[...impacts].reverse().find(ev=>ev.kind==='ground');
   const hasTail=!skidEv&&dur>0;
   const totalDur=hasTail?dur+150:dur;
   const spinDir=Math.abs(initialSpeed.x)>1.1?Math.sign(initialSpeed.x):0;
   const firstGround=impacts.find(ev=>ev.kind==='ground');
   const spinEnd=firstGround&&firstGround.t>80?firstGround.t:dur*.72;
   const baseTurn=spinDir*360;
   const extra=[];
   for(const ev of impacts){
     if(ev.t+55<dur)extra.push({t:ev.t+55});
     if(ev.t+120<dur)extra.push({t:ev.t+120});
   }
   const times=sampleTimes(dur,[...events,...extra]);
   const frames=[];
   let lastOff=-1;
   const push=(t,angle,sx,sy)=>{
     const off=totalDur>0?clampNum(t/totalDur,0,1):1;
     if(off<=lastOff&&frames.length)return;
     lastOff=off;
     frames.push({offset:off,rotate:round(angle)+'deg',scale:round(sx)+' '+round(sy)});
   };
   for(const t of times){
     const p=path.at(t);
     let angle=baseTurn;
     if(spinDir&&t<=spinEnd)angle=baseTurn*clampNum(t/Math.max(1,spinEnd),0,1);
     else if(p.skidding){
       const skidStart=skidEv?.t??Math.max(0,dur-140),skidLen=Math.max(1,dur-skidStart);
       const u=clampNum((t-skidStart)/skidLen,0,1);
       const skidDir=skidEv?.dir||Math.sign(p.vx||0)||Math.sign(initialSpeed.x)||1;
       const lean=u<.72?-skidDir*10.5:-skidDir*10.5*(1-(u-.72)/.28);
       angle=baseTurn+lean;
     }else if(t<dur){
       const vx=Number.isFinite(p.vx)?p.vx:0;
       angle=baseTurn+(Math.abs(vx)<.05?0:clampNum(vx*18,-26,26));
     }
     let sx=1,sy=1,hitEv=null;
     for(const ev of impacts)if(ev.t<=t&&t-ev.t<=125)hitEv=ev;
     if(hitEv){
       const dt=t-hitEv.t,k=clampNum((hitEv.speed??.6)/.9,.45,1.15);
       const peak=hitEv.kind==='wall'?[1-.22*k,1+.22*k]:[1+.22*k,1-.24*k];
       const reb=hitEv.kind==='wall'?[1+.06*k,1-.06*k]:[1-.06*k,1+.07*k];
       if(dt<=12)[sx,sy]=peak;
       else if(dt<=70){const u=(dt-12)/58;sx=peak[0]+(reb[0]-peak[0])*u;sy=peak[1]+(reb[1]-peak[1])*u;}
       else{const u=(dt-70)/55;sx=reb[0]+(1-reb[0])*u;sy=reb[1]+(1-reb[1])*u;}
     }else if(t<dur&&!p.skidding&&Math.abs(p.vy??0)>.45){
       sx=.94;sy=1.07;
     }
     push(t,angle,sx,sy);
   }
   if(hasTail){
     const k=clampNum((lastGround?.speed??path.impactSpeed??.55)/.9,.4,1.1);
     push(dur+20,baseTurn,1+.2*k,1-.22*k);
     push(dur+80,baseTurn,1-.05*k,1+.06*k);
     push(totalDur,baseTurn,1,1);
   }
   if(frames.length<2)return;
   frames[frames.length-1].offset=1;
   animateArt(id,frames,{duration:totalDur});
   let bursts=0;
   for(const ev of impacts){
     if(bursts>=3||(ev.speed??0)<.7)continue;
     bursts++;
     const pts=ev.kind==='wall'
       ?(ev.side<0?[[2,10,0],[6,4,70],[4,18,140]]:[[34,10,0],[30,4,70],[32,18,140]])
       :ev.kind==='ceil'?[[12,2,0],[22,0,70],[17,6,140]]:[[6,30,0],[26,30,70],[16,26,140]];
     spark(id,pts,Math.round(ev.t));
   }
 }
 /** 执行 change，位置变了的小 Clawd 从原处飞落到新位置，不直接跳过去。plans 可为单个 {id,speed,bounce} 或按 id 索引的 Map。 */
 function fall(change,plans=null){
   const from=new Map(ids.map(id=>[id,{rest:place(id),seen:shown(id)}]));
   change();all();
   const durations=new Map();
   if(reduced()||signal.aborted)return durations;
   const getSpec=id=>plans instanceof Map?plans.get(id):plans?.id===id?plans:null;
   for(const id of ids){
     const {rest,seen}=from.get(id),b=place(id),dx=seen.x-b.x,drop=seen.y-b.y;
     if(b.held||rest.x===b.x&&rest.y===b.y)continue;
     const spec=getSpec(id);
     const minY=Math.min(0,-drop,b.y-ceiling());
     if(spec?.kind==='bonk'){
       const {sim,hit:bonkHit}=spec;
       const approachDur=Math.max(40,Math.round(bonkHit.t));
       const hx=bonkHit.x-b.x,hy=bonkHit.y+b.y;
       const reboundDur=Math.round(clampNum(220+Math.abs(hx)*1.4,240,360));
       const totalDur=approachDur+reboundDur;
       const appTimes=sampleTimes(approachDur);
       const frames=appTimes.map(t=>{
         const p=sim.at(Math.min(bonkHit.t,t));
         return {offset:t/totalDur,translate:round(p.x-b.x)+'px '+round(p.y+b.y)+'px'};
       });
       const arcH=clampNum(22+bonkHit.speed*18,22,48);
       for(let i=1;i<=8;i++){
         const u=i/8,x=hx*(1-u),y=i===8?0:clampNum(hy*(1-u)-4*arcH*u*(1-u),minY,0);
         frames.push({offset:(approachDur+reboundDur*u)/totalDur,translate:round(x)+'px '+round(y)+'px'});
       }
       dangle(id,totalDur);durations.set(id,totalDur);
       animate(id,frames,{duration:totalDur});
       const artDur=totalDur+140,hitOff=approachDur/artDur,endOff=totalDur/artDur;
       const inTilt=clampNum((bonkHit.vx||bonkHit.dir)*18,-24,24);
       animateArt(id,[
         {offset:0,rotate:round(inTilt)+'deg',scale:'1 1'},
         {offset:Math.max(.02,hitOff-.02),rotate:round(inTilt)+'deg',scale:'1 1'},
         {offset:hitOff,rotate:round(-bonkHit.dir*16)+'deg',scale:'.72 1.28'},
         {offset:Math.min(endOff-.02,hitOff+60/artDur),rotate:round(-bonkHit.dir*14)+'deg',scale:'1.06 .94'},
         {offset:endOff,rotate:'0deg',scale:'1.2 .8'},
         {offset:Math.min(.98,(totalDur+65)/artDur),rotate:'0deg',scale:'.95 1.06'},
         {offset:1,rotate:'0deg',scale:'1 1'},
       ],{duration:artDur});
       const pts=bonkHit.dir>0?[[34,10,0],[30,4,70],[32,18,140]]:[[2,10,0],[6,4,70],[4,18,140]];
       spark(id,pts,approachDur);
       continue;
     }
     if(spec?.kind==='knock'){
       const delay=Math.max(0,Math.round(spec.delay??0));
       const hopDur=Math.round(clampNum(280+Math.abs(dx)*1.1,300,400));
       const totalDur=delay+hopDur,hopH=clampNum(spec.hopHeight??30,22,46),dir=spec.dir||Math.sign(-dx)||1;
       const frames=[{offset:0,translate:round(dx)+'px '+round(-drop)+'px'}];
       if(delay>0)frames.push({offset:delay/totalDur,translate:round(dx)+'px '+round(-drop)+'px'});
       for(let i=1;i<=8;i++){
         const u=i/8,x=dx*(1-u),y=i===8?0:clampNum((-drop)*(1-u)-4*hopH*u*(1-u),minY,0);
         frames.push({offset:(delay+hopDur*u)/totalDur,translate:round(x)+'px '+round(y)+'px'});
       }
       dangle(id,totalDur);durations.set(id,totalDur);
       animate(id,frames,{duration:totalDur});
       const artDur=totalDur+130,startOff=delay/artDur,endOff=totalDur/artDur;
       const artFrames=[{offset:0,rotate:'0deg',scale:'1 1'}];
       if(delay>0)artFrames.push({offset:startOff,rotate:'0deg',scale:'1 1'});
       artFrames.push(
         {offset:Math.min(endOff-.04,(delay+28)/artDur),rotate:round(dir*16)+'deg',scale:'.84 1.18'},
         {offset:Math.min(endOff-.02,(delay+hopDur*.55)/artDur),rotate:round(dir*10)+'deg',scale:'.96 1.04'},
         {offset:endOff,rotate:'0deg',scale:'1.22 .78'},
         {offset:Math.min(.98,(totalDur+60)/artDur),rotate:'0deg',scale:'.95 1.06'},
         {offset:1,rotate:'0deg',scale:'1 1'},
       );
       animateArt(id,artFrames,{duration:artDur});
       continue;
     }
     const bounds={minX:clamp(0,size)-b.x,maxX:clamp(size,size)-b.x,minY,ground:[[0,0]]};
     if(spec?.bounce){
       const useSim=spec.sim&&b.y===0&&Math.abs(b.x-spec.sim.end)<=2;
       const path=useSim?spec.sim:flightPath({x:dx,y:-drop},spec.speed,bounds,0,false,null,{bounce:true});
       dangle(id,path.duration);durations.set(id,path.duration);
       const times=sampleTimes(path.duration,path.events);
       const corr=useSim?b.x-path.end:0;
       animate(id,times.map((t,idx)=>{
         const p=path.at(t);
         const u=path.duration>0?t/path.duration:1;
         const rx=idx===times.length-1?0:(useSim?p.x-b.x+corr*u:p.x);
         const ry=idx===times.length-1?0:p.y;
         return {offset:u,translate:round(rx)+'px '+round(ry)+'px'};
       }),{duration:path.duration});
       buildBounceArt(id,path,spec.speed);
     }else{
       const path=flightPath({x:dx,y:-drop},spec?.speed??{x:0,y:0},bounds,0,false,0,{bounce:false});
       dangle(id,path.duration);durations.set(id,path.duration);
       const frames=Math.ceil(path.duration/16);
       animate(id,Array.from({length:frames+1},(_,i)=>{
         const p=path.at(path.duration*i/frames);
         return {translate:round(p.x)+'px '+round(p.y)+'px'};
       }),{duration:path.duration});
       if(drop>=24){
         const artDur=path.duration+120,endOff=path.duration/artDur;
         animateArt(id,[
           {offset:0,scale:'1 1'},
           {offset:Math.max(.02,endOff-.01),scale:'.96 1.04'},
           {offset:endOff,scale:'1.14 .86'},
           {offset:Math.min(.98,(path.duration+55)/artDur),scale:'.97 1.03'},
           {offset:1,scale:'1 1'},
         ],{duration:artDur});
       }
     }
   }
   return durations;
 }
 function detectBigBonk(sim,big,startX,speed){
   if(big===null)return null;
   const dur=sim.duration,bigBase=seat?depth(state,seat)+14:Math.max(0,-largeY);
   const minH=seat?bigBase+4:0;
   const step=16;
   for(let t=step;t<=dur+step;t+=step){
     const cur=Math.min(dur,t),p=sim.at(cur),h=-p.y;
     if(Math.abs(p.x-big)<40&&h>=minH&&h<=bigBase+56){
       const approaching=Math.abs(startX-big)>=40||cur===dur||(p.vx&&Math.sign(p.vx)===Math.sign(big-startX));
       if(approaching){
         const prev=sim.at(Math.max(0,cur-4));
         const vx=Number.isFinite(p.vx)&&p.vx!==0?p.vx:(Number.isFinite(prev.vx)&&prev.vx!==0?prev.vx:speed.x);
         const vy=Number.isFinite(p.vy)?p.vy:(Number.isFinite(prev.vy)?prev.vy:speed.y);
         const dir=Math.sign(vx)||Math.sign(big-startX)||Math.sign(speed.x)||1;
         return {t:cur,x:p.x,y:p.y,vx,vy,dir,speed:Math.min(2,Math.max(Math.hypot(vx,vy),Math.hypot(speed.x,speed.y)))};
       }
     }
     if(cur>=dur)break;
   }
   return null;
 }
 function scheduleFlee(id,fromX,waitMs){
   clearFlee(id);
   if(reduced()||signal.aborted)return;
   const timers=[];
   const addTimer=(fn,ms)=>{
     const t=win.setTimeout(()=>{
       const idx=timers.indexOf(t);if(idx>=0)timers.splice(idx,1);
       if(!timers.length&&fleeTimers.get(id)===timers)fleeTimers.delete(id);
       fn();
     },ms);
     timers.push(t);
   };
   fleeTimers.set(id,timers);
   addTimer(()=>{
     if(signal.aborted||reduced()||!state||drag||state[id].on.length||carries(id)||temporary.has(id))return;
     const oldX=state[id].x;
     const prefDir=Math.sign(oldX-fromX)||(oldX>size/2?-1:1);
     const want=48+Math.round(Math.random()*42);
     let target=null,dir=prefDir;
     for(const d of [prefDir,-prefDir]){
       for(let dist=want;dist>=48;dist-=6){
         const cand=clamp(oldX+d*dist,size);
         if(Math.abs(cand-oldX)>=44&&!occupied(id,cand,oldX)){target=cand;dir=d;break;}
       }
       if(target!==null)break;
     }
     if(target===null)return;
     dropPile(state,id,target,0,size,{big:bigX()});
     const newX=state[id].x,dx=oldX-newX;
     if(Math.abs(dx)<24)return;
     customized=true;save();
     wild.hold(id);
     poses.set(id,{pose:'walkA',eyes:'open',face:dir,mode:'walk'});paint(id);
     const dur=380,hops=3,frames=[];
     for(let i=0;i<=hops*2;i++){
       const u=i/(hops*2),hop=i%2?-8:0;
       frames.push({offset:u,translate:round(dx*(1-u))+'px '+hop+'px'});
     }
     animate(id,frames,{duration:dur,easing:'linear'});
     animateArt(id,[
       {offset:0,rotate:round(dir*8)+'deg',scale:'1 1'},
       {offset:.5,rotate:round(dir*10)+'deg',scale:'.94 1.06'},
       {offset:1,rotate:'0deg',scale:'1 1'},
     ],{duration:dur});
     addTimer(()=>{
       if(signal.aborted||reduced()||drag?.id===id)return;
       poses.set(id,{pose:'walkB',eyes:'open',face:dir,mode:'walk'});paint(id);
     },130);
     addTimer(()=>{
       if(signal.aborted||reduced()||drag?.id===id)return;
       poses.set(id,{pose:'walkA',eyes:'open',face:dir,mode:'walk'});paint(id);
     },260);
     addTimer(()=>{
       if(signal.aborted||drag?.id===id)return;
       wild.release(id,{asleep:true});
     },dur+20);
   },Math.max(120,Math.round(waitMs)));
 }
 function tap(id){
   const now=nowMs(),prev=tapStats.get(id);
   const count=prev&&now-prev.at<680?prev.count+1:1;
   tapStats.set(id,{count,at:now});
   if(id==='wizard'&&!reduced())spark(id);
   if(count>=4){
     tapStats.delete(id);
     wild.poke(id);
     if(!reduced()){
       animateArt(id,[
         {rotate:'0deg',scale:'1 1'},
         {offset:.25,rotate:'-14deg',scale:'1.1 .9'},
         {offset:.55,rotate:'14deg',scale:'.94 1.08'},
         {offset:.8,rotate:'-8deg',scale:'1.04 .96'},
         {rotate:'0deg',scale:'1 1'},
       ],{duration:360,easing:'ease-out'});
       spark(id,[[12,4,0],[24,0,60],[34,6,120]]);
     }
     for(const o of ids)if(o!==id&&Math.abs(state[o].x-state[id].x)<60)wild.glance(o);
     return;
   }
   const jump=6+(count-1)*2;
   if(wild.poke(id))animate(id,[{translate:'0 0'},{offset:.25,translate:`0 ${-jump}px`},{translate:'0 0'}],{id:'cwn-poke',duration:460});
   else dangle(id,460);
 }
 function begin(e,id){
   if(e.button!==0||!state||drag)return;
   const snapshot=Object.fromEntries(ids.map(x=>[x,{x:state[x].x,on:[...state[x].on]}]));
   // 连戳第三跳有 10px，不能当成飞行中的抓取。
   const rest=place(id),seen=effects.get(id)?.id==='cwn-poke'?rest:shown(id);
   const air=Math.abs(seen.x-rest.x)+Math.abs(seen.y-rest.y)>8,{x,y}=air?seen:rest;
   const ts=Number.isFinite(e.timeStamp)?e.timeStamp:0;
   const thresh=e.pointerType==='touch'?11:5;
   const maxLift=Math.max(130,ceiling(),y);
   drag={id,pointer:e.pointerId,cx:e.clientX,cy:e.clientY,snapshot,base:x,lift:y,x,y,live:false,petted:false,thresh,maxLift,samples:[],tilt:0,lastX:e.clientX,lastAt:ts,lastPerf:nowMs()};
   // 只接管被碰到的这一只，不打断另外两只正在散步或眨眼的同伴。
   wild.hold(id);
   effects.get(id)?.cancel();clearArt(id);clearStars(id);clearFlee(id);clearPet();
   cache.get(id).grip.setPointerCapture?.(e.pointerId);holdPointer(doc,true);cache.get(id).grip.blur?.();
   if(air){
     hold(id);
     if(!reduced()){
       animateArt(id,[{scale:'.88 1.14'},{offset:.45,scale:'1.05 .96'},{scale:'1 1'}],{duration:160,easing:'ease-out'});
       spark(id,[[10,4,0],[34,8,70]]);
     }
   }else if(!reduced()){
     petTimer=win.setTimeout(()=>{
       petTimer=0;if(!drag||drag.id!==id||drag.live||reduced()||signal.aborted)return;
       drag.petted=true;
       const hadGrudge=flingStats.has(id);
       flingStats.delete(id);tapStats.delete(id);
       wild.pet(id);
       animateArt(id,[{scale:'1.16 .84'},{offset:.5,scale:'.95 1.06'},{scale:'1 1'}],{duration:260,easing:'ease-out'});
       spark(id,hadGrudge?[[12,4,0],[24,2,60],[34,6,120],[18,0,180]]:[[14,4,0],[30,6,90]]);
     },450);
   }
 }
 function hold(id){
   clearPet();
   const riders=ids.filter(o=>o!==id&&above(state,o,id));
   for(const o of riders)wild.hold(o);
   fall(()=>{drag.live=true;if(seat&&above(state,seat,id)){seat=null;onSupportLost?.();}unseat(state,id,size,bigX());});
   for(const o of riders)wild.release(o,{asleep:true});
   syncKick();
 }
 function move(e,id){
   if(!drag||drag.id!==id||drag.pointer!==e.pointerId)return;
   const dx=e.clientX-drag.cx,dy=e.clientY-drag.cy;
   if(!drag.live&&Math.abs(dx)+Math.abs(dy)<drag.thresh)return;
   if(!drag.live)hold(id);
   drag.x=clamp(drag.base+dx,size);drag.y=Math.max(0,Math.min(drag.maxLift,drag.lift-dy));
   // 记手的位置而不是被限住的位置，举到最高处再往上甩才有速度。
   trackPoint(drag.samples,{at:e.timeStamp,x:drag.base+dx,y:dy-drag.lift});
   const ts=Number.isFinite(e.timeStamp)?e.timeStamp:0;
   const dt=drag.lastAt&&ts?Math.max(1,ts-drag.lastAt):16;
   const vx=(e.clientX-drag.lastX)/dt;
   drag.lastX=e.clientX;if(ts)drag.lastAt=ts;drag.lastPerf=nowMs();
   const nextTilt=reduced()?0:dragTilt(vx,drag.tilt,dt);
   drag.tilt=Number.isFinite(nextTilt)?nextTilt:0;
   if(Math.abs(drag.tilt)>=.25)queueTiltSettle();
   paint(id);
 }
 function end(e,id,aborted=false){
   if(!drag||drag.id!==id||drag.pointer!==e.pointerId)return;
   clearPet();holdPointer(doc,false);stopTilt();
   const hand=drag,speed=aborted?{x:0,y:0}:throwSpeed(hand.samples,e.timeStamp);
   const throwMag=Math.hypot(speed.x,speed.y);
   const plans=new Map();
   const glanced=[],victimSparks=[],cushions=[];
   let bonkPayload=null,shouldFlee=false,cushionBig=false;
   const durations=fall(()=>{
     drag=null;
     if(!hand.live)return;
     if(aborted){state=hand.snapshot;return;}
     const big=bigX();
     // 松手时下面有同伴，手又不快，就直接落上去，不再顺着惯性飘走。
     const caught=hand.y>=8&&Math.abs(speed.x)<.6&&speed.y>-.45&&perch(state,id,hand.x,{big}).on.length>0;
     if(caught){
       dropPile(state,id,hand.x,hand.y,size,{big});
       plans.set(id,{speed:{x:0,y:0},bounce:false});
       for(const sup of state[id].on){
         if(sup==='big')cushionBig=true;
         else cushions.push(sup);
       }
     }else{
       const minW=clamp(0,size),maxW=clamp(size,size);
       const worldBounds={minX:minW,maxX:maxW,minY:-Math.max(hand.y,ceiling()),ground:[[minW,maxW]]};
       const isThrown=throwMag>=.35;
       const sim=isThrown?flightPath({x:hand.x,y:-hand.y},speed,worldBounds,0,false,null,{bounce:true}):null;
       if(throwMag>=.45){
         const now=nowMs(),prev=flingStats.get(id);
         const count=prev&&now-prev.at<=FLING_WINDOW?prev.count+1:1;
         if(count>=3){flingStats.delete(id);shouldFlee=true;}
         else flingStats.set(id,{count,at:now});
         const bonkHit=detectBigBonk(sim,big,hand.x,speed);
         if(bonkHit){
           const reboundDist=Math.round(42+clampNum((bonkHit.speed-.45)/1.1,0,1)*18);
           let reboundX=clamp(bonkHit.x-bonkHit.dir*reboundDist,size);
           if(Math.abs(reboundX-big)<40)reboundX=clamp(big+bonkHit.dir*(40+reboundDist),size);
           dropPile(state,id,reboundX,0,size,{big});
           plans.set(id,{kind:'bonk',sim,hit:bonkHit});
           bonkPayload={dir:bonkHit.dir,speed:round(bonkHit.speed),by:id};
         }else{
           const landX=clamp(sim.end,size);
           const firstGround=sim.events?.find(ev=>ev.kind==='ground');
           let direct=ids.filter(o=>o!==id&&!rides(o)&&Math.abs(state[o].x-landX)<36);
           let hitAtLand=true;
           if(!direct.length&&firstGround&&firstGround.t>=40){
             direct=ids.filter(o=>o!==id&&!rides(o)&&Math.abs(state[o].x-firstGround.x)<32);
             hitAtLand=false;
           }
           if(direct.length){
             const affected=[...new Set([...direct,...ids.filter(o=>o!==id&&!rides(o)&&direct.some(v=>above(state,o,v)))])]
               .sort((a,b)=>depth(state,a)-depth(state,b));
             const sampleT=firstGround?Math.max(0,firstGround.t-2):Math.max(0,sim.duration-25);
             const tailVx=sim.at(Math.max(0,sim.duration-25)).vx;
             const hitVx=hitAtLand&&Math.abs(tailVx)>=.05?tailVx:(sim.at(sampleT).vx||speed.x);
             const hitDir=Math.sign(hitVx)||Math.sign(landX-hand.x)||Math.sign(speed.x)||1;
             const impSpeed=Math.min(2,Math.max(Math.abs(hitVx),throwMag));
             const baseDist=Math.round(40+clampNum((impSpeed-.45)/1.1,0,1)*32);
             const impactAt=Math.round(!hitAtLand||(firstGround&&Math.abs(firstGround.x-landX)<44)?firstGround.t:Math.max(0,sim.duration-60));
             const lostBig=Boolean(seat&&affected.some(v=>above(state,seat,v)));
             if(lostBig){seat=null;onSupportLost?.();}
             const floorBig=lostBig?null:big;
             for(const v of affected)unseat(state,v,size,floorBig);
             affected.forEach((v,idx)=>{
               clearFlee(v);
               const oldX=state[v].x;
               let dir=hitDir;
               const dist=Math.min(72,baseDist+idx*12);
               let target=clamp(oldX+dir*dist,size);
               if(Math.abs(target-oldX)<30){dir=-dir;target=clamp(oldX+dir*dist,size);}
               dropPile(state,v,target,0,size,{big:floorBig,absent:id});
               plans.set(v,{kind:'knock',dir,delay:impactAt,hopHeight:Math.round(24+clampNum(impSpeed/1.4,0,1)*16)});
               glanced.push(v);victimSparks.push([v,impactAt]);
             });
             dropPile(state,id,landX,0,size,{big:floorBig});
             plans.set(id,{speed,bounce:true,sim});
           }else{
             dropPile(state,id,landX,hand.y,size,{big});
             plans.set(id,{speed,bounce:true,sim});
           }
         }
       }else{
         const landX=isThrown?clamp(sim.end,size):clamp(ballistics({x:hand.x,y:-hand.y},speed,-ceiling()).x,size);
         dropPile(state,id,landX,hand.y,size,{big});
         plans.set(id,{speed,bounce:isThrown,sim});
       }
     }
     if(state[id].on.length)stacked=nowMs();
     customized=true;save();
   },plans);
   syncKick();
   for(const [v,delay] of victimSparks)spark(v,undefined,delay);
   if(cushionBig)onCushion?.();
   for(const sup of cushions)animateArt(sup,[{scale:'1.13 .87'},{offset:.55,scale:'.97 1.03'},{scale:'1 1'}],{duration:145,easing:'ease-out'});
   if(bonkPayload)onBonk?.(bonkPayload);
   // 滚动暂停可能恰好在按住期间结束，松手后补回待机。
   if(!reading&&!reduced())refreshIdle();
   if(hand.live){
     wild.release(id,{asleep:true});
     for(const v of glanced){wild.release(v,{asleep:true});wild.glance(v);}
   }else if(aborted){
     wild.release(id);
   }else if(!hand.petted){
     tap(id);
   }
   if(shouldFlee&&!reduced())scheduleFlee(id,hand.x,(durations.get(id)??240)+140);
 }
 for(const id of ids){
   const shell=doc.createElement('span'),art=doc.createElement('img'),grip=doc.createElement('button');
   shell.className='cwn-pile-piece';shell.dataset.clawdId=id;art.alt='';art.draggable=false;
   grip.type='button';grip.setAttribute('aria-label','Small Clawd: '+id);
   on(shell,['animationend','animationcancel'],e=>{if(e.animationName==='cwn-puff')shell.removeAttribute('data-puff');});
   shell.append(art,grip);root.append(shell);cache.set(id,{shell,art,grip});
   on(grip,['swiped-left','swiped-right'],e=>e.stopPropagation());
   on(grip,['pointerdown'],e=>begin(e,id));on(grip,['pointermove'],e=>move(e,id));
   on(grip,['pointerup','lostpointercapture'],e=>end(e,id));on(grip,['pointercancel'],e=>end(e,id,true));
   on(grip,['click'],e=>{if(e.detail===0)tap(id);});
 }
 const ro=new win.ResizeObserver(scheduleGeometry);
 const qrWatch=new win.MutationObserver(()=>{if(isQrBarExposed(qr))scheduleGeometry();});
 const outer=new win.MutationObserver(records=>{
   if(Array.isArray(records)&&records.every(r=>r.type==='attributes')){
     scheduleGeometry();
     return;
   }
   const next=form.isConnected&&doc.getElementById?doc.getElementById('qr--bar'):form.querySelector('#qr--bar');
   const ownedQr=next&&form.contains(next)?next:null;
   if(ownedQr===qr)return;
   if(qr)ro.unobserve(qr);
   qrWatch.disconnect();qr=ownedQr;
   if(qr){ro.observe(qr);qrWatch.observe(qr,{childList:true,subtree:true});}
   if(isQrBarExposed(qr)||!qr)scheduleGeometry();
 });
 ro.observe(root);qr=form.querySelector('#qr--bar');
 if(qr){ro.observe(qr);qrWatch.observe(qr,{childList:true,subtree:true});}
 outer.observe(form,{childList:true,attributes:true,attributeFilter:['data-cwn-drawer','data-cwn-qr-fold']});
 on(win,['resize'],scheduleGeometry,{passive:true});
 on(win.visualViewport,['resize','scroll'],scheduleGeometry,{passive:true});

 function occupied(id,x,from=x){
   return ids.find(other=>other!==id&&!state[other].on.length&&Math.abs(state[other].x-x)<36&&Math.abs(state[other].x-x)<=Math.abs(state[other].x-from))
     ??(bigRect&&!largeStart&&x+32>bigRect.l+largeX&&x<bigRect.r+largeX&&Math.abs(x+16-(bigRect.l+bigRect.r)/2-largeX)<=Math.abs(from+16-(bigRect.l+bigRect.r)/2-largeX)?'big':null);
 }
 function choose(id,propose){
   const at=state[id].x;
   for(let i=0;i<12;i++){
     const to=clamp(at+propose(),size),direction=Math.sign(to-at);
     if(!direction)continue;
     let blocked=false;
     for(let x=at+direction*2;;x+=direction*2){if(occupied(id,x,x-direction*2)){blocked=true;break;}if(x===to)break;}
     if(!blocked)return {to,direction};
   }
   return null;
 }
 const carries=id=>ids.some(x=>state[x].on.includes(id))||seat===id;
 const wild=createPileIdle({ids,clock:{now:nowMs,after:(f,ms)=>win.setTimeout(f,ms),cancel:t=>win.clearTimeout(t)},
   ready:()=>Boolean(state&&size),
   puff(id){
     const piece=cache.get(id).shell;
     piece.toggleAttribute('data-small-z',Math.random()<.5);
     piece.setAttribute('data-puff','');
   },
   visual(id,pose){poses.set(id,{...pose});paint(id);},
   carrier:carries,
   descend(id){
     if(!state[id].on.length)return 'ground';
     if(largeStart&&rides(id))return 'defer';
     if(nowMs()-stacked<STACK_REST||Math.random()<.25)return 'stay';
     const old=state[id].x,y=depth(state,id);
     const direction=Math.random()<.5?-1:1;let target=null;
     for(let d=34;d<size&&target===null;d+=2)for(const dir of [direction,-direction]){
       const x=clamp(old+d*dir,size);if(!occupied(id,x)){target=x;break;}
     }
     if(target===null)return 'none';
     dropPile(state,id,target,0,size,{big:bigX()});
     animate(id,[{translate:(old-target)+'px '+(-y)+'px'},{offset:.35,translate:Math.round((old-target)*.55)+'px '+(-y-14)+'px'},{translate:'0 0'}],{duration:520});
     return 'hop';
   },
   climb(id){
     const x=state[id].x,near=ids.filter(o=>o!==id&&!rides(o)&&!(seat&&above(state,seat,o))&&poses.get(o).mode==='sleep'&&Math.abs(state[o].x-x)<=64)
       .sort((a,b)=>Math.abs(state[a].x-x)-Math.abs(state[b].x-x))[0];
     if(!near||carries(id)||Math.random()<.5)return;
     dropPile(state,id,state[near].x,Infinity,size,{big:bigX()});
     const dx=x-state[id].x,y=depth(state,id);
     animate(id,[{translate:dx+'px '+y+'px'},{offset:.65,translate:Math.round(dx*.35)+'px -14px'},{translate:'0 0'}],{duration:520});
   },
   choose:(id,propose)=>carries(id)?null:choose(id,propose),
   step(id,target){
     if(carries(id))return {kind:'blocked'};
     const at=state[id].x;if((target.to-at)*target.direction<=0)return {kind:'arrived'};
     const next=at+target.direction*2, hit=occupied(id,next,at);
     if(next!==clamp(next,size)||hit){const back=at-target.direction*2;if(back===clamp(back,size)&&!occupied(id,back))state[id].x=back;return {kind:'blocked',hit:ids.includes(hit)?hit:null};}
     state[id].x=next;return {kind:'step'};
   },
   arrive(){},
   persist(){customized=true;save();},
   disturb:id=>wild.glance(id),
 });
 function refreshIdle(){
   root.toggleAttribute('data-resting',!reduced()&&!drag&&!signal.aborted&&!reading);
   if(reduced()||signal.aborted||drag){
     wild.stop();
     if(effects.size){for(const effect of effects.values())effect.cancel();effects.clear();if(!signal.aborted&&!suspended&&state)all();}
     clearAllArt();clearAllFlee();clearPet();
     if(reduced()||signal.aborted){stopKick();stopTilt();clearAllStars();clearTiltStyles();}
   }else if(reading)wild.stop();
   else wild.start();
 }
 function resetPosition(){
   clearPet();clearAllFlee();flingStats.clear();tapStats.clear();
   try{win.localStorage.removeItem(key);win.localStorage.removeItem(base);}catch{}
   customized=false;
   if(!state||!size)return;
   fall(()=>{state=home(size);align(state,size,bigX());});
   for(const id of ids)wild.release(id,{asleep:true});
 }
 /** load 返回换装画法，没有装扮时为 null。 */
 function setAppearance(load,isNight){
   if(load===wearing&&isNight===night)return;
   wearing=load;night=isNight;
   if(!load)costume=null;
   else void load().then(cells=>{
     if(signal.aborted||load!==wearing)return;costume=cells;all();
   }).catch(()=>win.toastr.warning('小 Clawd 的装扮未能加载。'));
   all();
 }
  on(media,['change'],refreshIdle);on(doc,['visibilitychange'],refreshIdle);refreshIdle();queueGeometry();setAppearance(dress,night);
 return {
   ride,
   isCustomized:()=>customized,
   resetPosition,
   setReading(next){if(reading===next)return;reading=next;refreshIdle();},
   peek(on){root.toggleAttribute('data-peek',on&&!seat&&!drag&&!reduced());},
   setAppearance,setSuspended(next){
     if(next===suspended)return;
     suspended=next;root.toggleAttribute('data-cwn-scroll-hidden',suspended);
     if(suspended){stopGeometry();clearPet();for(const timer of temporary.values())win.clearTimeout(timer);temporary.clear();stopKick();stopTilt();clearAllFlee();clearAllStars();clearAllArt();clearTiltStyles();}
     refreshIdle();
     if(!suspended)queueGeometry();
   },setMotion(enabled){if(motion===enabled)return;motion=enabled;refreshIdle();},
   dispose(){if(drag){holdPointer(doc,false);drag=null;}stopGeometry();clearPet();life.abort();ro.disconnect();qrWatch.disconnect();outer.disconnect();stopKick();stopTilt();clearAllFlee();clearAllStars();clearAllArt();clearTiltStyles();refreshIdle();for(const timer of temporary.values())win.clearTimeout(timer);temporary.clear();root.remove();}
 };
}
