import {leave} from '../core/motion.js';
import {icons} from '../core/ui-icons.js';
/** Local phrase collection. Native identity and pagination remain in the port. */
export function mountQuotes({doc,win,chat,header,port,lane,onNavigate}){
 const life=new AbortController(),signal=life.signal;
 const mk=(tag,cls,text)=>{const el=doc.createElement(tag);el.className=cls;if(text!=null)el.textContent=text;return el;};
 const button=(text,cls,action,scope=signal)=>{const b=mk('button',cls,text);b.type='button';b.addEventListener('click',action,{signal:scope});return b;};
 const clean=v=>String(v??'').replace(/\s+/g,' ').trim();
 let active=null, lease=null, panel=null, list=null, count=null, draft=null, draftText=null, epoch=0;
 let account=null, highlight=null, highlightTimer=0;
 const paper=button('','cwn-quotes-trigger',()=>panel?close():void open());
 paper.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M14 3H6v18h12V7zM14 3v5h4"/></svg>';
 paper.setAttribute('aria-label','收藏句子');paper.setAttribute('aria-expanded','false');paper.setAttribute('aria-haspopup','dialog');header.append(paper);
 const bubble=button('收藏','cwn-quote-selection',()=>void save(active));
 bubble.hidden=true;doc.body.append(bubble);
 bubble.addEventListener('pointerdown',e=>e.preventDefault(),{signal});
 const notify=(type,message)=>win.toastr[type](message);
 const storage=()=>'cw3:chat-tools:'+account+':quotes';
 const identify=async()=>{account??=await port.currentAccount();};
 const bare=file=>file.replace(/\.jsonl$/i,'');
 const key=o=>JSON.stringify([o.group||'',o.avatar||'',bare(o.file_name)]);
 const read=()=>JSON.parse(win.localStorage.getItem(storage())??win.localStorage.getItem('claude-web:chat-tools:'+account+':quotes')??'[]');
 function persist(data){
   try{win.localStorage.setItem(storage(),JSON.stringify(data));return true;}catch{notify('warning','未能收藏：本机存储不可用。');return false;}
 }
 function syncDraft(){
   if(!draft)return;
   draft.hidden=!active;if(active)draftText.textContent=active.text;
 }
 function selection(){
   const sel=win.getSelection();if(sel.isCollapsed)return null;
   const r=sel.getRangeAt(0), find=n=>(n.nodeType===1?n:n.parentElement).closest('.mes_text');
   const a=find(r.startContainer), b=find(r.endContainer);
   if(!a||a!==b||!chat.contains(a))return null;
   const text=clean(sel.toString());if(!text||text.length>4000)return null;
   const source=port.messageIdentity(Number(a.closest('.mes').getAttribute('mesid')));
   return source?.owner.file_name?{...source,text,rect:r.getBoundingClientRect()}:null;
 }
 function paintSelection(){
   active=selection();
   bubble.hidden=!active||!!panel;
   if(!bubble.hidden){
     bubble.style.left=Math.round(Math.max(10,Math.min(win.innerWidth-65,(active.rect.left+active.rect.right)/2-25)))+'px';
     bubble.style.top=Math.round(Math.max(58,active.rect.top-40))+'px';
   }
   syncDraft();
 }
 function shouldRead(){
   if(active||chat.contains(win.getSelection().anchorNode))lane.request('selection-in-chat',paintSelection);
 }
 doc.addEventListener('selectionchange',shouldRead,{signal});
 function exportAll(){
   const all=read();if(!all.length)return;
   const body=all.map(q=>q.text+'\n来源：'+(q.owner.name||'')+' · '+q.owner.file_name+'\n收藏时间：'+new Date(q.at).toLocaleString()).join('\n\n---\n\n');
   const file=win.URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}));
   const link=mk('a','');link.href=file;link.download='收藏句子.txt';link.click();win.setTimeout(()=>win.URL.revokeObjectURL(file),1000);
 }
 const recordMatches=(a,b)=>key(a.owner)===key(b.owner)&&a.raw===b.raw&&a.sendDate===b.sendDate&&!!a.user===!!b.user;
 chat.addEventListener('cwn-bookmark-row',e=>{
   const row=e.target.closest('.mes'),source=port.messageIdentity(Number(row.getAttribute('mesid')));
   const text=clean(row.querySelector('.mes_text').textContent);
   if(!text||text.length>4000){notify('info','请选取 4000 字以内的正文收藏。');return}
   void save({...source,text});
 },{signal});
 async function save(quote){
   if(!port.chatIdentity().file_name){notify('info','临时聊天不会保存，不能收藏。');return;}
   await identify();
   const now=port.messageIdentity(quote.index);
   if(!now||!recordMatches(now,quote)){notify('warning','原消息已经变化，请重新选文字。');return;}
   const all=read();
   if(all.some(q=>recordMatches(q,quote)&&q.text===quote.text)){notify('info','这句话已经收藏。');return;}
   const {rect,...data}=quote, at=Date.now();
   if(!persist([{...data,id:String(at),at},...all]))return;
   active=null;bubble.hidden=true;win.getSelection().removeAllRanges();refresh();notify('success','已收藏这句话。');
 }
 async function visit(q){
   const ticket=epoch;
   if(q.sourceMissing){notify('warning','原聊天已删除，收藏文字仍可导出。');return;}
   if(key(port.chatIdentity())!==key(q.owner)){
     const {ok}=await port.followRecent({group:q.owner.group,avatar:q.owner.avatar,file:bare(q.owner.file_name)});
     if(!ok||ticket!==epoch)return;
   }
   const source=port.findUniqueMessage(q);
   if(!source){notify('warning','找不到唯一的原消息，收藏本身仍保留。');return;}
   const row=await port.revealMessage(source);
   if(ticket!==epoch)return;
   if(!row){notify('warning','原消息没有加载出来，请稍后再试。');return;}
   if(!clean(row.querySelector('.mes_text').textContent).includes(clean(q.text))){notify('warning','原消息中找不到这句话。');return;}
   onNavigate();close(false);chat.scrollTop+=row.getBoundingClientRect().top-chat.getBoundingClientRect().top-20;
   highlight?.classList.remove('cwn-quote-highlight');
   highlight=row;row.classList.add('cwn-quote-highlight');win.clearTimeout(highlightTimer);
   highlightTimer=win.setTimeout(()=>row.classList.remove('cwn-quote-highlight'),1800);
 }
 function refresh(){
   if(!panel)return;
   syncDraft();const data=read();count.textContent=data.length+' 条';list.replaceChildren();
   if(!data.length)list.append(mk('p','cwn-quotes-empty','还没有收藏句子。选中正文，再点收藏。'));
   for(const q of data){
     const card=mk('article','cwn-quote-card');
     const view=button(q.text,'cwn-quote-text',()=>void visit(q),lease.signal);
     const source=mk('small','cwn-quote-origin',(q.owner.name||'')+' · '+q.owner.file_name);
     const remove=button('','cwn-quote-delete',()=>{if(persist(read().filter(x=>x.id!==q.id)))refresh();},lease.signal);
     remove.innerHTML=icons.close;remove.setAttribute('aria-label','移除这条收藏');card.append(view,source,remove);list.append(card);
   }
 }
 function close(refocus=true){
   ++epoch;
   if(!panel)return;lease.abort();leave(panel);panel=list=count=draft=draftText=null;
   paper.setAttribute('aria-expanded','false');paper.removeAttribute('aria-controls');
   if(refocus)paper.focus();
 }
 async function open(){
   await identify();if(panel)return;
   lease=new AbortController();const scope=lease.signal;
   panel=mk('aside','cwn-quotes-pane');panel.id='cwn-quotes-pane';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','收藏句子');
   paper.setAttribute('aria-controls',panel.id);paper.setAttribute('aria-expanded','true');bubble.hidden=true;
   const title=mk('header','cwn-quotes-head','收藏句子'), dismiss=button('','cwn-quotes-close',()=>close(),scope);dismiss.innerHTML=icons.close;dismiss.setAttribute('aria-label','关闭收藏');title.append(dismiss);
   const meta=mk('div','cwn-quotes-head');count=mk('span','');meta.append(count,button('导出文本','',exportAll,scope));
   draft=mk('div','cwn-quotes-draft');draftText=mk('p','');draft.append(draftText,button('收藏选中文字','',()=>void save(active),scope));
   list=mk('div','');panel.append(title,draft,meta,list);doc.body.append(panel);refresh();dismiss.focus();
   doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!doc.querySelector('dialog[open]')){e.preventDefault();e.stopImmediatePropagation();close();}},{signal:scope,capture:true});
   doc.addEventListener('pointerdown',e=>{if(!panel.contains(e.target)&&!paper.contains(e.target))close(false);},{signal:scope,capture:true});
 }
 /** 收藏里记着来源聊天的文件名：聊天改名后跟着改，删除后标记来源已不在。 */
 async function followSource(chat,change){
   if(!chat)return;
   await identify();const from=key({...chat,file_name:chat.file}), all=read();
   if(all.some(q=>key(q.owner)===from))persist(all.map(q=>key(q.owner)===from?change(q):q));
 }
 const missing=q=>({...q,sourceMissing:true});
 const off=[
   port.subscribe(['CHAT_CHANGED'],()=>{active=null;bubble.hidden=true;syncDraft();}),
   port.subscribe(['CHAT_RENAMED'],data=>{const chat=port.renamedChat(data);void followSource(chat,q=>({...q,owner:{...q.owner,file_name:chat.newFile}}));}),
   port.subscribe(['CHAT_DELETED'],file=>void followSource(port.deletedChat(file,false),missing)),
   port.subscribe(['GROUP_CHAT_DELETED'],file=>void followSource(port.deletedChat(file,true),missing)),
 ];
 return ()=>{close(false);off.forEach(fn=>fn());life.abort();paper.remove();bubble.remove();win.clearTimeout(highlightTimer);highlight?.classList.remove('cwn-quote-highlight');};
}
