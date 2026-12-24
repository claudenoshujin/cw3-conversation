import { icons } from './ui-icons.js';
import { leave } from './motion.js';
// A short-lived popup shared by composer, title and active drawer. The root
// anchor survives submenu changes, and no button IDs from the host are cloned.
export function makeMenu(doc){
 const win=doc.defaultView;
 let scope=null,panel,trigger,history=[],raf=0;
 const focusable=()=>[...panel.querySelectorAll('button:not(:disabled)')];
 function close(restore=false){
  scope?.abort();scope=null;win.cancelAnimationFrame(raf);raf=0;
  if(panel)leave(panel);panel=null;history=[];
  if(trigger){trigger.setAttribute('aria-expanded','false');if(restore&&trigger.isConnected)trigger.focus({preventScroll:true})}
  trigger=null;
 }
 function place(){
  if(!trigger?.isConnected||!panel)return close();
  const t=trigger.getBoundingClientRect(),vv=win.visualViewport,x=vv?.offsetLeft??0,y=vv?.offsetTop??0,w=vv?.width??win.innerWidth,h=vv?.height??win.innerHeight;
  const pad=9,down=y+h-t.bottom-pad-5,up=t.top-y-pad-5;
  const above=down<panel.scrollHeight&&up>down;
  panel.style.maxHeight=Math.min(h-2*pad,Math.max(138,above?up:down))+'px';
  const height=panel.offsetHeight,width=panel.offsetWidth;
  const left=Math.max(pad+x,Math.min(x+w-width-pad,t.left+(t.left>x+w*.55?t.width-width:0)));
  const top=Math.max(y+pad,Math.min(y+h-pad-height,above?t.top-5-height:t.bottom+5));
  Object.assign(panel.style,{left:Math.round(left)+'px',top:Math.round(top)+'px',transformOrigin:(t.left-left+t.width/2)+'px '+(above?'bottom':'top')});
 }
 function draw(){
  const current=history.at(-1);
  panel.setAttribute('aria-label',current.title);
  const rows=current.items(),frag=doc.createDocumentFragment();
  if(history.length>1)rows.unshift({icon:'l',label:current.title,back:true},null);
  for(const row of rows){
   if(!row){if(frag.childElementCount)frag.append(doc.createElement('hr'));continue}
   const b=doc.createElement('button');b.type='button';b.disabled=!!row.disabled;
   b.setAttribute('role',row.checked==null?'menuitem':'menuitemradio');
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
    else{close();row.run?.()}
   });
   frag.append(b);
  }
  panel.replaceChildren(frag);panel.scrollTop=0;place();
  (focusable()[current.focus??0]||focusable()[0])?.focus({preventScroll:true});
 }
 function back(){if(history.length>1){history.pop();draw()}else close(true)}
 function open(anchor,title,items){
  if(panel&&anchor===trigger){close(true);return}
  close();scope=new AbortController();const signal=scope.signal;
  trigger=anchor;anchor.setAttribute('aria-expanded','true');
  panel=doc.createElement('div');panel.className='cwn-compact';panel.setAttribute('role','menu');doc.body.append(panel);
  for(const event of ['mousedown','touchstart'])panel.addEventListener(event,e=>e.stopPropagation(),{signal,passive:true});
  history.push({title,items});draw();
  const reflow=()=>{if(!raf)raf=win.requestAnimationFrame(()=>{raf=0;place()})};
  win.addEventListener('resize',reflow,{signal});win.visualViewport?.addEventListener('resize',reflow,{signal});
  doc.addEventListener('pointerdown',e=>{if(!panel.contains(e.target)&&!trigger.contains(e.target))close()},{capture:true,signal});
  doc.addEventListener('keydown',e=>{
   if(e.key==='Escape'||e.key==='ArrowLeft'){e.preventDefault();e.stopImmediatePropagation();back();return}
   if(e.key==='Tab'){close(true);return}
   if(!panel.contains(e.target))return;
   if(e.key==='ArrowRight'){e.preventDefault();e.stopImmediatePropagation();if(e.target.hasAttribute?.('aria-haspopup'))e.target.click();return}
   const nodes=focusable(),i=nodes.indexOf(doc.activeElement),j=({ArrowDown:i+1,ArrowUp:i-1,Home:0,End:nodes.length-1})[e.key];
   if(j!=null&&nodes.length){e.preventDefault();nodes[(j+nodes.length)%nodes.length].focus()}
  },{signal,capture:true});
 }
 return {open,close,get visible(){return !!panel}};
}
