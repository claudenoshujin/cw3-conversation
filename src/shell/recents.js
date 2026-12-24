import {icons} from '../core/ui-icons.js';
import { parseRecentTime } from '../core/recent-time.js';
import { leave } from '../core/motion.js';
/** Rail data and pin/filter render are inactive when closed. Host owns shared pin writes. */
export function mountRecents({doc,win,container,port,onNativeChoice}){
 const life=new AbortController(),signal=life.signal;
 const make=(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n;};
 const filter=make('button','cwn-recent-filter','全部 ▾');filter.type='button';filter.setAttribute('aria-pressed','false');
 const list=make('div','cwn-recent-items');container.append(filter,list);
 const rows=new Map();
 let visible=false,dirty=true,reading=null,epoch=0,items=[],account=null,stars=new Map(),starOnly=false,menu=null,menuLife=null,terminalPending=false,loadError=false;
 const recordKey=item=>JSON.stringify([item?.group?'group':'character',String(item?.group||item?.avatar||''),String(item?.file??item?.file_name??'').replace(/\.jsonl$/i,'')]);
 const ref=item=>({group:item.group||'',avatar:item.avatar||'',file_name:item.file+'.jsonl'});
 const storage=()=>account?'cw3:chat-tools:'+account+':favorites':'';
 function readStars(){
   const key=storage();if(!key)return;
   try{
     stars=new Map();
     const data=JSON.parse(win.localStorage.getItem(key)??win.localStorage.getItem('claude-web:chat-tools:'+account+':favorites')??'[]');
     for(const v of Array.isArray(data)?data:[])if(v?.file_name&&(v?.avatar||v?.group))stars.set(recordKey(v),v);
   }catch{}
 }
 function saveStars(next){
   try{win.localStorage.setItem(storage(),JSON.stringify([...next.values()]));stars=next;return true;}
   catch{win.toastr?.warning?.('收藏状态未保存。');return false;}
 }
 function setStar(item){
   if(!storage())return;
   const k=recordKey(item), next=new Map(stars);
   if(next.has(k))next.delete(k);else next.set(k,ref(item));
   if(!saveStars(next))return;
   if(starOnly&&dirty)void load();else paint();
 }
 /** 收藏按文件名记录，聊天改名或删除后跟着更新；侧栏没打开过时先读出收藏。 */
 async function followStar(chat){
   if(!chat)return;
   if(!account){account=await port.currentAccount();readStars();}
   const key=recordKey(chat);if(!stars.has(key))return;
   const next=new Map(stars);next.delete(key);
   if(chat.newFile){const moved=ref({...chat,file:chat.newFile});next.set(recordKey(moved),moved);}
   saveStars(next);
 }
 function prettyDate(date){
   const ms=parseRecentTime(date);if(ms===null)return '更早';
   const today=new Date();today.setHours(0,0,0,0);const d=new Date(ms);d.setHours(0,0,0,0);
   const days=Math.round((today-d)/86400000);
   if(days<=0)return '今天';if(days===1)return '昨天';
   return days<7?d.toLocaleDateString('zh-CN',{month:'short',day:'numeric'}):'更早';
 }
 function closeMenu(){menuLife?.abort();menuLife=null;if(menu)leave(menu);menu=null;}
 function openMenu(item,anchor){
   closeMenu();menuLife=new AbortController();const scope=menuLife.signal;
   menu=make('div','cwn-recent-ops');menu.setAttribute('role','group');menu.setAttribute('aria-label','最近聊天操作');
   anchor.setAttribute('aria-expanded','true');scope.addEventListener('abort',()=>anchor.setAttribute('aria-expanded','false'),{once:true});
   const hasStar=stars.has(recordKey(item)),hasPin=port.isPinned(item);
   const action=(glyph,label,fn)=>{
     const b=make('button','');b.innerHTML=icons[glyph]||'';b.append(make('span','',label));b.type='button';b.setAttribute('aria-label',label);b.title=label;
     b.addEventListener('click',()=>{closeMenu();fn();},{signal:scope});menu.append(b);
   };
   action('bookmark',hasStar?'取消收藏':'收藏',()=>setStar(item));
   action('pin',hasPin?'取消置顶':'置顶',()=>{if(port.togglePinned(item)){paint();dirty=true;void load();}});
   const owner=port.chatIdentity();
   if(item.group?item.group===owner.group:item.avatar===owner.avatar){
    action('edit','重命名',()=>onNativeChoice(item,'rename'));
    action('download','导出对话',()=>onNativeChoice(item,'export'));
    action('list','管理对话',()=>onNativeChoice(item,'manage'));
   }else action('chat','打开对话',()=>onNativeChoice(item));
   doc.body.append(menu);
   const a=anchor.getBoundingClientRect(), b=menu.getBoundingClientRect();
   menu.style.left=Math.min(win.innerWidth-b.width-8,Math.max(8,a.right-b.width))+'px';
   menu.style.top=(a.bottom+b.height+8>win.innerHeight?Math.max(8,a.top-b.height-4):a.bottom+4)+'px';
   doc.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!anchor.contains(e.target))closeMenu();},{capture:true,signal:scope});
   doc.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeMenu();anchor.focus();}},{capture:true,signal:scope});
   container.addEventListener('scroll',closeMenu,{signal:scope,passive:true});menu.firstElementChild?.focus();
 }
 function create(item){
   const wrap=make('div','cwn-recent-wrap'), row=make('button','cwn-recent-row');row.type='button';
   const name=make('span','cwn-recent-name'),preview=make('small','cwn-recent-preview');
   const picture=make('span','cwn-history-face');picture.setAttribute('aria-hidden','true');row.append(picture);
   picture.dataset.initial=String(item.label||'·').slice(0,1);
   const files=item.groupPics?.length?item.groupPics.slice(0,2):item.avatarUrl?[item.avatarUrl]:[];
   for(const src of files){try{const url=new URL(src,doc.baseURI);if(url.origin!==doc.location.origin)continue;
    const img=make('img','');img.alt='';img.loading='lazy';img.addEventListener('error',()=>img.remove(),{once:true});img.src=url;picture.append(img);
   }catch{}}
   row.append(name,preview);
   const more=make('button','cwn-recent-more','⋯');more.type='button';more.setAttribute('aria-label','聊天操作');
   wrap.append(row,more);
   const record={wrap,row,name,preview,item};
   row.addEventListener('click',()=>onNativeChoice(record.item));
   more.addEventListener('click',()=>more.getAttribute('aria-expanded')==='true'?closeMenu():openMenu(record.item,more));return record;
 }
 function buildErrorNotice(compact){
   const box=make('div','cwn-recent-error');box.setAttribute('role','status');
   box.toggleAttribute('data-compact',compact);
   const text=make('span','',compact?'刷新失败，显示上次缓存':'最近对话加载失败');
   const retry=make('button','cwn-recent-retry','重试');retry.type='button';
   retry.addEventListener('click',()=>{dirty=true;void load();});
   box.append(text,retry);
   return box;
 }
 function paint(){
   if(!visible)return;
   const existing=new Set(), groups=new Map(), fragment=doc.createDocumentFragment(), pinned=port.pinnedSnapshot(), current=port.activeRecent(true);
   for(const item of [...items].sort((a,b)=>Number(pinned(b))-Number(pinned(a)) || (parseRecentTime(b.date)??0)-(parseRecentTime(a.date)??0))){
     if(existing.has(item.key)||starOnly&&!stars.has(recordKey(item)))continue;
     existing.add(item.key);
     const day=pinned(item)?'置顶':prettyDate(item.date);
     if(!groups.has(day)){const block=make('section','');block.dataset.cwnRecentBucket=day;if(pinned(item))block.setAttribute("data-cwn-recent-pinned","");block.append(make('h3','cwn-recent-group',day));groups.set(day,block);fragment.append(block);}
     const rec=rows.get(item.key)??create(item);rows.set(item.key,rec);rec.item=item;
     if(rec.name.textContent!==item.label)rec.name.textContent=item.label;
     if(rec.preview.textContent!==item.preview)rec.preview.textContent=item.preview;
     rec.row.title=item.file;if(item.key===current)rec.row.setAttribute('aria-current','true');else rec.row.removeAttribute('aria-current');groups.get(day).append(rec.wrap);
   }
   for(const k of rows.keys())if(!existing.has(k))rows.delete(k);
   if(loadError){
     if(!items.length)fragment.append(buildErrorNotice(false));
     else{
       fragment.prepend(buildErrorNotice(true));
       if(!existing.size)fragment.append(make('p','cwn-recent-empty-note',starOnly?'没有收藏的聊天':'没有近期对话'));
     }
   }else if(!existing.size)fragment.append(make('p','cwn-recent-empty-note',starOnly?'没有收藏的聊天':'没有近期对话'));
   list.replaceChildren(fragment);
 }
 // Native terminal event invalidates at most one record. Closed rail keeps only a dirty bit.
 function refreshCurrent(){
   if(!visible||!terminalPending||reading||dirty)return;
   terminalPending=false;
   const item=port.activeRecent(), pinned=port.pinnedSnapshot();
   if(!item)return;
   const i=items.findIndex(x=>x.key===item.key), previous=items[i], pin=pinned(item);
   const cap=items.length>=15&&!previous&&!pin&&!stars.has(recordKey(item));
   if(i>=0)items.splice(i,1);
   items.unshift(item);
   if(cap){
     for(let j=items.length-1;j>0;j--){
       if(!pinned(items[j])&&!stars.has(recordKey(items[j]))){items.splice(j,1);break;}
     }
   }
   if(starOnly&&!stars.has(recordKey(item)))return;
   const rec=rows.get(item.key);
   if(!rec||!previous){paint();return;}
   rec.item=item;
   if(rec.name.textContent!==item.label)rec.name.textContent=item.label;
   if(rec.preview.textContent!==item.preview)rec.preview.textContent=item.preview;
   if(rec.row.getAttribute('aria-current')!=='true')rec.row.setAttribute('aria-current','true');
   const old=rec.wrap.parentElement;
   if(!old){paint();return;}
   const key=pin?old.dataset.cwnRecentBucket:prettyDate(item.date);
   let group=[...list.children].find(x=>x.dataset.cwnRecentBucket===key);
   // A different day moves only the active row. Neighbouring entries never leave the DOM.
   if(!group){
     group=make('section','');group.dataset.cwnRecentBucket=key;
     group.append(make('h3','cwn-recent-group',key));
     const pinnedBucket=[...list.children].find(x=>x.hasAttribute("data-cwn-recent-pinned"));
     list.insertBefore(group,pinnedBucket?.nextElementSibling??(pinnedBucket?null:list.firstElementChild));
   }
   const first=group.firstElementChild?.nextElementSibling??null;
   if(first!==rec.wrap)group.insertBefore(rec.wrap,first);
   if(group!==old&&old.childElementCount===1)old.remove();
 }
 async function load(){
   if(!visible||!dirty||reading||!port.recentReady())return;
   const ticket=++epoch, controller=new AbortController();reading=controller;dirty=false;
   let succeeded=false;
   try{
     if(!account){account=await port.currentAccount();if(!visible||ticket!==epoch)return;readStars();}
     const data=await port.readRecents(controller.signal,[...stars.values()]);
     if(visible&&ticket===epoch){items=data;loadError=false;paint();succeeded=true;}
   }catch(error){if(visible&&ticket===epoch){dirty=true;if(error?.name!=='AbortError'){loadError=true;paint();}}}
   finally{if(reading===controller){reading=null;if(succeeded&&visible){if(dirty)void load();else refreshCurrent();}}}
 }
 function show(on){
   if(visible===on)return;visible=on;
   if(!on){++epoch;closeMenu();if(reading){reading.abort();dirty=true;reading=null;}return;}
   if(dirty)void load();else refreshCurrent();
 }
 filter.addEventListener('click',()=>{starOnly=!starOnly;filter.setAttribute('aria-pressed',String(starOnly));filter.textContent=starOnly?'收藏 ▾':'全部 ▾';paint();},{signal});
 const reload=()=>{terminalPending=false;dirty=true;if(visible)void load();};
 const off=port.subscribe(['APP_READY','CHAT_CHANGED'],reload);
 const offRenamed=port.subscribe(['CHAT_RENAMED'],(a,b)=>{port.syncPinnedRename(a,b);void followStar(port.renamedChat(a,b)).then(reload);});
 const offDeleted=port.subscribe(['CHAT_DELETED'],a=>{port.syncPinnedDelete(a,false);void followStar(port.deletedChat(a,false)).then(reload);});
 const offGroupDeleted=port.subscribe(['GROUP_CHAT_DELETED'],a=>{port.syncPinnedDelete(a,true);void followStar(port.deletedChat(a,true)).then(reload);});
 const offTerminal=port.subscribe(['GENERATION_ENDED'],()=>{terminalPending=true;refreshCurrent();});
 return {show,dispose(){show(false);life.abort();off();offRenamed();offDeleted();offGroupDeleted();offTerminal();rows.clear();list.remove();filter.remove();}};
}
