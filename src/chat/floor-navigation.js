import {motion} from '../core/motion.js';
import {icons} from '../core/ui-icons.js';
const INTRO_MS=3000, IDLE_MS=2000, RETURN_MS=6000, TOP_GAP=6;
/** Floor navigation: local picker UI; host is sole owner of loading/scrolling. */
export function mountFloorNavigation({doc,win,chat,anchor,jump,port,lane,onIntent,landOn}){
 const active=new AbortController(), signal=active.signal, view=win.visualViewport, root=doc.documentElement, sheld=chat.parentElement;
 const mk=(tag,cls,text)=>{const el=doc.createElement(tag);el.className=cls;if(text!=null)el.textContent=text;return el;};
 const back=mk('button','cwn-floor-back');back.type='button';
 back.innerHTML=icons.reset;back.hidden=true;
 back.title='返回跳转前位置';back.setAttribute('aria-label',back.title);
 const previous=mk('button','cwn-floor-previous');previous.type='button';
 previous.innerHTML=icons.up;
 previous.setAttribute('aria-expanded','false');
 const picker=mk('button','c90-floor','楼层');picker.type='button';picker.title='选择楼层';picker.setAttribute('aria-label',picker.title);
 picker.setAttribute('aria-haspopup','dialog');picker.setAttribute('aria-expanded','false');
 picker.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M8 5h8M8 10h8M8 15h8M4 5h.1M4 10h.1M4 15h.1"/></svg>');
 const group=mk('div','cwn-floor-nav');group.append(back,previous,picker);anchor.before(group);group.append(jump);
 let pane=null, pop=null, press=null, timer=0, operation=0, focusReturn=null, origin=null, flashRow=null, flashTimer=0;
 let hideTimer=0, hideAt=0, currentDrop=0, lastTop=0, lastGap=0, resetBaseline=true;
 let hasOlder=false, firstUserRow=null, floorsDirty=true, placeDirty=false, headerEl=null;
 const held=new Set();
 const now=()=>win.performance?.now?win.performance.now():Date.now();
 const isMobile=()=>root.dataset.cwnMode==='mobile';
 const idleDelay=()=>!back.hidden?RETURN_MS:IDLE_MS;
 const isShellHidden=()=>Boolean(sheld?.hasAttribute('data-cwn-welcome')||sheld?.hasAttribute('data-cwn-empty-chat'));
 const schedule=(key,fn)=>{if(lane)lane.request(key,fn);else fn();};
 function clearHide(){win.clearTimeout(hideTimer);hideTimer=0;hideAt=0;}
 function setIdle(on){
   const wasIdle=group.hasAttribute('data-cwn-idle');
   if(wasIdle===on)return;
   group.toggleAttribute('data-cwn-idle',on);
   if(!on&&placeDirty)requestPlace();
 }
 function setDrop(px){
   if(px===currentDrop)return;
   currentDrop=px;
   if(px>0)group.style.setProperty('--cwn-floor-drop',px+'px');
   else group.style.removeProperty('--cwn-floor-drop');
 }
 function findFirstMes(userOnly=false){
   for(const c of chat.children){
     if(!c.classList.contains('mes'))continue;
     if(!userOnly||c.getAttribute('is_user')==='true')return c;
   }
   return null;
 }
 function refreshFloorBounds(){
   floorsDirty=false;
   const first=findFirstMes(false);
   hasOlder=first?port.previousUserFloor(Number(first.getAttribute('mesid')))!==null:false;
   firstUserRow=hasOlder?null:findFirstMes(true);
 }
 function syncFloorBounds(){
   if(signal.aborted||isShellHidden())return;
   refreshFloorBounds();
   syncPrevious();
 }
 function placeNav(){
   if(!group.isConnected||isShellHidden())return;
   if(resetBaseline){
     lastTop=chat.scrollTop;lastGap=chat.scrollHeight-chat.clientHeight-lastTop;resetBaseline=false;
   }
   if(floorsDirty)refreshFloorBounds();
   if(isMobile()&&group.hasAttribute('data-cwn-idle')){
     placeDirty=true;
     syncPrevious(lastTop);
     return;
   }
   placeDirty=false;
   const host=group.parentElement;
   const chatRect=chat.getBoundingClientRect?.(), hostRect=host?.getBoundingClientRect?.(), groupRect=group.getBoundingClientRect?.();
   syncPrevious(undefined,chatRect?.top);
   if(!chatRect||!hostRect||!groupRect||!groupRect.height)return;
   // 真实布局里 #form_sheld 位于 #chat 下方；测试桩无布局时两者都在 (0,0)，跳过防重叠计算。
   if(hostRect.top<chatRect.bottom-2)return;
   if(!headerEl?.isConnected)headerEl=doc.querySelector('.cwn-header');
   const headerRect=headerEl?.getBoundingClientRect?.();
   const headerBottom=headerRect?.height>0?headerRect.bottom:0;
   const vvTop=view?.offsetTop>0?view.offsetTop:0;
   const ceiling=Math.max(chatRect.top,headerBottom,vvTop)+TOP_GAP;
   const naturalTop=groupRect.top-currentDrop;
   const jumpRect=!jump.hidden?jump.getBoundingClientRect?.():null;
   const rawBottom=jumpRect?.height>0?Math.max(groupRect.bottom,jumpRect.bottom):groupRect.bottom;
   const naturalBottom=rawBottom-currentDrop;
   const visibleHeight=naturalBottom-naturalTop;
   const bottomMargin=Math.min(8,Math.max(4,Math.floor(hostRect.top-naturalBottom)));
   const floor=hostRect.top-bottomMargin;
   const available=floor-ceiling;
   const backHeight=available<visibleHeight&&isMobile()&&!back.hidden?back.getBoundingClientRect().height:0;
   const backOnly=backHeight>0&&backHeight<=available;
   group.toggleAttribute('data-cwn-back-only',backOnly);
   if(!backOnly&&available<visibleHeight){
     group.setAttribute('data-cwn-cramped','');
     setDrop(0);
     return;
   }
   group.removeAttribute('data-cwn-cramped');
   const overflowTop=Math.max(0,Math.ceil(ceiling-naturalTop));
   const maxDrop=Math.max(0,Math.floor(floor-(backOnly?naturalTop+backHeight:naturalBottom)));
   setDrop(Math.min(overflowTop,maxDrop));
 }
 const requestPlace=()=>schedule('floor-nav-place',placeNav);
 const requestFloorBounds=()=>schedule('floor-bounds',syncFloorBounds);
 function pauseHide(){clearHide();setIdle(false);}
 function scheduleHide(ms,force=false){
   if(signal.aborted)return;
   if(!isMobile()){clearHide();setIdle(false);return;}
   if(held.size||pane){pauseHide();return;}
   const wasIdle=group.hasAttribute('data-cwn-idle');
   const target=now()+ms;
   if(!force&&!wasIdle&&hideTimer&&target<=hideAt)return;
   clearHide();
   setIdle(false);
   hideAt=target;
   hideTimer=win.setTimeout(()=>{
     hideTimer=0;hideAt=0;
     if(group.contains(doc.activeElement)&&doc.activeElement.matches(':focus-visible'))return;
     if(isMobile()&&!held.size&&!pane)setIdle(true);
   },ms);
 }
 function releaseHold(id){
   if(!held.size)return;
   if(id===undefined)held.clear();
   else if(!held.delete(id))return;
   if(!held.size&&!pane&&isMobile())scheduleHide(idleDelay(),true);
 }
 function clearFlash(){win.clearTimeout(flashTimer);flashTimer=0;flashRow?.classList.remove('cwn-floor-highlight');flashRow=null;}
 function flash(row){
   clearFlash();flashRow=row;row.classList.add('cwn-floor-highlight');
   flashTimer=win.setTimeout(clearFlash,1600);
 }
 function clearReturn(){origin=null;back.hidden=true;}
 function readingPosition(){
   const top=chat.getBoundingClientRect().top;
   const rows=[];
   for(const c of chat.children)if(c.classList.contains('mes'))rows.push(c);
   let low=0,high=rows.length;
   while(low<high){
     const mid=(low+high)>>1, rect=rows[mid].getBoundingClientRect();
     if(rect.bottom<=rect.top){low=0;break;}
     if(rect.bottom<=top)low=mid+1;
     else high=mid;
   }
   for(let i=low;i<rows.length;i++){
     const rect=rows[i].getBoundingClientRect();
     if(rect.bottom>rect.top&&rect.bottom>top)return {row:rows[i],offset:rect.top-top};
   }
   return {top:chat.scrollTop};
 }
 function stopPress(){win.clearTimeout(timer);press=null;}
 function close(focus=false){
    ++operation;
    if(!pane)return;
    pop.abort();pane.remove();pane=null;
    for(const b of [previous,picker]){b.setAttribute('aria-expanded','false');b.removeAttribute('aria-controls')}
    if(focus)focusReturn.focus({preventScroll:true});
    if(isMobile()&&!held.size)scheduleHide(idleDelay(),true);
 }
 async function moveTo(id){
   const ticket=++operation;
   const source=port.messageIdentity(id);if(!source)return;
   const start=origin??readingPosition();
   onIntent();
   const row=await port.revealMessage(source);
   if(ticket!==operation)return;
   if(!row){close(true);win.toastr.warning('这一楼没有加载出来，请稍后再试。');return;}
   origin=start;back.hidden=false;
   landOn(row);flash(row);close(true);
   scheduleHide(RETURN_MS,true);
   requestPlace();
 }
 function olderFloor(){
   const first=findFirstMes(false);
   return first?port.previousUserFloor(Number(first.getAttribute('mesid'))):null;
 }
 // 滚动时只量最早一条发言；真正点击时再找离视口最近的一条。
 function syncPrevious(scrollTop,chatTop){
   if(signal.aborted)return;
   if(floorsDirty)refreshFloorBounds();
   let available=hasOlder;
   if(!available){
     const first=firstUserRow?.parentElement===chat?firstUserRow:(firstUserRow=findFirstMes(true));
     if(first){
       const st=scrollTop??chat.scrollTop;
       if(st>0){
         const topLine=(chatTop??chat.getBoundingClientRect().top)+8;
         available=first.getBoundingClientRect().top<topLine;
       }
     }
   }
   const disabled=String(!available);
   if(previous.getAttribute('aria-disabled')===disabled)return;
   previous.setAttribute('aria-disabled',disabled);
   previous.title=(available?'上一条我说的':'没有更早的发言')+' · 长按选择楼层';
   previous.setAttribute('aria-label',previous.title);
 }
 function beforeViewport(){
   if(chat.scrollTop<=0)return olderFloor();
   const line=chat.getBoundingClientRect().top+8;
   const kids=chat.children;
   for(let i=kids.length-1;i>=0;i--){
     const row=kids[i];
     if(row.classList.contains('mes')&&row.getAttribute('is_user')==='true'&&row.getBoundingClientRect().top<line){
       return Number(row.getAttribute('mesid'));
     }
   }
   return olderFloor();
 }
 function open(from=previous){
   if(pane)return;
   pauseHide();
   const originGesture=press;
   pop=new AbortController();const scope=pop.signal;focusReturn=from;
   pane=mk('dialog','cwn-floor-pane c91-floor-panel');
   // 酒馆会把页面上的提示条搬进最上层的 dialog，在这个小面板里会挡住楼层列表；带 closing 的它会跳过。
   pane.setAttribute('closing','');
   pane.id='cwn-floor-pane';pane.setAttribute('aria-labelledby','c91-floor-title');
   from.setAttribute('aria-expanded','true');from.setAttribute('aria-controls',pane.id);
   const sheet=mk('section','c91-floor-sheet'),top=mk('header','c91-floor-head');
   const labels=mk('div',''), title=mk('h2','c91-floor-title','跳到楼层');title.id='c91-floor-title';
   let cursor=port.floorEnd();
   const subtitle=mk('div','c91-floor-hint',cursor>1?'本段对话 · 最高 #'+(cursor-1):'本段对话');labels.append(title,subtitle);
   const dismiss=mk('button','c91-floor-close');dismiss.innerHTML=icons.close;dismiss.type='button';dismiss.setAttribute('aria-label','关闭楼层选择');dismiss.setAttribute('autofocus','');
   dismiss.addEventListener('click',()=>close(true),{signal:scope});top.append(labels,dismiss);
   const form=mk('form','c91-floor-form'),field=mk('label','c91-floor-field'),prefix=mk('span','','#'),input=mk('input','cwn-floor-input'),submit=mk('button','cwn-floor-submit','跳转');
   input.type='text';input.inputMode='numeric';input.enterKeyHint='go';input.autocomplete='off';input.placeholder='输入楼层号';input.setAttribute('aria-label','楼层号');submit.type='submit';
   field.append(prefix,input);form.append(field,submit);
   const feedback=mk('div','c91-floor-feedback');feedback.setAttribute('role','status');feedback.hidden=true;
   input.addEventListener('input',()=>{input.removeAttribute('aria-invalid');feedback.hidden=true;},{signal:scope});
   form.addEventListener('submit',e=>{
      e.preventDefault();const val=input.value.trim();
      if(!/^[0-9]+$/.test(val)||!port.messageIdentity(Number(val))){
        input.setAttribute('aria-invalid','true');feedback.textContent='没找到这个楼层，请检查楼层号。';feedback.hidden=false;input.focus();return;
      }
      void moveTo(Number(val));
   },{signal:scope});
   const label=mk('h3','cwn-floor-label','我说过的话'),list=mk('div','cwn-floor-list'),further=mk('button','c91-floor-more','更早的发言');
   further.type='button';
   function loadBatch(){
     const next=port.userFloors(cursor,16);cursor=next.before;
     const items=doc.createDocumentFragment();
     for(const {id,text} of next.items){
       const item=mk('button','cwn-floor-item');item.type='button';item.dataset.cwnFloor=id;
       const arrow=mk('span','c91-floor-arrow');arrow.innerHTML=icons.r;arrow.setAttribute('aria-hidden','true');
       item.append(mk('span','cwn-floor-number','#'+id),mk('span','cwn-floor-preview',text||'（无正文）'),arrow);items.append(item);
     }
     list.append(items);further.hidden=cursor<=0;
     if(!list.children.length)list.append(mk('div','c91-floor-empty','这段对话还没有你的发言。'));
   }
   list.addEventListener('click',e=>{const n=e.target.closest('[data-cwn-floor]');if(n)void moveTo(Number(n.dataset.cwnFloor));},{signal:scope});
   further.addEventListener('click',loadBatch,{signal:scope});
   sheet.append(top,form,feedback,label,list,further);pane.append(sheet);loadBatch();
   // 酒馆在 document 上听滑动和 Esc，分别用来换回复和关面板，这里不外传。
   for(const type of ['touchstart','touchmove','touchend','keydown'])pane.addEventListener(type,e=>e.stopPropagation(),{passive:true});
   pane.addEventListener('cancel',e=>{e.preventDefault();close(true);});
   pane.addEventListener('click',e=>{if(e.target===pane)close(true);});
   // 浏览器给模态 dialog 限了 max-width，手机上会比样式表定的窄。
   pane.style.maxWidth='none';doc.body.append(pane);pane.showModal();
   for(const options of [{},{pseudoElement:'::backdrop'}])motion(pane,[{opacity:0},{}],options);
   // A release after the opener's hold can generate a retargeted mouse click
   // on a list row underneath the original pointer. Consume only that gesture;
   // any next pointerdown, real keyboard click or close otherwise stays normal.
   if(originGesture){
     const guard=new AbortController(),options={signal:guard.signal,capture:true};
     const stop=()=>guard.abort();
     const swallow=e=>{
       if(!e.isTrusted||!e.detail||Math.hypot(e.clientX-originGesture.x,e.clientY-originGesture.y)>24)return;
       e.preventDefault();e.stopImmediatePropagation();
       if(e.type==='click'){stop();if(doc.activeElement!==dismiss)dismiss.focus({preventScroll:true});}
     };
     scope.addEventListener('abort',stop,{once:true,signal:guard.signal});
     win.addEventListener('pointerdown',stop,{...options,once:true});
     win.addEventListener('mousedown',swallow,options);
     win.addEventListener('click',swallow,options);
   }
   function place(){
    const width=doc.documentElement.clientWidth,rect=group.getBoundingClientRect(),visible=view.height;
    const keyboard=Math.abs(view.scale-1)<.04?Math.max(0,win.innerHeight-visible-view.offsetTop):0;
    pane.style.setProperty('--c91-floor-keyboard',keyboard+'px');pane.style.setProperty('--c91-floor-max',Math.max(170,Math.min(460,visible-24))+'px');
    pane.style.setProperty('--c91-floor-x',Math.min(width-212,Math.max(212,rect.x+rect.width/2))+'px');
   }
   place();win.addEventListener('resize',place,{passive:true,signal:scope});
   view.addEventListener('resize',place,{passive:true,signal:scope});
   view.addEventListener('scroll',place,{passive:true,signal:scope});
 }
 back.addEventListener('click',()=>{
   if(!origin)return;
   const {row,offset,top}=origin;
   ++operation;clearReturn();clearFlash();
   if(row?.isConnected)landOn(row,offset);
   else if(top!=null){onIntent();chat.scrollTo({top,behavior:'instant'});}
   else win.toastr.warning('原来的消息已不在页面中。');
   scheduleHide(IDLE_MS,true);
   requestPlace();
 },{signal});
 jump.addEventListener('click',()=>{clearReturn();scheduleHide(IDLE_MS,true);requestPlace();},{signal});
 picker.addEventListener('click',()=>open(picker),{signal});
 group.addEventListener('focusout',()=>{
   if(!hideTimer&&!group.hasAttribute('data-cwn-idle'))scheduleHide(idleDelay());
 },{signal});
 group.addEventListener('pointerdown',e=>{
   if(!isMobile()||e.button>0)return;
   held.add(e.pointerId??0);
   pauseHide();
 },{signal});
 win.addEventListener?.('pointerup',e=>releaseHold(e.pointerId??0),{passive:true,signal});
 win.addEventListener?.('pointercancel',e=>releaseHold(e.pointerId??0),{passive:true,signal});
 win.addEventListener?.('blur',()=>releaseHold(),{signal});
 function sampleScroll(){
   if(signal.aborted)return;
   const top=chat.scrollTop, gap=chat.scrollHeight-chat.clientHeight-top;
   if(resetBaseline){
     lastTop=top;lastGap=gap;resetBaseline=false;
   }else{
     const atBottom=gap<=6&&lastGap<=6;
     const moved=top!==lastTop&&!atBottom;
     lastTop=top;lastGap=gap;
     if(moved&&isMobile())scheduleHide(idleDelay());
   }
   syncPrevious(top);
 }
 chat.addEventListener('scroll',()=>schedule('floor-scroll',sampleScroll),{passive:true,signal});
 win.addEventListener?.('resize',requestPlace,{passive:true,signal});
 view?.addEventListener?.('resize',requestPlace,{passive:true,signal});
 view?.addEventListener?.('scroll',requestPlace,{passive:true,signal});
 const resizeObs=win.ResizeObserver?new win.ResizeObserver(requestPlace):null;
 resizeObs?.observe(chat);
 if(group.parentElement)resizeObs?.observe(group.parentElement);
 const jumpObs=win.MutationObserver?new win.MutationObserver(requestPlace):null;
 jumpObs?.observe(jump,{attributes:true,attributeFilter:['hidden']});
 const chatObs=win.MutationObserver?new win.MutationObserver(()=>{
   floorsDirty=true;
   requestFloorBounds();
 }):null;
 chatObs?.observe(chat,{childList:true});
 const modeObs=win.MutationObserver?new win.MutationObserver(()=>{
   if(isMobile())scheduleHide(INTRO_MS,true);
   else{clearHide();setIdle(false);}
   requestPlace();
 }):null;
 modeObs?.observe(root,{attributes:true,attributeFilter:['data-cwn-mode']});
 let wasShellHidden=isShellHidden();
 const sheldObs=sheld&&win.MutationObserver?new win.MutationObserver(()=>{
   const hidden=isShellHidden();
   if(wasShellHidden&&!hidden){
     resetBaseline=true;floorsDirty=true;
     scheduleHide(INTRO_MS,true);
     requestPlace();
   }
   wasShellHidden=hidden;
 }):null;
 sheldObs?.observe(sheld,{attributes:true,attributeFilter:['data-cwn-welcome','data-cwn-empty-chat']});
 previous.addEventListener('pointerdown',e=>{
   if(e.button>0)return;stopPress();press={id:e.pointerId,x:e.clientX,y:e.clientY};
   timer=win.setTimeout(open,450);
 },{signal});
 previous.addEventListener('pointermove',e=>{
   if(press?.id===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>9)stopPress();
 },{signal});
 for(const event of ['pointerup','pointerleave','pointercancel'])previous.addEventListener(event,stopPress,{signal});
 previous.addEventListener('contextmenu',e=>{e.preventDefault();open();},{signal});
 previous.addEventListener('keydown',e=>{if(e.key==='ArrowDown'&&e.altKey){e.preventDefault();open();}},{signal});
 previous.addEventListener('click',()=>{
   // 面板开着时按钮点不到，这里只会是长按松手补发的点击。
   if(pane)return;
   const floor=beforeViewport();if(floor!==null)void moveTo(floor);
 },{signal});
 const off=port.subscribe(['CHAT_CHANGED'],()=>{
   stopPress();clearFlash();clearReturn();close(false);
   resetBaseline=true;floorsDirty=true;
   scheduleHide(INTRO_MS,true);
   requestPlace();
 });
 scheduleHide(INTRO_MS,true);
 requestPlace();
 return ()=>{
   active.abort();held.clear();close(false);clearHide();clearFlash();clearReturn();off();stopPress();
   resizeObs?.disconnect();jumpObs?.disconnect();chatObs?.disconnect();modeObs?.disconnect();sheldObs?.disconnect();
   setDrop(0);group.removeAttribute('data-cwn-idle');group.removeAttribute('data-cwn-cramped');group.removeAttribute('data-cwn-back-only');
   jump.remove();
   group.remove();
 };
}
