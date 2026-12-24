import {leave} from '../core/motion.js';
/** Access to an actual native destination never depends on a browser-wide observer. */
export function mountRailOrdering({doc,win,rail,primary,secondary,port,actionNodes,defaults}){
 const rowsByKey=new Map(defaults.map(([key,name,section])=>[key,{key,name,section}]));
 const mk=(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n;};
 /** 旧记录里可能有已经下线的入口，也可能缺新加的入口。 */
 const normalize=saved=>{
  const known=saved.filter(r=>rowsByKey.has(r.key)), added=[...rowsByKey.values()].filter(v=>!known.some(r=>r.key===v.key));
  return [...known,...added].map(({key,section})=>({key,section}));
 };
 let entries=normalize([]), draft=null, panel=null, dialogLife=null, storageKey=null, gesture=null, reading=null;
 function render(){
   const main=doc.createDocumentFragment(),more=doc.createDocumentFragment();
   for(const {key,section} of entries){
     if(section!=='hidden')(section==='main'?main:more).append(actionNodes.get(key));
   }
   primary.replaceChildren(main);secondary.replaceChildren(more);
   doc.documentElement.toggleAttribute('data-c111-rail-character',primary.contains(actionNodes.get('characters')));
 }
 function close(refocus=true){
   if(!panel)return;
   gesture=null;dialogLife.abort();leave(panel);panel=null;
   if(refocus&&!rail.hidden)rail.querySelector('.cwn-persona').focus({preventScroll:true});
 }
 function init(){
   return reading??=port.currentAccount().then(account=>{
     storageKey='cw3:rail-order:'+account;
     entries=normalize(JSON.parse(win.localStorage.getItem(storageKey))??[]);
     render();
   });
 }
 async function edit(){
   if(panel)return close();
   await init();
   const scope=(dialogLife=new AbortController()).signal;
   draft=entries.map(x=>({...x}));
   panel=mk('section','cwn-rail-editor');panel.setAttribute('role','dialog');panel.setAttribute('aria-label','编辑侧栏');
   const head=mk('div','cwn-rail-edit-top','编辑侧栏'), closeButton=button('返回','返回，不保存',()=>close()), list=mk('div','cwn-rail-edit-list');
   head.prepend(closeButton);panel.append(head,list);
   const foot=mk('div','cwn-rail-edit-foot');
   foot.append(button('恢复默认','恢复默认排列',()=>{draft=normalize([]);paint();}),button('完成','保存侧栏顺序',()=>{
     entries=draft;
     try{win.localStorage.setItem(storageKey,JSON.stringify(entries));}catch{win.toastr.warning('侧栏当前有效，无法保存到本机。');}
     render();close();
   }));
   panel.append(foot);rail.append(panel);paint();closeButton.focus();
   function button(text,label,fn){const b=mk('button','',text);b.type='button';b.setAttribute('aria-label',label);b.addEventListener('click',fn,{signal:scope});return b;}
   function order(key,idx,section){
     const [row]=draft.splice(draft.findIndex(x=>x.key===key),1);
     if(section)row.section=section;
     draft.splice(idx,0,row);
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
         const up=button('↑','上移 '+label.textContent,()=>{order(key,draft.findIndex(x=>x.key===current[j-1].key));paint();});
         const down=button('↓','下移 '+label.textContent,()=>{order(key,draft.findIndex(x=>x.key===current[j+1].key));paint();});
         up.disabled=j===0;down.disabled=j===current.length-1;
         const choose=mk('select','cwn-rail-sort-position');choose.setAttribute('aria-label','位置 '+label.textContent);
         for(const [k,name] of [['main','主菜单'],['more','更多'],['hidden','已隐藏']]){const opt=mk('option','',name);opt.value=k;opt.selected=k===section;choose.append(opt);}
         choose.addEventListener('change',()=>{draft.find(x=>x.key===key).section=choose.value;paint();},{signal:scope});
         row.append(handle,label,up,down,choose);block.append(row);
       }
       fragment.append(block);
     }
     list.replaceChildren(fragment);
   }
   list.addEventListener('pointerdown',e=>{
      const grip=e.target.closest('[data-cwn-rail-handle]');if(!grip||e.button>0)return;
      grip.setPointerCapture(e.pointerId);gesture={id:e.pointerId,key:grip.closest('[data-cwn-rail-name]').dataset.cwnRailName};
   },{signal:scope});
   list.addEventListener('pointerup',e=>{
      if(gesture?.id!==e.pointerId)return;
      const {key}=gesture;gesture=null;
      const target=doc.elementFromPoint(e.clientX,e.clientY)?.closest('[data-cwn-rail-section],[data-cwn-rail-name]');
      if(!target||!list.contains(target))return;
      const section=target.closest('[data-cwn-rail-section]').dataset.cwnRailSection;
      const toKey=target.dataset.cwnRailName;
      if(toKey!==key){const pos=toKey?draft.findIndex(r=>r.key===toKey):draft.length;order(key,pos,section);paint();}
   },{signal:scope});
   list.addEventListener('pointercancel',()=>gesture=null,{signal:scope});
   panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();close();}},{signal:scope});
 }
 render();
 return {edit,close,show(on){if(on)void init();},dispose(){close(false);doc.documentElement.removeAttribute('data-c111-rail-character');}};
}
