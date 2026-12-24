import {dress} from './views.js?v=r189';
import {icons} from './ui-icons.js';
import {makeMenu} from './compact.js?v=r111';
const entries=[
 ['','对话'],['presets','预设','adjust'],['api','API 连接','plug'],['formatting','格式化','type'],
 ['','内容'],['world','世界书','book'],['characters','角色卡','card'],['persona','用户角色','user'],
 ['','界面'],['background','背景','sun'],['extensions','扩展','gear'],['preferences','偏好设置','adjust']
];
export function drawerChoices(key,go){return entries.filter(r=>r[0]).map(([id,label,icon])=>({label,icon,checked:id===key,run:()=>{if(id!==key)go(id)}}))}
export function drawerNavigation(doc,active,go,signal,{mountIn=doc.body}={}){
 const nav=doc.createElement('nav');nav.className='cwn-preset-sidebar';nav.setAttribute('aria-label','设置导航');
 const q=doc.createElement('input');q.type='search';q.className='cwn-preset-side-search';q.placeholder='搜索设置';q.setAttribute('aria-label','搜索设置');nav.append(q);
 for(const [key,label,ico] of entries){
   const n=doc.createElement(key?'button':'small');n.className=key?'cwn-preset-side-link':'cwn-preset-side-label';
   if(key){
    n.type='button';n.dataset.path=key;n.innerHTML=icons[ico]||'';
    if(active===key)n.setAttribute('aria-current','page');
    else n.addEventListener('click',()=>go(key),{signal});
   }
   n.append(doc.createTextNode(label));nav.append(n);
 }
 let composing=false;
 function filterLinks(){
  const needle=q.value.trim().toLocaleLowerCase();
  for(const n of nav.querySelectorAll('button'))n.hidden=!n.textContent.toLocaleLowerCase().includes(needle);
  for(const n of nav.querySelectorAll('small'))n.hidden=!!needle;
 }
 q.addEventListener('compositionstart',()=>{composing=true;},{signal});
 q.addEventListener('compositionend',()=>{composing=false;filterLinks();},{signal});
 q.addEventListener('input',e=>{if(!composing&&!e.isComposing)filterLinks();},{signal});
 q.addEventListener('keydown',e=>{if(!composing&&!e.isComposing&&e.keyCode!==229&&e.key==='Enter')nav.querySelector('button:not([hidden])')?.click()},{signal});
 doc.addEventListener('keydown',e=>{
  if(e.ctrlKey&&e.key.toLowerCase()==='k'&&nav.clientWidth&&!doc.querySelector('dialog[open]')){
    e.preventDefault();e.stopImmediatePropagation();q.focus();q.select()
  }
 },{signal,capture:true});
 for(const event of ['mousedown','touchstart'])nav.addEventListener(event,e=>e.stopPropagation(),{signal,passive:true});
 mountIn?.append(nav);return nav;
}
export function mountDrawerSurface({doc,win,port,panel,key,go,prefs,changePref,initialPlugin}){
 const scope=new AbortController(),signal=scope.signal,menu=makeMenu(doc);
 const nav=drawerNavigation(doc,key,go,signal);
 const back=doc.createElement('button');back.className='cwn-preset-backdrop';back.type='button';back.setAttribute('aria-label','关闭设置');
 back.addEventListener('click',()=>go(key),{signal});for(const event of ['mousedown','touchstart'])back.addEventListener(event,e=>e.stopPropagation(),{signal,passive:true});doc.body.append(back);
 panel.dataset.cwnDrawer=key;
 const head=doc.createElement('div');head.className='cwn-page-head';
 const label=entries.find(r=>r[0]===key)?.[1]||'设置';head.textContent=label;
 const chooser=doc.createElement('button');chooser.type='button';chooser.className='cwn-section-chooser';chooser.innerHTML=icons.v;chooser.setAttribute('aria-label','切换设置面板');
 chooser.addEventListener('click',()=>menu.open(chooser,'切换设置面板',()=>drawerChoices(key,go)),{signal});head.append(chooser);
 const close=panel.querySelector(':scope>.cwn-native-drawer-close');if(close)head.append(close);
 const duplicate=[...panel.querySelectorAll('h2,h3,strong')].find(n=>n.textContent.trim()===label&&!n.querySelector('input,button,select,[role=button]'));
 if(duplicate&&!duplicate.hidden)duplicate.setAttribute('data-cwn-heading-duplicate','');
 panel.prepend(head);
 const undress=dress({doc,win,key,panel,head,nav,chooser,close,port,go,prefs,changePref,initialPlugin});
 doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&!doc.querySelector('dialog[open],.select2-container--open')&&!menu.visible){e.preventDefault();go(key)}},{signal});
 return ()=>{undress();scope.abort();menu.close();if(close&&close.isConnected)panel.prepend(close);head.remove();duplicate?.removeAttribute('data-cwn-heading-duplicate');back.remove();nav.remove();delete panel.dataset.cwnDrawer};
}
