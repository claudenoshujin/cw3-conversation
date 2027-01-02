import {icons} from '../core/ui-icons.js';
import {leave,motion} from '../core/motion.js';
/** Native message controls stay in their native row. Own only the opted-in visual lane. */
export function mountMessageActions({doc, chat, lane, port}) {
 const life=new AbortController(), mounted=new Map(), win=doc.defaultView;
 let last=null,settleTimer=0,settleTries=0,releaseMenu=null,current=null;
 function clearSettle(){win.clearTimeout(settleTimer);settleTimer=0;settleTries=0;}
 const glyph={
   left:'<path d="m14 6-6 6 6 6"/>',right:'<path d="m10 6 6 6-6 6"/>',
   roll:'<path d="M20 7v5h-5m3.9-3.7a7 7 0 1 0 .6 6.3"/>'
 };
 const create=(tag,cls)=>{const n=doc.createElement(tag);n.className=cls;return n;};
 function icon(title, name){
   const n=create('button','cwn-row-'+name);n.type='button';n.title=title;n.setAttribute('aria-label',title);
   n.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+glyph[name]+'</svg>';
   return n;
 }
 const picker=create('span','cwn-row-variants'),count=create('output','cwn-row-count');
 const left=icon('上一条回复','left'),right=icon('下一条回复','right'),roll=icon('重新生成（保留已有回复）','roll');
 picker.append(left,count,right);
 function makeFavorite(){
   const b=create('button','cwn-save-row');b.type='button';b.title='收藏消息';b.setAttribute('aria-label','收藏消息');return b;
 }
 const favoriteProto=makeFavorite(), canCloneFavorite=typeof favoriteProto.cloneNode==='function';
 function findButtonsBar(row){
   for(const c of row.children){
     if(!c.classList.contains('mes_block'))continue;
     for(const b of c.children){
       if(!b.classList.contains('ch_name'))continue;
       for(const m of b.children)if(m.classList.contains('mes_buttons'))return m;
     }
   }
   return row.querySelector(':scope>.mes_block>.ch_name>.mes_buttons');
 }
 function forget(row){
   const {favorite,moves}=mounted.get(row);mounted.delete(row);
   if(last===row){picker.remove();roll.remove();last=null;}
   favorite.remove();
   for(const [node,mark] of moves)mark.replaceWith(node);
   row.removeAttribute('data-cwn-actions');
 }
 function mount(row){
   const bar=findButtonsBar(row);
   if(!bar)return;
   let copyNode=null,narrateNode=null,hint=null;
   for(const c of bar.children){
     if(c.classList.contains('extraMesButtonsHint'))hint=c;
     else if(c.classList.contains('mes_copy'))copyNode=c;
     else if(c.classList.contains('mes_narrate'))narrateNode=c;
     else if(c.classList.contains('extraMesButtons')){
       for(const e of c.children){
         if(!copyNode&&e.classList.contains('mes_copy'))copyNode=e;
         else if(!narrateNode&&e.classList.contains('mes_narrate'))narrateNode=e;
       }
     }
   }
   if(!copyNode)copyNode=bar.querySelector('.mes_copy');
   if(!narrateNode)narrateNode=bar.querySelector('.mes_narrate');
   const moves=[];
   for(const node of [copyNode,narrateNode]){
     if(!node)continue;
     const marker=doc.createComment('cwn-native-action-home');
     node.before(marker);bar.append(node);moves.push([node,marker]);
   }
   const favorite=canCloneFavorite?favoriteProto.cloneNode(true):makeFavorite();
   bar.append(favorite);
   row.dataset.cwnActions='';
   mounted.set(row,{bar,moves,favorite,hint});
 }
 function refresh(){
   for(const row of mounted.keys())if(row.parentElement!==chat)forget(row);
   for(const row of chat.children){
     if(!mounted.has(row)&&row.classList.contains('mes')&&row.getAttribute('is_user')==='false'&&row.getAttribute('is_system')==='false')mount(row);
   }
   const row=port.atLast();
   // A user row temporarily becomes last during a send. Keep the existing
   // toolbar mounted and hidden by .last_mes rather than deleting it mid-frame.
   // Move the same controls only when there is an actual assistant target.
   if(!mounted.has(row)){clearSettle();return;}
   if(last!==row){
     const entry=mounted.get(row), {bar}=entry;
     const hint=entry.hint?.parentElement===bar?entry.hint:(entry.hint=bar.querySelector(':scope>.extraMesButtonsHint'));
     bar.prepend(picker);hint?.before(roll);
     last=row;
   }
   const data=port.swipeProjection(row);
   count.textContent=data.count?(data.current+1)+'/'+Math.max(data.count,data.current+1):'';
   picker.hidden=!data.count;
   const available=port.swipeAvailable(), generating=port.isBusy(), busy=generating||!available;
   const swipeable=data.swipeable??true, canGenerate=data.canGenerate??true, canLoop=data.canLoop??false;
   const atEnd=data.current+1>=data.count;
   left.disabled=busy||!swipeable||data.count<2;
   right.title=canGenerate&&atEnd?'生成下一条回复':'下一条回复';
   right.setAttribute('aria-label',right.title);
   right.disabled=busy||!swipeable||data.count<1||(atEnd&&!canGenerate&&!(canLoop&&data.count>=2));
   roll.disabled=busy||!canGenerate||data.count<1;
   // 酒馆翻页动画结束时不发事件，只能隔一会儿再看一眼。
   if(available)clearSettle();
   else if(!generating&&!settleTimer&&settleTries<25)settleTimer=win.setTimeout(()=>{settleTimer=0;settleTries++;queue();},120);
 }
 const queue=()=>lane.request('mes-actions',refresh);
 const status=new win.MutationObserver(queue);
 status.observe(doc.body,{attributes:true,attributeFilter:['data-generating','data-swiping']});
 const off=[
   port.subscribe(['CHAT_CHANGED','MORE_MESSAGES_LOADED','MESSAGE_DELETED'],()=>releaseMenu?.()),
   port.subscribe(['CHAT_CHANGED','MESSAGE_SWIPED'],clearSettle),
   // 工具栏会撑高楼层，赶在酒馆滚动和跳楼层定位之前加好，不等下一帧。
   port.subscribe(['CHAT_CHANGED','MORE_MESSAGES_LOADED'],refresh),
   port.subscribe(['CHARACTER_MESSAGE_RENDERED','USER_MESSAGE_RENDERED','MESSAGE_EDITED','MESSAGE_UPDATED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED','MESSAGE_DELETED','GENERATION_STARTED','GENERATION_ENDED','GENERATION_STOPPED'],queue),
 ];
 function menuPlacement(anchor){
   if(current===anchor){releaseMenu(true);return}
   releaseMenu?.();
   const row=anchor.closest('.mes'), id=row.getAttribute('mesid'), match=()=>row.isConnected&&row.getAttribute('mesid')===id;
   const scope=new AbortController(),signal=scope.signal;
   const strip=doc.createElement('div');strip.className='cwn-inline';strip.setAttribute('role','group');strip.setAttribute('aria-label','消息操作');
   current=anchor;anchor.setAttribute('aria-expanded','true');
   function clear(animate=false){
     scope.abort();current=null;releaseMenu=null;anchor.setAttribute('aria-expanded','false');
     if(animate)leave(strip);
     else strip.remove();
   }
   releaseMenu=clear;
   function add(icon,label,run,enabled=true){
     const b=doc.createElement('button');b.type='button';b.title=label;b.disabled=!enabled;b.dataset.op=icon;
     b.innerHTML=icons[icon];b.append(doc.createTextNode(label));
     b.addEventListener('click',()=>{
       clear();
       if(match())run();else win.toastr.warning('消息已改变，请重新打开。');
     });strip.append(b);
   }
   function reveal(){strip.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});}
   function native(sel){return ()=>row.querySelector(sel).click()}
   function edit(sel,finish=false){
     if(port.isBusy()||doc.getElementById('curEditTextarea'))return;
     row.querySelector('.mes_edit').click();
     let tries=0;function dispatch(){
       if(!match())return;
       if(!row.querySelector('#curEditTextarea')){if(++tries<10)win.requestAnimationFrame(dispatch);return}
       row.querySelector(sel).click();
       if(finish)win.requestAnimationFrame(()=>{
         const stopEditing=()=>{doc.getElementById('curEditTextarea')?.closest('.mes').querySelector('.mes_edit_cancel').click();queue();};
         // 克隆会先弹确认框，酒馆等它关掉才去读正在编辑的是哪一楼，在那之前不能收起编辑框。
         const popup=doc.querySelector('dialog.popup[open]');
         if(popup)popup.addEventListener('close',stopEditing,{once:true});
         else win.requestAnimationFrame(stopEditing);
       });
     }win.requestAnimationFrame(dispatch);
   }
   add('copy','复制文字',native('.mes_copy'));
   add('bookmark','收藏',()=>row.dispatchEvent(new win.CustomEvent('cwn-bookmark-row',{bubbles:true})));
   const mutable=!port.isBusy()&&!doc.getElementById('curEditTextarea');
   add('branch','分支',native('.mes_create_branch'),mutable);
   add('clone','克隆消息',()=>edit('.mes_edit_copy',true),mutable);
   add('up','上移',()=>edit('.mes_edit_up',true),mutable&&!!row.previousElementSibling?.matches('.mes'));
   add('down','下移',()=>edit('.mes_edit_down',true),mutable&&!!row.nextElementSibling?.matches('.mes'));
   const deletingRange=()=>!!doc.getElementById('dialogue_del_mes')?.getClientRects().length;
   add('erase','删除',()=>{
     if(deletingRange()||port.isBusy()||doc.getElementById('curEditTextarea'))return;
     if(!port.deleteMessage?.(row))edit('.mes_edit_delete');
   },mutable&&!deletingRange());
   const more=doc.createElement('button');more.className='cwn-expand-inline';more.type='button';more.innerHTML=icons.more;more.setAttribute('aria-label','其他原生操作');
   more.addEventListener('click',()=>{const open=strip.toggleAttribute('data-expanded');more.setAttribute('aria-expanded',String(open));if(open)reveal();});strip.append(more);
   for(const n of row.querySelectorAll('.extraMesButtons > .mes_button:not(.mes_create_branch,.mes_copy)')){
     if(n.title&&win.getComputedStyle(n).display!=='none')add(n.matches('.mes_embed')?'paper':n.matches('.mes_narrate')?'speaker':'more',n.title,()=>n.click(),!n.matches('.disabled,[disabled]'));
   }
   if(!more.nextElementSibling)more.remove();row.querySelector('.mes_block').append(strip);reveal();
   motion(strip,[{clipPath:'inset(0 0 100% 0)',opacity:0,transform:'translateY(-4px)'},{clipPath:'inset(0)',opacity:1,transform:'none'}]);
   doc.addEventListener('pointerdown',e=>{if(!strip.contains(e.target)&&!anchor.contains(e.target))clear(true)},{signal,capture:true});
   doc.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopImmediatePropagation();e.preventDefault();clear(true);anchor.focus({preventScroll:true})}},{signal,capture:true});
   if(anchor.matches(':focus-visible'))strip.querySelector('button').focus({preventScroll:true});
 }
 chat.addEventListener('click',e=>{
   const favorite=e.target.closest('.cwn-save-row');if(favorite){favorite.dispatchEvent(new win.CustomEvent('cwn-bookmark-row',{bubbles:true}));return}
   const menuToggle=e.target.closest('.extraMesButtonsHint');if(menuToggle){e.preventDefault();e.stopPropagation();menuPlacement(menuToggle);return;}
   // 消息正文可以带任意 HTML，只认自己创建的这三个按钮。
   const button=e.target.closest('button');
   if(![left,right,roll].includes(button))return;
   const row=button.closest('.mes');if(row!==port.atLast())return;
   void port.swipe(row,button===roll?'roll':button===left?'left':'right',e).finally(queue);
   queue();
 },{signal:life.signal});
 refresh();
 return ()=>{life.abort();status.disconnect();clearSettle();releaseMenu?.();off.forEach(fn=>fn());for(const row of mounted.keys())forget(row);};
}
