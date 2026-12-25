export function mountApi(kit){
 const {$,win,root,go,heading,cols,section,borrow,el,D,btn,more,row,checkbox,resolveButton,registerCleanup}=kit;
 // Keep the complete native provider subtree intact. This preserves native
 // form ownership, conditional data-source/data-type branches, and handlers.
 const main=$('main_api'),stock=main.closest('#main-API-selector-block').parentElement;
 heading('API 连接');
 const [L,R]=cols(root,'c113-api-grid');
 const connection=section(L,'接口与模型','c113-api-source');
 // 节点一挪动，酒馆的 i18n 就会把状态文字重译回“未连接”；等它译完（两轮微任务后）写回原文。
 const keepStatus=()=>{
  const saved=[...stock.querySelectorAll('.online_status_text')].map(n=>[n,n.textContent]);
  queueMicrotask(()=>queueMicrotask(()=>{for(const [n,text] of saved)n.textContent=text}));
 };
 keepStatus();registerCleanup(keepStatus);
 borrow(connection,stock);
 stock.classList.add('c113-api-host');registerCleanup(()=>stock.classList.remove('c113-api-host'));
 function currentLabel(){
  const source=main.value==='openai'?$('chat_completion_source'):main.value==='textgenerationwebui'?$('textgen_type'):main;
  return source.selectedOptions[0]?.textContent.trim()||'';
 }
 const summary=el('span','c113-api-provider','',connection.previousElementSibling);
 const paint=()=>{summary.textContent=currentLabel()};
 paint();
 const sources=win.jQuery('#main_api,#chat_completion_source,#textgen_type').on('change.cw3Api113',paint);
 registerCleanup(()=>sources.off('change.cw3Api113'));
 const profiles=section(R,'连接配置');const opts=D(profiles,'r6flex r6padded c113-api-profiles');
 if($('connection_profiles')){
  borrow(opts,'connection_profiles');resolveButton(opts,'update_connection_profile','保存');
  // 酒馆把详情写进这块区域，用 hidden 类表示收起。
  const details=$('connection_profile_details_content');borrow(profiles,details);
  more(opts,'配置操作',()=>[[details.classList.contains('hidden')?'查看详情':'收起详情','view_connection_profile','list'],['新建配置','create_connection_profile','plus'],['编辑配置','edit_connection_profile','edit'],['重新载入','reload_connection_profile','redo'],null,['删除配置','delete_connection_profile','erase',true]]);
 }else{el('small','','连接管理器未启用',opts);btn(opts,'管理扩展',()=>go('extensions'),'r6flat')}
 const options=section(R,'连接选项');checkbox(options,'自动连接上次的服务器','auto-connect-checkbox');
 borrow(row(options,'API 密钥','','c113-api-secret-row'),'viewSecrets');
}
