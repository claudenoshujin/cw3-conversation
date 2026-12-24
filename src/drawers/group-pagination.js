// Only labels and display formatting. The native paginator owns its state,
// inputs, events and resulting member lists.
export function labelGroupPagination(root,win){
 const names={first:'首页',prev:'上一页',next:'下一页',last:'末页'};
 const hosts=[...root.querySelectorAll('.group_pagination')];
 function sync(host){
  const tally=host.querySelector('.paginationjs-nav');
  const count=tally?.textContent.match(/^(\d+)\s*[-–]\s*(\d+)\s*\.{2}\s*(\d+)$/);
  if(count){
   const [,lo,hi,n]=count;
   tally.setAttribute('data-c101-page-count',n==='0'?'0 条':lo+'–'+hi+' / '+n);
   tally.setAttribute('aria-label',n==='0'?'共 0 条':'第 '+lo+' 到 '+hi+' 条，共 '+n+' 条');
  }
  host.querySelector('.paginationjs-size-changer select')?.setAttribute('aria-label','每页条数');
  for(const [a,name] of Object.entries(names)){
   const li=host.querySelector('.paginationjs-'+a),link=li?.querySelector('a');
   if(!link)continue;
   link.setAttribute('aria-label',name);link.setAttribute('aria-disabled',String(li.classList.contains('disabled')));
  }
 }
 const observers=hosts.map(n=>{
  const obs=new win.MutationObserver(()=>sync(n));obs.observe(n,{childList:true,subtree:true});sync(n);return obs
 });
 return ()=>{
  for(const o of observers)o.disconnect();
  for(const h of hosts)for(const n of h.querySelectorAll('[data-c101-page-count],a,select'))
   for(const k of ['data-c101-page-count','aria-label','aria-disabled'])n.removeAttribute(k);
 }
}

