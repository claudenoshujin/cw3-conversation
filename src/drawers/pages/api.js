import {openBatchModal,batchDeleteProfiles} from '../batch-manager.js';

export function mountApi(kit){
 const {$,doc,win,port,root,go,heading,cols,section,borrow,el,D,btn,more,row,checkbox,resolveButton,registerCleanup}=kit;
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
  let activeBatch=null;
  registerCleanup(()=>activeBatch?.close());
  function openProfileBatch(){
   activeBatch?.close();
   activeBatch=openBatchModal({
    doc,win,title:'批量管理连接配置',subtitle:'勾选不再需要的连接配置并批量删除',
    searchPlaceholder:'搜索配置名称、接口或模型',emptyText:'当前还没有保存的连接配置',
    getItems:()=>{
     const cm=port.context?.()?.extensionSettings?.connectionManager;
     const list=Array.isArray(cm?.profiles)?[...cm.profiles].sort((a,b)=>a.name.localeCompare(b.name)):[];
     return list.map(p=>({
      id:p.id,label:p.name,
      meta:[p.api,p.model].filter(Boolean).join(' · ')||(p.mode==='tc'?'文本补全':'聊天补全'),
      searchText:[p.name,p.api,p.model,p.preset].filter(Boolean).join(' '),
      badge:p.id===cm?.selectedProfile?'当前':'',
      badgeTone:p.id===cm?.selectedProfile?'on':'',
     }));
    },
    actions:[
     {
      id:'delete',label:'删除',busyLabel:'删除中…',icon:'erase',danger:true,
      run:async picked=>{await batchDeleteProfiles({doc,win,port,ids:picked.map(x=>x.id)});},
     },
    ],
    onDone:()=>{activeBatch=null;},
   });
  }
  more(opts,'配置操作',()=>[[details.classList.contains('hidden')?'查看详情':'收起详情','view_connection_profile','list'],['新建配置','create_connection_profile','plus'],['编辑配置','edit_connection_profile','edit'],['重新载入','reload_connection_profile','redo'],['批量管理配置',openProfileBatch,'list'],null,['删除配置','delete_connection_profile','erase',true]]);
 }else{el('small','','连接管理器未启用',opts);btn(opts,'管理扩展',()=>go('extensions'),'r6flat')}
 const options=section(R,'连接选项');checkbox(options,'自动连接上次的服务器','auto-connect-checkbox');
 borrow(row(options,'API 密钥','','c113-api-secret-row'),'viewSecrets');
}
