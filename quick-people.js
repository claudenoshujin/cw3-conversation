/** Chat identity attached to the header rather than the composer. */
export function mountQuickPeople({doc,win,chat,header,port,root,lane}){
 const life=new AbortController(),signal=life.signal;
 const mk=(tag,cls,text)=>{const e=doc.createElement(tag);e.className=cls;if(text!=null)e.textContent=text;return e};
 const face=mk('button','cwn-face');face.type='button';face.setAttribute('aria-haspopup','dialog');face.setAttribute('aria-expanded','false');
 const motion=mk('span','cwn-portrait-motion'),pictures=mk('span','cwn-portraits'),label=mk('span','cwn-face-label');
 motion.append(pictures,label);face.append(motion);header.append(face);
 let key='',panel,anchor,lease,pending=false,until=0,stopTimer=0,finger=null;
 function portrait(person){
  const frame=mk('span','cwn-portrait',Array.from(person.name||'·')[0]);frame.setAttribute('aria-hidden','true');
  const src=port.avatarUrl(person.avatar);if(src){
   const image=mk('img','');image.alt='';image.loading='lazy';image.draggable=false;
   image.addEventListener('error',()=>image.remove(),{once:true});frame.append(image);image.src=src;
  }
  return frame;
 }
 function paint(){
   const name=port.info().name;
   const hide=!name||chat.dataset.cwnAvatars==='off'||(chat.dataset.cwnAvatars!=='on'&&doc.body.classList.contains('hideChatAvatars'));
   if(face.hidden!==hide)face.hidden=hide;
   if(header.hasAttribute('data-portrait')===hide)header.toggleAttribute('data-portrait',!hide);
   const portraits=hide?[]:port.speakerPortraits(), id=JSON.stringify([name,portraits,hide]);
   if(key===id)return;
   key=id;close(false);reset();doc.querySelector('#sheld')?.toggleAttribute('data-cwn-face',!hide);
   pictures.replaceChildren(...(portraits.length?portraits:[{name}]).map(portrait));label.textContent=name;
   face.setAttribute('aria-label',name+'，快速切换角色卡');
 }
 function close(focus=true){
   if(!panel)return;
   lease.abort();panel.remove();panel=null;anchor?.setAttribute('aria-expanded','false');
   if(focus&&anchor?.isConnected)anchor.focus({preventScroll:true});
 }
 function open(from=face){
   if(panel){close();return}
   if(pending)return;
   anchor=from;lease=new AbortController();const signal=lease.signal;
   panel=mk('aside','cwn-people-pane');panel.setAttribute('role','dialog');panel.setAttribute('aria-label','切换角色卡');
   const input=mk('input','cwn-people-query');input.type='search';input.placeholder='搜索角色卡';input.setAttribute('aria-label','搜索角色卡');
   const entries=mk('div','cwn-people-items');panel.append(input,entries);doc.body.append(panel);anchor.setAttribute('aria-expanded','true');
   const people=port.actorOptions();
   function paintNames(){
    const needle=input.value.trim().toLocaleLowerCase(),frag=doc.createDocumentFragment();
    for(const person of people){
     if(needle&&!person.name.toLocaleLowerCase().includes(needle))continue;
     const b=mk('button','cwn-people-item',person.name);b.type='button';b.dataset.cwnActor=person.avatar;
     b.prepend(portrait(person));if(person.active)b.setAttribute('aria-current','true');frag.append(b);
    }
    if(!frag.childElementCount)frag.append(mk('div','cwn-empty','没有匹配的角色'));entries.replaceChildren(frag);
   }
   function place(){
    if(!panel)return;
    const r=anchor.getBoundingClientRect(),w=panel.offsetWidth;
    panel.style.left=Math.min(win.innerWidth-w-8,Math.max(8,r.left+(r.width-w)/2))+'px';
    panel.style.top=r.bottom+5+'px';panel.style.maxHeight=Math.min(390,Math.max(88,win.innerHeight-r.bottom-16))+'px'
   }
   input.addEventListener('input',paintNames,{signal});paintNames();place();win.addEventListener('resize',place,{signal});
   if(root.dataset.cwnMode==='desktop')input.focus({preventScroll:true});
   entries.addEventListener('click',async e=>{
    const avatar=e.target.closest('[data-cwn-actor]')?.dataset.cwnActor;
    if(!avatar||pending)return;
    pending=true;
    try{if(await port.chooseActor(avatar))close();else win.toastr?.info?.('先保存正在编辑的消息或处理草稿，再切换角色。')}
    finally{pending=false}
   },{signal});
   doc.addEventListener('pointerdown',e=>{if(!panel.contains(e.target)&&!anchor.contains(e.target))close(false)},{capture:true,signal});
   doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!doc.querySelector('dialog[open]')){e.preventDefault();e.stopImmediatePropagation();close()}},{capture:true,signal});
 }
 const reduce=win.matchMedia('(prefers-reduced-motion: reduce)');
 function reset(){win.clearTimeout(stopTimer);stopTimer=0;until=0;motion.removeAttribute('data-looking-back')}
 const gesture=()=>{until=win.performance.now()+340};
 const opt={signal,passive:true};
 chat.addEventListener('wheel',e=>{if(e.deltaY<0&&!e.ctrlKey)gesture()},opt);
 chat.addEventListener('touchstart',e=>{finger=e.touches[0]?.clientY},opt);
 chat.addEventListener('touchmove',e=>{const y=e.touches[0]?.clientY;if(e.touches.length===1&&y>finger)gesture();finger=y},opt);
 chat.addEventListener('keydown',e=>{if(/^(ArrowUp|PageUp|Home)$/.test(e.key)&&!e.target.matches('input,textarea'))gesture()},opt);
 // Consume the existing coalesced scroll reading. No new layout reads, no RAF polling.
 function scroll(y,previous){
   if(y===previous||root.hasAttribute('data-c90'))return;
   if(stopTimer){win.clearTimeout(stopTimer);stopTimer=win.setTimeout(reset,180);return}
   if(y>=previous||until<win.performance.now()||reduce.matches||face.hidden||root.dataset.cwnMotion==='off')return;
   motion.setAttribute('data-looking-back','');stopTimer=win.setTimeout(reset,180);
 }
 reduce.addEventListener('change',reset,{signal});win.addEventListener('blur',reset,{signal});
 face.addEventListener('click',()=>open(),{signal});
 const obs=new win.MutationObserver(paint);obs.observe(chat,{attributes:true,attributeFilter:['data-cwn-avatars']});
 const off=port.subscribe(['CHAT_CHANGED','CHARACTER_EDITED','APP_READY','GROUP_UPDATED'],()=>lane.request('header-avatar',paint));
 paint();
 return {open,scroll,dispose(){off();close(false);reset();doc.querySelector("#sheld")?.removeAttribute("data-cwn-face");obs.disconnect();life.abort();face.remove()}};
}
