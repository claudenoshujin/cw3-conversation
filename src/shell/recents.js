import {icons} from '../core/ui-icons.js';
import { parseRecentTime } from '../core/recent-time.js';
import { leave } from '../core/motion.js';
/** Rail data and pin/filter render are inactive when closed. Host owns shared pin writes. */
export function mountRecents({doc,win,container,port,prefs,onNativeChoice}){
 const make=(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n;};
 const filter=make('button','cwn-recent-filter','全部 ▾');filter.type='button';filter.setAttribute('aria-pressed','false');
 const list=make('div','cwn-recent-items');container.append(filter,list);
 const rows=new Map();
 let visible=false,dirty=true,reading=null,items=[],account=null,stars=new Map(),starOnly=false,menu=null,menuLife=null,terminalPending=false,loadError=false;
 // 侧栏里的记录用 file，收藏存的是酒馆接口要的 file_name。
 const recordKey=({group,avatar,file,file_name})=>JSON.stringify([group?'group':'character',group||avatar,(file??file_name).replace(/\.jsonl$/i,'')]);
 const ref=({group,avatar,file})=>({group,avatar,file_name:file+'.jsonl'});
 const storage=()=>'cw3:chat-tools:'+account+':favorites';
 function readStars(){
   const {localStorage}=win, data=JSON.parse(localStorage.getItem(storage())??localStorage.getItem('claude-web:chat-tools:'+account+':favorites')??'[]');
   stars=new Map(data.map(v=>[recordKey(v),v]));
 }
 function saveStars(next){
   try{win.localStorage.setItem(storage(),JSON.stringify([...next.values()]));stars=next;return true;}
   catch{win.toastr.warning('收藏状态未保存。');return false;}
 }
 function setStar(item){
   const k=recordKey(item), next=new Map(stars);
   if(next.has(k))next.delete(k);else next.set(k,ref(item));
   if(saveStars(next))paint();
 }
 /** 收藏按文件名记录，聊天改名或删除后跟着更新；侧栏没打开过时先读出收藏。 */
 async function followStar(chat){
   if(!account){account=await port.currentAccount();readStars();}
   const key=recordKey(chat);if(!stars.has(key))return;
   const next=new Map(stars);next.delete(key);
   if(chat.newFile){const moved=ref({...chat,file:chat.newFile});next.set(recordKey(moved),moved);}
   saveStars(next);
 }
 function prettyDate(date){
   const ms=parseRecentTime(date),zh=prefs.get('recentDate')==='zh';if(ms===null)return zh?'更早':'Earlier';
   const today=new Date();today.setHours(0,0,0,0);const d=new Date(ms);d.setHours(0,0,0,0);
   const days=Math.round((today-d)/86400000);
   if(zh&&days<=0)return '今天';if(zh&&days===1)return '昨天';
   const year=d.getFullYear()===today.getFullYear()?undefined:'numeric';
   return d.toLocaleDateString(zh?'zh-CN':'en-US',{year,month:'short',day:'numeric'});
 }
 /** 置顶的对话不在日期分组里，自动命名的补上日期才分得清。 */
 const rowName=(item,pinned)=>pinned&&item.dated?item.label+' · '+prettyDate(item.date):item.label;
 function closeMenu(){if(!menu)return;menuLife.abort();leave(menu);menu=null;}
 function openMenu(item,anchor){
   closeMenu();menuLife=new AbortController();const scope=menuLife.signal;
   menu=make('div','cwn-recent-ops');menu.setAttribute('role','group');menu.setAttribute('aria-label','最近聊天操作');
   anchor.setAttribute('aria-expanded','true');scope.addEventListener('abort',()=>anchor.setAttribute('aria-expanded','false'),{once:true});
   const hasStar=stars.has(recordKey(item)),hasPin=port.isPinned(item);
   const action=(glyph,label,fn)=>{
     const b=make('button','');b.innerHTML=icons[glyph];b.append(make('span','',label));b.type='button';b.setAttribute('aria-label',label);b.title=label;
     b.addEventListener('click',()=>{closeMenu();fn();},{signal:scope});menu.append(b);return b;
   };
   action('bookmark',hasStar?'取消收藏':'收藏',()=>setStar(item));
   action('pin',hasPin?'取消置顶':'置顶',()=>{port.togglePinned(item);paint();dirty=true;void load();});
   action('edit','重命名',()=>void port.renameRecent(item));
   action('download','导出对话',()=>void port.exportRecent(item));
   action('list','管理对话',()=>onNativeChoice(item,true));
   action('erase','删除对话',()=>void port.deleteRecent(item)).className='cwn-warn';
   doc.body.append(menu);
   const a=anchor.getBoundingClientRect(), b=menu.getBoundingClientRect();
   menu.style.left=Math.min(win.innerWidth-b.width-8,Math.max(8,a.right-b.width))+'px';
   menu.style.top=(a.bottom+b.height+8>win.innerHeight?Math.max(8,a.top-b.height-4):a.bottom+4)+'px';
   const onRow=e=>e.target.closest('.cwn-recent-row');
   doc.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!anchor.contains(e.target)&&!onRow(e))closeMenu();},{capture:true,signal:scope});
   // 菜单开着时点到对话，只收起菜单，不打开它。
   doc.addEventListener('click',e=>{if(onRow(e)){e.stopPropagation();closeMenu();}},{capture:true,signal:scope});
   doc.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeMenu();anchor.focus();}},{capture:true,signal:scope});
   container.addEventListener('scroll',closeMenu,{signal:scope,passive:true});menu.firstElementChild.focus();
 }
 function create(item){
   const wrap=make('div','cwn-recent-wrap'), row=make('button','cwn-recent-row');row.type='button';
   const name=make('span','cwn-recent-name'),preview=make('small','cwn-recent-preview');
   const picture=make('span','cwn-history-face');picture.setAttribute('aria-hidden','true');row.append(picture);
   picture.dataset.initial=item.label.slice(0,1);
   for(const src of item.groupPics||[item.avatarUrl].filter(Boolean)){
    const img=make('img','');img.alt='';img.loading='lazy';img.addEventListener('error',()=>img.remove(),{once:true});img.src=src;picture.append(img);
   }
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
     rec.name.textContent=rowName(item,pinned(item));rec.preview.textContent=item.preview;
     rec.row.title=item.file;if(item.key===current)rec.row.setAttribute('aria-current','true');else rec.row.removeAttribute('aria-current');groups.get(day).append(rec.wrap);
   }
   for(const k of rows.keys())if(!existing.has(k))rows.delete(k);
   if(loadError)fragment.prepend(buildErrorNotice(items.length>0));
   if(!existing.size&&(items.length||!loadError))fragment.append(make('p','cwn-recent-empty-note',starOnly?'没有收藏的聊天':'没有近期对话'));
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
   if(!previous){paint();return;}
   const rec=rows.get(item.key), old=rec.wrap.parentElement;
   rec.item=item;rec.name.textContent=rowName(item,pin);rec.preview.textContent=item.preview;
   rec.row.setAttribute('aria-current','true');
   const key=pin?old.dataset.cwnRecentBucket:prettyDate(item.date);
   let group=[...list.children].find(x=>x.dataset.cwnRecentBucket===key);
   // A different day moves only the active row. Neighbouring entries never leave the DOM.
   if(!group){
     group=make('section','');group.dataset.cwnRecentBucket=key;
     group.append(make('h3','cwn-recent-group',key));
     const pinnedBucket=[...list.children].find(x=>x.hasAttribute("data-cwn-recent-pinned"));
     list.insertBefore(group,pinnedBucket?pinnedBucket.nextElementSibling:list.firstElementChild);
   }
   const first=group.firstElementChild.nextElementSibling;
   if(first!==rec.wrap)group.insertBefore(rec.wrap,first);
   if(group!==old&&old.childElementCount===1)old.remove();
 }
 async function load(){
   if(!visible||!dirty||reading||!port.recentReady())return;
   const {signal}=reading=new AbortController();dirty=false;
   let failed=false;
   try{
     if(!account){account=await port.currentAccount();readStars();}
     items=await port.readRecents(signal,[...stars.values()]);
   }catch{failed=true;}
   if(signal.aborted)return;
   reading=null;loadError=failed;paint();
   if(failed)dirty=true;else if(dirty)void load();else refreshCurrent();
 }
 function show(on){
   if(visible===on)return;visible=on;
   if(!on){closeMenu();if(reading){reading.abort();dirty=true;reading=null;}return;}
   if(dirty)void load();else refreshCurrent();
 }
 filter.addEventListener('click',()=>{starOnly=!starOnly;filter.setAttribute('aria-pressed',String(starOnly));filter.textContent=starOnly?'收藏 ▾':'全部 ▾';paint();});
 const reload=()=>{terminalPending=false;dirty=true;if(visible)void load();};
 const follow=chat=>void followStar(chat).then(reload);
 const off=[
   port.subscribe(['APP_READY','CHAT_CHANGED'],reload),
   prefs.subscribe('recentDate',reload),
   port.subscribe(['CHAT_RENAMED'],event=>{port.syncPinnedRename(event);follow(port.renamedChat(event));}),
   port.subscribe(['CHAT_DELETED'],name=>{port.syncPinnedDelete(name,false);follow(port.deletedChat(name,false));}),
   port.subscribe(['GROUP_CHAT_DELETED'],name=>{port.syncPinnedDelete(name,true);follow(port.deletedChat(name,true));}),
   port.subscribe(['GENERATION_ENDED'],()=>{terminalPending=true;refreshCurrent();}),
 ];
 return {show,dispose(){show(false);off.forEach(fn=>fn());}};
}
