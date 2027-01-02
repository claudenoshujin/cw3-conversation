import { makeMenu } from '../core/compact.js';
import { isLukerSelectNative } from '../host/luker.js';

// 接管全站下拉框的弹出列表：原生 <select> 继续存值、发 change，只把系统菜单换成自己画的菜单，酒馆和第三方扩展的逻辑不受影响。

/** 把原生选项转成菜单行：分组变小标题，没名字的分组只画分隔线，宿主藏起来的选项不列；只有图标的选项补上提示文字。 */
export function optionRows(select,pick){
 const view=select.ownerDocument.defaultView,hidden=n=>view.getComputedStyle(n).display==='none';
 const rows=[];let group=select;
 for(const option of select.options){
  const parent=option.parentElement;
  if(hidden(option)||parent!==select&&hidden(parent))continue;
  // 多选里的空值项是“没有内容”的占位，勾了也没用。
  if(select.multiple&&option.value==='')continue;
  if(parent!==group)rows.push(parent!==select&&parent.label?{heading:parent.label}:null);
  group=parent;
  const label=option.label&&!/[\p{L}\p{N}]/u.test(option.label)&&option.title?option.label+' '+option.title:option.label;
  rows.push({label:label||'—',checked:option.selected,disabled:option.disabled||parent!==select&&parent.disabled,keep:select.multiple,run:()=>pick(option)});
 }
 return rows.length?rows:[{label:'没有可选项',disabled:true}];
}

const EDGE=8,MIN_ROOM=160;
/** 算出 Select2 列表能用多高：下方够用就向下开，不够才用上方。 */
export function dropRoom(box,height){
 const below=height-box.bottom-EDGE,above=box.top-EDGE;
 return below>=MIN_ROOM||below>=above?below:above;
}

/** Select2 翻到上方后会一直记着，下次打开前清掉，让它重新判断。 */
function mountSelect2Room({doc,signal}){
 const win=doc.defaultView,page=win.jQuery(doc);
 page.on('select2:opening.cwnRoom',e=>{
  const select2=win.jQuery(e.target).data('select2'),drop=select2?.dropdown.$dropdown?.[0];
  if(!drop)return;
  drop.classList.remove('select2-dropdown--above','select2-dropdown--below');
  drop.style.setProperty('--cwn-drop-room',dropRoom(select2.$container[0].getBoundingClientRect(),win.innerHeight)+'px');
 });
 signal.addEventListener('abort',()=>page.off('.cwnRoom'),{once:true});
}

export function mountSelectMenu({doc,signal}){
 mountSelect2Room({doc,signal});
 const win=doc.defaultView,menu=makeMenu(doc);
 let tap=null,opened=null;
 // 角色卡正文里的下拉框归角色卡管。桌面上的多选框是摊开的列表，不是下拉；手机上会收成一行，或者由我们画成一行（data-cwn-picked），也要接管。
 function pickable(node,finger){
  return node?.tagName==='SELECT'&&!isLukerSelectNative(node)&&!node.matches(':disabled')&&!node.closest('.mes_text')&&(finger||!node.multiple&&node.size<2||!!node.parentElement?.hasAttribute('data-cwn-picked'));
 }
 function open(event,select,finger=false){
  event.preventDefault();
  if(finger&&menu.visible&&opened===select){menu.close();return}
  opened=select;
  const title=select.getAttribute('aria-label')||select.labels?.[0]?.textContent.trim()||'选项';
  menu.open(select,title,()=>optionRows(select,option=>{
   // iOS 上用脚本聚焦下拉框会弹出系统菜单，所以触摸时不还焦点。
   if(!finger)select.focus({preventScroll:true});
   if(select.multiple)option.selected=!option.selected;
   else if(option.selected)return;
   else select.selectedIndex=option.index;
   for(const type of ['input','change'])select.dispatchEvent(new win.Event(type,{bubbles:true}));
  }));
 }
 const on=(type,fn,passive=false)=>doc.addEventListener(type,fn,{capture:true,passive,signal});
 on('mousedown',e=>{if(e.button===0&&pickable(e.target))open(e,e.target)});
 on('keydown',e=>{if(e.target?.tagName==='SELECT'&&(e.key===' '||e.key==='ArrowDown'||e.key==='ArrowUp')&&!e.ctrlKey&&!e.metaKey&&pickable(e.target))open(e,e.target)});
 // 手机浏览器在手指抬起后才弹系统菜单，拦 touchend；滑动不算点按。
 on('touchstart',e=>{if(e.touches.length!==1||e.target?.tagName!=='SELECT'){tap=null;return;}const t=e.touches[0];tap=pickable(e.target,true)?{x:t.clientX,y:t.clientY}:null},true);
 on('touchend',e=>{
  const t=e.changedTouches[0],start=tap;tap=null;
  if(start&&e.cancelable&&Math.hypot(t.clientX-start.x,t.clientY-start.y)<10)open(e,e.target,true);
 });
 signal.addEventListener('abort',()=>menu.close(),{once:true});
}
