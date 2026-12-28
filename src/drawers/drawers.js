import {dress} from './views.js';
import {icons} from '../core/ui-icons.js';
import {routeIcon} from '../core/route-icons.js';
import {makeMenu} from '../core/compact.js';
import {FAST,motion,slideMark} from '../core/motion.js';
import {LUKER_OVERLAY_SELECTOR} from '../host/luker.js';
const entries=[
 ['','对话'],['presets','预设'],['api','API 连接'],['formatting','格式化'],
 ['','内容'],['world','世界书'],['characters','角色卡'],['persona','用户角色'],
 ['','界面'],['background','背景'],['extensions','扩展'],['preferences','偏好设置']
];
export function drawerChoices(doc,key,go){return entries.filter(r=>r[0]).map(([id,label])=>({label,icon:routeIcon(doc,id),checked:id===key,run:()=>{if(id!==key)go(id)}}))}
/** 导航每页重建一次，要在二级列表建好之后调用。同级之间把选中底色滑过来；进出二级列表是跨层级，旧的淡出、新的淡入。 */
export function slideNavigation(nav,from,to){
 if(!from||from===to)return;
 const link=key=>nav.querySelector('[data-path="'+key+'"]'),nested=nav.querySelector('.r6subnav');
 if(nested){
  motion(link(from),[{backgroundColor:'var(--cwn-hover)'},{}],{},FAST);
  motion(nested,[{opacity:0},{}],{},FAST);
 }else if(from==='preferences')motion(link(to),[{opacity:0},{}],{pseudoElement:'::before'},FAST);
 else slideMark(link(from),link(to));
}
export function drawerNavigation(doc,active,go,signal){
 const nav=doc.createElement('nav');nav.className='cwn-preset-sidebar';nav.dataset.cwnDrawer=active;nav.setAttribute('aria-label','设置导航');
 const q=doc.createElement('input');q.type='search';q.className='cwn-preset-side-search';q.placeholder='搜索设置页面';q.setAttribute('aria-label','搜索设置页面');nav.append(q);
 for(const [key,label] of entries){
   const n=doc.createElement(key?'button':'small');n.className=key?'cwn-preset-side-link':'cwn-preset-side-label';
   if(key){
    n.type='button';n.dataset.path=key;n.append(routeIcon(doc,key));
    if(active===key)n.setAttribute('aria-current','page');
    else n.addEventListener('click',()=>go(key),{signal});
   }
   n.append(doc.createTextNode(label));nav.append(n);
 }
 function filterLinks(){
  const needle=q.value.trim().toLocaleLowerCase();
  for(const n of nav.querySelectorAll('button'))n.hidden=!n.textContent.toLocaleLowerCase().includes(needle);
  const nested=nav.querySelector('.r6subnav');
  if(needle&&nested?.querySelector('button:not([hidden])')){
   nested.hidden=false;
   nested.previousElementSibling.setAttribute('aria-expanded','true');
  }
  for(const n of nav.querySelectorAll('small'))n.hidden=!!needle;
 }
 q.addEventListener('compositionend',filterLinks,{signal});
 q.addEventListener('input',e=>{if(!e.isComposing)filterLinks();},{signal});
 q.addEventListener('keydown',e=>{if(!e.isComposing&&e.keyCode!==229&&e.key==='Enter')nav.querySelector('button:not([hidden])')?.click()},{signal});
 doc.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&nav.clientWidth&&!doc.querySelector('dialog[open]')){
    e.preventDefault();e.stopImmediatePropagation();q.focus();q.select()
  }
 },{signal,capture:true});
 for(const event of ['mousedown','touchstart'])nav.addEventListener(event,e=>e.stopPropagation(),{signal,passive:true});
 return nav;
}
export function mountDrawerSurface({doc,win,port,panel,key,go,prefs,changePref,clawdActions,initialPlugin,from}){
 const scope=new AbortController(),signal=scope.signal,menu=makeMenu(doc);
 const nav=drawerNavigation(doc,key,go,signal);doc.body.append(nav);
 const back=doc.createElement('button');back.className='cwn-preset-backdrop';back.type='button';back.setAttribute('aria-label','关闭设置');
 back.addEventListener('click',()=>go(key),{signal});for(const event of ['mousedown','touchstart'])back.addEventListener(event,e=>e.stopPropagation(),{signal,passive:true});doc.body.append(back);
 panel.dataset.cwnDrawer=key;
 const head=doc.createElement('div');head.className='cwn-page-head';
 const label=entries.find(r=>r[0]===key)[1];head.textContent=label;
 const chooser=doc.createElement('button');chooser.type='button';chooser.innerHTML=icons.v;chooser.setAttribute('aria-label','切换设置面板');
 chooser.addEventListener('click',()=>menu.open(chooser,'切换设置面板',()=>drawerChoices(doc,key,go)),{signal});head.append(chooser);
 const close=panel.querySelector(':scope>.cwn-native-drawer-close');head.append(close);
 const duplicate=[...panel.querySelectorAll('h2,h3,strong')].find(n=>n.textContent.trim()===label&&!n.querySelector('input,button,select,[role=button]'));
 if(duplicate&&!duplicate.hidden)duplicate.setAttribute('data-cwn-heading-duplicate','');
 panel.prepend(head);
 const undress=dress({doc,win,key,panel,head,nav,chooser,close,port,go,prefs,changePref,clawdActions,initialPlugin});
 slideNavigation(nav,from,key);
 doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&!doc.querySelector('dialog[open],.select2-container--open,'+LUKER_OVERLAY_SELECTOR)){e.preventDefault();go(key)}},{signal});
 return ()=>{undress();scope.abort();menu.close();head.remove();duplicate?.removeAttribute('data-cwn-heading-duplicate');back.remove();nav.remove();delete panel.dataset.cwnDrawer};
}
