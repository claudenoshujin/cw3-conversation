import { installClawdPointer } from './clawd-pointer.js';
import { createIdleBlink } from './clawd-idle-blink.js';
// 闲着时随机播的小动作和时长，和 clawd-ambient-art.css 里的一致。
const ambientMs={around:2100,spin:1200,lean:1900,hide:2900,tramp:1600,scratch:1300,crouch:1300,heart:1900,point:1500,facepalm:1900};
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
 let playTimer=0,typingTimer=0,state='',writing=false,holdingArt=null;
 const clearTyping=()=>{if(typingTimer)win.clearTimeout(typingTimer);typingTimer=0;};
 const prepare=()=>{
   if(holdingArt)return;
   holdingArt=doc.createElement('link');holdingArt.rel='stylesheet';holdingArt.href=new URL('clawd-input-art.css',import.meta.url);
   doc.head.append(holdingArt);owned.add(holdingArt);
 };
 const passive=()=>root.dataset.cwnMotion==='off'||win.matchMedia('(prefers-reduced-motion: reduce)').matches;
 function play(next,until=0,onEnd){
   if(state===next)return;
   win.clearTimeout(ambientTimer);ambientTimer=0;
   state=next;
   if(playTimer)win.clearTimeout(playTimer);
   if(!next)delete button.dataset.clawdClip;else button.dataset.clawdClip=next;
   idleBlink.update();
   if(until)playTimer=win.setTimeout(()=>onEnd?onEnd():play(''),until);
   if(!next)ambient();
 }
 const systemMotion=win.matchMedia('(prefers-reduced-motion: reduce)');
 let ambientTimer=0, ambientCSS=null, ambientFirst=true, ambientLast='', disposed=false;
 let scrollPaused=false,scrollHidden=false;
 const idleBlink=createIdleBlink({win,eye:flex.querySelector('.clr-p-eyes'),
   allowed:()=>!disposed&&!scrollPaused&&!scrollHidden&&!state&&!passive()&&!doc.hidden&&root.dataset.cwnHalloween!=='on'});
 idleBlink.update();
 const quietRider=new Set(['around','point','scratch','facepalm']);
 const ambientAllowed=()=>!disposed&&!scrollPaused&&!passive()&&!doc.hidden&&!state&&
   !port.isBusy()&&doc.activeElement!==textarea&&!textarea.value.trim()&&root.dataset.cwnHalloween!=='on';
 function ambient(){
   win.clearTimeout(ambientTimer);ambientTimer=0;if(!ambientAllowed())return;
   ambientTimer=win.setTimeout(async()=>{
     ambientTimer=0;if(!ambientAllowed())return;
     ambientFirst=false;
     if(!ambientCSS){
       const link=doc.createElement('link');link.rel='stylesheet';link.href=new URL('clawd-ambient-art.css',import.meta.url);
       ambientCSS=new Promise(resolve=>{link.onload=()=>resolve(true);link.onerror=()=>{ambientCSS=null;link.remove();resolve(false);};});
       doc.head.append(link);owned.add(link);
     }
     if(!await ambientCSS||!ambientAllowed())return;
     const choices=Object.keys(ambientMs).filter(x=>x!==ambientLast&&(!pile?.riders()||quietRider.has(x)));
     const next=choices[Math.floor(Math.random()*choices.length)];
     if(!next)return;ambientLast=next;play(next,ambientMs[next]);
   },ambientFirst?18000:22000+Math.round(Math.random()*14000));
 }
 function reconcileAmbient(){
   idleBlink.update();
   if(ambientMs[state]&&(!motionReady()))play('');
   else ambient();
 }
 function motionReady(){return !passive()&&!doc.hidden&&root.dataset.cwnHalloween!=='on';}
 for(const event of ['focusin','focusout'])listen(textarea,event,reconcileAmbient);
 listen(doc,'visibilitychange',()=>{if(doc.hidden)pointer?.interrupt();reconcileAmbient();});
 listen(systemMotion,'change',()=>{pointer?.reduce();reconcileAmbient();});
 ambient();
 const cleanup=[];
 cleanup.push(port.subscribe(['GENERATION_STARTED'],(type,_,dry)=>{
   if(dry===true||['quiet','impersonate'].includes(type))return;
   clearTyping();writing=true;pointer?.interrupt(true);pile?.dismount();play('write');
 }));
 cleanup.push(port.subscribe(['GENERATION_STOPPED'],()=>{if(writing){writing=false;play('stopped',1050);}}));
 cleanup.push(port.subscribe(['GENERATION_ENDED'],()=>{if(writing){writing=false;play('done',1300);}}));
 // Native draft updates continue during conversion. Animate once on commit.
 function typing(){
   reconcileAmbient();
   if(passive()||writing||port.isBusy()||!textarea.value)return;
   pointer?.interrupt();play('compose');clearTyping();
   typingTimer=win.setTimeout(()=>{
     typingTimer=0;
     if(!writing&&state==='compose'&&!port.isBusy())play('');
   },450);
 }
 listen(textarea,'input',e=>{if(!e.isComposing)typing();});
 listen(textarea,'compositionend',e=>{if(e.data)typing();else reconcileAmbient();});
 // Geometry is sampled on press or viewport changes, not motion frames.
 function measure(){
   const body=button.getBoundingClientRect(),frame=chat?.getBoundingClientRect()??form.getBoundingClientRect();
   const deck=form.getBoundingClientRect(),bar=header?.getBoundingClientRect(),side=rail&&!rail.hidden?rail.getBoundingClientRect():null;
   const vv=win.visualViewport,l=Math.max(0,vv?.offsetLeft??0),t=Math.max(0,vv?.offsetTop??0);
   const viewport={left:l,top:t,right:l+(vv?.width||win.innerWidth)};
   const qr=[...form.querySelectorAll('#qr--bar .qr--button,#qr--popoutTrigger,#quick-reply-rocket-button'),
     ...(form.parentElement?.querySelectorAll('.cwn-floor-nav button')??[])].map(n=>n.getBoundingClientRect());
   const companions=pile?.groundBlocks(deck)??[];
   return {body,frame,form:deck,viewport,header:bar?.height?bar:null,rail:side?.width?side:null,qr,companions};
 }
 pointer=installClawdPointer({win,button,form,listen,prepare,play,isMotionOff:passive,measure,
   resume:()=>play(port.isBusy()?'write':''),ride:{
     capture:(...args)=>pile?.capture(...args),start:(...args)=>pile?.start(...args),
     move:(...args)=>pile?.move(...args),aim:(...args)=>pile?.aim(...args),contact:(...args)=>pile?.contact(...args),finish:(...args)=>pile?.finish(...args)}});
 cleanup.push(()=>pointer.dispose());
 function setScrollState(paused,hidden){
   if(scrollPaused===paused&&scrollHidden===hidden)return;
   scrollPaused=paused;scrollHidden=hidden;
   button.toggleAttribute('data-cwn-scroll-pause',paused);
   button.toggleAttribute('data-cwn-scroll-hidden',hidden);
   pointer.suspend(hidden||root.hasAttribute('data-cwn-no-pet'));idleBlink.update();
   ambient();
 }
 return {button,setScrollState,supportLost:()=>pointer.supportLost(),setCostume(on){setCostume(on);reconcileAmbient();},setMotion(){pointer.suspend(scrollHidden||root.hasAttribute('data-cwn-no-pet'));pointer.reduce();reconcileAmbient();},setPile(next){if(!next&&pile)pointer.supportLost();pile=next;},dispose(){disposed=true;idleBlink.stop();win.clearTimeout(ambientTimer);cleanup.forEach(f=>f());pile=null;win.clearTimeout(playTimer);clearTyping();setCostume(false);}};
}
