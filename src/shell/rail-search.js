import {leave} from '../core/motion.js';
import {icons} from '../core/ui-icons.js';
/** Search workers exist only while the rail search is open; stale queries are abortable. */
export function mountRailSearch({doc,win,port,rail,brand,lane,onChoose}){
 const mk=(tag,cls,text)=>{const el=doc.createElement(tag);el.className=cls;if(text!=null)el.textContent=text;return el;};
 let panel=null,box=null,queryController=null,timer=0;
 const button=mk('button','cwn-search','');button.type='button';
 button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.2"/><path d="m15 15 4 4"/></svg>';
 button.append(mk('span','cwn-desktop-search-label','搜索对话'));button.setAttribute('aria-label','搜索对话');button.setAttribute('aria-expanded','false');brand.append(button);
 function cancelWork(){win.clearTimeout(timer);queryController?.abort();queryController=null;}
 function close(refocus=false){
   cancelWork();if(!panel)return;
   leave(panel);panel=null;box.remove();box=null;button.hidden=false;button.setAttribute('aria-expanded','false');
   if(refocus&&!rail.hidden)button.focus();
 }
 function open(){
   panel=mk('section','cwn-rail-search-pane');panel.setAttribute('aria-label','搜索结果');
   button.setAttribute('aria-expanded','true');
   // 与按钮共用 cwn-search 外观，点开时位置和大小都不变。
   box=mk('div','cwn-search cwn-rail-search-head');box.setAttribute('role','search');
   const input=mk('input','cwn-rail-search-input'), dismiss=mk('button','cwn-search-back');
   dismiss.innerHTML=icons.close;
   input.type='search';input.placeholder='搜索对话';input.setAttribute('aria-label','搜索对话内容');dismiss.type='button';dismiss.setAttribute('aria-label','退出搜索');
   const note=mk('div','cwn-rail-search-note','输入要找的文字'), list=mk('div','cwn-rail-search-results');
   list.setAttribute('role','listbox');list.id='cwn-rail-search-results';
   input.setAttribute('role','combobox');input.setAttribute('aria-expanded','true');input.setAttribute('aria-controls',list.id);
   box.append(button.querySelector('svg').cloneNode(true),input,dismiss);button.after(box);button.hidden=true;
   panel.append(note,list);brand.after(panel);input.focus();
   let items=new Map(), query='', active=-1;
   function mark(index){
     const rows=[...list.children];
     if(!rows.length){active=-1;input.removeAttribute('aria-activedescendant');return;}
     rows[active]?.setAttribute('aria-selected','false');
     active=((index%rows.length)+rows.length)%rows.length;
     rows[active].setAttribute('aria-selected','true');
     rows[active].scrollIntoView?.({block:'nearest'});
     input.setAttribute('aria-activedescendant',rows[active].id);
   }
   function draw(){
     const fragment=doc.createDocumentFragment();
     const selected=list.children[active]?.dataset.cwnResult;
     const sorted=[...items.values()].sort((a,b)=>b.last-a.last).slice(0,50);
     // 后续批次可能把键盘选中的对话挤出前 50 条。
     if(selected!=null){
       active=sorted.findIndex(item=>item.key===selected);
       if(active<0){active=sorted.length-1;sorted[active]=items.get(selected);}
     }
     for(const [i,item] of sorted.entries()){
       const row=mk('button','cwn-rail-search-row');row.type='button';row.id='cwn-rail-result-'+i;
       row.setAttribute('role','option');row.setAttribute('aria-selected',String(i===active));
       row.dataset.cwnResult=item.key;
       row.append(mk('strong','',item.name),mk('small','',item.preview||item.file));
       fragment.append(row);
     }
     list.replaceChildren(fragment);
     if(active>=0){
       input.setAttribute('aria-activedescendant','cwn-rail-result-'+active);
       list.children[active].scrollIntoView?.({block:'nearest'});
     }
     else input.removeAttribute('aria-activedescendant');
   }
   async function run(){
     const {signal}=queryController=new AbortController();
     await port.searchLibrary(query,signal,(kind,value)=>{
       if(kind==='row')items.set(value.key,value);
       else if(kind==='excerpt')items.get(value.key).preview=value.preview;
       else if(!value.done)note.textContent='正在搜索 '+value.checked+'/'+value.total+(value.failed?'（'+value.failed+' 个失败）':'');
       lane.request('rail-search',()=>{
         if(signal.aborted)return;
         draw();
         if(kind!=='state'||!value.done)return;
         const {failed}=value;
         if(items.size)note.textContent='全部聊天 · '+items.size+(failed?'（'+failed+' 个未搜索）':'');
         else note.textContent=failed?'搜索失败（'+failed+' 个未完成）':'没有搜索结果';
       });
     });
     if(!signal.aborted)queryController=null;
   }
   function update(){
     cancelWork();query=input.value.trim();items=new Map();active=-1;input.removeAttribute('aria-activedescendant');list.replaceChildren();
     // 单个字会命中大量聊天，等用户按回车再搜。
     const short=[...query].length<2;
     note.textContent=!query?'输入要找的文字':short?'继续输入，或按回车搜索':'正在准备搜索…';if(short)return;
     timer=win.setTimeout(run,350);
   }
   // Only committed text should start a search across all characters.
   let composing=false;
   input.addEventListener('compositionstart',()=>{composing=true;cancelWork();});
   input.addEventListener('compositionend',()=>{composing=false;update();});
   input.addEventListener('input',e=>{if(!composing&&!e.isComposing)update();});
   input.addEventListener('keydown',e=>{
     if(composing||e.isComposing||e.keyCode===229)return;
     if(e.key==='ArrowDown'||e.key==='ArrowUp'){
       if(!list.children.length)return;
       e.preventDefault();
       mark(active<0?(e.key==='ArrowDown'?0:-1):active+(e.key==='ArrowDown'?1:-1));
       return;
     }
     if(e.key==='Enter'){
       if(list.children.length){e.preventDefault();(list.children[active>=0?active:0])?.click();}
       else if(query&&!queryController){e.preventDefault();win.clearTimeout(timer);void run();}
     }
   });
   dismiss.addEventListener('click',()=>close(true));
   for(const part of [box,panel])part.addEventListener('keydown',e=>{if(!composing&&!e.isComposing&&e.keyCode!==229&&e.key==='Escape'){e.stopPropagation();close(true);}});
   list.addEventListener('click',e=>{const row=e.target.closest('[data-cwn-result]');
     if(row)onChoose(items.get(row.dataset.cwnResult));
   });
 }
 button.addEventListener('click',()=>panel?close(true):open());
 return {close};
}
