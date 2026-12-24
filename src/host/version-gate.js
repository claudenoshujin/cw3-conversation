import * as hostExtensions from '/scripts/extensions.js';
export { hostExtensions };

const formalRepo = /^(?:https?:\/\/github\.com\/|git@github\.com:)claudenoshujin\/claude-web(?:\.git)?\/?$/i;

// The host resolves manifests and disabledExtensions before injecting extension
// entry modules. Ask that same registry, not the order of DOM initializers.
export function formalOwnsInterface(doc) {
  if (doc.documentElement.getAttribute('data-claude-enabled') === 'on') return true;
  const extensions=Array.isArray(hostExtensions.extensionNames)?hostExtensions.extensionNames:[];
  const off=new Set(hostExtensions.extension_settings?.disabledExtensions||[]);
  return extensions.some(name=>{
    if(off.has(name))return false;
    let manifest;
    try{manifest=hostExtensions.getExtensionManifest?.(name)}catch{}
    if(manifest){
      return /^2\./.test(String(manifest.version))&&(
        /(?:^|\/)claude-web$/i.test(name)||formalRepo.test(String(manifest.homePage||''))
      );
    }
    // Older host forks expose the catalog but not manifest reads. Be specific
    // to the standard 2.x folder, never to arbitrary extension display text.
    return /(?:^|\/)claude-web$/i.test(name);
  });
}

export function explainFormalPriority(doc) {
  const panel=doc.getElementById('extensions_settings')??doc.querySelector('#extensions-settings-button .drawer-content');
  if(!panel||doc.getElementById('c104-formal-priority'))return;
  const line=doc.createElement('p');
  line.id='c104-formal-priority';
  line.className='notes';
  line.textContent='检测到 Claude Web 2.0 和 3.0 都已启用，目前只运行 2.0。要切换到 3.0，请在「管理扩展」停用 2.0 后刷新。';
  panel.prepend(line);
}

