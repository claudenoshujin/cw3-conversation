import {installClawdPointer} from './clawd-pointer.js';
import {createIdleBlink} from './clawd-idle-blink.js';
import {createAmbient} from './clawd-ambient.js';
import {bindRhythm} from './clawd-rhythm.js';
import {pauseIdleArt} from './clawd-scroll.js';

const IDLE_SLEEP_MS=180000,GEN_MAX_MS=300000;
const stickColors=['#7dff9b','#ff6bd6','#6be4ff','#fff36b','#ff9b4a','#b18cff','#ff5c6c'];
export function pickStickPair(random=Math.random){
 const a=Math.floor(random()*stickColors.length),b=(a+1+Math.floor(random()*(stickColors.length-1)))%stickColors.length;
 return [stickColors[a],stickColors[b]];
}
// Asymmetric pixel extents and continuation links from the 2.0.198 rigs.
const extent={
 polish:[1,0],letter:[0,2],plant:[0,6],plantWilt:[0,5],butterfly:[10,12],
 write:[0,19],sitWrite:[0,15],done:[0,21],stopped:[0,15],error:[0,15],
 lean:[0,1],poke2:[1,0],grab:[1,0],point:[0,6],glowstick:[1,6],doneHeld:[6,9],errorHeld:[0,4],
};
const halloweenExtent={
 plant:[2,6],plantWilt:[2,5],butterfly:[10,12],done:[2,10],error:[2,3],errorFall:[2,3],
 lean:[2,3],poke2:[3,2],grab:[3,2],point:[2,6],glowstick:[3,6],doneHeld:[2,10],errorHeld:[2,3],
};
const from={sitWrite:'write',done:'write',stopped:'write',error:'write',untilt:'tilt',wake:'sleep',
 dragSwing:'grab',doneHeld:'writeHeld',stoppedHeld:'writeHeld',errorHeld:'writeHeld',
 recover:'errorSlump',errorFall:'write',writeSend:'compose',writeSendQuiet:'compose',peekOut:'peek'};
const follows={grab:'drag',error:'errorSlump',errorHeld:'errorSlump',errorFall:'errorSlump'};
export const continuesClip=(old,next)=>!!(old&&next&&(from[next]===old||follows[old]===next||from[old]===next||
 from[old]&&from[old]===from[next]||/^writeSend(?:Quiet)?$/.test(old)&&from[next]==='write'));
const hasProps=/^(polish|eat|letter|plant|butterfly|write|sitWrite|done|stopped|error|recover|onFire|glowstick|rickroll|siren)/;
const manual=/^(press|grab|drag(?:Swing)?|fly|land|poke[1-4](?:Shy)?|rage|sulk|pet|stomp(?:Slap)?)$/;

export function mountClawd({doc,win,form,textarea,port,listen,owned,root,chat,header,rail}){
 const style=doc.createElement('link');style.rel='stylesheet';style.href=new URL('./clawd-art.css',import.meta.url);doc.head.append(style);owned.add(style);
 const button=doc.createElement('button');button.type='button';button.className='cwn-clawd';button.title='Clawd';button.setAttribute('aria-label','Clawd');
 const rig=doc.createElement('span'),atom=doc.createElement('span'),flex=doc.createElement('span');
 rig.className='clawd-rig';rig.setAttribute('aria-hidden','true');atom.className='clr-root';flex.className='clr-flex';
 for(const key of ['shadow','legs','clawL','clawR','body','eyes','propA','propB','sym']){const part=doc.createElement('i');part.className='clr-p clr-p-'+key;(key==='shadow'?atom:flex).append(part);}
 atom.append(flex);rig.append(atom);const hit=doc.createElement('span');hit.className='c155-pet-hit';hit.setAttribute('aria-hidden','true');button.append(rig,hit);form.append(button);owned.add(button);
 let hat=null,pile=null,pointer=null;
 function setCostume(enabled){
   if(!enabled){hat?.remove();hat=null;return;}
   if(hat)return;
   hat=doc.createElement('i');hat.className='clr-p clr-p-hat';flex.append(hat);
 }
 setCostume(root.dataset.cwnHalloween==='on');
 const halloween=()=>root.dataset.cwnHalloween==='on';
 const systemMotion=win.matchMedia('(prefers-reduced-motion: reduce)');
 const passive=()=>root.dataset.cwnMotion==='off'||systemMotion.matches;
 let scrollPaused=false,scrollHidden=false,disposed=false,state='',playTimer=0,sleepTimer=0;
 let letterPending=false,slumped=false;
 let generation=null,thinkTimer=0,sitTimer=0,watchdog=0,nativeSettle=0,writing='',ambientClip=false,pendingOutcome=null;
 let lastActivityAt=Date.now(),nativeSeen=false;
 const active=()=>!disposed&&!passive()&&!doc.hidden&&!scrollHidden&&!root.hasAttribute('data-cwn-no-pet');
 const art=new Map();
 function load(group){
   const costume=halloween();
   if(costume&&group==='ambient')group='activity';
   const name=(costume?'halloween-':'')+group;
   if(!art.has(name)){
     const link=doc.createElement('link');link.rel='stylesheet';
     link.href=new URL('clawd-'+name+'-art.css',import.meta.url);
     art.set(name,new Promise(resolve=>{
       link.onload=()=>resolve(true);
       link.onerror=()=>{art.delete(name);owned.delete(link);link.remove();resolve(false);};
     }));
     doc.head.append(link);owned.add(link);
   }
   return art.get(name);
 }
 const prepare=()=>{if(!halloween())load('input');load('gesture');};
 const seated=()=>button.hasAttribute('data-c155-seated');
 const drafting=()=>doc.activeElement===textarea&&!!textarea.value;
 const idleInput=()=>doc.activeElement!==textarea&&!textarea.value.trim();
 const canNeglect=()=>Date.now()-lastActivityAt<IDLE_SLEEP_MS*.75&&!drafting();
 const idleBlink=createIdleBlink({win,eye:flex.querySelector('.clr-p-eyes'),
   allowed:()=>active()&&!scrollPaused&&!state});
 const ambient=createAmbient({win,load,walk:()=>{const moved=pointer.walk();if(moved)ambientClip=true;return moved;},riders:()=>seated()||pile?.riders(),canNeglect,allowIdle:idleInput,
   allowed:()=>active()&&!scrollPaused&&!state&&!generation,
   play(next,ms){play(next,ms);ambientClip=true;}});
 const rhythm=bindRhythm({win,textarea,flex,listen,port,active:()=>active()&&!scrollPaused,writing:()=>!!generation,compose});
 // Snapshot only visible props when interrupted. Never include costume pseudo-elements.
 function dropProps(){
   if(!hasProps.test(state)||root.hasAttribute('data-cwn-no-decoration'))return;
   const mirrored=button.hasAttribute('data-mirror');
   const pieces=[];
   for(const part of flex.querySelectorAll('.clr-p-propA,.clr-p-propB')){
     const css=win.getComputedStyle(part);
     if(css.boxShadow==='none'||css.opacity==='0')continue;
     const colors=[...css.boxShadow.matchAll(/rgba?\(([^)]+)\)/g)];
     if(colors.length&&!colors.some(m=>!m[0].startsWith('rgba')||Number(m[1].split(',').at(-1))>0))continue;
     const rect=part.getBoundingClientRect(),piece=doc.createElement('span');
     Object.assign(piece.style,{position:'fixed',pointerEvents:'none',zIndex:10,width:'3px',height:'3px',
       left:rect.left+'px',top:rect.top+'px',boxShadow:css.boxShadow,opacity:css.opacity,
       scale:mirrored?'-1 1':'1',transform:css.transform,transformOrigin:css.transformOrigin});
     pieces.push(piece);
   }
   for(const piece of pieces){
     doc.body.append(piece);owned.add(piece);
     const sign=mirrored?-1:1,x=sign*36,opacity=Number(piece.style.opacity);
     const fade=['onFire','siren','sirenBlue'].includes(state);
     const frames=state==='butterfly'?[{translate:'0 0',opacity,easing:'ease-out'},{offset:.35,translate:x*.42+'px -15px',opacity},{translate:x+'px -42px',opacity:0}]:
       state.startsWith('plant')?[{scale:sign+' 1',filter:'none',opacity,easing:'ease-out'},{offset:.35,scale:sign+' .7',filter:'grayscale(1)',opacity:opacity*.7,easing:'ease-in'},{scale:sign+' .15',filter:'grayscale(1)',opacity:0}]:
       fade?[{opacity,easing:'ease-out'},{opacity:0}]:
       [{translate:'0 0',rotate:'0deg',opacity,easing:'cubic-bezier(.2,.7,.4,1)'},{offset:.25,translate:x*.42+'px -12px',rotate:sign*30+'deg',opacity,easing:'cubic-bezier(.55,0,.85,.5)'},{translate:x+'px 24px',rotate:sign*110+'deg',opacity:0}];
     const fx=piece.animate(frames,{duration:fade||state==='butterfly'||state.startsWith('plant')?900:800,easing:'linear'});
     fx.oncancel=fx.onfinish=()=>{piece.remove();owned.delete(piece);};
   }
 }
 function mirrorFor(next){
   const ext=(halloween()?halloweenExtent:extent)[next];
   if(!ext||ext[0]===ext[1])return false;
   const rect=button.getBoundingClientRect(),deck=form.getBoundingClientRect(),vv=win.visualViewport;
   const left=Math.max(deck.left,vv?.offsetLeft??0),right=Math.min(deck.right,(vv?.offsetLeft??0)+(vv?.width??win.innerWidth));
   const roomL=rect.left-left,roomR=right-rect.right;
   const over=(l,r)=>Math.max(0,l*3-roomL)+Math.max(0,r*3-roomR);
   return over(ext[1],ext[0])<over(...ext);
 }
 // Keep impact and other active clips in sync while the reader is above the latest floor.
 function syncScrollArt(){button.toggleAttribute('data-cwn-scroll-pause',pauseIdleArt(scrollPaused,state));}
 function play(next,ms=0,end=resume){
   if(disposed)return;
   if(next!==state){
     if(state==='walkLoop')pointer.stopWalk();
     const continuous=continuesClip(state,next);
     const brewing=halloween()&&/^(write|sitWrite|writeHeld|writeSend|writeSendQuiet|done|stopped|error|doneHeld|stoppedHeld|errorHeld|errorFall|recover)$/.test(state);
     if(active()&&!continuous&&!brewing)dropProps();
     if(['done','wake','wow','tilt','pet'].includes(next)&&!seated()&&pile?.riders())pile.dismount();
     if(!continuous)button.toggleAttribute('data-mirror',mirrorFor(next));
     if(next.startsWith('glowstick')){
       const [a,b]=pickStickPair();button.style.setProperty('--stick-a',a);button.style.setProperty('--stick-b',b);
     }
     rhythm.reset();ambient.cancel();ambientClip=false;
     state=next;
     syncScrollArt();
     if(next)button.dataset.clawdClip=next;else delete button.dataset.clawdClip;
     // 第一次做动作时才加载，不占首屏。
     if(next&&active())load('reaction');
     idleBlink.update();pointer?.syncLook();
     if(/^(write|sitWrite)/.test(next))rhythm.slow();
   }
   win.clearTimeout(playTimer);
   if(ms)playTimer=win.setTimeout(end,ms);
   if(!next)ambient.schedule();
 }
 function resume(){
   if(generation)return play(active()?(seated()?'writeHeld':writing):'');
   if(pendingOutcome){
     const pending=pendingOutcome;pendingOutcome=null;
     if(active()&&Date.now()<pending.until)return showOutcome(pending.outcome,pending.until-Date.now());
   }
   play(active()&&drafting()?'compose':'');
   scheduleSleep();
 }
 function compose(next){
   if(generation||port.isBusy()||pointer.busy()||!active())return false;
   if(!next){if(state==='tilt')play('untilt',400);else if(['compose','wow'].includes(state))play('');return false;}
   if(next==='tilt')play('tilt',3800,()=>play('untilt',400));
   else if(next==='wow')play('wow',2700);
   else if(!['tilt','wow','untilt'].includes(state))play('compose');
   return state==='compose';
 }
 function scheduleSleep(){
   win.clearTimeout(sleepTimer);
   if(!active()||generation||scrollPaused||state==='sleep'||state==='drowsy')return;
   sleepTimer=win.setTimeout(()=>{
     if(!active()||generation||scrollPaused||pointer.busy()||manual.test(state))return;
     play('drowsy',1900,()=>{
       if(Date.now()-lastActivityAt>=IDLE_SLEEP_MS&&active())play('sleep');
       else resume();
     });
   },Math.max(0,IDLE_SLEEP_MS-(Date.now()-lastActivityAt)));
 }
 function activity(){
   lastActivityAt=Date.now();
   if(!active())return;
   if(state==='sleep')play('wake',3700);
   else if(state==='drowsy')resume();
   scheduleSleep();if(!state)ambient.schedule();
 }
 function reconcile(){
   pointer.suspend(scrollHidden||root.hasAttribute('data-cwn-no-pet'));
   pointer.reduce();
   if(!active()&&!pointer.busy())play('');
   else if(active()){
     if(!halloween()){slumped=false;if(writing.startsWith('writeSend'))writing='write';}
     if(!pointer.busy())resume();
   }
   idleBlink.update();pointer.syncLook();ambient.schedule();scheduleSleep();
 }
 listen(textarea,'focus',()=>{activity();if(!generation&&!pointer.busy()&&(ambientClip||!state))resume();else ambient.schedule();});
 listen(textarea,'blur',()=>{if(state==='tilt')play('untilt',400);else if(state==='compose')play('');else ambient.schedule();});
 for(const event of ['pointerdown','keydown','input'])listen(doc,event,activity,{capture:true,passive:true});
 listen(doc,'visibilitychange',()=>{
   if(doc.hidden){pointer.interrupt();pointer.cancelReaction();}
   reconcile();
   if(!doc.hidden&&letterPending){
     letterPending=false;
     if(active()&&!state&&!seated()&&!pile?.riders()){load('activity');play('letter',8800);ambientClip=true;}
   }
 });
 listen(systemMotion,'change',reconcile);
 function snapshot(){
   const list=port.context().chat,last=list?.at(-1);
   return {length:list?.length,text:last?.mes,count:last?.swipes?.length,user:last?.is_user};
 }
 function stopGeneration(){
   for(const timer of [thinkTimer,sitTimer,watchdog,nativeSettle])win.clearTimeout(timer);
   thinkTimer=sitTimer=watchdog=nativeSettle=0;nativeObserver.disconnect();nativeSeen=false;generation=null;
 }
 function replyArrived(){
   const last=snapshot();
   return !last.user&&last.text?.trim()&&(last.length>generation.length||last.text!==generation.text||last.count!==generation.count);
 }
 function nativeGenerating(){return port.isBusy()||doc.getElementById('mes_stop')?.style.display==='flex';}
 function checkNative(){
   if(!generation)return;
   if(nativeGenerating()){nativeSeen=true;win.clearTimeout(nativeSettle);nativeSettle=0;return;}
   if(!nativeSeen||nativeSettle)return;
   // Give ST's terminal event/message a chance to arrive. No idle/native polling.
   nativeSettle=win.setTimeout(()=>{nativeSettle=0;if(generation&&!nativeGenerating())finish(replyArrived()?'done':'error');},80);
 }
 const nativeObserver=new win.MutationObserver(checkNative);
 function finish(outcome){
   if(!generation)return;
   stopGeneration();activity();
   if(!active())return;
   if(pointer.busy()||manual.test(state)){
     const times=halloween()?{done:1900,stopped:1800,error:2100}:{done:1800,stopped:1700,error:2200};
     pendingOutcome={outcome,until:Date.now()+times[outcome]};return;
   }
   showOutcome(outcome);
 }
 function showOutcome(outcome,remaining=Infinity){
   const special=halloween();
   if(special&&outcome==='error'&&!seated()){
     slumped=true;play('errorFall',2100,()=>play('errorSlump',5800));return;
   }
   if(special&&slumped&&outcome==='done'&&!seated()){
     slumped=false;play('recover',1900,()=>play('done',1900));return;
   }
   const times=special?{done:1900,stopped:1800,error:2100}:{done:1800,stopped:1700,error:2200};
   play(outcome+(seated()?'Held':''),Math.min(remaining,times[outcome]));
 }
 const cleanup=[
   port.subscribe(['GENERATION_STARTED'],(type,_,dry)=>{
     if(dry===true||['quiet','impersonate'].includes(type))return;
     if(generation){checkNative();return;}
     pendingOutcome=null;pointer.cancelReaction();win.clearTimeout(sleepTimer);
     generation={...snapshot(),phase:'think'};writing='write';
     if(!pointer.busy()&&active()&&(!manual.test(state)||state==='rage'||state==='sulk')){
       if(halloween()&&state==='compose')writing=pile?.riders()?'writeSendQuiet':'writeSend';
       resume();
     }
     // Think and stream share the same write clip: no replay at the 900ms transition.
     thinkTimer=win.setTimeout(()=>{if(generation)generation.phase='stream';},900);
     sitTimer=win.setTimeout(()=>{
       if(!generation)return;
       generation.phase='sit';writing='sitWrite';
       if(active()&&!pointer.busy()&&!manual.test(state))resume();
     },12900);
     watchdog=win.setTimeout(()=>finish('stopped'),GEN_MAX_MS);
     nativeObserver.observe(doc.body,{attributes:true,attributeFilter:['data-generating']});
     const stop=doc.getElementById('mes_stop');if(stop)nativeObserver.observe(stop,{attributes:true,attributeFilter:['style']});
     checkNative();
   }),
   port.subscribe(['GENERATION_STOPPED'],()=>finish('stopped')),
   port.subscribe(['GENERATION_ENDED'],()=>{
     if(!generation)return;
     finish(replyArrived()?'done':'error');
   }),
   port.subscribe(['MESSAGE_RECEIVED'],()=>{if(doc.hidden)letterPending=true;}),
   port.subscribe(['CHAT_CHANGED'],()=>{
     letterPending=slumped=false;
     stopGeneration();pendingOutcome=null;pointer.cancelReaction();pointer.interrupt(true);activity();resume();
   }),
 ];
 if(port.context().eventTypes?.GENERATION_FAILED)cleanup.push(port.subscribe(['GENERATION_FAILED'],()=>finish('error')));
 // Geometry is sampled on press or viewport changes, not motion frames.
 function measure(){
   const body=button.getBoundingClientRect(),frame=chat.getBoundingClientRect();
   const deck=form.getBoundingClientRect(),bar=header.getBoundingClientRect(),side=!rail.hidden?rail.getBoundingClientRect():null;
   const vv=win.visualViewport,l=Math.max(0,vv.offsetLeft),t=Math.max(0,vv.offsetTop);
   const viewport={left:l,top:t,right:l+vv.width};
   const qr=[...form.querySelectorAll('#qr--bar .qr--button,#qr--popoutTrigger,#quick-reply-rocket-button'),
     ...form.parentElement.querySelectorAll('.cwn-floor-nav button')].map(n=>n.getBoundingClientRect());
   const companions=pile?.groundBlocks(deck)??[];
   return {body,frame,form:deck,viewport,header:bar.height?bar:null,rail:side?.width?side:null,qr,companions};
 }
 pointer=installClawdPointer({win,button,form,listen,prepare,play,isMotionOff:passive,measure,
   isWriting:()=>!!generation,onInteraction:()=>ambient.poke(),getClip:()=>state,
   canLook:()=>active()&&!scrollPaused&&!state&&!generation&&!drafting()&&!doc.querySelector('.cwn-preset-sidebar[data-cwn-drawer]'),
   resume,ride:{
     riders:()=>pile?.riders(),
     capture:(...args)=>pile?.capture(...args),start:(...args)=>pile?.start(...args),
     move:(...args)=>pile?.move(...args),aim:(...args)=>pile?.aim(...args),contact:(...args)=>pile?.contact(...args),finish:(...args)=>pile?.finish(...args)}});

 // 快捷回复按钮出现或增减时表单大小不变，要单独看着，免得大只挡住它们。
 const formWatch=new win.MutationObserver(()=>pointer.reframe());
 formWatch.observe(form,{childList:true,subtree:true});
 cleanup.push(()=>formWatch.disconnect());
 reconcile();
 function setScrollState(paused,hidden){
   if(scrollPaused===paused&&scrollHidden===hidden)return;
   scrollPaused=paused;scrollHidden=hidden;
   syncScrollArt();
   button.toggleAttribute('data-cwn-scroll-hidden',hidden);
   pointer.suspend(hidden||root.hasAttribute('data-cwn-no-pet'));
   idleBlink.update();pointer.syncLook();ambient.schedule();scheduleSleep();
   if(hidden||!active()){if(state==='peek'||ambientClip)play('');return;}
   if(paused){
     // Keep the full resting pose while reading; do not duck behind the
     // composer or suspend a deliberate drag.
     if(ambientClip&&!pointer.busy())resume();
   }else{
     if(generation&&!state)resume();
     scheduleSleep();
   }
 }
 return {
   button,setScrollState,supportLost:()=>pointer.supportLost(),
   setCostume(on){setCostume(on);reconcile();},setMotion:reconcile,
   setPile(next){if(!next&&pile)pointer.supportLost();pile=next;},
   dispose(){
     disposed=true;idleBlink.stop();ambient.cancel();rhythm.dispose();pointer.dispose();
     cleanup.forEach(f=>f());pile=null;
     stopGeneration();for(const timer of [sleepTimer,playTimer])win.clearTimeout(timer);
     setCostume(false);
   },
 };
}
