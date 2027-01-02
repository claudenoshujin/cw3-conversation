import {leave} from '../core/motion.js';
import {icons} from '../core/ui-icons.js';
import {copyPlainText} from '../core/clipboard.js';
/** Local phrase collection. Native identity and pagination remain in the port. */
export function mountQuotes({doc,win,chat,header,port,lane,landOn}){
 const life=new AbortController(),signal=life.signal;
 const mk=(tag,cls,text)=>{const el=doc.createElement(tag);el.className=cls;if(text!=null)el.textContent=text;return el;};
 const button=(text,cls,action,scope=signal)=>{const b=mk('button',cls,text);b.type='button';b.addEventListener('click',action,{signal:scope});return b;};
 const clean=v=>String(v??'').replace(/\s+/g,' ').trim();
 let active=null, lease=null, panel=null, list=null, count=null, draft=null, draftText=null, searchInput=null, undoBar=null, undoItem=null, undoTimer=0, epoch=0;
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
 function cleanCapped(root,max){
   if(!root)return '';
   if(root.firstChild===undefined&&!root.childNodes.length)return clean(root.textContent);
   let out='',pendingSpace=false;
   const push=chunk=>{
     if(!chunk)return false;
     for(let i=0;i<chunk.length;i++){
       const c=chunk.charCodeAt(i);
       const space=c<=32?(c===32||(c>=9&&c<=13)):(c===0x3000||c===0x00a0||(c>=0x1680&&/\s/.test(chunk[i])));
       if(space){if(out.length)pendingSpace=true;}
       else{
         if(pendingSpace){out+=' ';pendingSpace=false;if(out.length>max)return true;}
         out+=chunk[i];if(out.length>max)return true;
       }
     }
     return false;
   };
   if(root.firstChild!==undefined){
     let cur=root.firstChild;
     while(cur){
       if(cur.nodeType===3&&push(cur.data))return out;
       if(cur.firstChild){cur=cur.firstChild;continue;}
       while(cur&&cur!==root&&!cur.nextSibling)cur=cur.parentNode;
       if(!cur||cur===root)break;
       cur=cur.nextSibling;
     }
     return out;
   }
   const stack=[root];
   while(stack.length){
     const node=stack.pop();
     if(node.nodeType===3){if(push(node.data??node.textContent))return out;continue;}
     if(node.nodeType!==1)continue;
     const kids=node.childNodes;
     if(!kids.length){if(push(node.textContent))return out;continue;}
     const own=Object.getOwnPropertyDescriptor(node,'textContent')?.value;
     if(own&&push(own))return out;
     for(let i=kids.length-1;i>=0;i--)stack.push(kids[i]);
   }
   return out;
 }
 function selection(){
   const sel=win.getSelection?.();if(!sel||sel.isCollapsed||!sel.rangeCount)return null;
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
     const vv=win.visualViewport??{offsetLeft:0,offsetTop:0,width:win.innerWidth,height:win.innerHeight};
     const bw=bubble.offsetWidth||56, bh=bubble.offsetHeight||34;
     const left=Math.max(vv.offsetLeft+10,Math.min(vv.offsetLeft+vv.width-bw-10,(active.rect.left+active.rect.right-bw)/2));
     const mobile=doc.documentElement.dataset.cwnMode==='mobile';
     const below=active.rect.bottom+8, above=active.rect.top-bh-8;
     const top=mobile
       ?(below+bh+8<=vv.offsetTop+vv.height?below:Math.max(vv.offsetTop+58,above))
       :(above>=vv.offsetTop+58?above:Math.min(vv.offsetTop+vv.height-bh-8,below));
     bubble.style.left=Math.round(left)+'px';
     bubble.style.top=Math.round(top)+'px';
   }
   syncDraft();
 }
 function shouldRead(){
   const sel=win.getSelection?.();
   if(!active&&(!sel||sel.isCollapsed))return;
   if(active||chat.contains(sel.anchorNode))lane.request('selection-in-chat',paintSelection);
 }
 doc.addEventListener('selectionchange',shouldRead,{signal});
 chat.addEventListener('scroll',()=>{if(!bubble.hidden)bubble.hidden=true;},{signal,passive:true});
 function exportAll(){
   const all=read();if(!all.length)return;
   const body=all.map(q=>q.text+'\n来源：'+(q.owner.name||'')+' · '+q.owner.file_name+'\n收藏时间：'+new Date(q.at).toLocaleString()).join('\n\n---\n\n');
   const file=win.URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}));
   const link=mk('a','');link.href=file;link.download='收藏句子.txt';link.click();win.setTimeout(()=>win.URL.revokeObjectURL(file),1000);
 }
 const recordMatches=(a,b)=>key(a.owner)===key(b.owner)&&a.raw===b.raw&&a.sendDate===b.sendDate&&!!a.user===!!b.user;
 chat.addEventListener('cwn-bookmark-row',e=>{
   const row=e.target.closest('.mes'),source=port.messageIdentity(Number(row.getAttribute('mesid')));
   const text=cleanCapped(row.querySelector('.mes_text'),4001);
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
   close(false);landOn(row);
   highlight?.classList.remove('cwn-quote-highlight');
   highlight=row;row.classList.add('cwn-quote-highlight');win.clearTimeout(highlightTimer);
   highlightTimer=win.setTimeout(()=>row.classList.remove('cwn-quote-highlight'),1800);
 }
 function clearUndo(){
   win.clearTimeout(undoTimer);undoTimer=0;undoItem=null;
   if(undoBar){undoBar.hidden=true;undoBar.replaceChildren();}
 }
 function offerUndo(item,index){
   clearUndo();if(!undoBar)return;
   undoItem={item,index};
   undoBar.append(mk('span','','已移除一条收藏'),button('撤销','cwn-quotes-undo-btn',()=>{
     if(!undoItem)return;
     const {item:restored,index:at}=undoItem;clearUndo();
     const all=read();all.splice(Math.min(at,all.length),0,restored);
     if(persist(all))refresh();
   },lease.signal));
   undoBar.hidden=false;
   undoTimer=win.setTimeout(clearUndo,5000);
 }
 function refresh(){
   if(!panel)return;
   syncDraft();const all=read(),needle=(searchInput?.value||'').trim().toLocaleLowerCase();
   const data=needle?all.filter(q=>((q.text||'')+' '+(q.owner.name||'')+' '+(q.owner.file_name||'')).toLocaleLowerCase().includes(needle)):all;
   count.textContent=needle?data.length+' / '+all.length+' 条':all.length+' 条';list.replaceChildren();
   if(!data.length)list.append(mk('p','cwn-quotes-empty',needle?'没有匹配的收藏句子。':'还没有收藏句子。选中正文，再点收藏。'));
   for(const q of data){
     const card=mk('article','cwn-quote-card');
     const view=button(q.text,'cwn-quote-text',()=>void visit(q),lease.signal);
     const foot=mk('div','cwn-quote-foot');
     const source=mk('small','cwn-quote-origin',(q.owner.name||'')+' · '+q.owner.file_name);
     const ops=mk('div','cwn-quote-ops');
     const copy=button('','cwn-quote-copy',async()=>{
       const ok=await copyPlainText(doc,win,q.text);
       notify(ok?'success':'warning',ok?'已复制这条收藏。':'复制失败。');
     },lease.signal);
     copy.innerHTML=icons.copy;copy.title='复制收藏';copy.setAttribute('aria-label','复制这条收藏');
     const remove=button('','cwn-quote-delete',()=>{
       const current=read(),at=current.findIndex(x=>x.id===q.id);
       if(at<0)return;
       const removed=current[at];
       if(persist(current.filter(x=>x.id!==q.id))){refresh();offerUndo(removed,at);}
     },lease.signal);
     remove.innerHTML=icons.close;remove.title='移除收藏';remove.setAttribute('aria-label','移除这条收藏');
     ops.append(copy,remove);foot.append(source,ops);card.append(view,foot);list.append(card);
   }
 }
 function close(refocus=true){
   ++epoch;clearUndo();
   if(!panel)return;lease.abort();leave(panel);panel=list=count=draft=draftText=searchInput=undoBar=null;
   paper.setAttribute('aria-expanded','false');paper.removeAttribute('aria-controls');
   if(refocus)paper.focus();
 }
 async function open(){
   await identify();if(panel)return;
   lease=new AbortController();const scope=lease.signal;
   panel=mk('aside','cwn-quotes-pane');panel.id='cwn-quotes-pane';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','收藏句子');
   paper.setAttribute('aria-controls',panel.id);paper.setAttribute('aria-expanded','true');bubble.hidden=true;
   const title=mk('header','cwn-quotes-head','收藏句子'), dismiss=button('','cwn-quotes-close',()=>close(),scope);dismiss.innerHTML=icons.close;dismiss.setAttribute('aria-label','关闭收藏');title.append(dismiss);
   searchInput=mk('input','cwn-quotes-search');searchInput.type='search';searchInput.placeholder='搜索收藏句子或角色';searchInput.setAttribute('aria-label','搜索收藏句子');
   searchInput.addEventListener('input',refresh,{signal:scope});
   const meta=mk('div','cwn-quotes-head');count=mk('span','');meta.append(count,button('导出文本','',exportAll,scope));
   draft=mk('div','cwn-quotes-draft');draftText=mk('p','');draft.append(draftText,button('收藏选中文字','',()=>void save(active),scope));
   undoBar=mk('div','cwn-quotes-undo');undoBar.setAttribute('role','status');undoBar.hidden=true;
   list=mk('div','');panel.append(title,draft,searchInput,meta,undoBar,list);doc.body.append(panel);refresh();dismiss.focus();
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
