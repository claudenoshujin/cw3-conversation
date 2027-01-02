import {installClawdPointer} from './clawd-pointer.js';
import {createIdleBlink} from './clawd-idle-blink.js';
import {createAmbient} from './clawd-ambient.js';
import {bindRhythm} from './clawd-rhythm.js';
import {pauseIdleArt} from './clawd-scroll.js';
export function mountClawd({doc,win,form,textarea,port,listen,owned,root,chat,header,rail,trick=()=>null}){
 let style=null,styleIdleId=0;
 const cancelStyleIdle=()=>{if(styleIdleId){win.cancelIdleCallback?.(styleIdleId);styleIdleId=0;}};
 const ensureStyle=()=>{
   cancelStyleIdle();
   if(style||disposed||root.hasAttribute('data-cwn-no-pet'))return;
   style=doc.createElement('link');style.rel='stylesheet';style.href=new URL('./clawd-art.css',import.meta.url);
   doc.head.append(style);owned.add(style);
 };
 const queueStyle=()=>{
   if(style||styleIdleId||disposed||root.hasAttribute('data-cwn-no-pet'))return;
   if(typeof win.requestIdleCallback==='function')styleIdleId=win.requestIdleCallback(()=>{styleIdleId=0;ensureStyle();},{timeout:900});
   else ensureStyle();
 };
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
 let generation=null,sitTimer=0,writing='',composing=false,ambientClip=false,bonkFx=null;
 const active=()=>!disposed&&!passive()&&!doc.hidden&&!scrollHidden&&!root.hasAttribute('data-cwn-no-pet');
 const activeFx=new Set(),bonkMs={poke1Shy:1100,poke2:700,stompSlap:700,rage:1500};
 function trackFx(fx,node){
   if(!fx){node?.remove();if(node)owned.delete(node);return null;}
   activeFx.add(fx);
   fx.onfinish=fx.oncancel=()=>{activeFx.delete(fx);if(bonkFx===fx)bonkFx=null;if(node){node.remove();owned.delete(node);}};
   return fx;
 }
 function cancelFx(){for(const fx of [...activeFx])fx.cancel?.();activeFx.clear();bonkFx=null;}
 const accentedStars=()=>halloween()||(!root.hasAttribute('data-cwn-no-decoration')&&Boolean(win.getComputedStyle?.(root).getPropertyValue('--theme-accent')?.trim()));
 function burstStars(x=20,y=12,{count=3,dir=0,down=false}={}){
   if(!active())return;
   const accent=accentedStars();
   for(let i=0;i<count;i++){
     const star=doc.createElement('i');star.className='cwn-clawd-star';
     if(accent&&i%2===1)star.setAttribute('data-accent','');
     star.style.left=x+'px';star.style.top=y+'px';
     button.append(star);owned.add(star);
     const spread=count===1?0:(i/(count-1)-.5)*2;
     const dx=dir?dir*(14+i*6)+(Math.random()-.5)*6:spread*22+(Math.random()-.5)*6;
     const dy=down?10+Math.abs(spread)*10+Math.random()*6:-(12+Math.random()*14)+spread*4;
     trackFx(star.animate?.([
       {opacity:1,translate:'0 0',scale:.7},
       {offset:.3,opacity:1,scale:1.25},
       {opacity:0,translate:`${Math.round(dx)}px ${Math.round(dy)}px`,scale:.45},
     ],{duration:360+i*45,delay:i*25,easing:'ease-out'}),star);
   }
 }
 function bonk({dir=1,speed=.6}={}){
   if(!active()||pointer.busy()||generation)return;
   const d=dir<0?-1:1,heavy=speed>=.85,amp=heavy?8:5;
   bonkFx?.cancel?.();
   bonkFx=trackFx(rig.animate?.([
     {translate:'0 0',transform:'scale(1,1)'},
     {offset:.2,translate:`${d*amp}px 0`,transform:heavy?'scale(0.82,1.18)':'scale(0.88,1.12)'},
     {offset:.5,translate:`${-d*Math.round(amp*.6)}px 0`,transform:'scale(1.07,0.94)'},
     {offset:.78,translate:`${d*2}px 0`,transform:'scale(0.98,1.02)'},
     {translate:'0 0',transform:'scale(1,1)'},
   ],{duration:240,easing:'ease-out'}));
   burstStars(d>0?6:34,14,{count:heavy?3:2,dir:-d});
   prepare();
   const clip=heavy?(Math.random()<.5?'stompSlap':'rage'):(Math.random()<.5?'poke1Shy':'poke2');
   play(clip,bonkMs[clip],resume);
   activity();
 }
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
 const prepare=()=>{ensureStyle();if(!halloween())load('input');load('gesture');};
 const seated=()=>button.hasAttribute('data-c155-seated');
 const drafting=()=>doc.activeElement===textarea&&!!textarea.value;
 const idleBlink=createIdleBlink({win,eye:flex.querySelector('.clr-p-eyes'),
   allowed:()=>active()&&!scrollPaused&&!state});
 const ambient=createAmbient({win,load,walk:()=>pointer.walk(),riders:()=>seated()||pile?.riders(),
   allowed:()=>active()&&!scrollPaused&&!state&&!generation&&!drafting(),
   // 主题自带的动作；万圣节有自己的一套姿势，不混用。
   trick(){const t=halloween()?null:trick();return t&&[t.clip,t.weight,t.minutes,t.ms];},
   play(next,ms){play(next,ms);ambientClip=true;const t=trick();if(t?.clip===next)t.run(button);}});
 const rhythm=bindRhythm({win,textarea,flex,listen,port,active:()=>active()&&!scrollPaused,writing:()=>!!generation,compose});
 // Snapshot only visible props on pickup. Their animation ends independently of the drag.
 function dropProps(){
   if(!state||root.hasAttribute('data-cwn-no-decoration')||(!ambientClip&&!generation))return;
   const mirrored=button.hasAttribute('data-mirror');
   const pieces=[];
   for(const part of flex.querySelectorAll('.clr-p-propA,.clr-p-propB')){
     const css=win.getComputedStyle(part);
     if(css.boxShadow==='none'||css.opacity==='0')continue;
     const rect=part.getBoundingClientRect(),piece=doc.createElement('span');
     Object.assign(piece.style,{position:'fixed',pointerEvents:'none',zIndex:10,width:'3px',height:'3px',
       left:rect.left+'px',top:rect.top+'px',boxShadow:css.boxShadow,opacity:css.opacity,
       scale:mirrored?'-1 1':'1',transform:css.transform,transformOrigin:css.transformOrigin});
     pieces.push(piece);
   }
   for(const piece of pieces){
     doc.body.append(piece);owned.add(piece);
     const x=mirrored?-24:24;
     const frames=state==='butterfly'?[{translate:x+'px -52px',opacity:0}]:
       state.startsWith('plant')?[{translate:'0 12px',opacity:0}]:
       ['onFire','siren','sirenBlue'].includes(state)?[{opacity:0}]:
       [{translate:'0 0'},{offset:.3,translate:x/2+'px -12px'},{translate:x+'px 42px',rotate:'35deg',opacity:0}];
     const fx=piece.animate(frames,{duration:460,easing:'ease-out'});
     fx.oncancel=fx.onfinish=()=>{piece.remove();owned.delete(piece);};
   }
 }
 function syncScrollArt(){button.toggleAttribute('data-cwn-scroll-pause',pauseIdleArt(scrollPaused,state));}
 function play(next,ms=0,end=resume){
   if(disposed)return;
   if(next!==state){
     if(state==='walkLoop')pointer.stopWalk();
     if(next==='press'&&active())dropProps();
     if(['done','wake','wow','tilt','pet'].includes(next)&&!seated()&&pile?.riders())pile.dismount();
     const directional=/^(write|sitWrite|done|stopped|error|plant|point|glowstick|butterfly|letter)/.test(next);
     if(directional&&!/^(write|sitWrite)/.test(state)){
       const rect=button.getBoundingClientRect();
       button.toggleAttribute('data-mirror',rect.right+66>form.getBoundingClientRect().right);
     }else if(!directional)button.removeAttribute('data-mirror');
     rhythm.reset();ambient.cancel();ambientClip=false;
     state=next;
     syncScrollArt();
     if(next)button.dataset.clawdClip=next;else delete button.dataset.clawdClip;
     // 第一次做动作时才加载，不占首屏。
     if(next&&active()){ensureStyle();load('reaction');}
     idleBlink.update();
     if(/^(write|sitWrite)/.test(next))rhythm.slow();
   }
   win.clearTimeout(playTimer);
   if(ms)playTimer=win.setTimeout(end,ms);
   if(!next)ambient.schedule();
 }
 function resume(){
   if(generation)return play(active()?(seated()?'writeHeld':writing):'');
   play(active()&&drafting()?'compose':'');
 }
 function compose(next){
   if(generation||port.isBusy()||pointer.busy()||!active())return false;
   if(!next){if(['compose','wow','tilt','untilt'].includes(state))play('');return false;}
   if(next==='tilt')play('tilt',3800,()=>play('untilt',400));
   else if(next==='wow')play('wow',2700);
   else if(!['tilt','wow','untilt'].includes(state))play('compose');
   return state==='compose';
 }
 let lastActivityAt=-Infinity;
 function activity(force){
   if(disposed||!active()){
     if(sleepTimer){win.clearTimeout(sleepTimer);sleepTimer=0;}
     return;
   }
   const now=win.performance?.now?.()??Date.now();
   if(force!==true&&sleepTimer&&state!=='sleep'&&state!=='drowsy'&&now>=lastActivityAt&&now-lastActivityAt<15000)return;
   lastActivityAt=now;
   if(sleepTimer)win.clearTimeout(sleepTimer);
   if(state==='sleep')play('wake',3700);
   else if(state==='drowsy')resume();
   sleepTimer=win.setTimeout(()=>{
     sleepTimer=0;
     if(!active()||generation||scrollPaused||pointer.busy())return;
     play('drowsy',1900,()=>play('sleep'));
   },300000);
 }
 function reconcile(){
   queueStyle();
   syncFormWatch();
   pointer.suspend(scrollHidden||root.hasAttribute('data-cwn-no-pet'));
   pointer.reduce();
   if(!active())cancelFx();
   if(!active()&&!pointer.busy())play('');
   else if(active()){
     if(!halloween()){slumped=false;if(writing.startsWith('writeSend'))writing='write';}
     if(!pointer.busy())resume();
   }
   idleBlink.update();ambient.schedule();activity();
 }
 listen(textarea,'focus',()=>{if(!generation&&!pointer.busy()&&(ambientClip||!state))resume();});
 listen(textarea,'blur',()=>{if(state==='compose')play('');else ambient.schedule();});
 for(const event of ['pointerdown','keydown','input'])listen(doc,event,activity,{capture:true,passive:true});
 listen(button,'pointerdown',()=>{bonkFx?.cancel?.();ambient.poke();});
 listen(doc,'visibilitychange',()=>{
   if(doc.hidden)pointer.interrupt();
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
 function finish(outcome){
   if(!generation)return;
   win.clearTimeout(sitTimer);generation=null;activity(true);
   if(pointer.busy()||!active())return;
   const special=halloween();
   if(special&&outcome==='error'&&!seated()){
     slumped=true;play('errorFall',2100,()=>play('errorSlump',5800));return;
   }
   if(special&&slumped&&outcome==='done'&&!seated()){
     slumped=false;play('recover',1900,()=>play('done',1900));return;
   }
   const times=special?{done:1900,stopped:1800,error:2100}:{done:1800,stopped:1700,error:2200};
   play(outcome+(seated()?'Held':''),times[outcome]);
 }
 const cleanup=[
   // 真正开始生成时输入框已经清空，先记下发送前是不是在打字。
   port.subscribe(['GENERATION_STARTED'],()=>{composing=state==='compose';}),
   port.onGenerating(()=>{
     generation=snapshot();writing='write';win.clearTimeout(sitTimer);
     if(!pointer.busy()&&active()){
       if(halloween()&&composing)writing=pile?.riders()?'writeSendQuiet':'writeSend';
       resume();
     }
     sitTimer=win.setTimeout(()=>{writing='sitWrite';if(active()&&!pointer.busy())resume();},12000);
   }),
   port.subscribe(['GENERATION_STOPPED'],()=>finish('stopped')),
   port.subscribe(['GENERATION_ENDED'],()=>{
     if(!generation)return;
     const last=snapshot();
     const replied=!last.user&&last.text?.trim()&&(last.length>generation.length||last.text!==generation.text||last.count!==generation.count);
     finish(replied?'done':'error');
   }),
   port.subscribe(['MESSAGE_RECEIVED'],()=>{if(doc.hidden)letterPending=true;}),
   port.subscribe(['CHAT_CHANGED'],()=>{
     letterPending=slumped=false;
     win.clearTimeout(sitTimer);generation=null;pointer.interrupt(true);resume();activity(true);
   }),
 ];
 const isQrBarExposed=bar=>Boolean(bar&&!bar.hidden&&!bar.classList?.contains('displayNone')&&!form.hasAttribute('data-cwn-drawer')&&form.dataset?.cwnQrFold!=='closed');
 const isQrItemVisible=n=>!n.hidden&&!n.classList?.contains('displayNone')&&!n.classList?.contains('qrq-hidden-by-plugin');
 // Geometry is sampled on press or viewport changes, not motion frames.
 function measure(){
   const body=button.getBoundingClientRect();
   if(!body.width)return {body,frame:body};
   const frame=chat.getBoundingClientRect();
   if(!frame.width)return {body,frame};
   const deck=form.getBoundingClientRect(),bar=header.getBoundingClientRect(),side=!rail.hidden?rail.getBoundingClientRect():null;
   const vv=win.visualViewport,l=Math.max(0,vv.offsetLeft),t=Math.max(0,vv.offsetTop);
   const viewport={left:l,top:t,right:l+vv.width};
   const qr=[];
   const qrBar=form.isConnected&&doc.getElementById?doc.getElementById('qr--bar'):form.querySelector('#qr--bar');
   if(isQrBarExposed(qrBar)&&form.contains(qrBar)){
     const barBox=qrBar.getBoundingClientRect();
     if(barBox.width&&barBox.height){
       for(const n of qrBar.querySelectorAll('.qr--button,#qr--popoutTrigger'))if(isQrItemVisible(n))qr.push(n.getBoundingClientRect());
     }
   }
   const rocket=form.isConnected&&doc.getElementById?doc.getElementById('quick-reply-rocket-button'):form.querySelector('#quick-reply-rocket-button');
   if(rocket&&isQrItemVisible(rocket)&&form.contains(rocket))qr.push(rocket.getBoundingClientRect());
   const parentKids=form.parentElement?.children;
   if(parentKids){
     for(let i=0;i<parentKids.length;i++){
       const sib=parentKids[i];
       if(sib.classList?.contains('cwn-floor-nav')&&!sib.hidden){
         const navBox=sib.getBoundingClientRect();
         if(navBox.width&&navBox.height){
           for(const n of sib.querySelectorAll('button'))if(!n.hidden)qr.push(n.getBoundingClientRect());
         }
         break;
       }
     }
   }
   const companions=pile?.groundBlocks(deck)??[];
   return {body,frame,form:deck,viewport,header:bar.height?bar:null,rail:side?.width?side:null,qr,companions};
 }
 pointer=installClawdPointer({win,button,form,rig,burst:burstStars,listen,prepare,play,isMotionOff:passive,measure,
   resume,ride:{
     riders:()=>pile?.riders(),
     capture:(...args)=>pile?.capture(...args),start:(...args)=>pile?.start(...args),
     move:(...args)=>pile?.move(...args),aim:(...args)=>pile?.aim(...args),contact:(...args)=>pile?.contact(...args),finish:(...args)=>pile?.finish(...args),
     collide:(...args)=>pile?.collide?.(...args),eject:(...args)=>pile?.eject?.(...args)}});

 // 快捷回复按钮出现或增减时表单大小不变，要单独看着，免得大只挡住它们。
 // 忽略大只自身（含撞击星）、小堆叠与输入框调尺寸控件，免得迸星或拖尺寸时触发 reframe。
 const isIgnoredNode=node=>Boolean(node&&node.nodeType===1&&(node===button||button.contains?.(node)||node.closest?.('.cwn-clawd,.cwn-pile,.cwn-resize,.cwn-resize-pill')));
 const isQrNode=node=>Boolean(node&&node.nodeType===1&&(node.id==='qr--bar'||node.matches?.('.qr--button,#qr--popoutTrigger,#quick-reply-rocket-button,.cwn-floor-nav,.cwn-floor-nav button')||node.closest?.('#qr--bar,.cwn-floor-nav')));
 const hasExternalNode=list=>{
   if(!list)return false;
   for(let i=0;i<list.length;i++)if(!isIgnoredNode(list[i]))return true;
   return false;
 };
 const hasQrNode=list=>{
   if(!list)return false;
   for(let i=0;i<list.length;i++)if(isQrNode(list[i]))return true;
   return false;
 };
 let watchingForm=false;
 const formWatch=new win.MutationObserver(records=>{
   if(disposed||scrollHidden||root.hasAttribute('data-cwn-no-pet')||pointer.isReframeQueued())return;
   if(!Array.isArray(records)){pointer.reframe();return;}
   const qrBar=form.isConnected&&doc.getElementById?doc.getElementById('qr--bar'):form.querySelector('#qr--bar');
   const qrHidden=Boolean(qrBar&&!isQrBarExposed(qrBar));
   let external=false,qrTouched=false;
   for(let i=0;i<records.length;i++){
     const r=records[i];
     if(r.type==='attributes'){
       if(r.target===form){external=true;qrTouched=true;break;}
       continue;
     }
     if(isIgnoredNode(r.target))continue;
     if(qrHidden&&(r.target===qrBar||qrBar.contains?.(r.target)))continue;
     const aLen=r.addedNodes?.length??0,rmLen=r.removedNodes?.length??0;
     if(qrHidden&&aLen+rmLen===1&&(r.addedNodes?.[0]===qrBar||r.removedNodes?.[0]===qrBar))continue;
     if((!aLen&&!rmLen)||hasExternalNode(r.addedNodes)||hasExternalNode(r.removedNodes)){
       external=true;
       if(!qrTouched&&(isQrNode(r.target)||hasQrNode(r.addedNodes)||hasQrNode(r.removedNodes))){
         qrTouched=true;
         break;
       }
     }
   }
   if(external)pointer.reframe(qrTouched);
 });
 function syncFormWatch(){
   const want=!disposed&&!root.hasAttribute('data-cwn-no-pet');
   if(want===watchingForm)return;
   watchingForm=want;
   if(want)formWatch.observe(form,{childList:true,subtree:true,attributes:true,attributeFilter:['data-cwn-drawer','data-cwn-qr-fold']});
   else formWatch.disconnect();
 }
 cleanup.push(()=>{watchingForm=false;formWatch.disconnect();});
 reconcile();
 function setScrollState(paused,hidden){
   if(scrollPaused===paused&&scrollHidden===hidden)return;
   scrollPaused=paused;scrollHidden=hidden;
   syncScrollArt();
   button.toggleAttribute('data-cwn-scroll-hidden',hidden);
   pointer.suspend(hidden||root.hasAttribute('data-cwn-no-pet'));
   if(hidden)cancelFx();
   idleBlink.update();ambient.schedule();
   if(hidden||!active()){if(state==='peek'||ambientClip)play('');return;}
   if(paused){
     // Keep the full resting pose while reading; do not duck behind the composer.
     if(ambientClip&&!pointer.busy())resume();
   }else{
     if(state==='peek')play('peekOut',600);
     else if(generation&&!state)resume();
     activity();
   }
 }
 return {
   button,bonk,setScrollState,supportLost:()=>pointer.supportLost(),
   cushion:()=>{if(active())pointer.cushion();},
   isMoved:()=>pointer.isMoved(),
   resetPosition:()=>pointer.resetPosition(),
   setCostume(on){setCostume(on);reconcile();},setMotion:reconcile,
   setPile(next){if(!next&&pile)pointer.supportLost();pile=next;},
   dispose(){
     disposed=true;cancelStyleIdle();cancelFx();idleBlink.stop();ambient.cancel();rhythm.dispose();pointer.dispose();
     cleanup.forEach(f=>f());pile=null;
     for(const timer of [sleepTimer,sitTimer,playTimer])win.clearTimeout(timer);
     setCostume(false);
   },
 };
}
