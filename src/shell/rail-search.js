import {leave} from '../core/motion.js';
/** Search workers exist only while the rail search is open; stale queries are abortable. */
export function mountRailSearch({doc,win,port,rail,brand,lane,onChoose}){
 const life=new AbortController(),active=life.signal;
 const mk=(tag,cls,text)=>{const el=doc.createElement(tag);el.className=cls;if(text!=null)el.textContent=text;return el;};
 let panel=null,box=null,scope=null,queryController=null,timer=0,generation=0;
 const button=mk('button','cwn-search','');button.type='button';
 button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.2"/><path d="m15 15 4 4"/></svg>';
 button.append(mk('span','cwn-desktop-search-label','搜索对话'));button.setAttribute('aria-label','搜索对话');button.setAttribute('aria-expanded','false');brand.append(button);
 function cancelWork(){if(timer)win.clearTimeout(timer);timer=0;++generation;queryController?.abort();queryController=null;}
 function close(refocus=false){
   cancelWork();if(!panel)return;
   scope.abort();leave(panel);panel=null;box.remove();box=null;button.hidden=false;button.setAttribute('aria-expanded','false');
   if(refocus&&!rail.hidden)button.focus();
 }
 function open(){
   if(panel||rail.hidden)return;
   scope=new AbortController();const signal=scope.signal;
   panel=mk('section','cwn-rail-search-pane');panel.setAttribute('aria-label','搜索结果');
   button.setAttribute('aria-expanded','true');
   // 与按钮共用 cwn-search 外观，点开时位置和大小都不变。
   box=mk('div','cwn-search cwn-rail-search-head');box.setAttribute('role','search');
   const input=mk('input','cwn-rail-search-input'), dismiss=mk('button','cwn-search-back','×');
   input.type='search';input.placeholder='搜索对话';input.setAttribute('aria-label','搜索对话内容');dismiss.type='button';dismiss.setAttribute('aria-label','退出搜索');
   const note=mk('div','cwn-rail-search-note','输入要找的文字'), list=mk('div','cwn-rail-search-results');
   box.append(button.querySelector('svg').cloneNode(true),input,dismiss);button.after(box);button.hidden=true;
   panel.append(note,list);brand.after(panel);input.focus();
   let items=new Map(), query='';
   function draw(){
     if(signal.aborted)return;
     const fragment=doc.createDocumentFragment();
     for(const item of [...items.values()].sort((a,b)=>b.last-a.last).slice(0,50)){
       const row=mk('button','cwn-rail-search-row');row.type='button';row.dataset.cwnResult=item.key;
       row.append(mk('strong','',item.name),mk('small','',item.preview||item.file));
       fragment.append(row);
     }
     list.replaceChildren(fragment);
   }
   async function run(ticket){
      if(ticket!==generation||signal.aborted)return;
      const ctrl=new AbortController();queryController=ctrl;
      let done=false,failed=0;
      try{
       await port.searchLibrary(query,ctrl.signal,(kind,value)=>{
          if(ticket!==generation||signal.aborted)return;
          if(kind==='row'){if(value)items.set(value.key,value);}
          if(kind==='excerpt'){const found=items.get(value.key);if(found)found.preview=value.preview;}
          if(kind==='state'){
            done=Boolean(value.done);failed=Number(value.failed)||0;
            if(!done)note.textContent='正在搜索 '+value.checked+'/'+value.total+(failed?'（'+failed+' 个失败）':'');
          }
          lane.request('rail-search',()=>{
            if(ticket!==generation||signal.aborted)return;
            draw();
            if(done){
              if(failed>0)note.textContent=items.size?'全部聊天 · '+items.size+'（'+failed+' 个未搜索）':'搜索失败（'+failed+' 个未完成）';
              else note.textContent=items.size?'全部聊天 · '+items.size:'没有搜索结果';
            }
          });
       });
      }catch(error){
       if(ticket===generation&&!signal.aborted&&error?.name!=='AbortError'){
         note.textContent='搜索失败，请稍后重试';
       }
      }finally{
       if(queryController===ctrl)queryController=null;
      }
   }
   function update(){
     cancelWork();query=input.value.trim();items=new Map();list.replaceChildren();
     // 单个字会命中大量聊天，等用户按回车再搜。
     const short=[...query].length<2;
     note.textContent=!query?'输入要找的文字':short?'继续输入，或按回车搜索':'正在准备搜索…';if(short)return;
     const ticket=generation;timer=win.setTimeout(()=>{timer=0;void run(ticket);},350);
   }
   // Only committed text should start a search across all characters.
   let composing=false;
   input.addEventListener('compositionstart',()=>{composing=true;cancelWork();},{signal});
   input.addEventListener('compositionend',()=>{composing=false;update();},{signal});
   input.addEventListener('input',e=>{if(!composing&&!e.isComposing)update();},{signal});
   input.addEventListener('keydown',e=>{if(!composing&&!e.isComposing&&e.keyCode!==229&&e.key==='Enter'&&query&&!queryController&&!items.size){e.preventDefault();win.clearTimeout(timer);timer=0;void run(generation);}},{signal});
   dismiss.addEventListener('click',()=>close(true),{signal});
   for(const part of [box,panel])part.addEventListener('keydown',e=>{if(!composing&&!e.isComposing&&e.keyCode!==229&&e.key==='Escape'){e.stopPropagation();close(true);}},{signal});
   list.addEventListener('click',e=>{const k=e.target.closest('[data-cwn-result]')?.dataset.cwnResult;
     if(k&&items.has(k))onChoose(items.get(k));
   },{signal});
 }
 button.addEventListener('click',()=>panel?close(true):open(),{signal:active});
 return {close,dispose(){close();life.abort();button.remove();}};
}
