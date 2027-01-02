import { floatPanel, placePanel } from '../core/compact.js';
import { leave } from '../core/motion.js';
import { icons } from '../core/ui-icons.js';

// 接管带建议的输入框（<input list>）：点一下列出全部，打字时筛选，焦点始终留在输入框里，不弹浏览器自带的列表。

const TEXT_TYPES=new Set(['text','search','url','tel','email','password']);

/** 名称或值包含关键词的建议；没有值的占位项不列。 */
export function matchOptions(options,query){
 const want=query.trim().toLowerCase();
 return [...options].filter(o=>o.value&&!o.disabled&&(o.label+'\n'+o.value).toLowerCase().includes(want));
}

export function mountSuggestList({doc,signal}){
 const win=doc.defaultView;
 let input=null,source='',role=null,panel=null,scope=null,active=-1;
 /** 摘掉 list 属性，浏览器就不会弹自己的列表；离开输入框时还回去。酒馆刷新密钥时会重新写上，所以每次显示前都要再摘。 */
 function claim(node){
  if(input!==node)role=node.getAttribute('role');
  input=node;
  if(!node.hasAttribute('list'))return;
  source=node.getAttribute('list');node.removeAttribute('list');node.setAttribute('role','combobox');
 }
 function release(){
  hide();
  if(!input)return;
  input.setAttribute('list',source);
  if(role)input.setAttribute('role',role);else input.removeAttribute('role');
  for(const name of ['aria-expanded','aria-controls'])input.removeAttribute(name);
  input=null;
 }
 function hide(){
  if(!panel)return;
  scope.abort();leave(panel);panel=null;
  input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');
 }
 function pick(option){
  input.value=option.value;
  for(const type of ['input','change'])input.dispatchEvent(new win.Event(type,{bubbles:true}));
  hide();
 }
 function mark(index){
  const rows=[...panel.children];
  rows[active]?.setAttribute('aria-selected','false');
  active=(index+rows.length)%rows.length;
  rows[active].setAttribute('aria-selected','true');rows[active].scrollIntoView({block:'nearest'});
  input.setAttribute('aria-activedescendant',rows[active].id);
 }
 function create(){
  scope=new AbortController();const life={signal:scope.signal};
  panel=doc.createElement('div');panel.className='cwn-compact';panel.id='cwn-suggest';panel.setAttribute('role','listbox');panel.setAttribute('aria-label','建议');
  floatPanel(panel,input);
  // 按下时不让输入框失焦，手机键盘也就不会收起；事件不外传，免得酒馆当成点了面板外面。
  panel.addEventListener('mousedown',e=>{e.preventDefault();e.stopPropagation()},life);
  for(const type of ['pointerdown','touchstart','click'])panel.addEventListener(type,e=>e.stopPropagation(),{...life,passive:true});
  let frame=0;
  const reflow=()=>{frame||=win.requestAnimationFrame(()=>{frame=0;if(!panel)return;if(input.isConnected)placePanel(panel,input,360);else hide()})};
  doc.addEventListener('scroll',e=>{if(!panel.contains(e.target))reflow()},{...life,capture:true,passive:true});
  win.addEventListener('resize',reflow,life);win.visualViewport.addEventListener('resize',reflow,life);
  input.setAttribute('aria-expanded','true');input.setAttribute('aria-controls',panel.id);
 }
 function show(query){
  claim(input);
  const options=matchOptions(doc.getElementById(source)?.options??[],query);
  if(!options.length)return hide();
  if(!panel)create();
  active=-1;input.removeAttribute('aria-activedescendant');
  panel.replaceChildren(...options.map((option,i)=>{
   const row=doc.createElement('button'),tick=doc.createElement('span'),name=doc.createElement('span');
   row.type='button';row.id='cwn-suggest-'+i;row.tabIndex=-1;row.setAttribute('role','option');row.setAttribute('aria-selected','false');
   tick.className='cwn-symbol';if(option.value===input.value)tick.innerHTML=icons.check;
   name.textContent=option.label||option.value;
   row.append(tick,name);row.addEventListener('click',()=>pick(option));
   return row;
  }));
  placePanel(panel,input,360);
 }
 const on=(type,fn)=>doc.addEventListener(type,fn,{capture:true,signal});
 // 角色卡正文里的输入框归角色卡管。
 on('focusin',e=>{const n=e.target;if(n?.tagName==='INPUT'&&n.hasAttribute('list')&&TEXT_TYPES.has(n.type)&&!n.readOnly&&!n.closest('.mes_text')){release();claim(n)}});
 on('focusout',e=>{if(input&&e.target===input)release()});
 on('click',e=>{
  if(!input||e.target!==input||panel)return;
  show('');
  const chosen=panel?[...panel.children].findIndex(row=>row.firstChild.firstChild):-1;
  if(chosen>=0)panel.children[chosen].scrollIntoView({block:'nearest'});
 });
 on('input',e=>{if(input&&e.target===input&&e.isTrusted)show(input.value)});
 on('keydown',e=>{
  if(!input||e.target!==input||e.isComposing)return;
  const step=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0;
  if(step){
   if(!panel)show('');
   if(!panel)return;
   e.preventDefault();mark(active<0&&step<0?-1:active+step);
  }else if(panel&&(e.key==='Escape'||e.key==='Enter'&&active>=0)){
   e.preventDefault();e.stopImmediatePropagation();
   if(e.key==='Enter')panel.children[active].click();else hide();
  }
 });
 signal.addEventListener('abort',release,{once:true});
}
