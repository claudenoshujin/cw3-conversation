import * as hostExtensions from '/scripts/extensions.js';
export { hostExtensions };

const formalRepo = /^(?:https?:\/\/github\.com\/|git@github\.com:)claudenoshujin\/claude-web(?:\.git)?\/?$/i;

// The host resolves manifests and disabledExtensions before injecting extension
// entry modules. Ask that same registry, not the order of DOM initializers.
export function formalOwnsInterface() {
  const off=hostExtensions.extension_settings.disabledExtensions;
  return hostExtensions.extensionNames.some(name=>{
    if(off.includes(name))return false;
    // ST 1.14.0 没有公开清单查询接口，只能按正式版目录识别。
    if(!hostExtensions.getExtensionManifest)return /(?:^|\/)claude-web$/i.test(name);
    const manifest=hostExtensions.getExtensionManifest(name);
    return manifest&&/^2\./.test(manifest.version)&&(/(?:^|\/)claude-web$/i.test(name)||formalRepo.test(manifest.homePage));
  });
}

export function explainFormalPriority(doc) {
  const line=doc.createElement('p');
  line.className='notes';
  line.textContent='检测到 Claude Web 2.0 和 3.0 都已启用，目前只运行 2.0。要切换到 3.0，请在「管理扩展」停用 2.0 后刷新。';
  doc.getElementById('extensions_settings').prepend(line);
}
