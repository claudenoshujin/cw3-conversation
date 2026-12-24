export const nativeExtensionLabels={assets:'扩展和资源下载',attachments:'资料库','connection-manager':'连接配置','quick-reply':'快速回复',regex:'正则',translate:'聊天翻译',memory:'摘要',caption:'图片描述',vectors:'向量存储',expressions:'角色表情','stable-diffusion':'图像生成',gallery:'图片库','token-counter':'Token 计数',tts:'语音合成'};
// Map only exact host anchors. An installed extension is never located by a
// loose title/prefix, nor allowed to claim another extension's settings node.
const sources={
 'assets':['assets_container'],
 'caption':['caption_container'],
 'expressions':['expressions_container'],
 'memory':['memory_settings','summarize_container'],
 'quick-reply':['qr--settings'],
 'regex':['regex_container'],
 'stable-diffusion':['sd_container'],
 'translate':['translation_container'],
 'tts':['tts_settings','tts_container'],
 'vectors':['vectors_container'],
 'third-party/JS-Slash-Runner':['tavern_helper','tavern-helper-settings','js-runner-settings'],
 'third-party/Extension-TypingIndicator':['typing_indicator_container'],
 'third-party/ST-BaiBai-Tools':['bai_bai_toolkit_container'],
 'third-party/QR':['qr-assistant-settings','qr_assistant_settings'],
};
const jumps={
 'connection-manager':['connection_profiles','打开连接配置','api'],
 'attachments':['manageAttachments','打开资料库',null],
};
const groupIds=['extensions_settings','extensions_settings2'];
const token=s=>String(s||'').trim().toLocaleLowerCase();
function roots(doc,panel){
 return groupIds.map(x=>doc.getElementById(x)).filter(n=>n&&panel.contains(n));
}
function candidateNode(n){
 if(!n?.childElementCount||n.matches('script,style,template'))return null;
 if(n.matches('.inline-drawer-content'))return n.closest('.inline-drawer')||n;
 if(n.matches('details,.inline-drawer')||n.querySelector('.inline-drawer-toggle,details,input:not([type=hidden]),select,textarea,button,[role=button],iframe'))return n;
 if(n.shadowRoot)return n;
 return null;
}
// A single synchronous catalog pass shares the two native settings trees.
// Never keep this snapshot across navigation, plugin mounting or a DOM loan.
function settingsIndex(doc,panel){
 const mounts=roots(doc,panel);
 const inMount=n=>n&&mounts.some(m=>m!==n&&m.contains(n));
 const anchors=Object.entries(sources).flatMap(([name,refs])=>
  refs.map(ref=>doc.getElementById(ref)).filter(inMount).map(node=>({name,node})));
 const collect=selector=>mounts.flatMap(m=>Array.from(m.querySelectorAll(selector)));
 const owners=collect('[data-extension-id],[data-extension-name]');
 let buttons;
 return {mounts,inMount,anchors,owners,toggles:()=>buttons??=collect('.inline-drawer-toggle')};
}
export function resolveExtensionSource(doc,panel,item,index=settingsIndex(doc,panel)) {
 const id=item.id,key=id.split('/').at(-1);
 const {inMount,anchors,owners,toggles}=index;
 const ownerOf=n=>n?.dataset.extensionId||n?.dataset.extensionName;
 const matchesOwner=owner=>owner===id||(!item.third&&owner===key);
 const belongsElsewhere=n=>{
  const marker=n.closest('[data-extension-id],[data-extension-name]');
  return (marker&&!matchesOwner(ownerOf(marker)))||anchors.some(({name,node})=>name!==id&&(node===n||node.contains(n)||n.contains(node)));
 };
 const explicit=owners.filter(n=>matchesOwner(ownerOf(n))&&!belongsElsewhere(n)&&candidateNode(n));
 if(explicit.length===1)return {node:candidateNode(explicit[0])};
 if(explicit.length>1)return {};
 // A third-party manifest's basename is never a native settings anchor.
 // E.g. third-party/regex may exist alongside the built-in #regex_container.
 const known=sources[id]||[];
 const named=[id+'_settings',id+'-settings',id+'_container'];
 for(const ref of [...named,...known]){
  const n=doc.getElementById(ref);
  if(inMount(n)&&!belongsElsewhere(n)&&candidateNode(n))return {node:candidateNode(n)};
 }
 // This plugin mounts its own modal outside the extension drawer. Its
 // menu shortcut loads later and can be absent when the host menu is hidden.
 if(id==='third-party/st-chatu8'&&doc.getElementById('ch-settings-modal')&&
    typeof doc.defaultView.showChatuSettingsPanel==='function'){
   return {openChatu:true};
 }
 const route=jumps[id];
 if(route&&doc.getElementById(route[0]))return {route};
 // Unattributed title matches may only be revealed explicitly in the native
 // screen, never leased or interpreted as this extension's settings.
 if(item.third&&item.sourceName&&item.sourceNameUnique===true){
  const fallback=toggles().filter(n=>!belongsElsewhere(n)&&token(n.querySelector('strong')?.textContent||n.textContent)===token(item.sourceName));
  if(fallback.length===1)return {native:fallback[0]};
 }
 return {};
}
export function nativeStandaloneComponents(doc,panel,items){
 const index=settingsIndex(doc,panel);
 const taken=new Set(items.flatMap(item=>{const source=resolveExtensionSource(doc,panel,item,index);return source.node||source.native||[]}));
 return index.mounts.flatMap(m=>[...m.children]).flatMap(n=>{
  if([...taken].some(x=>x===n||n.contains(x))||!candidateNode(n))return [];
  // Native placeholders that aren't associated with a discovered manifest
  // are still reachable, but not represented as installed third-party plugins.
  const toggle=n.querySelector('.inline-drawer-toggle,summary');
  const label=toggle?.querySelector('strong')?.textContent.trim()||toggle?.textContent.trim()||n.getAttribute('aria-label');
  return label?[{id:'host-component:'+n.id,label,node:n,component:true,aliases:[]}]:[];
 });
}
