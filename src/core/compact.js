import { icons } from './ui-icons.js';
import { leave } from './motion.js';
/** 放在触发控件下方，下面不够再往上；cap 是最大高度；center 让面板与控件居中对齐，默认贴一侧。 */
export function placePanel(panel,trigger,cap=Infinity,center=false){
 const t=trigger.getBoundingClientRect(),{offsetLeft:x,offsetTop:y,width:w,height:h}=panel.ownerDocument.defaultView.visualViewport;
 const pad=9,down=y+h-t.bottom-pad-5,up=t.top-y-pad-5;
 const above=down<Math.min(panel.scrollHeight,cap)&&up>down;
 panel.style.maxHeight=Math.min(h-2*pad,cap,Math.max(138,above?up:down))+'px';
 const height=panel.offsetHeight,width=panel.offsetWidth;
 const left=Math.max(pad+x,Math.min(x+w-width-pad,t.left+(center?(t.width-width)/2:t.left>x+w*.55?t.width-width:0)));
 const top=Math.max(y+pad,Math.min(y+h-pad-height,above?t.top-5-height:t.bottom+5));
 Object.assign(panel.style,{left:Math.round(left)+'px',top:Math.round(top)+'px',transformOrigin:(t.left-left+t.width/2)+'px '+(above?'bottom':'top')});
}
/** 下拉类列表的挂载：控件可能在模态弹窗或层级更高的面板里，放进同一个弹窗，再升到浏览器顶层，才不会被盖住。 */
export function floatPanel(panel,anchor){
 (anchor.closest('dialog[open]')||anchor.ownerDocument.body).append(panel);
 panel.classList.add('cwn-options');panel.style.minWidth=anchor.offsetWidth+'px';
 panel.popover='manual';panel.showPopover();
}
// A short-lived popup shared by composer, title and active drawer. The root
// anchor survives submenu changes, and no button IDs from the host are cloned.
export function makeMenu(doc){
 const win=doc.defaultView;
 let scope,panel,trigger,centered,history=[],raf=0,typed='',typedAt=0;
 const focusable=()=>[...panel.querySelectorAll('button:not(:disabled)')];
 function close(restore=false){
  if(!panel)return;
  scope.abort();win.cancelAnimationFrame(raf);raf=0;
  leave(panel);panel=null;history=[];
  trigger.setAttribute('aria-expanded','false');if(restore)trigger.focus({preventScroll:true});
 }
 function place(){
  if(!trigger.isConnected)return close();
  placePanel(panel,trigger,trigger.tagName==='SELECT'?360:Infinity,centered);
 }
 function draw(){
  const current=history.at(-1);
  panel.setAttribute('aria-label',current.title);
  const rows=current.items(),frag=doc.createDocumentFragment();
  if(history.length>1)rows.unshift({icon:'l',label:current.title,back:true},null);
  for(const row of rows){
   if(!row){if(frag.childElementCount)frag.append(doc.createElement('hr'));continue}
   if(row.heading){const h=doc.createElement('div');h.className='cwn-menu-heading';h.textContent=row.heading;frag.append(h);continue}
   const b=doc.createElement('button');b.type='button';b.disabled=!!row.disabled;
   b.setAttribute('role',row.checked==null?'menuitem':row.keep?'menuitemcheckbox':'menuitemradio');
   if(row.checked!=null)b.setAttribute('aria-checked',String(row.checked));
   if(row.menu)b.setAttribute('aria-haspopup','menu');
   if(row.warn)b.className='cwn-warn';
   const mark=doc.createElement('span');mark.className='cwn-symbol';
   if(!row.checked&&row.icon?.nodeType)mark.append(row.icon);else mark.innerHTML=icons[row.checked?'check':row.icon]||'';
   const caption=doc.createElement('span');caption.textContent=row.label;
   b.append(mark,caption);
   if(row.menu||row.detail!=null){const end=doc.createElement('small');if(row.menu)end.innerHTML=icons.r;else end.textContent=row.detail;b.append(end)}
   b.addEventListener('click',()=>{
    if(row.menu){current.focus=focusable().indexOf(b);history.push({title:row.label,items:row.menu});draw()}
    else if(row.back)back();
    else if(row.keep){const y=panel.scrollTop;current.focus=focusable().indexOf(b);row.run();if(panel){draw();panel.scrollTop=y}}
    else{close();row.run?.()}
   });
   frag.append(b);
  }
  panel.replaceChildren(frag);place();
  const nodes=focusable(),start=nodes[current.focus]||nodes.find(n=>n.getAttribute('aria-checked')==='true')||nodes[0];
  start?.focus({preventScroll:true});
  panel.scrollTop=start?start.offsetTop-(panel.clientHeight-start.offsetHeight)/2:0;
 }
 function back(){if(history.length>1){history.pop();draw()}else close(true)}
 function open(anchor,title,items,{center=false,deferCloseOn}={}){
  if(panel&&anchor===trigger){close(true);return}
  close();scope=new AbortController();const signal=scope.signal;
  trigger=anchor;centered=center;anchor.setAttribute('aria-expanded','true');
  panel=doc.createElement('div');panel.className='cwn-compact';panel.setAttribute('role','menu');
  const list=anchor.tagName==='SELECT';
  if(list)floatPanel(panel,anchor);else doc.body.append(panel);
  for(const event of ['mousedown','touchstart',...(list?['pointerdown','click','keydown']:[])])panel.addEventListener(event,e=>e.stopPropagation(),{signal,passive:true});
  history.push({title,items});draw();
  const reflow=()=>{if(!raf)raf=win.requestAnimationFrame(()=>{raf=0;place()})};
  doc.addEventListener('scroll',e=>{if(!panel.contains(e.target))reflow()},{capture:true,passive:true,signal});
  win.addEventListener('resize',reflow,{signal});win.visualViewport.addEventListener('resize',reflow,{signal});
  doc.addEventListener('pointerdown',e=>{
   if(panel.contains(e.target)||trigger.contains(e.target)||(deferCloseOn&&e.target.closest(deferCloseOn)))return;
   close();
  },{capture:true,signal});
  doc.addEventListener('keydown',e=>{
   if(e.key==='Escape'||e.key==='ArrowLeft'){e.preventDefault();e.stopImmediatePropagation();back();return}
   if(e.key==='Tab'){close(true);return}
   if(!panel.contains(e.target))return;
   panel.dataset.cwnKeys='';
   if(e.key==='ArrowRight'){e.preventDefault();e.stopImmediatePropagation();if(e.target.hasAttribute('aria-haspopup'))e.target.click();return}
   const nodes=focusable(),i=nodes.indexOf(doc.activeElement),j=({ArrowDown:i+1,ArrowUp:i-1,Home:0,End:nodes.length-1})[e.key];
   if(j!=null&&nodes.length){e.preventDefault();nodes[(j+nodes.length)%nodes.length].focus();return}
   // 敲字母跳到开头匹配的一项，和系统下拉框一致。
   if(e.key.length===1&&e.key!==' '&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    typed=(e.timeStamp-typedAt>700?'':typed)+e.key.toLowerCase();typedAt=e.timeStamp;
    const from=typed.length>1?i:i+1,order=[...nodes.slice(from),...nodes.slice(0,from)];
    order.find(n=>n.children[1].textContent.toLowerCase().startsWith(typed))?.focus();
   }
  },{signal,capture:true});
 }
 return {open,close,get visible(){return !!panel}};
}
