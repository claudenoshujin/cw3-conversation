/** Access to an actual native destination never depends on a browser-wide observer. */
export function mountRailOrdering({doc,win,rail,primary,secondary,port,actionNodes,defaults}){
 const lifetime=new AbortController(), rowsByKey=new Map(defaults.map(([key,name,section])=>[key,{key,name,section}]));
 const mk=(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n;};
 const actions=['main','more','hidden'];
 const normalize=input=>{
  const seen=new Set(), result=[];
  if(Array.isArray(input))for(const r of input){
   if(!rowsByKey.has(r?.key)||!actions.includes(r.section)||seen.has(r.key))continue;
   seen.add(r.key);result.push({key:r.key,section:r.section});
  }
  for(const v of rowsByKey.values())if(!seen.has(v.key))result.push({key:v.key,section:v.section});
  return result;
 };
 const state=()=>normalize(null);
 let entries=state(), draft=null, panel=null, dialogLife=null, storageKey=null, ticket=0, gesture=null, reading=null;
 function render(){
   const main=doc.createDocumentFragment(),more=doc.createDocumentFragment();
   for(const {key,section} of entries){
     const item=actionNodes.get(key);if(!item)continue;
     if(section==='hidden')item.remove();else (section==='main'?main:more).append(item);
   }
   primary.replaceChildren(main);secondary.replaceChildren(more);
   doc.documentElement.toggleAttribute('data-c111-rail-character',primary.contains(actionNodes.get('characters')));
 }
 let returnTo=null;
 function close(refocus=true){
   ticket++;gesture=null;
   if(!panel)return;
   dialogLife.abort();draft=null;panel.remove();panel=null;
   if(refocus&&!rail.hidden)(returnTo?.isConnected?returnTo:rail.querySelector('.cwn-persona'))?.focus({preventScroll:true});
   returnTo=null;
 }
 function init(){
   if(storageKey)return Promise.resolve();
   if(reading)return reading;
   reading=port.currentAccount().then(account=>{
     if(lifetime.signal.aborted||!account)return;
     storageKey='cw3:rail-order:'+account;
     try{entries=normalize(JSON.parse(win.localStorage.getItem(storageKey)));}catch{}
     render();
   }).finally(()=>reading=null);
   return reading;
 }
 async function edit(origin){
   if(panel){close();return;}
   const current=++ticket;await init();
   if(ticket===current&&!rail.hidden&&!lifetime.signal.aborted){returnTo=origin;open();}
 }
 function open(){
   if(rail.hidden)return;
   const scope=(dialogLife=new AbortController()).signal;
   draft=entries.map(x=>({...x}));
   panel=mk('section','cwn-rail-editor');panel.setAttribute('role','dialog');panel.setAttribute('aria-label','编辑侧栏');
   const head=mk('div','cwn-rail-edit-top','编辑侧栏'), closeButton=button('返回','返回，不保存',()=>close()), list=mk('div','cwn-rail-edit-list');
   head.prepend(closeButton);panel.append(head,list);
   const foot=mk('div','cwn-rail-edit-foot');
   foot.append(button('恢复默认','恢复默认排列',()=>{draft=state();paint();}),button('完成','保存侧栏顺序',()=>{
     entries=normalize(draft);
     if(storageKey){try{win.localStorage.setItem(storageKey,JSON.stringify(entries));}catch{win.toastr?.warning?.('侧栏当前有效，无法保存到本机。');}}
     render();close();
   }));
   panel.append(foot);rail.append(panel);paint();closeButton.focus();
   function button(text,label,fn){const b=mk('button','',text);b.type='button';b.setAttribute('aria-label',label);b.addEventListener('click',fn,{signal:scope});return b;}
   function change(key,s){const it=draft.find(x=>x.key===key);if(!it)return;it.section=s;}
   function order(key,idx,section){
     const i=draft.findIndex(x=>x.key===key);if(i<0)return;
     if(section)draft[i].section=section;
     const [row]=draft.splice(i,1);draft.splice(Math.max(0,Math.min(idx,draft.length)),0,row);
   }
   function paint(){
     const fragment=doc.createDocumentFragment();
     for(const [section,title] of [['main','主菜单'],['more','更多'],['hidden','已隐藏']]){
       const block=mk('section','cwn-rail-sort-group');block.dataset.cwnRailSection=section;block.append(mk('h4','',title));
       const current=draft.filter(it=>it.section===section);
       for(const [j,{key}] of current.entries()){
         const row=mk('div','cwn-rail-sort-row');row.dataset.cwnRailName=key;
         const label=mk('span','cwn-rail-sort-label',rowsByKey.get(key).name),handle=mk('span','cwn-rail-sort-handle','⠿');
         handle.dataset.cwnRailHandle='';handle.setAttribute('aria-hidden','true');
         const up=button('↑','上移 '+label.textContent,()=>{if(j===0)return;order(key,draft.findIndex(x=>x.key===current[j-1].key));paint();});
         const down=button('↓','下移 '+label.textContent,()=>{if(j===current.length-1)return;order(key,draft.findIndex(x=>x.key===current[j+1].key));paint();});
         up.disabled=j===0;down.disabled=j===current.length-1;
         const choose=mk('select','cwn-rail-sort-position');choose.setAttribute('aria-label','位置 '+label.textContent);
         for(const [k,name] of [['main','主菜单'],['more','更多'],['hidden','已隐藏']]){const opt=mk('option','',name);opt.value=k;opt.selected=k===section;choose.append(opt);}
         choose.addEventListener('change',()=>{change(key,choose.value);paint();},{signal:scope});
         row.append(handle,label,up,down,choose);block.append(row);
       }
       fragment.append(block);
     }
     list.replaceChildren(fragment);
   }
   list.addEventListener('pointerdown',e=>{
      const grip=e.target.closest('[data-cwn-rail-handle]');if(!grip||e.button>0)return;
      const row=grip.closest('[data-cwn-rail-name]');if(!row)return;
      grip.setPointerCapture?.(e.pointerId);gesture={id:e.pointerId,key:row.dataset.cwnRailName};
   },{signal:scope});
   list.addEventListener('pointerup',e=>{
      if(gesture?.id!==e.pointerId)return;
      const {key}=gesture;gesture=null;
      const target=doc.elementFromPoint(e.clientX,e.clientY)?.closest('[data-cwn-rail-section],[data-cwn-rail-name]');
      if(!target||!list.contains(target))return;
      const section=target.closest('[data-cwn-rail-section]')?.dataset.cwnRailSection;
      const toKey=target.dataset.cwnRailName;
      if(section&&toKey!==key){const pos=toKey?draft.findIndex(r=>r.key===toKey):draft.length;order(key,pos,section);paint();}
   },{signal:scope});
   list.addEventListener('pointercancel',()=>gesture=null,{signal:scope});
   panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();close();}},{signal:scope});
 }
 render();
 return {edit,close,show(on){if(on)void init();},dispose(){lifetime.abort();close(false);doc.documentElement.removeAttribute('data-c111-rail-character');}};
}
