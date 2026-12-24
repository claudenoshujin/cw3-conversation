import {labelGroupPagination} from './group-pagination.js';
import {slideMark} from '../core/motion.js';

// Style the real right-menu group editor. No member list is duplicated,
// replaced or serialized by CW. The group module owns every action and file.
export function presentGroupManager(doc,win,panel,back){
 const root=panel.querySelector('#rm_group_chats_block');
 const name=root?.querySelector('#rm_group_chat_name');
 const nativeHeaders=[root?.querySelector('#groupCurrentMemberListToggle'),root?.querySelector('#groupAddMemberListToggle')];
 const boxes=nativeHeaders.map(h=>h?.closest('.inline-drawer'));
 const meta=root?.querySelector('#groupControlsToggle')?.closest('.inline-drawer');
 if(!name||!meta||boxes.some(n=>!n||n.parentElement!==root))return ()=>{};
 const life=new AbortController(),signal=life.signal,restore=[];
 const tag=(n,k,v='')=>{
  const b=n.getAttribute(k);n.setAttribute(k,v);
  restore.push(()=>b===null?n.removeAttribute(k):n.setAttribute(k,b));
 };
 const make=(t,cl,v,p)=>{const x=doc.createElement(t);if(cl)x.className=cl;if(v)x.textContent=v;p?.append(x);return x};
 tag(panel,'data-cwn-group-manager');
 tag(meta,'data-cwn-group-box','settings');
 const oldBack=back.textContent;
 tag(back,'aria-label','返回全部角色');tag(back,'title','返回全部角色');
 back.textContent='‹';restore.push(()=>back.textContent=oldBack);
 const hero=make('div','c100-group-heading');make('small','','群聊 / 成员管理',hero);
 const pin=panel.querySelector('#rm_button_panel_pin_div');
 if(pin){
  const mark=doc.createComment('CW group drawer pin');pin.before(mark);hero.append(pin);
  restore.push(()=>{if(mark.isConnected){if(pin.isConnected)mark.replaceWith(pin);else mark.remove()}});
 }
 const title=make('h2','','',hero);
 const paint=()=>{title.textContent=name.value.trim()||'未命名群聊'};
 paint();name.addEventListener('input',paint,{signal});
 const tabs=make('div','c100-group-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','群聊成员');
 root.prepend(hero,tabs);
 const defs=[['members','已加入',boxes[0]],['candidates','添加成员',boxes[1]]];
 const b=defs.map(([k,label,box],i)=>{
  tag(box,'data-cwn-group-box',k);tag(box,'id','c100-group-'+k);
  const h=nativeHeaders[i];tag(h,'tabindex','-1');
  // In this manager the list body is already shown in the chosen view.
  // Keep the independent, native pop-out button's own direct click handler.
  h.addEventListener('click',e=>e.stopPropagation(),{signal});
  const t=make('button','c100-group-tab',label,tabs);
  t.type='button';t.setAttribute('role','tab');t.setAttribute('aria-controls',box.id);
  t.dataset.cwnGroupTab=k;return t;
 });
 let view='members';
 const positions=new Map();
 function select(i,focus=false){
  const old=b.find(t=>t.getAttribute('aria-selected')==='true');
  positions.set(view,panel.scrollTop);
  view=defs[i][0];root.dataset.cwnGroupPage=view;
  b.forEach((t,k)=>{t.setAttribute('aria-selected',String(k===i));t.tabIndex=k===i?0:-1});
  if(positions.has(view))panel.scrollTop=positions.get(view);
  else panel.scrollTop=0;
  slideMark(old,b[i]);
  if(focus)b[i].focus({preventScroll:true});
 }
 b.forEach((t,i)=>{
  t.addEventListener('click',()=>select(i),{signal});
  t.addEventListener('keydown',e=>{
   let n=['ArrowRight','ArrowLeft'].includes(e.key)?1-i:e.key==='Home'?0:e.key==='End'?1:-1;
   if(n<0)return;e.preventDefault();e.stopPropagation();select(n,true)
  },{signal});
 });
 restore.push(()=>delete root.dataset.cwnGroupPage);
 select(0);
 const releasePager=labelGroupPagination(root,win);
 let seen=root.style.display!=='none',ended=false;
 const watch=new win.MutationObserver(()=>{
  if(root.style.display!=='none')seen=true;
  else if(seen)cleanup();
 });
 watch.observe(root,{attributes:true,attributeFilter:['style']});
 function cleanup(){
  if(ended)return;ended=true;watch.disconnect();life.abort();releasePager();
  for(const f of restore.reverse())f();hero.remove();tabs.remove();
 }
 return cleanup;
}

