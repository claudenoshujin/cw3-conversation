export function mountApi(kit){
 const {$,win,root,go,openNative,heading,cols,section,borrow,el,D,on,btn,more,row,checkbox,resolveButton,registerCleanup}=kit;
 // Keep the complete native provider subtree intact. This preserves native
 // form ownership, conditional data-source/data-type branches, and handlers.
 const main=$('main_api'),stock=main?.closest('#main-API-selector-block')?.parentElement;
 if(!main||!stock){openNative();return {}}
 heading('API 连接','选择服务、模型与连接配置');
 const [L,R]=cols(root,'c113-api-grid');
 const connection=section(L,'接口与模型','c113-api-source');
 // 节点一挪动，酒馆的 i18n 就会把状态文字重译回“未连接”；等它译完（两轮微任务后）写回原文。
 const keepStatus=()=>{
  const saved=[...stock.querySelectorAll('.online_status_text')].map(n=>[n,n.textContent]);
  queueMicrotask(()=>queueMicrotask(()=>{for(const [n,text] of saved)n.textContent=text}));
 };
 keepStatus();registerCleanup(keepStatus);
 const lease=borrow(connection,stock);
 lease.classList.add('c113-api-host');registerCleanup(()=>lease.classList.remove('c113-api-host'));
 function currentLabel(){
  const source=main.value==='openai'?$('chat_completion_source'):main.value==='textgenerationwebui'?$('textgen_type'):main;
  return source?.selectedOptions[0]?.textContent.trim()||'';
 }
 const summary=el('span','c113-api-provider','',connection.previousElementSibling);
 const paint=()=>{summary.textContent=currentLabel();lease.dataset.c113Api=main.value};
 paint();registerCleanup(()=>delete lease.dataset.c113Api);
 for(const select of [main,$('chat_completion_source'),$('textgen_type')].filter(Boolean)){
  on(select,'change',paint);
  const q=win.jQuery?.(select);if(q){q.on('change.cw3Api113',paint);registerCleanup(()=>q.off('change.cw3Api113',paint))}
 }
 const profiles=section(R,'连接配置');const opts=D(profiles,'r6flex r6padded c113-api-profiles');
 if($('connection_profiles')){
  borrow(opts,'connection_profiles');resolveButton(opts,'update_connection_profile','保存');
  more(opts,'配置操作',[['查看详情','view_connection_profile'],['新建配置','create_connection_profile'],['编辑配置','edit_connection_profile'],['重新载入','reload_connection_profile'],['删除配置','delete_connection_profile']].filter(([,id])=>$(id)));
 }else{el('small','','连接管理器未启用',opts);btn(opts,'管理扩展',()=>go('extensions'),'r6flat')}
 const options=section(R,'连接选项');checkbox(options,'自动连接上次的服务器','auto-connect-checkbox');
 const secrets=$('viewSecrets');if(secrets)borrow(row(options,'API 密钥','','c113-api-secret-row'),secrets);
 return {};
}
