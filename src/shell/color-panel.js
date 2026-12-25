import { floatPanel, placePanel } from '../core/compact.js';
import { leave } from '../core/motion.js';
import { icons } from '../core/ui-icons.js';

// 接管全站取色框：原生 <input type=color> 继续存值、发 input 和 change，只把系统取色窗口换成自己画的面板。

const STEP=.02,BIG_STEP=.1; // 方向键每次移动的比例，按住 Shift 走大步
const unit=n=>Math.max(0,Math.min(1,n));

/** 把输入的色号整理成 #rrggbb，可以省略 # 或只写三位；不是色号返回 null。 */
export function parseHex(text){
 const raw=text.trim().replace(/^#/,'').toLowerCase();
 if(!/^([\da-f]{3}|[\da-f]{6})$/.test(raw))return null;
 return '#'+(raw.length===3?[...raw].map(c=>c+c).join(''):raw);
}
/** 色相 0–360，饱和度和明度 0–1。 */
export function hexToHsv(hex){
 const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255),max=Math.max(r,g,b),span=max-Math.min(r,g,b);
 const turn=!span?0:max===r?(g-b)/span+6:max===g?(b-r)/span+2:(r-g)/span+4;
 return {h:turn%6*60,s:max&&span/max,v:max};
}
export function hsvToHex({h,s,v}){
 return '#'+[5,3,1].map(n=>{
  const k=(n+h/60)%6;
  return Math.round((v-v*s*Math.max(0,Math.min(k,4-k,1)))*255).toString(16).padStart(2,'0');
 }).join('');
}

export function mountColorPanel({doc,signal}){
 const win=doc.defaultView;
 let input=null,panel=null,scope=null,hsv=null,parts=null;
 function close(restore=false){
  if(!panel)return;
  scope.abort();leave(panel);panel=null;
  if(restore)input.focus({preventScroll:true});
 }
 function paint(){
  const hex=hsvToHex(hsv),percent=n=>Math.round(n*100)+'%';
  const {area,hue,code}=parts;
  for(const [name,value] of [['--pick',hex],['--hue',hsv.h],['--x',percent(hsv.s)],['--y',percent(1-hsv.v)]])panel.style.setProperty(name,value);
  area.setAttribute('aria-valuenow',Math.round(hsv.s*100));
  area.setAttribute('aria-valuetext',`饱和度 ${percent(hsv.s)}，明度 ${percent(hsv.v)}`);
  hue.value=hsv.h;
  if(doc.activeElement!==code)code.value=hex;
 }
 const emit=type=>input.dispatchEvent(new win.Event(type,{bubbles:true}));
 /** 面板自己记着色相：拖到黑、白、灰时色号里没有色相，回读会让滑块跳回红色。 */
 function set(next){
  Object.assign(hsv,next);input.value=hsvToHex(hsv);paint();emit('input');
 }
 function el(tag,cls,parent,label){
  const n=doc.createElement(tag);n.className=cls;parent.append(n);
  if(label)n.setAttribute('aria-label',label);
  return n;
 }
 function build(life){
  const area=el('div','cwn-color-area',panel,'饱和度和明度');area.tabIndex=0;area.setAttribute('role','slider');el('i','',area);
  const hue=el('input','cwn-color-hue',panel,'色相');hue.type='range';hue.min=0;hue.max=360;
  const foot=el('div','cwn-color-foot',panel);el('i','',foot);
  const code=el('input','',foot,'色号');code.type='text';code.maxLength=7;code.spellcheck=false;code.autocomplete='off';
  parts={area,hue,code};
  const on=(node,type,fn)=>node.addEventListener(type,fn,life);
  const drag=e=>{const r=area.getBoundingClientRect();set({s:unit((e.clientX-r.left)/r.width),v:unit(1-(e.clientY-r.top)/r.height)})};
  on(area,'pointerdown',e=>{if(e.button!==0)return;area.setPointerCapture(e.pointerId);drag(e)});
  on(area,'pointermove',e=>{if(area.hasPointerCapture(e.pointerId))drag(e)});
  on(area,'lostpointercapture',()=>emit('change'));
  on(area,'keydown',e=>{
   const move={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];
   if(!move)return;
   e.preventDefault();
   const step=e.shiftKey?BIG_STEP:STEP;
   set({s:unit(hsv.s+move[0]*step),v:unit(hsv.v+move[1]*step)});emit('change');
  });
  on(hue,'input',()=>set({h:hue.valueAsNumber}));
  on(hue,'change',()=>emit('change'));
  on(code,'input',()=>{const hex=parseHex(code.value);if(hex)set(hexToHsv(hex))});
  on(code,'change',()=>{code.value=input.value;emit('change')});
  if(win.EyeDropper){
   const pick=el('button','',foot,'从屏幕吸取颜色');pick.type='button';pick.innerHTML=icons.dropper;
   on(pick,'click',async()=>{
    const own=panel;let got;
    try{got=await new win.EyeDropper().open()}
    catch(error){if(error.name==='AbortError')return;throw error} // 按 Esc 取消吸取
    if(panel===own){set(hexToHsv(parseHex(got.sRGBHex)));emit('change')}
   });
  }
 }
 function open(node){
  close();
  input=node;hsv=hexToHsv(node.value);scope=new AbortController();const life={signal:scope.signal};
  panel=doc.createElement('div');panel.className='cwn-compact cwn-color';panel.setAttribute('role','dialog');
  panel.setAttribute('aria-label',node.getAttribute('aria-label')||node.labels?.[0]?.textContent.trim()||'选择颜色');
  build(life);floatPanel(panel,node);paint();placePanel(panel,node);
  // 事件不外传，免得酒馆当成点了面板外面，或把方向键当成切换回复。
  for(const type of ['mousedown','touchstart','pointerdown','click','keydown','input','change'])panel.addEventListener(type,e=>e.stopPropagation(),{...life,passive:true});
  let frame=0;
  const reflow=()=>{frame||=win.requestAnimationFrame(()=>{frame=0;if(!panel)return;if(input.isConnected)placePanel(panel,input);else close()})};
  doc.addEventListener('scroll',e=>{if(!panel.contains(e.target))reflow()},{...life,capture:true,passive:true});
  win.addEventListener('resize',reflow,life);win.visualViewport.addEventListener('resize',reflow,life);
  const owner=node.closest('label')??node;
  doc.addEventListener('pointerdown',e=>{if(!panel.contains(e.target)&&!owner.contains(e.target))close()},{...life,capture:true});
  doc.addEventListener('keydown',e=>{
   if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close(true)}
   else if(e.key==='Tab'){
    const stops=[...panel.querySelectorAll('[tabindex],input,button')],i=stops.indexOf(doc.activeElement);
    e.preventDefault();stops[(i+(e.shiftKey?-1:1)+stops.length)%stops.length].focus();
   }
  },{...life,capture:true});
  parts.area.focus({preventScroll:true});
 }
 // 鼠标、触摸、键盘和点标签文字，最后都会变成输入框的 click。角色卡正文里的取色框归角色卡管。
 doc.addEventListener('click',e=>{
  const node=e.target;
  if(node?.tagName!=='INPUT'||node.type!=='color'||node.matches(':disabled')||node.closest('.mes_text'))return;
  e.preventDefault();
  if(panel&&input===node)close(true);else open(node);
 },{capture:true,signal});
 signal.addEventListener('abort',()=>close(),{once:true});
}
