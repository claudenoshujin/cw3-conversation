// Only labels and display formatting. The native paginator owns its state,
// inputs, events and resulting member lists.
export function labelGroupPagination(root,win){
 const names={first:'首页',prev:'上一页',next:'下一页',last:'末页'},originals=new WeakMap();
 const hosts=[...root.querySelectorAll('#rm_group_members_pagination,#rm_group_add_members_pagination')];
 function label(node,key,value){
  if(!originals.has(node))originals.set(node,new Map());
  const old=originals.get(node);if(!old.has(key))old.set(key,node.getAttribute(key));
  if(node.getAttribute(key)!==value)node.setAttribute(key,value)
 }
 function sync(host){
  const tally=host.querySelector('.paginationjs-nav');
  const count=tally?.textContent.trim().match(/^(\d+)\s*[-–]\s*(\d+)\s*\.{2}\s*(\d+)$/);
  if(count){
   const [,lo,hi,n]=count;
   label(tally,'data-c101-page-count',n==='0'?'0 条':lo+'–'+hi+' / '+n);
   label(tally,'aria-label',n==='0'?'共 0 条':'第 '+lo+' 到 '+hi+' 条，共 '+n+' 条');
  }
  const size=host.querySelector('.paginationjs-size-changer select');
  if(size)label(size,'aria-label','每页条数');
  for(const [a,name] of Object.entries(names)){
   const li=host.querySelector('.paginationjs-'+a),link=li?.querySelector('a');
   if(!link)continue;
   label(link,'aria-label',name);label(link,'aria-disabled',li.classList.contains('disabled')?'true':'false');
  }
 }
 const observers=hosts.map(n=>{
  const obs=new win.MutationObserver(()=>sync(n));obs.observe(n,{childList:true,subtree:true});sync(n);return obs
 });
 return ()=>{
  for(const o of observers)o.disconnect();
  for(const h of hosts)for(const n of h.querySelectorAll('[data-c101-page-count],a,select')){
   for(const [k,v] of originals.get(n)||[])v===null?n.removeAttribute(k):n.setAttribute(k,v)
  }
 }
}

