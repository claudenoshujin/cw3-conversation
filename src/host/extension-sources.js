export const nativeExtensionLabels={assets:'扩展和资源下载',attachments:'资料库','connection-manager':'连接配置','quick-reply':'快速回复',regex:'正则',translate:'聊天翻译',memory:'摘要',caption:'图片描述',vectors:'向量存储',expressions:'角色表情','stable-diffusion':'图像生成',gallery:'图片库','token-counter':'Token 计数',tts:'语音合成',workbench:'工作台','memory-graph':'记忆图谱',orchestrator:'多 Agent 编排','card-app':'角色卡应用','search-tools':'搜索工具','hook-order':'钩子顺序'};
// Map only exact host anchors. An installed extension is never located by a
// loose title/prefix, nor allowed to claim another extension's settings node.
const sources={
 'assets':'assets_container',
 'caption':'caption_container',
 'expressions':'expressions_container',
 'memory':'memory_settings',
 'quick-reply':'qr--settings',
 'regex':'regex_container',
 'stable-diffusion':'sd_container',
 'translate':'translation_container',
 'tts':'tts_settings',
 'vectors':'vectors_container',
 'memory-graph':'memory_graph_settings',
 'orchestrator':'orchestrator_settings',
 'card-app':'card_app_settings',
 'search-tools':'search_tools_settings',
 'hook-order':'hook_order_settings',
 'third-party/JS-Slash-Runner':'tavern_helper',
 'third-party/Extension-TypingIndicator':'typing_indicator_container',
 'third-party/ST-BaiBai-Tools':'bai_bai_toolkit_container',
 'third-party/QR':'qr-assistant-settings',
 'third-party/SillyTavern-Auto-Rewrite':'auto-rewrite-settings-entry',
};
const jumps={
 'connection-manager':['connection_profiles','打开连接配置','api'],
 'attachments':['manageAttachments','打开资料库',null],
};
const token=s=>s.trim().toLocaleLowerCase();
function candidateNode(n){
 if(n.matches('.inline-drawer-content'))return n.closest('.inline-drawer');
 return n.matches('details,.inline-drawer')||n.querySelector('.inline-drawer-toggle,details,input:not([type=hidden]),select,textarea,button,[role=button],iframe')?n:null;
}
// A single synchronous catalog pass shares the two native settings trees.
// Never keep this snapshot across navigation, plugin mounting or a DOM loan.
function settingsIndex(panel){
 const mounts=[...panel.querySelectorAll('#extensions_settings,#extensions_settings2')];
 const collect=selector=>mounts.flatMap(m=>[...m.querySelectorAll(selector)]);
 const anchors=Object.entries(sources).flatMap(([name,ref])=>collect('#'+ref).map(node=>({name,node})));
 return {mounts,anchors,toggles:collect('.inline-drawer-toggle')};
}
export function resolveExtensionSource(doc,panel,item,{anchors,toggles}=settingsIndex(panel)) {
 const {id}=item,anchor=anchors.find(({name})=>name===id)?.node,node=anchor&&candidateNode(anchor);
 if(node)return {node};
 // This plugin mounts its own modal outside the extension drawer. Its
 // menu shortcut loads later and can be absent when the host menu is hidden.
 if(id==='third-party/st-chatu8'&&doc.getElementById('ch-settings-modal')&&
    typeof doc.defaultView.showChatuSettingsPanel==='function'){
   return {openChatu:true};
 }
 if(id==='workbench'&&(doc.getElementById('workbench_topbar_drawer')||doc.getElementById('luker_workbench_wand_item')||typeof doc.defaultView?.Luker?.getContext?.()?.getExtensionApi==='function')){
   return {openWorkbench:true};
 }
 const route=jumps[id];
 if(route)return {route};
 // Unattributed title matches may only be revealed explicitly in the native
 // screen, never leased or interpreted as this extension's settings.
 if(item.third&&item.sourceNameUnique){
  const fallback=toggles.filter(n=>!anchors.some(({node})=>node.contains(n)||n.contains(node))&&token(n.querySelector('strong')?.textContent||n.textContent)===token(item.sourceName));
  if(fallback.length===1)return {native:fallback[0]};
 }
 return {};
}
export function nativeStandaloneComponents(doc,panel,items){
 const index=settingsIndex(panel);
 const taken=items.flatMap(item=>{const source=resolveExtensionSource(doc,panel,item,index);return source.node||source.native||[]});
 return index.mounts.flatMap(m=>[...m.children]).flatMap(n=>{
  if(taken.some(x=>n.contains(x))||!candidateNode(n))return [];
  // Native placeholders that aren't associated with a discovered manifest
  // are still reachable, but not represented as installed third-party plugins.
  const toggle=n.querySelector('.inline-drawer-toggle,summary,.lns-title');
  const label=toggle?.querySelector('strong')?.textContent.trim()||toggle?.textContent.trim()||n.getAttribute('aria-label');
  return label?[{id:'host-component:'+n.id,label,node:n,component:true,aliases:[]}]:[];
 });
}
