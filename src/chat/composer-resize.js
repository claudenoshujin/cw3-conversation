import {holdView} from './hold-view.js';

// 名称、横向（-1 左边，1 右边，0 不调宽）、是否调高
const EDGES=[['w',-1,false],['e',1,false],['n',0,true],['nw',-1,true],['ne',1,true]];
const KEY_STEP=20;
const KEYS={e:{ArrowRight:1,ArrowLeft:-1},n:{ArrowUp:1,ArrowDown:-1}};

/** 拖动输入框边缘调整对话宽度和输入框高度。上下限和生效范围都在样式里，这里只存实际生效的尺寸。 */
export function mountComposerResize({doc,root,chat,form,textarea,lane,prefs}){
 const win=doc.defaultView;
 const life=new AbortController(),signal=life.signal;
 let drag=null,pillTimer=0;
 const pill=doc.createElement('div');
 pill.className='cwn-resize-pill';pill.setAttribute('aria-hidden','true');pill.hidden=true;
 form.append(pill);
 function showPill(text,linger=0){
   win.clearTimeout?.(pillTimer);pillTimer=0;
   pill.textContent=text;pill.hidden=false;
   if(linger&&win.setTimeout)pillTimer=win.setTimeout(()=>{pillTimer=0;pill.hidden=true;},linger);
 }
 function hidePill(){win.clearTimeout?.(pillTimer);pillTimer=0;pill.hidden=true;}
 function formatMeasure(side,tall){
   const now=measure();
   if(side&&tall)return `${now.width} × ${now.height} px · 双击还原`;
   return side?`栏宽 ${now.width} px · 双击还原`:`高度 ${now.height} px · 双击还原`;
 }
 const handles=EDGES.map(([name,side,tall])=>{
   const handle=doc.createElement('div');
   handle.className='cwn-resize';handle.dataset.edge=name;
   const on=(type,fn)=>handle.addEventListener(type,fn,{signal});
   on('pointerdown',e=>{
     if(e.button>0)return;
     handle.setPointerCapture(e.pointerId);
     root.dataset.cwnResizing=name;
     drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,side,tall,...measure(),restore:holdView(chat)};
   });
   // 不抢输入框的焦点，也不选中文字。
   on('mousedown',e=>e.preventDefault());
   on('pointermove',e=>{
     if(drag?.id!==e.pointerId)return;
     drag.dx=e.clientX-drag.x;drag.dy=e.clientY-drag.y;
     lane.request('composer-resize',follow);
   });
   on('pointerup',finish);
   // 指针捕获可能被别处收走而没有 pointerup，按松手算。
   on('lostpointercapture',finish);
   on('pointercancel',()=>{if(drag){release();showSaved();hidePill();}});
   on('dblclick',()=>reset(side,tall));
   if(KEYS[name])enableKeys(handle,name,side,tall,on);
   else handle.setAttribute('aria-hidden','true');
   form.append(handle);
   return handle;
 });

 function measure(){return {width:form.offsetWidth,height:textarea.offsetHeight};}
 function paint(width,height){
   for(const [name,value] of [['--cwn-col-set',width],['--cwn-input-set',height]]){
     if(value)root.style.setProperty(name,value+'px');else root.style.removeProperty(name);
   }
   // 浏览器不支持 field-sizing 时，酒馆会写死像素高度，要按内容重算才能缩小。
   if(textarea.style.height?.endsWith('px')){
     textarea.style.height='1px';textarea.style.height=textarea.scrollHeight+'px';
   }
 }
 function showSaved(){
   const width=prefs.get('chatWidth'),height=prefs.get('composerHeight');
   const wantCol=width?width+'px':'',wantInput=height?height+'px':'';
   if(root.style.getPropertyValue('--cwn-col-set')===wantCol&&root.style.getPropertyValue('--cwn-input-set')===wantInput&&!textarea.style.height?.endsWith('px'))return;
   const restore=holdView(chat);
   paint(width,height);restore();
 }
 /** 对话栏居中，边缘移动 dx，总宽要变 2 倍才跟手。 */
 function apply(from,dx,dy){
   const width=from.side?Math.max(1,Math.round(from.width+2*dx*from.side)):prefs.get('chatWidth');
   const height=from.tall?Math.max(1,Math.round(from.height-dy)):prefs.get('composerHeight');
   paint(width,height);from.restore();
   return height;
 }
 function follow(){if(drag){apply(drag,drag.dx,drag.dy);showPill(formatMeasure(drag.side,drag.tall));}}
 function save(from,height){
   const now=measure();
   if(from.side)prefs.set('chatWidth',now.width);
   // 文字很多时输入框会比设定的更高，只存设定值。
   if(from.tall)prefs.set('composerHeight',Math.min(height,now.height));
 }
 function release(){drag=null;delete root.dataset.cwnResizing;}
 function finish(e){
   if(!drag||e.pointerId!==drag.id)return;
   const last=drag;release();
   if(!last.dx&&!last.dy){hidePill();return;}
   save(last,apply(last,last.dx,last.dy));showSaved();
   showPill(formatMeasure(last.side,last.tall),850);
 }
 function reset(side,tall){
   if(side)prefs.set('chatWidth','');
   if(tall)prefs.set('composerHeight','');
   showSaved();
   showPill(side&&tall?'已还原默认尺寸':side?'已还原默认栏宽':'已还原默认高度',900);
 }
 function enableKeys(handle,name,side,tall,on){
   const announce=()=>handle.setAttribute('aria-valuenow',measure()[tall?'height':'width']);
   handle.tabIndex=0;handle.setAttribute('role','separator');
   handle.setAttribute('aria-orientation',tall?'horizontal':'vertical');
   handle.setAttribute('aria-label',tall?'输入框高度，方向键调整，回车还原':'对话宽度，方向键调整，回车还原');
   on('focus',announce);
   on('keydown',e=>{
     const step=KEYS[name][e.key];
     if(!step&&e.key!=='Enter')return;
     // 酒馆在 document 上用左右键换回复，这里不外传。
     e.preventDefault();e.stopPropagation();
     if(step){
       const from={side,tall,...measure(),restore:holdView(chat)};
       save(from,apply(from,tall?0:step*KEY_STEP/2,tall?-step*KEY_STEP:0));showSaved();
       showPill(formatMeasure(side,tall),850);
     }else reset(side,tall);
     announce();
   });
 }

 const offPrefs=prefs.subscribe(['chatWidth','composerHeight'],()=>{if(!drag)showSaved();});
 showSaved();
 return ()=>{
   offPrefs();life.abort();release();hidePill();paint('','');
   pill.remove();
   for(const handle of handles)handle.remove();
 };
}
