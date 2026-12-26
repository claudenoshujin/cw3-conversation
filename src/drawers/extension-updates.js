const TIMEOUT=60*1000; // 和酒馆自带的批量更新一致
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

/** 同时更新全部第三方扩展，单个失败不影响其他，最后合并提示结果。 */
export async function updateAll(host,items){
 if(running)return;
 running=true;
 const {toastr}=host.win,waiting=toastr.info('正在更新全部扩展，完成后会显示结果。');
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
 else if(current.length===items.length)toastr.success('全部扩展已是最新版本。');
 if(forbidden.length)toastr.warning('只有管理员可以更新这 '+list(forbidden));
 if(failed.length)toastr.error('未能更新 '+list(failed)+'请检查网络和安装方式后重试。');
}
