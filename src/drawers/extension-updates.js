const TIMEOUT=60*1000; // 和酒馆自带的批量更新一致
const HOOK_TIMEOUT=5000;
let running=false;
export const updatingAll=()=>running;

/** 更新一个第三方扩展，返回 updated、current（已是最新）或 forbidden（没有权限），其余情况抛错。 */
export async function requestUpdate({win,port,isGlobal},{id,manifest},signal){
 const response=await win.fetch('/api/extensions/update',{
  method:'POST',headers:port.context().getRequestHeaders(),signal,
  body:JSON.stringify({extensionName:id.slice('third-party'.length),global:isGlobal(id)})
 });
 if(response.status===403)return 'forbidden';
 if(!response.ok)throw Error('HTTP '+response.status);
 const data=await response.json();
 if(typeof data.isUpToDate!=='boolean')throw Error('Invalid update result');
 if(data.isUpToDate)return 'current';
 await port.runExtensionUpdateHook(id,manifest);
 return 'updated';
}

/** 同时更新全部或所选第三方扩展，单个失败不影响其他，最后合并提示结果。 */
export async function updateAll(host,items,{scope='all'}={}){
 if(running||!items.length)return;
 running=true;
 const {toastr}=host.win;
 const waitingMsg=scope==='selected'
  ?'正在更新所选 '+items.length+' 个扩展，完成后会显示结果。'
  :'正在更新全部扩展，完成后会显示结果。';
 const waiting=toastr.info(waitingMsg);
 const names={updated:[],current:[],forbidden:[],failed:[]};
 try{
  await Promise.all(items.map(async item=>{
   let result='failed';
   try{result=await requestUpdate(host,item,AbortSignal.timeout(TIMEOUT))}
   catch(error){console.warn('[CW] 更新失败',item.id,error)}
   names[result].push(item.label);
  }));
 }finally{running=false;toastr.clear(waiting)}
 const {updated,current,forbidden,failed}=names,list=group=>group.length+' 个扩展：'+group.join('、')+'。';
 if(updated.length)toastr.success('已更新 '+list(updated)+'刷新页面后生效。');
 else if(current.length===items.length)toastr.success(scope==='selected'?'所选扩展均已是最新版本。':'全部扩展已是最新版本。');
 if(forbidden.length)toastr.warning('只有管理员可以更新这 '+list(forbidden));
 if(failed.length)toastr.error('未能更新 '+list(failed)+'请检查网络和安装方式后重试。');
}

async function runDeleteHook(port,id,manifest){
 const hook=manifest?.hooks?.delete;
 if(!hook||!manifest?.js||!port?.importHostModule)return;
 let timer;
 try{
  const mod=await port.importHostModule('scripts/extensions/'+id+'/'+manifest.js);
  if(typeof mod?.[hook]==='function'){
   await Promise.race([mod[hook](),new Promise(done=>{timer=setTimeout(done,HOOK_TIMEOUT)})]);
  }
 }catch(error){
  console.warn('[CW] 扩展卸载钩子出错',id,error);
 }finally{clearTimeout(timer)}
}

/** 批量卸载第三方扩展：依次调用删除接口并保存设置，完成后只刷新一次页面。 */
export async function uninstallExtensions(host,items,{reloadDelay=1000}={}){
 const names={deleted:[],forbidden:[],failed:[]};
 if(!items.length)return names;
 const {win,port,isGlobal}=host;
 for(const item of items){
  await runDeleteHook(port,item.id,item.manifest);
  try{
   const response=await win.fetch('/api/extensions/delete',{
    method:'POST',headers:port.context().getRequestHeaders(),
    body:JSON.stringify({extensionName:item.id.slice('third-party'.length),global:isGlobal(item.id)}),
   });
   if(response.status===403)names.forbidden.push(item.label);
   else if(response.ok)names.deleted.push(item.label);
   else names.failed.push(item.label);
  }catch(error){
   console.warn('[CW] 卸载扩展失败',item.id,error);
   names.failed.push(item.label);
  }
 }
 try{
  const native=port.importHostModule?await port.importHostModule('script.js'):null;
  if(typeof native?.saveSettings==='function')await native.saveSettings();
  else port.context?.()?.saveSettingsDebounced?.();
 }catch{
  port.context?.()?.saveSettingsDebounced?.();
 }
 const {toastr}=win,list=group=>group.length+' 个扩展：'+group.join('、')+'。';
 if(names.deleted.length){
  toastr?.success('已卸载 '+list(names.deleted)+'即将重新加载页面。');
  win.setTimeout(()=>win.location.reload(),reloadDelay);
 }
 if(names.forbidden.length)toastr?.warning('只有管理员可以卸载这 '+list(names.forbidden));
 if(names.failed.length)toastr?.error('未能卸载 '+list(names.failed)+'请检查权限或重试。');
 return names;
}
