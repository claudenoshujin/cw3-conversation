// 侧栏入口的顺序和分组：渲染到侧栏，并在个人菜单里提供可拖动的编辑列表。
import {makeMenu} from '../core/compact.js';
import {mountDragSort} from '../core/drag-sort.js';
import {icons} from '../core/ui-icons.js';
import {routeIcon} from '../core/route-icons.js';
const SECTIONS=[['main','主菜单'],['more','更多'],['hidden','已隐藏']];
export function mountRailOrdering({doc,win,primary,secondary,port,actionNodes,defaults}){
 const rowsByKey=new Map(defaults.map(([key,name,section])=>[key,{key,name,section}]));
 const mk=(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n;};
 /** 旧记录里可能有已经下线的入口，也可能缺新加的入口。 */
 const normalize=saved=>{
  const known=saved.filter(r=>rowsByKey.has(r.key)), added=[...rowsByKey.values()].filter(v=>!known.some(r=>r.key===v.key));
  return [...known,...added].map(({key,section})=>({key,section}));
 };
 const menu=makeMenu(doc);
 let entries=normalize([]), storageKey=null, reading=null;
 function render(){
   const main=doc.createDocumentFragment(),more=doc.createDocumentFragment();
   for(const {key,section} of entries){
     if(section!=='hidden')(section==='main'?main:more).append(actionNodes.get(key));
   }
   primary.replaceChildren(main);secondary.replaceChildren(more);
   doc.documentElement.toggleAttribute('data-c111-rail-character',primary.contains(actionNodes.get('characters')));
 }
 function init(){
   return reading??=port.currentAccount().then(account=>{
     storageKey='cw3:rail-order:'+account;
     entries=normalize(JSON.parse(win.localStorage.getItem(storageKey))??[]);
     render();
   });
 }
 function save(next){
   entries=next;
   try{win.localStorage.setItem(storageKey,JSON.stringify(entries));}catch{win.toastr.warning('侧栏当前有效，无法保存到本机。');}
   render();
 }
 /** 在 box 里画出编辑列表。行的位置就是结果，每次改动立即生效并保存。 */
 async function edit(box){
   const list=mk('div','cwn-rail-sort'),reset=mk('button','c87-opt cwn-rail-sort-reset','恢复默认'),mark=mk('span','cwn-svg');
   mark.innerHTML=icons.reset;reset.type='button';reset.prepend(mark);box.append(list,reset);
   await init();
   const commit=()=>save([...list.querySelectorAll('[data-cwn-rail-name]')].map(row=>({key:row.dataset.cwnRailName,section:row.parentElement.dataset.cwnRailSection})));
   const rowFor=({key})=>{
     const {name}=rowsByKey.get(key),row=mk('div','cwn-rail-sort-row'),grip=mk('button','cwn-sort-grip');
     row.dataset.cwnRailName=key;grip.type='button';grip.innerHTML=icons.grip;
     grip.setAttribute('aria-label','调整 '+name);grip.setAttribute('aria-haspopup','menu');
     row.append(routeIcon(doc,key),mk('span','cwn-rail-sort-label',name),grip);
     return row;
   };
   const paint=()=>list.replaceChildren(...SECTIONS.map(([section,title])=>{
     const group=mk('section','cwn-rail-sort-group');group.dataset.cwnRailSection=section;
     group.append(mk('h4','',title),...entries.filter(x=>x.section===section).map(rowFor));
     return group;
   }));
   const drag=mountDragSort({win,list,commit,cancel:paint,groups:()=>[...list.children],closeMenu:()=>menu.close(),
     // 不方便拖动时，点把手用菜单完成同样的调整。
     openMenu:(grip,row)=>menu.open(grip,rowsByKey.get(row.dataset.cwnRailName).name,()=>[
       ...drag.moves(row),
       null,
       ...SECTIONS.map(([,title],i)=>{const to=list.children[i],here=to===row.parentElement;return {label:title,checked:here,run:()=>{if(!here){to.append(row);commit();}row.querySelector('button').focus();}};}),
     ]),
   });
   reset.addEventListener('click',()=>{save(normalize([]));paint()});
   paint();
 }
 render();
 return {edit,close:()=>menu.close(),show(on){if(on)void init();},dispose(){menu.close();doc.documentElement.removeAttribute('data-c111-rail-character');}};
}
