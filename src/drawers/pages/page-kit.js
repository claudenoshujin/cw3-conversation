import {icons} from '../../core/ui-icons.js';
import {slideMark} from '../../core/motion.js';

// Shared drawer DOM/lifecycle kit for pages under src/drawers/pages/.
export function createPageKit(view){
 const {doc,win,panel,menu,root}=view;
 const $=id=>doc.getElementById(id),host=doc.documentElement;
 const localNodes=[],loan=[],mobs=[],forget=[];
 const by=s=>panel.querySelector(s),many=(n,s)=>[...n.querySelectorAll(s)];
 let inner=new AbortController();

 function el(tag,cl='',text=null,parent=root){
  const n=doc.createElement(tag);
  if(cl)n.className=cl;
  if(text!==null)n.textContent=text;
  parent?.append(n);
  return n;
 }
 const D=(p,c='')=>el('div',c,null,p);
 function on(n,k,f,opt={}){
  n.addEventListener(k,f,{signal:inner.signal,...opt});
 }
 function watch(n,fn,opts={childList:true}){
  const m=new win.MutationObserver(fn);
  m.observe(n,opts);
  mobs.push(m);
 }
 function borrow(parent,id){
  const n=typeof id==='string'?$(id):id;
  const stub=doc.createComment('cw3 mount');
  n.before(stub);
  loan.push([n,stub]);
  parent.append(n);
  return n;
 }
 function btn(p,text,fn,cl=''){
  const b=el('button','r6btn '+cl,text,p);
  b.type='button';
  on(b,'click',e=>{e.preventDefault();e.stopPropagation();fn(b,e)});
  return b;
 }
 function svg(p,iconKey){
  const n=el('span','r6svg',null,p);
  n.innerHTML=icons[iconKey];
  return n;
 }
 /* 行尾的“值 + 箭头”，点了会打开下一层。 */
 function forward(p,label,fn){const b=btn(p,label,fn,'r6flat r6go');svg(b,'r');return b}
 /* 返回上一层：桌面只留箭头，放在标题左边的页边距里；手机在标题行里带文字。 */
 function backward(p,label,fn,cl=''){
  const b=btn(p,'',fn,'r6flat r6return '+cl);
  svg(b,'l');el('span','',label,b);b.title=label;b.setAttribute('aria-label',label);
  return b;
 }
 function glyph(b,iconKey,label){
  b.replaceChildren();
  b.classList.add('c125-simple-action');
  if(iconKey==='grid')b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></svg>';
  else if(iconKey==='expand')b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/></svg>';
  else svg(b,iconKey);
  b.title=label;
  b.setAttribute('aria-label',label);
  return b;
 }
 function simpleAction(p,iconKey,label,fn,cl=''){return glyph(btn(p,'',fn,cl),iconKey,label)}
 function native(id){(typeof id==='string'?$(id):id).click()}
 function registerCleanup(fn){forget.push(fn)}
 function trackLocal(node){localNodes.push(node)}
 function reset(){
  inner.abort();
  inner=new AbortController();
  menu.close();
  for(const obs of mobs.splice(0))obs.disconnect();
  for(const fn of forget.splice(0))fn();
  for(const [n,stub] of loan.splice(0).reverse()){
   if(n.isConnected)stub.replaceWith(n);else stub.remove();
  }
  for(const n of localNodes.splice(0))n.remove();
  root.replaceChildren();
 }
 function section(p,label='',cl=''){
  const s=D(p,'r6sect '+cl);
  if(label)el('h3','r6label',label,s);
  return D(s,'r6card');
 }
 function cols(p,cl=''){const x=D(p,'r6cols '+cl);return[D(x,'r6col'),D(x,'r6col')]}
 function row(p,text,note='',cl=''){
  const r=D(p,'r6row '+cl),left=D(r,'r6left');
  el('span','r6labelText',text,left);
  if(note)el('small','',note,left);
  return D(r,'r6control');
 }
 function field(p,text,id,note,cl){return borrow(row(p,text,note,cl),id)}
 function more(p,label,items){
  const b=btn(p,'⋯',anchor=>{
   const list=typeof items==='function'?items():items;
   menu.open(anchor,label,()=>list.map(([name,f])=>({label:name,run:()=>typeof f==='function'?f():native(f)})));
  },'r6more');
  b.title=label;b.setAttribute('aria-label',label);return b;
 }
 function tab(p,name,handler){
  const b=btn(p,name,()=>{
   const tabs=many(p,'.r6tab'),old=tabs.find(t=>t.classList.contains('on'));
   for(const t of tabs)t.classList.toggle('on',t===b);
   handler();slideMark(old,b);
  },'r6tab');
  return b;
 }
 function heading(title,desc=''){
  const b=D(root,'r6heading r6flex');
  el('h2','',title,b);
  if(desc)el('span','r6help',desc,b);
  return b;
 }
 function defer(fn,ms=0){
  const id=win.setTimeout(fn,ms);
  registerCleanup(()=>win.clearTimeout(id));
 }
 function checkbox(p,label,id,note){
  const n=field(p,label,id,note,'r6check');
  on(n.closest('.r6row'),'click',e=>{if(!e.target.closest('input,button,a,select,textarea,label'))n.click()});
 }
 function choice(p,label,options,value,fn){
  const s=el('select','',null,p);
  s.setAttribute('aria-label',label);
  for(const [v,l] of options){
   const o=el('option','',l,s);o.value=v;o.selected=value===v;
  }
  on(s,'change',()=>fn(s.value));
  return s;
 }
 function switcher(p,label,checked,fn){
  const s=el('input','',null,p);
  s.type='checkbox';s.role='switch';s.setAttribute('aria-label',label);s.checked=checked;
  on(s,'change',()=>fn(s.checked));
  return s;
 }
 function filter(p,hint,fn){
  const n=el('input','r6filter',null,p);
  n.placeholder=hint;n.type='search';n.setAttribute('aria-label',hint);
  on(n,'input',()=>fn(n.value.trim().toLocaleLowerCase()));
  return n;
 }
 function resolveButton(p,id,label,cl=''){
  const x=$(id),b=btn(p,label,()=>native(x),cl);
  const paint=()=>{b.disabled=x.disabled||x.classList.contains('disabled')};
  paint();watch(x,paint,{attributes:true,attributeFilter:['disabled','class']});
  return b;
 }

 return {
  ...view,host,
  $,by,many,el,D,on,watch,borrow,defer,reset,registerCleanup,trackLocal,
  btn,svg,forward,backward,glyph,simpleAction,native,section,cols,row,field,more,tab,heading,checkbox,choice,switcher,filter,resolveButton,
 };
}
