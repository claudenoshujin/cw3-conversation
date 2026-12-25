// 侧栏入口的顺序和分组：渲染到侧栏，并在个人菜单里提供可拖动的编辑列表。
import {makeMenu} from '../core/compact.js';
import {icons} from '../core/ui-icons.js';
import {routeIcon} from '../core/route-icons.js';
const SECTIONS=[['main','主菜单'],['more','更多'],['hidden','已隐藏']];
// 移动超过这个距离才算拖动，否则当作点击。
const DRAG_START=4;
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
     const {name}=rowsByKey.get(key),row=mk('div','cwn-rail-sort-row'),grip=mk('button','cwn-rail-sort-grip');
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
   // 不方便拖动时，点把手用菜单完成同样的调整。
   const options=row=>{
     const group=row.parentElement,at=[...group.children].indexOf(row);
     const move=(to,before)=>{to.insertBefore(row,before);commit();};
     return [
       {icon:'up',label:'上移',keep:true,disabled:at<2,run:()=>move(group,group.children[at-1])},
       {icon:'down',label:'下移',keep:true,disabled:at===group.children.length-1,run:()=>move(group,group.children[at+2]??null)},
       null,
       ...SECTIONS.map(([,title],i)=>{const to=list.children[i];return {label:title,checked:to===group,run:()=>{if(to!==group)move(to,null);row.querySelector('button').focus();}};}),
     ];
   };
   let drag=null,dragged=false;
   list.addEventListener('click',e=>{
     const grip=e.target.closest('.cwn-rail-sort-grip');
     // 拖完松手时，有的浏览器还会补一次点击；键盘触发的点击 detail 为 0。
     if(!grip||(dragged&&e.detail))return;
     const row=grip.parentElement;menu.open(grip,rowsByKey.get(row.dataset.cwnRailName).name,()=>options(row));
   });
   list.addEventListener('pointerdown',e=>{
     const grip=e.target.closest('.cwn-rail-sort-grip');dragged=false;
     drag=grip&&!e.button?{id:e.pointerId,y:e.clientY,row:grip.parentElement}:null;
   });
   list.addEventListener('pointermove',e=>{
     if(drag?.id!==e.pointerId)return;
     // 没拖起来就在列表外松了手，收不到 pointerup。
     if(!e.buttons){drag=null;return}
     const {row}=drag;
     if(!dragged){
       if(Math.abs(e.clientY-drag.y)<DRAG_START)return;
       // 由列表接管指针：行会在拖动中换位置，换位会让它自己丢掉指针。
       dragged=true;menu.close();list.setPointerCapture(e.pointerId);row.toggleAttribute('data-cwn-dragging',true);
     }
     const groups=[...list.children],group=groups.findLast(g=>g.getBoundingClientRect().top<=e.clientY)??groups[0];
     const before=[...group.children].slice(1).find(n=>{const b=n.getBoundingClientRect();return n!==row&&e.clientY<b.top+b.height/2})??null;
     if(row.parentElement!==group||row.nextElementSibling!==before)group.insertBefore(row,before);
   });
   const drop=keep=>e=>{
     if(drag?.id!==e.pointerId)return;
     drag.row.removeAttribute('data-cwn-dragging');drag=null;
     if(dragged)keep?commit():paint();
   };
   list.addEventListener('pointerup',drop(true));list.addEventListener('pointercancel',drop(false));
   reset.addEventListener('click',()=>{save(normalize([]));paint()});
   paint();
 }
 render();
 return {edit,close:()=>menu.close(),show(on){if(on)void init();},dispose(){menu.close();doc.documentElement.removeAttribute('data-c111-rail-character');}};
}
