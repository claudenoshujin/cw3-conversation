import { mountFloorLayer } from './floor-layer.js';
/** R91 floor navigation: local picker UI; host is sole owner of loading/scrolling. */
export function mountFloorNavigation({doc,win,chat,anchor,jump,port,onIntent}){
 const active=new AbortController(), signal=active.signal;
 const mk=(tag,cls,text)=>{const el=doc.createElement(tag);el.className=cls;if(text!=null)el.textContent=text;return el;};
 const previous=mk('button','cwn-floor-previous');previous.type='button';
 previous.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 20V5m-3 3 3-3 3 3M12 9h9M12 14h7M12 19h5"/></svg>';
 previous.setAttribute('aria-label','上一条我说的 · 长按选择楼层');previous.setAttribute('aria-expanded','false');previous.title=previous.getAttribute('aria-label');
 const picker=mk('button','c90-floor','楼层');picker.type='button';picker.setAttribute('aria-label','选择楼层');
 picker.setAttribute('aria-haspopup','dialog');picker.setAttribute('aria-expanded','false');
 picker.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M8 5h8M8 10h8M8 15h8M4 5h.1M4 10h.1M4 15h.1"/></svg>');
 const group=mk('div','cwn-floor-nav');group.append(previous,picker);anchor.before(group);group.append(jump);
 let pane=null, pop=null, press=null, timer=0, suppress=0, operation=0, focusReturn=null, unmount=null;
 function stopPress(){if(timer)win.clearTimeout(timer);timer=0;press=null;}
 function close(focus=false){
    ++operation;
    if(!pane)return;
    pop.abort();unmount?.();unmount=null;pane=null;
    for(const b of [previous,picker]){b.setAttribute('aria-expanded','false');b.removeAttribute('aria-controls')}
    if(focus&&focusReturn?.isConnected)focusReturn.focus({preventScroll:true});
    focusReturn=null;
 }
 async function moveTo(id){
   const ticket=++operation;
   const source=port.messageIdentity(id);if(!source)return false;
   onIntent();
   const row=await port.revealMessage(source);
   if(ticket!==operation||signal.aborted)return false;
   if(!row){close(true);win.toastr?.warning?.('这一楼没有加载出来，请稍后再试。');return false;}
   const offset=row.getBoundingClientRect().top-chat.getBoundingClientRect().top;
   chat.scrollTop+=offset-20;close(true);
   return true;
 }
 function beforeViewport(){
   const view=chat.getBoundingClientRect().top+8;
   const rows=chat.querySelectorAll(':scope>.mes[is_user=true]');
   for(let i=rows.length-1;i>=0;i--)if(rows[i].getBoundingClientRect().top<view)return Number(rows[i].getAttribute('mesid'));
   const first=Number(chat.querySelector(':scope>.mes[mesid]')?.getAttribute('mesid'));
   return Number.isFinite(first)?port.previousUserFloor(first):null;
 }
 function open(from=previous){
   if(pane)return;
   const originGesture=press;
   pop=new AbortController();const scope=pop.signal;focusReturn=from;
   pane=mk('dialog','cwn-floor-pane c91-floor-panel');
   pane.id='cwn-floor-pane';pane.setAttribute('aria-labelledby','c91-floor-title');
   from.setAttribute('aria-expanded','true');from.setAttribute('aria-controls',pane.id);
   const sheet=mk('section','c91-floor-sheet'),top=mk('header','c91-floor-head');
   const labels=mk('div','c91-floor-labels'), title=mk('h2','c91-floor-title','跳到楼层');title.id='c91-floor-title';
   let cursor=port.floorEnd();const total=Number.isFinite(cursor)?Math.max(0,cursor-1):0;
   const subtitle=mk('div','c91-floor-hint',total?'本段对话 · 最高 #'+total:'本段对话');labels.append(title,subtitle);
   const dismiss=mk('button','c91-floor-close','×');dismiss.type='button';dismiss.setAttribute('aria-label','关闭楼层选择');dismiss.setAttribute('autofocus','');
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
   const label=mk('h3','cwn-floor-label','我说过的话'),list=mk('div','cwn-floor-list'),further=mk('button','cwn-floor-more','更早的发言');
   further.type='button';further.classList.add('c91-floor-more');
   function loadBatch(){
     const next=port.userFloors(cursor,16);cursor=next.before;
     const items=doc.createDocumentFragment();
     for(const {id,text} of next.items){
       const item=mk('button','cwn-floor-item');item.type='button';item.dataset.cwnFloor=String(id);
       const arrow=mk('span','c91-floor-arrow','›');arrow.setAttribute('aria-hidden','true');
       item.append(mk('span','cwn-floor-number','#'+id),mk('span','cwn-floor-preview',text||'（无正文）'),arrow);items.append(item);
     }
     list.append(items);further.hidden=cursor<=0;
     if(!list.children.length)list.append(mk('div','c91-floor-empty','这段对话还没有你的发言。'));
   }
   list.addEventListener('click',e=>{const n=e.target.closest('[data-cwn-floor]');if(n)void moveTo(Number(n.dataset.cwnFloor));},{signal:scope});
   further.addEventListener('click',loadBatch,{signal:scope});
   sheet.append(top,form,feedback,label,list,further);pane.append(sheet);loadBatch();
   unmount=mountFloorLayer({doc,win,pane,dismiss,close,signal:scope});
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
    if(!pane?.open)return;const view=win.visualViewport;
    const width=doc.documentElement.clientWidth,rect=group.getBoundingClientRect(),visible=view?.height??win.innerHeight;
    const keyboard=view&&Math.abs(view.scale-1)<.04?Math.max(0,win.innerHeight-visible-view.offsetTop):0;
    pane.style.setProperty('--c91-floor-keyboard',keyboard+'px');pane.style.setProperty('--c91-floor-max',Math.max(170,Math.min(460,visible-24))+'px');
    pane.style.setProperty('--c91-floor-x',Math.min(width-212,Math.max(212,rect.x+rect.width/2))+'px');
   }
   place();win.addEventListener('resize',place,{passive:true,signal:scope});
   win.visualViewport?.addEventListener('resize',place,{passive:true,signal:scope});
   win.visualViewport?.addEventListener('scroll',place,{passive:true,signal:scope});
 }
 picker.addEventListener('click',()=>open(picker),{signal});
 previous.addEventListener('pointerdown',e=>{
   if(e.button>0)return;suppress=0;stopPress();press={id:e.pointerId,x:e.clientX,y:e.clientY};
   timer=win.setTimeout(()=>{timer=0;if(press){suppress=win.performance.now()+3000;open();}},450);
 },{signal});
 previous.addEventListener('pointermove',e=>{
   if(press?.id===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>9)stopPress();
 },{signal});
 for(const event of ['pointerup','pointerleave','pointercancel'])previous.addEventListener(event,stopPress,{signal});
 previous.addEventListener('contextmenu',e=>{e.preventDefault();open();},{signal});
 previous.addEventListener('keydown',e=>{if(e.key==='ArrowDown'&&e.altKey){e.preventDefault();open();}},{signal});
 previous.addEventListener('click',()=>{
   if(win.performance.now()<suppress){suppress=0;return;}
   if(pane){close(true);return;}
   const floor=beforeViewport();if(Number.isSafeInteger(floor))void moveTo(floor);
 },{signal});
 const off=port.subscribe(['CHAT_CHANGED'],()=>{stopPress();suppress=0;close(false);});
 return ()=>{close(false);off();stopPress();active.abort();group.before(jump);group.remove();};
}
