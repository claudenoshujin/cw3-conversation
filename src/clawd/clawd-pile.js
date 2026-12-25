import {ids,home,clamp,loadPile,savePile,depth,above,perch,align,unseat,dropPile} from './pile-layout.js';
import {pileArt} from './pile-sprites.js';
import {createPileIdle} from './pile-idle.js';
import {flightPath,trackPoint,throwSpeed,throwDrift} from './clawd-kinetics.js';

// 亲手叠好的至少保持这么久，才会自己跳下来。
const STACK_REST=120000;
// 飞落和跳跃途中叠加的层级，免得从同伴背后穿过去。
const AIRBORNE=5;

/** Local companion stack. Only an enabled stack observes its own width/QR edge. */
export function mountClawdPile({doc,win,form,lane,large,motion=true,dress=null,night=false,suspended=false,onSupportLost}){
 const life=new AbortController(),signal=life.signal,root=doc.createElement('div');
 root.className='cwn-pile';root.setAttribute('aria-label','Clawd companions');form.append(root);
 root.toggleAttribute('data-cwn-scroll-hidden',suspended);
 const cache=new Map(), key='cw3:clawd-pile-positions',base='claude-web-clawd-pile-v3', media=win.matchMedia('(prefers-reduced-motion: reduce)');
 const readState=()=>{try{return JSON.parse(win.localStorage.getItem(key)??win.localStorage.getItem(base)??'null');}catch{return null;}};
 let size=0,state=null,customized=false,drag=null,qr=null,qrRects=[],bigRect=null,largeX=0,largeY=0,seat=null,largeStart=null;
 const temporary=new Map(),poses=new Map(),effects=new Map(),impacts=new Map();let costume=null,wearing=null,stacked=-Infinity,reading=false;
 const on=(node,events,handler,options={})=>events.forEach(t=>node?.addEventListener(t,handler,{...options,signal}));
 const reduced=()=>suspended||!motion||media.matches||doc.hidden;
 const set=(el,key,value)=>{if(el.style.getPropertyValue(key)!==value)el.style.setProperty(key,value);};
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
     seat=null;largeX=x;largeY=y;
   },
   move(x,y){
     largeX=x;largeY=y;
     if(largeStart&&state&&ids.some(id=>rides(id)))queuePaint();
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
   finish(x,y,id){
     if(!state)return;
     const previous=largeStart?.x??largeX;
     largeX=x;largeY=y;seat=id;largeStart=null;
     if(previous!==x&&ids.some(name=>rides(name))){
       for(const name of ids)if(rides(name))state[name].x=clamp(state[name].x+x-previous,size);
       customized=true;save();
     }
     if(ids.some(name=>rides(name)))queuePaint();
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
   set(node.shell,'--cwn-pile-x',x+'px');set(node.shell,'--cwn-pile-y',(-y)+'px');
   // 大只平时在第 4 层，拎起或飞行时在第 10 层：驮着它的画在它后面，骑着它的画在它前面。
   set(node.shell,'z-index',String(held?9:rides(id)?Math.round(depth(state,id)/14)+(largeStart?9:3):Math.round(y/14)+1));
   if(node.shell.hasAttribute('data-held')!==held)node.shell.toggleAttribute('data-held',held);
   node.shell.toggleAttribute('data-riding',rides(id));
   node.shell.toggleAttribute('data-ground',!held&&!y);
   const local=temporary.get(id)?.pose??poses.get(id), supported=!held&&state[id].on.length>0;
   const art=pileArt(id,held?{eyes:'open',pose:'dangleA'}:supported&&local?.pose==='stand'?{...local,pose:'dangleA'}:local,costume,night);
   if(node.shell.hasAttribute('data-costume')!==Boolean(costume))node.shell.toggleAttribute('data-costume',Boolean(costume));
   const pose=held?'held':local?.mode??'sleep';
   if(pose!=='sleep')node.shell.removeAttribute('data-puff');
   if(node.shell.dataset.pose!==pose)node.shell.dataset.pose=pose;
   if(node.art.getAttribute('src')!==art)node.art.src=art;
   hit(id,x,y);
 }
 function all(){for(const id of ids)paint(id);}
 function queuePaint(){lane.request('pile-paint',()=>{if(!signal.aborted)all();});}
 function save(){if(!state||!size)return;try{win.localStorage.setItem(key,JSON.stringify(savePile(state,size)));}catch{}}
 // Measure once per layout change, never during an idle animation step.
 const floorButtons=[...(form.parentElement?.querySelectorAll('.cwn-floor-nav button')??[])];
 let floor=null;
 function measureFloor(area){
   floor=null;
   if(doc.documentElement.dataset.cwnMode!=='mobile')return;
   for(const b of floorButtons){
     const r=b.getBoundingClientRect();
     if(!r.width||!r.height||r.bottom<=area.top-36||r.top>=area.top)continue;
     const left=r.left-area.left-44,right=r.right-area.left;
     floor=floor?{left:Math.min(floor.left,left),right:Math.max(floor.right,right)}:{left,right};
   }
 }
 function besideFloor(x){
   if(!floor||x<=floor.left||x>=floor.right)return x;
   const a=clamp(Math.floor(floor.left/2)*2,size),b=clamp(Math.ceil(floor.right/2)*2,size);
   if(a>floor.left)return b;
   if(b<floor.right)return a;
   return x-a<b-x?a:b;
 }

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
   measureFloor(area);
   if(floor&&!drag)for(const id of ids)if(!rides(id))state[id].x=besideFloor(state[id].x);
   qrRects=[...form.querySelectorAll('#qr--bar .qr--button,#qr--popoutTrigger,#quick-reply-rocket-button')]
     .map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.height).map(r=>({left:r.left-area.left,top:r.top-area.top,right:r.right-area.left,bottom:r.bottom-area.top}));
   bigRect=large?.isConnected?(()=>{const b=large.getBoundingClientRect();return {l:b.left-area.left-largeX,r:b.right-area.left-largeX};})():null;
   if(resized)align(state,size,bigX());
   all();
 }
 function queueGeometry(){if(!suspended)lane.request('pile-geometry',geometry);}
 function animate(id,keyframes,options,finish){
   const old=effects.get(id);effects.delete(id);old?.cancel();
   if(reduced())return;
   // 动的是外壳，点按区域跟着一起走；叠加在原位置上，不影响布局里记的落点。
   const effect=cache.get(id)?.shell.animate?.(keyframes,{...options,composite:'add'});if(!effect){finish?.();return;}
   effects.set(id,effect);effect.onfinish=()=>{if(effects.get(id)!==effect)return;effects.delete(id);finish?.();};
   effect.oncancel=()=>{if(effects.get(id)!==effect)return;effects.delete(id);clearTemporary(id);};
 }
 const airPose={eyes:'open',pose:'dangleA',face:0,mode:'air'};
 function clearTemporary(id){
   const entry=temporary.get(id);if(!entry)return;
   if(entry.timer)win.clearTimeout(entry.timer);
   temporary.delete(id);if(entry.reserve)wild.release(id);paint(id);
 }
 function temporaryPose(id,pose,ms=0,reserve=false,done=()=>clearTemporary(id)){
   const prior=temporary.get(id);if(prior?.timer)win.clearTimeout(prior.timer);
   const entry={pose,reserve,timer:0};temporary.set(id,entry);
   if(reserve&&!prior?.reserve)wild.reserve(id);
   if(!reserve&&prior?.reserve)wild.release(id);
   if(ms)entry.timer=win.setTimeout(()=>{if(temporary.get(id)===entry)done();},ms);
   paint(id);
 }
 function dangle(id,ms){temporaryPose(id,airPose,ms);}
 function cancelImpact(id){
   const old=impacts.get(id);impacts.delete(id);old?.cancel();
 }
 function squash(id){
   cancelImpact(id);if(reduced()||signal.aborted)return;
   const art=cache.get(id).art;
   // Scale the costume and body together, never the hit region or flight shell.
   const frames=[{scale:'1 1'},{scale:'1.12 .86',offset:.35},{scale:'.97 1.04',offset:.7},{scale:'1 1'}]
     .map(frame=>({...frame,transformOrigin:'16px bottom'}));
   const fx=art.animate?.(frames,{duration:320});if(!fx)return;
   impacts.set(id,fx);fx.onfinish=fx.oncancel=()=>{if(impacts.get(id)===fx)impacts.delete(id);};
 }
 function land(id){
   if(reduced()||signal.aborted){clearTemporary(id);return;}
   const sit={pose:'crouch',eyes:'open',face:0,mode:'sit'};
   temporaryPose(id,sit,1500+Math.floor(Math.random()*1500),true,
     ()=>temporaryPose(id,{...sit,eyes:'half'},900,true));
   squash(id);
 }
 function cancelMotion(id){
   const old=effects.get(id);effects.delete(id);old?.cancel();cancelImpact(id);clearTemporary(id);
 }
 /** 执行 change，位置变了的小 Clawd 从原处飞落到新位置，不直接跳过去。thrown 是被甩出去的那只和它的速度。 */
 function fall(change,thrown=null){
   const from=new Map(ids.map(id=>[id,{rest:place(id),seen:shown(id)}]));
   change();all();
   if(reduced())return;
   for(const id of ids){
     const {rest,seen}=from.get(id),b=place(id),dx=seen.x-b.x,drop=seen.y-b.y;
     if(b.held||rest.x===b.x&&rest.y===b.y)continue;
     // 以落点为原点，走和大 Clawd 相同的轨迹，取 13 个点交给浏览器播放。
     const bounds={minX:clamp(0,size)-b.x,maxX:clamp(size,size)-b.x,minY:-Infinity,ground:[[0,0]]};
     const path=flightPath({x:dx,y:-drop},thrown?.id===id?thrown.speed:{x:0,y:0},bounds,0);
     const impact=drop>0||thrown?.id===id;
     cancelImpact(id);
     temporaryPose(id,airPose,0,true);
     animate(id,Array.from({length:13},(_,i)=>{const p=path.at(path.duration*i/12);return {translate:p.x+'px '+p.y+'px',zIndex:AIRBORNE};}),{duration:path.duration},()=>impact?land(id):clearTemporary(id));
   }
 }
 function spark(id){
   for(const [x,y,delay] of [[36,6,0],[40,10,120],[34,10,220],[38,2,320]]){
     const star=doc.createElement('i');
     star.className='cwn-pile-star';star.style.left=x+'px';star.style.top=y+'px';
     cache.get(id).shell.append(star);
     const fx=star.animate([{opacity:1,scale:1},{opacity:0,scale:1.6}],{duration:500,delay,easing:'steps(4)'});
     fx.onfinish=fx.oncancel=()=>star.remove();
   }
 }
 function tap(id){
   if(id==='wizard'&&!reduced())spark(id);
   if(wild.poke(id))animate(id,[{translate:'0 0'},{offset:.25,translate:'0 -6px'},{translate:'0 0'}],{duration:460});
   else dangle(id,460);
 }
 function begin(e,id){
   if(e.button!==0||!state||drag)return;
   const snapshot=Object.fromEntries(ids.map(x=>[x,{x:state[x].x,on:[...state[x].on]}]));
   // 点一下的小跳只有 6 像素，离落点更远才算在空中。
   const rest=place(id),seen=shown(id),air=Math.abs(seen.x-rest.x)+Math.abs(seen.y-rest.y)>8,{x,y}=air?seen:rest;
   drag={id,pointer:e.pointerId,cx:e.clientX,cy:e.clientY,snapshot,base:x,lift:y,x,y,live:false,samples:[]};
   wild.stop();cancelMotion(id);cache.get(id).grip.setPointerCapture?.(e.pointerId);
   if(air)hold(id);
 }
 function hold(id){
   fall(()=>{drag.live=true;if(seat&&above(state,seat,id)){seat=null;onSupportLost?.();}unseat(state,id,size,bigX());});
 }
 function move(e,id){
   if(!drag||drag.id!==id||drag.pointer!==e.pointerId)return;
   const dx=e.clientX-drag.cx,dy=e.clientY-drag.cy;
   if(!drag.live&&Math.abs(dx)+Math.abs(dy)<5)return;
   if(!drag.live)hold(id);
   drag.x=clamp(drag.base+dx,size);drag.y=Math.max(0,Math.min(Math.max(130,drag.lift),drag.lift-dy));
   trackPoint(drag.samples,{at:e.timeStamp,x:drag.x,y:-drag.y});
   queuePaint();
 }
 function end(e,id,aborted=false){
   if(!drag||drag.id!==id||drag.pointer!==e.pointerId)return;
   const hand=drag,speed=aborted?{x:0,y:0}:throwSpeed(hand.samples,e.timeStamp);
   fall(()=>{
     drag=null;
     if(!hand.live)return;
     if(aborted){state=hand.snapshot;return;}
     const big=bigX();
     // 松手时下面有同伴，手又不快，就直接落上去，不再顺着惯性飘走。
     const caught=hand.y>=8&&Math.abs(speed.x)<.6&&perch(state,id,hand.x,{big}).on.length;
     dropPile(state,id,caught?hand.x:besideFloor(clamp(hand.x+throwDrift(speed.x),size)),hand.y,size,{big});
     if(state[id].on.length)stacked=win.performance.now();
     customized=true;save();
   },{id,speed});
   refreshIdle();if(!hand.live&&!aborted)tap(id);
 }
 for(const id of ids){
   const shell=doc.createElement('span'),art=doc.createElement('img'),grip=doc.createElement('button');
   shell.className='cwn-pile-piece';shell.dataset.clawdId=id;art.alt='';art.draggable=false;
   grip.type='button';grip.setAttribute('aria-label','Small Clawd: '+id);
   on(shell,['animationend','animationcancel'],e=>{if(e.animationName==='cwn-puff')shell.removeAttribute('data-puff');});
   shell.append(art,grip);root.append(shell);cache.set(id,{shell,art,grip});
   on(grip,['swiped-left','swiped-right'],e=>e.stopPropagation());
   on(grip,['pointerdown'],e=>begin(e,id));on(grip,['pointermove'],e=>move(e,id));
   on(grip,['pointerup'],e=>end(e,id));on(grip,['pointercancel','lostpointercapture'],e=>end(e,id,true));
   on(grip,['click'],e=>{if(e.detail===0)tap(id);});
 }
 const ro=new win.ResizeObserver(queueGeometry);
 const qrWatch=new win.MutationObserver(queueGeometry);
 const outer=new win.MutationObserver(()=>{
   const next=form.querySelector('#qr--bar');
   if(next===qr)return;
   if(qr)ro.unobserve(qr);
   qrWatch.disconnect();qr=next;
   if(qr){ro.observe(qr);qrWatch.observe(qr,{childList:true,subtree:true});}
   queueGeometry();
 });
 for(const b of floorButtons)ro.observe(b);
 ro.observe(root);qr=form.querySelector('#qr--bar');
 if(qr){ro.observe(qr);qrWatch.observe(qr,{childList:true,subtree:true});}
 outer.observe(form,{childList:true});
 on(win,['resize'],queueGeometry,{passive:true});
 on(win.visualViewport,['resize','scroll'],queueGeometry,{passive:true});

 function occupied(id,x,from=x){
   if(floor&&x>floor.left&&x<floor.right)return "floor";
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
 const wild=createPileIdle({ids,clock:{now:()=>win.performance.now(),after:(f,ms)=>win.setTimeout(f,ms),cancel:t=>win.clearTimeout(t)},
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
     if(win.performance.now()-stacked<STACK_REST||Math.random()<.25)return 'stay';
     const old=state[id].x,y=depth(state,id);
     const direction=Math.random()<.5?-1:1;let target=null;
     for(let d=34;d<size&&target===null;d+=2)for(const dir of [direction,-direction]){
       const x=clamp(old+d*dir,size);if(!occupied(id,x)){target=x;break;}
     }
     if(target===null)return 'none';
     dropPile(state,id,target,0,size,{big:bigX()});
     animate(id,[{translate:(old-target)+'px '+(-y)+'px',zIndex:AIRBORNE},{offset:.35,translate:Math.round((old-target)*.55)+'px '+(-y-14)+'px'},{translate:'0 0',zIndex:AIRBORNE}],{duration:520,easing:'cubic-bezier(.3,0,.6,1)'},()=>squash(id));
     return 'hop';
   },
   climb(id){
     const x=state[id].x,near=ids.filter(o=>o!==id&&!rides(o)&&!(seat&&above(state,seat,o))&&poses.get(o).mode==='sleep'&&Math.abs(state[o].x-x)<=64)
       .sort((a,b)=>Math.abs(state[a].x-x)-Math.abs(state[b].x-x))[0];
     if(!near||carries(id)||Math.random()<.5)return;
     dropPile(state,id,state[near].x,Infinity,size,{big:bigX()});
     const dx=x-state[id].x,y=depth(state,id);
     animate(id,[{translate:dx+'px '+y+'px',zIndex:AIRBORNE},{offset:.65,translate:Math.round(dx*.35)+'px -14px'},{translate:'0 0',zIndex:AIRBORNE}],{duration:520});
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
     wild.stop();for(const id of ids)cancelMotion(id);
   }else if(reading)wild.stop();
   else wild.start();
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
   setReading(next){if(reading===next)return;reading=next;refreshIdle();},
   setAppearance,setSuspended(next){
     if(next===suspended)return;
     suspended=next;root.toggleAttribute('data-cwn-scroll-hidden',suspended);
     refreshIdle();
     if(!suspended)queueGeometry();
   },setMotion(enabled){if(motion===enabled)return;motion=enabled;refreshIdle();},
   dispose(){life.abort();ro.disconnect();qrWatch.disconnect();outer.disconnect();refreshIdle();root.remove();}
 };
}