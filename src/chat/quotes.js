import {leave} from '../core/motion.js';
/** Local phrase collection. Native identity and pagination remain in the port. */
export function mountQuotes({doc,win,chat,header,port,lane,onNavigate}){
 const life=new AbortController(),signal=life.signal;
 const mk=(tag,cls,text)=>{const el=doc.createElement(tag);el.className=cls;if(text!=null)el.textContent=text;return el;};
 const button=(text,cls,action,scope=signal)=>{const b=mk('button',cls,text);b.type='button';b.addEventListener('click',action,{signal:scope});return b;};
 const clean=v=>String(v??'').replace(/\s+/g,' ').trim();
 let active=null, lease=null, panel=null, list=null, count=null, draft=null, draftText=null, opening=false, suppress=false, epoch=0;
 let account=null, highlight=null, highlightTimer=0, quoteSequence=0;
 const paper=button('','cwn-quotes-trigger',()=>panel?close():void open());
 paper.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M14 3H6v18h12V7zM14 3v5h4"/></svg>';
 paper.setAttribute('aria-label','收藏句子');paper.setAttribute('aria-expanded','false');paper.setAttribute('aria-haspopup','dialog');header.append(paper);
 const bubble=button('收藏','cwn-quote-selection',()=>void save());
 bubble.hidden=true;doc.body.append(bubble);
 bubble.addEventListener('pointerdown',e=>e.preventDefault(),{signal});
 const notify=(type,message)=>win.toastr?.[type]?.(message);
 const storage=()=>account?'cw3:chat-tools:'+account+':quotes':null;
 async function identify(){
   if(account)return true;
   account=await port.currentAccount();
   return !!account&&!signal.aborted;
 }
 const key=o=>JSON.stringify([o?.group?'group':'character',o?.group||o?.avatar||'',String(o?.file_name||'').replace(/\.jsonl$/i,'')]);
 const valid=q=>q&&typeof q==='object'&&typeof q.text==='string'&&typeof q.raw==='string'&&q.owner&&typeof q.id==='string';
 function read(){
   try{const raw=win.localStorage.getItem(storage())??win.localStorage.getItem('claude-web:chat-tools:'+account+':quotes');
     const parsed=JSON.parse(raw);return Array.isArray(parsed)?parsed.filter(valid):[];}catch{return [];}
 }
 function persist(data){
   if(!storage())return false;
   try{win.localStorage.setItem(storage(),JSON.stringify(data));return true;}catch{notify('warning','未能收藏：本机存储不可用。');return false;}
 }
 function syncDraft(){
   if(!draft)return;
   draft.hidden=!active;if(active&&draftText.textContent!==active.text)draftText.textContent=active.text;
 }
 function selection(){
   const sel=win.getSelection();if(!sel||sel.rangeCount!==1||sel.isCollapsed)return null;
   const r=sel.getRangeAt(0), find=n=>(n.nodeType===1?n:n.parentElement)?.closest('.mes_text');
   const a=find(r.startContainer), b=find(r.endContainer);
   if(!a||a!==b||!chat.contains(a))return null;
   const text=clean(sel.toString());if(!text||text.length>4000)return null;
   const row=a.closest('.mes'), source=port.messageIdentity(Number(row?.getAttribute('mesid')));
   return source?{...source,text,rect:r.getBoundingClientRect()}:null;
 }
 function paintSelection(){
   if(suppress&&!win.getSelection()?.isCollapsed)return;
   suppress=false;
   active=selection();
   bubble.hidden=!active||!!panel;
   if(active&&!panel){
     bubble.style.left=Math.round(Math.max(10,Math.min(win.innerWidth-65,(active.rect.left+active.rect.right)/2-25)))+'px';
     bubble.style.top=Math.round(Math.max(58,active.rect.top-40))+'px';
   }
   syncDraft();
 }
 function shouldRead(){
   const anchor=win.getSelection()?.anchorNode;
   if(active||anchor&&chat.contains(anchor))lane.request('selection-in-chat',paintSelection);
 }
 doc.addEventListener('selectionchange',shouldRead,{signal});
 function exportAll(){
   const all=read();if(!all.length)return;
   const body=all.map(q=>q.text+'\n来源：'+String(q.owner.name||'')+' · '+String(q.owner.file_name||'')+'\n收藏时间：'+new Date(q.at).toLocaleString()).join('\n\n---\n\n');
   const file=win.URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}));
   const link=mk('a','');link.href=file;link.download='收藏句子.txt';link.click();win.setTimeout(()=>win.URL.revokeObjectURL(file),1000);
 }
 function recordMatches(a,b){return a&&key(a.owner)===key(b.owner)&&a.raw===b.raw&&a.sendDate===b.sendDate&&!!a.user===!!b.user;}
 chat.addEventListener('cwn-bookmark-row',e=>{
   const row=e.target.closest('.mes'),source=port.messageIdentity(Number(row?.getAttribute('mesid')));
   if(!source||!chat.contains(row))return;
   const text=clean(row.querySelector('.mes_text')?.textContent||'');
   if(!text||text.length>4000){notify('info','请选取 4000 字以内的正文收藏。');return}
   void save({...source,text});
 },{signal});
 async function save(quote=active){
   if(!quote)return;
   if(!await identify()){notify('warning','找不到当前酒馆账户，未收藏。');return;}
   if(!recordMatches(port.messageIdentity(quote.index),quote)){notify('warning','原消息已经变化，请重新选文字。');return;}
   const all=read();
   if(all.some(q=>recordMatches(q,quote)&&q.text===quote.text)){notify('info','这句话已经收藏。');return;}
   const {rect,...data}=quote;
   if(!persist([{...data,id:win.crypto?.randomUUID?.()??String(Date.now())+'-'+(++quoteSequence),at:Date.now()},...all]))return;
   active=null;bubble.hidden=true;suppress=true;win.getSelection()?.removeAllRanges();refresh();notify('success','已收藏这句话。');
 }
 async function visit(q){
   const ticket=epoch;
   if(q.sourceMissing){notify('warning','原聊天已删除，收藏文字仍可导出。');return;}
   let identity=port.chatIdentity();
   if(key(identity)!==key(q.owner)){
     const open=port.followRecent({group:q.owner.group,avatar:q.owner.avatar,file:String(q.owner.file_name||'').replace(/\.jsonl$/i,'')});
     if(open?.then){
       const result=await open;
       if(ticket!==epoch||signal.aborted)return;
       if(result?.ok)identity=port.chatIdentity();
     }
     if(key(identity)!==key(q.owner)){notify('info','请用酒馆原生入口先打开来源聊天。');return;}
   }
   const source=port.findUniqueMessage(q);
   if(!source){notify('warning','找不到唯一的原消息，收藏本身仍保留。');return;}
   const row=await port.revealMessage(source);
   if(ticket!==epoch||signal.aborted)return;
   if(!row){notify('warning','原消息没有加载出来，请稍后再试。');return;}
   if(!clean(row.querySelector('.mes_text')?.textContent).includes(clean(q.text))){notify('warning','原消息中找不到这句话。');return;}
   onNavigate?.();close(false);chat.scrollTop+=row.getBoundingClientRect().top-chat.getBoundingClientRect().top-20;
   if(highlight)highlight.classList.remove('cwn-quote-highlight');
   highlight=row;row.classList.add('cwn-quote-highlight');win.clearTimeout(highlightTimer);
   highlightTimer=win.setTimeout(()=>{row.classList.remove('cwn-quote-highlight');if(highlight===row)highlight=null;},1800);
 }
 function refresh(){
   if(!panel)return;
   syncDraft();const data=read();count.textContent=data.length+' 条';list.replaceChildren();
   if(!data.length)list.append(mk('p','cwn-quotes-empty','还没有收藏句子。选中正文，再点收藏。'));
   for(const q of data){
     const card=mk('article','cwn-quote-card');
     const view=button(q.text,'cwn-quote-text',()=>void visit(q),lease.signal);
     const source=mk('small','cwn-quote-origin',String(q.owner.name||'')+' · '+String(q.owner.file_name||''));
     const remove=button('×','cwn-quote-delete',()=>{if(persist(read().filter(x=>x.id!==q.id)))refresh();},lease.signal);
     remove.setAttribute('aria-label','移除这条收藏');card.append(view,source,remove);list.append(card);
   }
 }
 function close(refocus=true){
   ++epoch;opening=false;
   if(!panel)return;lease.abort();leave(panel);panel=list=count=draft=draftText=null;
   paper.setAttribute('aria-expanded','false');paper.removeAttribute('aria-controls');
   if(refocus)paper.focus();syncDraft();
 }
 async function open(){
   if(opening||signal.aborted)return;
   opening=true;const ticket=++epoch;
   if(!await identify()){if(ticket===epoch){opening=false;notify('warning','找不到当前酒馆账户。');}return;}
   if(ticket!==epoch||signal.aborted)return;
   opening=false;lease=new AbortController();const scope=lease.signal;
   panel=mk('aside','cwn-quotes-pane');panel.id='cwn-quotes-pane';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','收藏句子');
   paper.setAttribute('aria-controls',panel.id);paper.setAttribute('aria-expanded','true');bubble.hidden=true;
   const title=mk('header','cwn-quotes-head','收藏句子'), dismiss=button('×','cwn-quote-close',()=>close(),scope);dismiss.setAttribute('aria-label','关闭收藏');title.append(dismiss);
   const meta=mk('div','cwn-quotes-head');count=mk('span','');meta.append(count,button('导出文本','cwn-quote-export',exportAll,scope));
   draft=mk('div','cwn-quotes-draft');draftText=mk('p','');draft.append(draftText,button('收藏选中文字','',()=>void save(),scope));
   list=mk('div','cwn-quote-list');panel.append(title,draft,meta,list);doc.body.append(panel);refresh();dismiss.focus();
   doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!doc.querySelector('dialog[open]')){e.preventDefault();e.stopImmediatePropagation();close();}},{signal:scope,capture:true});
   doc.addEventListener('pointerdown',e=>{if(!panel.contains(e.target)&&!paper.contains(e.target))close(false);},{signal:scope,capture:true});
 }
 const unsub=port.subscribe(['CHAT_CHANGED'],()=>{active=null;bubble.hidden=true;syncDraft();});
 return ()=>{close(false);unsub();life.abort();paper.remove();bubble.remove();win.clearTimeout(highlightTimer);highlight?.classList.remove('cwn-quote-highlight');};
}
