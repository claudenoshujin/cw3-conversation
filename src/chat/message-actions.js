import {icons} from '../core/ui-icons.js';
/** Native message controls stay in their native row. Own only the opted-in visual lane. */
export function mountMessageActions({doc, chat, lane, port}) {
 const life=new AbortController(), mounted=new Map(), active=life.signal, win=doc.defaultView;
 let last=null,controls=null,settleTimer=0,settleTries=0;
 function clearSettle(){if(settleTimer){win?.clearTimeout(settleTimer);settleTimer=0;}settleTries=0;}
 const glyph={
   left:'<path d="m14 6-6 6 6 6"/>',right:'<path d="m10 6 6 6-6 6"/>',
   roll:'<path d="M20 7v5h-5m3.9-3.7a7 7 0 1 0 .6 6.3"/>'
 };
 const create=(tag,cls)=>{const n=doc.createElement(tag);n.className=cls;return n;};
 function icon(title, name){
   const n=create('button','cwn-row-'+name);n.type='button';n.dataset.cwnMes=name;n.title=title;n.setAttribute('aria-label',title);
   n.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+glyph[name]+'</svg>';
   return n;
 }
 function eject(record){
   if(last===record){
     controls?.picker.remove();controls?.roll.remove();last=null;
   }
   record.favorite?.remove();
   for(const [node,mark] of record.moves)if(mark.parentNode)mark.replaceWith(node);
   record.row.removeAttribute('data-cwn-actions');
 }
 function forget(row){
   const p=mounted.get(row);if(!p)return;
   eject(p);mounted.delete(row);
 }
 function mount(row){
   if(row?.getAttribute('is_user')!=='false'||row?.getAttribute('is_system')==='true'||row.parentElement!==chat)return;
   const bar=row.querySelector(':scope>.mes_block>.ch_name>.mes_buttons');
   if(!bar)return;
   if(mounted.get(row)?.bar===bar)return;
   forget(row);
   const a={row,bar,moves:[],favorite:null};
   for(const cls of ['.mes_copy','.mes_narrate']){
     const node=bar.querySelector(':scope>.extraMesButtons>'+cls);
     if(!node)continue;
     const marker=doc.createComment('cwn-native-action-home');node.before(marker);bar.append(node);a.moves.push([node,marker]);
   }
   const favorite=create('button','cwn-save-row');favorite.type='button';favorite.title='收藏消息';favorite.setAttribute('aria-label','收藏消息');bar.append(favorite);a.favorite=favorite;
   row.dataset.cwnActions='';
   mounted.set(row,a);
 }
 function latest(){
   const row=port.atLast();
   mount(row);
   const record=mounted.get(row);
   // A user row temporarily becomes last during a send. Keep the existing
   // toolbar mounted and hidden by .last_mes rather than deleting it mid-frame.
   // Move the same controls only when there is an actual assistant target.
   if(!record){clearSettle();return;}
   if(!controls){
     const picker=create('span','cwn-row-variants'),count=create('output','cwn-row-count');
     const left=icon('上一条回复','left'),right=icon('下一条回复','right'),roll=icon('重新生成','roll');
     picker.append(left,count,right);
     controls={picker,count,left,right,roll};
   }
   const {picker,count,left,right,roll}=controls;
   if(last!==record){
     record.bar.prepend(picker);record.bar.insertBefore(roll,record.bar.querySelector(':scope>.extraMesButtonsHint'));
     last=record;
   }
   const data=port.swipeProjection(row);
   const value=data.count?(data.current+1)+'/'+data.count:'';
   if(count.textContent!==value)count.textContent=value;
   if(picker.hidden!==!data.count)picker.hidden=!data.count;
   const available=port.swipeAvailable();
   const busy=port.isBusy()||!available;
   const disable=(control,on)=>{if(control.disabled!==on)control.disabled=on;};
   disable(left,busy||data.count<2);
   disable(right,busy||data.count<1);
   disable(roll,busy||data.count<1);
   if(available)clearSettle();
   else if(!port.isBusy()&&!settleTimer&&settleTries<25&&win&&!active.aborted){
     settleTimer=win.setTimeout(()=>{
       settleTimer=0;
       if(active.aborted)return;
       settleTries++;
       lane.request('mes-action-last',latest);
     },120);
   }
 }
 function rebuild(){
   for(const row of mounted.keys())if(row.parentElement!==chat)forget(row);
   for(const row of chat.querySelectorAll(':scope>.mes[is_user=false]'))mount(row);
   latest();
 }
 function onRow(id){if(Number.isInteger(Number(id)))lane.request('mes-action-'+id,()=>{mount(chat.querySelector(':scope>.mes[mesid="'+Number(id)+'"]'));latest();});}
 const off=[
   port.subscribe(['CHAT_CHANGED','MORE_MESSAGES_LOADED'],()=>{clearSettle();releaseMenu?.();lane.request('mes-actions-mounted',rebuild);}),
   port.subscribe(['MESSAGE_DELETED'],()=>releaseMenu?.()),
   port.subscribe(['CHARACTER_MESSAGE_RENDERED','MESSAGE_EDITED','MESSAGE_UPDATED'],onRow),
   port.subscribe(['MESSAGE_SWIPED'],id=>{settleTries=0;onRow(id);}),
   port.subscribe(['GENERATION_STARTED','GENERATION_ENDED','GENERATION_STOPPED','MESSAGE_DELETED','USER_MESSAGE_RENDERED'],()=>lane.request('mes-action-last',latest)),
 ];
 let releaseMenu=null;
 let current=null;
 function menuPlacement(anchor){
   const row=anchor.closest('.mes'), host=row?.querySelector('.mes_block');
   if(!host||!win)return;
   if(current===anchor){releaseMenu?.(true);return}
   releaseMenu?.();
   const scope=new AbortController(),signal=scope.signal;
   const id=Number(row.getAttribute('mesid'));
   const source=port.messageIdentity(id), match=()=>source&&row.isConnected&&Number(row.getAttribute('mesid'))===id&&port.findUniqueMessage(source)?.index===id;
   const strip=doc.createElement('div');strip.className='cwn-inline';strip.setAttribute('role','group');strip.setAttribute('aria-label','消息操作');
   current=anchor;anchor.setAttribute('aria-expanded','true');
   const reduce=win.matchMedia('(prefers-reduced-motion: reduce)').matches||doc.documentElement.dataset.cwnMotion==='off';
   function clear(animate=false){
     if(signal.aborted)return;
     scope.abort();current=null;releaseMenu=null;anchor.setAttribute('aria-expanded','false');
     if(animate&&!reduce&&strip.isConnected){
       strip.inert=true;strip.classList.add('cwn-inline-leaving');
       strip.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-4px)'}],{duration:130,easing:'ease-in',fill:'forwards'}).finished.then(()=>strip.remove(),()=>strip.remove());
     }else strip.remove();
   }
   releaseMenu=clear;
   function add(icon,label,run,enabled=true){
     const b=doc.createElement('button');b.type='button';b.title=label;b.disabled=!enabled;b.dataset.op=icon;
     b.innerHTML=icons[icon]||'';b.append(doc.createTextNode(label));
     b.addEventListener('click',()=>{
       if(!match()){clear();win.toastr?.warning?.('消息已改变，请重新打开。');return}
       clear();run();
     });strip.append(b);
   }
   function native(sel){return ()=>row.querySelector(sel)?.click()}
   function edit(sel,finish=false){
     if(port.isBusy()||doc.getElementById('curEditTextarea'))return;
     row.querySelector('.mes_edit')?.click();
     let tries=0;function dispatch(){
       if(active.aborted||!match())return;
       if(!row.querySelector('#curEditTextarea')){if(++tries<10)win.requestAnimationFrame(dispatch);return}
       const target=row.querySelector(sel);
       if(target&&!target.matches('[disabled],.disabled')&&target.getClientRects().length){
         target.click();
         if(finish)win.requestAnimationFrame(()=>{
           if(active.aborted)return;
           win.requestAnimationFrame(()=>{
             if(active.aborted)return;
             doc.getElementById('curEditTextarea')?.closest('.mes')?.querySelector('.mes_edit_cancel')?.click();
           });
         });
       }
     }win.requestAnimationFrame(dispatch);
   }
   add('copy','复制文字',native('.mes_copy'));
   add('bookmark','收藏',()=>row.dispatchEvent(new win.CustomEvent('cwn-bookmark-row',{bubbles:true})));
   const mutable=!port.isBusy()&&!doc.getElementById('curEditTextarea');
   add('branch','分支',native('.mes_create_branch'),mutable&&!!row.querySelector('.mes_create_branch'));
   add('clone','克隆消息',()=>edit('.mes_edit_copy',true),mutable&&!!row.querySelector('.mes_edit_copy'));
   add('up','上移',()=>edit('.mes_edit_up',true),mutable&&!!row.previousElementSibling?.matches('.mes'));
   add('down','下移',()=>edit('.mes_edit_down',true),mutable&&!!row.nextElementSibling?.matches('.mes'));
   add('erase','删除',()=>edit('.mes_edit_delete'),mutable&&!!row.querySelector('.mes_edit_delete'));
   const more=doc.createElement('button');more.className='cwn-expand-inline';more.type='button';more.innerHTML=icons.more;more.setAttribute('aria-label','其他原生操作');
   more.addEventListener('click',()=>{strip.toggleAttribute('data-expanded');more.setAttribute('aria-expanded',String(strip.hasAttribute('data-expanded')))});strip.append(more);
   for(const n of row.querySelectorAll('.extraMesButtons > .mes_button:not(.mes_create_branch,.mes_copy)')){
     if(n.title&&win.getComputedStyle(n).display!=='none')add(n.matches('.mes_embed')?'paper':n.matches('.mes_narrate')?'speaker':'more',n.title,()=>n.click(),!n.matches('.disabled,[disabled]'));
   }
   if(!more.nextElementSibling)more.remove();host.append(strip);
   if(!reduce)strip.animate([{clipPath:'inset(0 0 100% 0)',opacity:0,transform:'translateY(-4px)'},{clipPath:'inset(0)',opacity:1,transform:'none'}],{duration:190,easing:'cubic-bezier(.2,.7,.25,1)'});
   doc.addEventListener('pointerdown',e=>{if(!strip.contains(e.target)&&!anchor.contains(e.target))clear(true)},{signal,capture:true});
   doc.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopImmediatePropagation();e.preventDefault();clear(true);anchor.focus({preventScroll:true})}},{signal,capture:true});
   if(anchor.matches(':focus-visible'))strip.querySelector('button')?.focus({preventScroll:true});
 }
 chat.addEventListener('click',e=>{
   if(e.target.closest?.('.cwn-save-row')){e.target.closest('.mes')?.dispatchEvent(new win.CustomEvent('cwn-bookmark-row',{bubbles:true}));return}
   const menuToggle=e.target.closest?.('.extraMesButtonsHint');if(menuToggle&&chat.contains(menuToggle)){e.preventDefault();e.stopPropagation();menuPlacement(menuToggle);return;}
   const button=e.target.closest?.('button[data-cwn-mes]');
   if(!button||button.disabled||!chat.contains(button)||!button.closest('.mes_buttons')||(button!==controls?.left&&button!==controls?.right&&button!==controls?.roll))return;
   const row=button.closest('.mes');if(row!==port.atLast())return;
   const action=button.dataset.cwnMes;
   if(action==='roll')port.regenerate(row);
   else if(action==='left'||action==='right'){
     const actionResult=port.swipe(row,action,e);
     lane.request('mes-action-swiping',latest);
     void actionResult.finally(()=>lane.request('mes-action-swiping',latest));
   }
 },{signal:active});
 rebuild();
 return ()=>{life.abort();clearSettle();releaseMenu?.();off.forEach(fn=>fn());for(const row of mounted.keys())forget(row);};
}
