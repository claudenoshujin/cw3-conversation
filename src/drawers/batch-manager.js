import {icons} from '../core/ui-icons.js';

const HTML_MAP={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
export const escapeHtml=text=>String(text??'').replace(/[&<>"']/g,ch=>HTML_MAP[ch]);

export function formatNamePreview(names,max=5){
 const list=names.filter(Boolean).map(n=>'「'+escapeHtml(n)+'」');
 if(!list.length)return '';
 if(list.length<=max)return list.join('、');
 return list.slice(0,max).join('、')+' 等共 '+list.length+' 项';
}

export function sanitizeFilename(name){
 const clean=String(name??'').replace(/[\\/:*?"<>|\u0000-\u001f]+/g,'_').trim();
 return clean||'export';
}

export function downloadJson(doc,win,filename,data){
 const safe=filename.endsWith('.json')?sanitizeFilename(filename.slice(0,-5))+'.json':sanitizeFilename(filename)+'.json';
 const text=typeof data==='string'?data:JSON.stringify(data,null,4);
 const blob=new win.Blob([text],{type:'application/json'});
 const url=win.URL.createObjectURL(blob);
 const link=doc.createElement('a');
 link.href=url;link.download=safe;
 doc.body.append(link);link.click();link.remove();
 win.setTimeout(()=>win.URL.revokeObjectURL(url),1000);
 return safe;
}

export async function confirmBatch(port,win,{title,message,okText='确认',cancelText='取消',danger=false}){
 if(port?.importHostModule){
  try{
   const {Popup,POPUP_RESULT}=await port.importHostModule('scripts/popup.js');
   const opts={okButton:okText,cancelButton:cancelText};
   if(danger)opts.onOpen=popup=>{popup.okButton?.setAttribute('data-cwn-destructive','');};
   return await Popup.show.confirm(title,message,opts)===POPUP_RESULT.AFFIRMATIVE;
  }catch{/* fallback to native confirm */}
 }
 const plain=String(message??'').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'');
 return Boolean(win.confirm(plain?title+'\n\n'+plain:title));
}

export function applyRangeSelect({visibleIds,selected,anchorId,targetId,checked,shiftKey}){
 if(shiftKey&&anchorId!=null){
  const from=visibleIds.indexOf(anchorId),to=visibleIds.indexOf(targetId);
  if(from>=0&&to>=0){
   const [start,end]=from<=to?[from,to]:[to,from];
   for(let i=start;i<=end;i++){
    if(checked)selected.add(visibleIds[i]);else selected.delete(visibleIds[i]);
   }
   return targetId;
  }
 }
 if(checked)selected.add(targetId);else selected.delete(targetId);
 return targetId;
}

/** 行内批量操作栏（世界书 / 扩展列表共用）。 */
export function createBatchBar({doc,actions,onToggleAll,onExit}){
 const bar=doc.createElement('div');bar.className='cwn-batch-bar';
 const meta=doc.createElement('div');meta.className='cwn-batch-bar-meta';
 const allLabel=doc.createElement('label');allLabel.className='cwn-batch-all-label';
 const allCheck=doc.createElement('input');allCheck.type='checkbox';allCheck.className='cwn-batch-check cwn-batch-toggle-all';
 const allText=doc.createElement('span');allText.textContent='全选';
 allLabel.append(allCheck,allText);
 const countEl=doc.createElement('span');countEl.className='cwn-batch-count';countEl.textContent='已选 0 项';
 meta.append(allLabel,countEl);

 const actWrap=doc.createElement('div');actWrap.className='cwn-batch-bar-actions';
 const buttons=new Map();
 for(const action of actions){
  const b=doc.createElement('button');b.type='button';
  b.className='cwn-batch-btn'+(action.danger?' cwn-batch-danger':'');
  b.dataset.batchAction=action.id;
  b.textContent=action.label;
  b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();action.run()});
  actWrap.append(b);buttons.set(action.id,{btn:b,action});
 }
 const doneBtn=doc.createElement('button');doneBtn.type='button';
 doneBtn.className='cwn-batch-btn cwn-batch-done';doneBtn.textContent='完成';
 doneBtn.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();onExit()});

 allCheck.addEventListener('change',()=>onToggleAll(allCheck.checked));
 bar.append(meta,actWrap,doneBtn);

 function sync({selectedCount,visibleCount,allVisibleSelected,someVisibleSelected,busy=false,activeId=null,actionStates={}}){
  allCheck.disabled=busy||visibleCount===0;
  allCheck.checked=visibleCount>0&&allVisibleSelected;
  allCheck.indeterminate=someVisibleSelected&&!allVisibleSelected;
  countEl.textContent='已选 '+selectedCount+' 项';
  doneBtn.disabled=busy;
  for(const [id,{btn:b,action}] of buttons){
   const state=actionStates[id]||{};
   b.disabled=busy||Boolean(state.disabled);
   b.textContent=busy&&activeId===id?(action.busyLabel||'处理中…'):(state.label||action.label);
   if(state.title)b.title=state.title;else b.removeAttribute('title');
  }
 }
 return {el:bar,allCheck,countEl,doneBtn,buttons,sync};
}

/** 批量管理弹窗（预设 / API 连接配置共用）。 */
export function openBatchModal({doc,win,title,subtitle='',searchPlaceholder='搜索',emptyText='暂无可管理的项目',getItems,actions,onDone}){
 const restoreFocus=doc.activeElement;
 const dialog=doc.createElement('dialog');dialog.className='cwn-batch-dialog';
 const titleId='cwn-batch-title-'+Math.random().toString(36).slice(2,8);
 dialog.setAttribute('aria-labelledby',titleId);

 // 阻止按下事件冒泡到酒馆，避免底层设置抽屉误关。
 for(const ev of ['mousedown','touchstart'])dialog.addEventListener(ev,e=>e.stopPropagation(),{passive:true});

 const head=doc.createElement('div');head.className='cwn-batch-head';
 const titleWrap=doc.createElement('div');titleWrap.className='cwn-batch-title-wrap';
 const titleRow=doc.createElement('div');titleRow.className='cwn-batch-title-row';
 const h2=doc.createElement('h2');h2.id=titleId;h2.textContent=title;
 const totalEl=doc.createElement('span');totalEl.className='cwn-batch-total';
 titleRow.append(h2,totalEl);titleWrap.append(titleRow);
 if(subtitle){const sub=doc.createElement('p');sub.className='cwn-batch-sub';sub.textContent=subtitle;titleWrap.append(sub)}
 const closeBtn=doc.createElement('button');closeBtn.type='button';closeBtn.className='cwn-batch-close';
 closeBtn.innerHTML=icons.close;closeBtn.setAttribute('aria-label','关闭');
 head.append(titleWrap,closeBtn);

 const tools=doc.createElement('div');tools.className='cwn-batch-tools';
 const searchWrap=doc.createElement('div');searchWrap.className='cwn-batch-search-wrap';
 searchWrap.innerHTML=icons.search;
 const searchInput=doc.createElement('input');searchInput.type='search';
 searchInput.placeholder=searchPlaceholder;searchInput.setAttribute('aria-label',searchPlaceholder);
 searchWrap.append(searchInput);

 const selectRow=doc.createElement('div');selectRow.className='cwn-batch-select-row';
 const allLabel=doc.createElement('label');allLabel.className='cwn-batch-all-label';
 const allCheck=doc.createElement('input');allCheck.type='checkbox';allCheck.className='cwn-batch-check cwn-batch-toggle-all';
 const allSpan=doc.createElement('span');allSpan.textContent='全选';
 allLabel.append(allCheck,allSpan);
 const countEl=doc.createElement('span');countEl.className='cwn-batch-count';
 selectRow.append(allLabel,countEl);
 tools.append(searchWrap,selectRow);

 const listEl=doc.createElement('div');listEl.className='cwn-batch-list';

 const footer=doc.createElement('div');footer.className='cwn-batch-footer';
 const hintEl=doc.createElement('span');hintEl.className='cwn-batch-hint';
 const actWrap=doc.createElement('div');actWrap.className='cwn-batch-actions';
 const actionButtons=new Map();
 for(const action of actions){
  const b=doc.createElement('button');b.type='button';
  b.className='cwn-batch-btn'+(action.danger?' cwn-batch-danger':'');
  b.dataset.batchAction=action.id;
  if(action.icon&&icons[action.icon]){
   const ic=doc.createElement('span');ic.innerHTML=icons[action.icon];
   const lbl=doc.createElement('span');lbl.textContent=action.label;
   b.append(ic,lbl);
  }else b.textContent=action.label;
  actWrap.append(b);actionButtons.set(action.id,{btn:b,action});
 }
 const doneBtn=doc.createElement('button');doneBtn.type='button';
 doneBtn.className='cwn-batch-btn cwn-batch-done';doneBtn.textContent='完成';
 actWrap.append(doneBtn);
 footer.append(hintEl,actWrap);

 dialog.append(head,tools,listEl,footer);

 const selected=new Set();
 let allItems=[],visibleItems=[],busy=false,activeAction=null,anchorId=null,composing=false,pendingShift=false,closed=false;

 function close(){
  if(closed||busy)return;
  closed=true;
  if(typeof dialog.close==='function'&&dialog.open)dialog.close();
  else{dialog.removeAttribute('open');dialog.remove();}
  onDone?.();
  restoreFocus?.focus?.({preventScroll:true});
 }

 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 dialog.addEventListener('close',()=>{
  closed=true;dialog.remove();onDone?.();
  restoreFocus?.focus?.({preventScroll:true});
 });
 dialog.addEventListener('click',e=>{
  e.stopPropagation();
  if(e.target!==dialog||busy)return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
 });
 closeBtn.addEventListener('click',close);
 doneBtn.addEventListener('click',close);

 function selectableVisible(){return visibleItems.filter(it=>!it.disabled)}
 function selectedItems(){return allItems.filter(it=>!it.disabled&&selected.has(it.id))}

 function setActionLabel(btn,text){
  const span=btn.querySelector('span:last-child');
  if(span&&btn.children.length>1)span.textContent=text;else btn.textContent=text;
 }

 function syncControls(){
  const visSel=selectableVisible();
  const selInVis=visSel.filter(it=>selected.has(it.id)).length;
  allCheck.disabled=busy||visSel.length===0;
  allCheck.checked=visSel.length>0&&selInVis===visSel.length;
  allCheck.indeterminate=selInVis>0&&selInVis<visSel.length;
  totalEl.textContent='共 '+allItems.length+' 项';
  countEl.textContent='已选 '+selected.size+' 项';
  closeBtn.disabled=busy;doneBtn.disabled=busy;searchInput.disabled=busy;

  const picked=selectedItems();
  let footerHint='';
  for(const [id,{btn,action}] of actionButtons){
   const disabled=busy||(action.disabled?Boolean(action.disabled(picked,allItems)):picked.length===0);
   btn.disabled=disabled;
   setActionLabel(btn,busy&&activeAction===id?(action.busyLabel||'处理中…'):action.label);
   if(!footerHint&&action.hint){
    const h=action.hint(picked,allItems);
    if(h)footerHint=h;
   }
  }
  hintEl.textContent=footerHint;
  for(const row of listEl.querySelectorAll('.cwn-batch-item')){
   const id=row.dataset.batchId,item=allItems.find(x=>x.id===id);
   const cb=row.querySelector('input.cwn-batch-check');
   const isSel=selected.has(id);
   row.dataset.selected=String(isSel);
   if(cb){cb.checked=isSel;cb.disabled=busy||Boolean(item?.disabled)}
  }
 }

 function renderList(){
  const needle=searchInput.value.trim().toLocaleLowerCase();
  visibleItems=allItems.filter(it=>{
   if(!needle)return true;
   const hay=(it.searchText||[it.label,it.meta].filter(Boolean).join(' ')).toLocaleLowerCase();
   return hay.includes(needle);
  });
  listEl.replaceChildren();
  if(!visibleItems.length){
   const empty=doc.createElement('p');empty.className='cwn-batch-empty';
   empty.textContent=allItems.length?'没有匹配的项目':emptyText;
   listEl.append(empty);
   syncControls();
   return;
  }
  const visIds=selectableVisible().map(it=>it.id);
  for(const item of visibleItems){
   const row=doc.createElement('label');row.className='cwn-batch-item';
   row.dataset.batchId=item.id;
   row.dataset.selected=String(selected.has(item.id));
   if(item.disabled)row.dataset.disabled='true';
   const cb=doc.createElement('input');cb.type='checkbox';cb.className='cwn-batch-check';
   cb.checked=selected.has(item.id);cb.disabled=busy||Boolean(item.disabled);
   row.addEventListener('click',e=>{pendingShift=e.shiftKey});
   cb.addEventListener('change',()=>{
    const shift=pendingShift;pendingShift=false;
    if(busy||item.disabled){cb.checked=selected.has(item.id);return}
    anchorId=applyRangeSelect({visibleIds:visIds,selected,anchorId,targetId:item.id,checked:cb.checked,shiftKey:shift});
    syncControls();
   });
   const body=doc.createElement('div');body.className='cwn-batch-item-body';
   const name=doc.createElement('span');name.className='cwn-batch-item-name';name.textContent=item.label;
   body.append(name);
   if(item.meta){
    const meta=doc.createElement('small');meta.className='cwn-batch-item-meta';meta.textContent=item.meta;
    body.append(meta);
   }
   row.append(cb,body);
   if(item.badge){
    const badge=doc.createElement('span');
    badge.className='cwn-batch-badge'+(item.badgeTone==='on'?' cwn-batch-badge-on':'');
    badge.textContent=item.badge;
    row.append(badge);
   }
   listEl.append(row);
  }
  syncControls();
 }

 function refresh(){
  allItems=getItems();
  const valid=new Set(allItems.filter(it=>!it.disabled).map(it=>it.id));
  for(const id of [...selected])if(!valid.has(id))selected.delete(id);
  if(anchorId!==null&&!valid.has(anchorId))anchorId=null;
  renderList();
 }

 allCheck.addEventListener('change',()=>{
  if(busy)return;
  for(const it of selectableVisible()){
   if(allCheck.checked)selected.add(it.id);else selected.delete(it.id);
  }
  syncControls();
 });

 searchInput.addEventListener('compositionstart',()=>{composing=true});
 searchInput.addEventListener('compositionend',()=>{composing=false;renderList()});
 searchInput.addEventListener('input',e=>{if(!composing&&!e.isComposing)renderList()});

 for(const [id,{btn,action}] of actionButtons){
  btn.addEventListener('click',async()=>{
   if(busy)return;
   const picked=selectedItems();
   if(!picked.length)return;
   busy=true;activeAction=id;syncControls();
   try{
    await action.run(picked,{allItems,selected,refresh,close});
   }finally{
    busy=false;activeAction=null;
    if(!closed)refresh();
   }
  });
 }

 doc.body.append(dialog);
 refresh();
 if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
 searchInput.focus({preventScroll:true});
 return {dialog,close,refresh};
}

const SENSITIVE_PRESET_FIELDS=[
 'reverse_proxy','proxy_password','custom_url','custom_include_body','custom_exclude_body',
 'custom_include_headers','vertexai_region','vertexai_express_project_id',
 'azure_base_url','azure_deployment_name','workers_ai_account_id',
];

/** 批量导出聊天补全预设（JSON），若含代理/自定义端点字段则统一询问一次是否移除。 */
export async function batchExportPresets({doc,win,port,names}){
 if(!names.length)return {exported:0,missing:0,cancelled:false};
 const {getPresetManager}=await port.importHostModule('scripts/preset-manager.js');
 const pm=getPresetManager('openai');
 if(!pm){win.toastr?.error('当前无法读取预设管理器。');return {exported:0,missing:names.length,cancelled:false};}
 const entries=[];let missing=0;
 for(const name of names){
  const raw=pm.getCompletionPresetByName?.(name);
  if(!raw){missing++;continue;}
  entries.push({name,data:structuredClone(raw)});
 }
 if(!entries.length){win.toastr?.warning('所选预设无法读取。');return {exported:0,missing,cancelled:false};}

 const foundFields=new Set();let flagged=0;
 for(const {data} of entries){
  let hit=false;
  for(const field of SENSITIVE_PRESET_FIELDS){
   if(data[field]){foundFields.add(field);hit=true;}
  }
  if(hit)flagged++;
 }
 if(flagged>0){
  let strip=true;
  if(port?.importHostModule){
   try{
    const {Popup,POPUP_RESULT}=await port.importHostModule('scripts/popup.js');
    const res=await Popup.show.confirm(
     '导出前移除代理与端点信息？',
     '所选预设中有 '+flagged+' 个包含反代或自定义端点信息（'+escapeHtml([...foundFields].join('、'))+'）。是否在导出前移除这些字段？',
     {
      okButton:'移除并导出',cancelButton:'保留并导出',
      customButtons:[{text:'取消',result:POPUP_RESULT.CANCELLED,appendAtEnd:true}],
     },
    );
    if(res==null||res!==POPUP_RESULT.AFFIRMATIVE&&res!==POPUP_RESULT.NEGATIVE)return {exported:0,missing,cancelled:true};
    strip=res===POPUP_RESULT.AFFIRMATIVE;
   }catch{
    if(!win.confirm('所选预设包含反代或自定义端点信息。移除这些字段并导出？'))return {exported:0,missing,cancelled:true};
   }
  }
  if(strip){
   for(const {data} of entries)for(const field of SENSITIVE_PRESET_FIELDS)delete data[field];
  }
 }

 for(let i=0;i<entries.length;i++){
  downloadJson(doc,win,entries[i].name+'.json',entries[i].data);
  if(i+1<entries.length)await new Promise(r=>win.setTimeout(r,160));
 }
 win.toastr?.success('已导出 '+entries.length+' 个预设。');
 if(missing)win.toastr?.warning('有 '+missing+' 个预设未能读取，已跳过。');
 return {exported:entries.length,missing,cancelled:false};
}

/** 批量删除聊天补全预设：保护内置 gui 且至少保留 1 个；先删非当前项，最后无参删当前项以正确触发切换。 */
export async function batchDeletePresets({win,port,select,names,reflect}){
 const options=[...select.options];
 const deletable=names.filter(name=>{
  const opt=options.find(o=>o.textContent.trim()===name);
  return opt&&opt.value!=='gui';
 });
 if(!deletable.length)return {deleted:0,failed:0,cancelled:false};
 if(options.length-deletable.length<1){
  win.toastr?.info('至少需保留 1 个预设。');
  return {deleted:0,failed:0,cancelled:true};
 }
 const currentName=select.selectedOptions[0]?.textContent.trim()||'';
 const includesCurrent=deletable.includes(currentName);
 const msg=formatNamePreview(deletable)+' 将被永久删除，此操作不可撤销。'+(includesCurrent?'包含当前使用的预设，删除后会自动切换到其余预设。':'');
 if(!await confirmBatch(port,win,{title:'删除 '+deletable.length+' 个预设？',message:msg,okText:'删除',danger:true})){
  return {deleted:0,failed:0,cancelled:true};
 }
 const {getPresetManager}=await port.importHostModule('scripts/preset-manager.js');
 const pm=getPresetManager('openai');
 if(!pm){win.toastr?.error('当前无法读取预设管理器。');return {deleted:0,failed:deletable.length,cancelled:false};}

 const ordered=deletable.filter(n=>n!==currentName);
 if(includesCurrent)ordered.push(currentName);
 const ctx=port.context?.();
 let deleted=0,failed=0;
 for(const name of ordered){
  // 酒馆在请求返回前就移除了 OpenAI 预设的选项和名称索引。
  const option=options.find(o=>o.textContent.trim()===name);
  const index=option.index;
  const registry=pm.getPresetList?.().preset_names;
  const value=registry?.[name];
  const current=name===currentName&&pm.getSelectedPresetName?.()===name;
  let ok=false;
  try{
   ok=current?await pm.deletePreset():await pm.deletePreset(name);
  }catch(error){
   console.warn('[CW] 批量删除预设失败',name,error);
  }
  if(!ok){
   failed++;
   if(value!==undefined)registry[name]=value;
   if(![...select.options].includes(option))select.add(option,index);
   if(current&&select.selectedOptions[0]!==option){
    option.selected=true;
    select.dispatchEvent(new win.Event('change',{bubbles:true}));
   }
   continue;
  }
  deleted++;
  if(ctx?.eventSource&&ctx?.eventTypes?.PRESET_DELETED){
   try{await ctx.eventSource.emit(ctx.eventTypes.PRESET_DELETED,{apiId:'openai',name});}
   catch(error){console.warn('[CW] 预设删除通知失败',name,error);}
  }
 }
 ctx?.saveSettingsDebounced?.();
 reflect?.();
 if(deleted)win.toastr?.success('已删除 '+deleted+' 个预设。');
 if(failed)win.toastr?.warning('有 '+failed+' 个预设未能从服务器删除。');
 return {deleted,failed,cancelled:false};
}

/** 批量删除 API 连接配置并同步下拉列表、详情区、持久化与宿主事件。 */
export async function batchDeleteProfiles({doc,win,port,ids}){
 const ctx=port.context?.(),cm=ctx?.extensionSettings?.connectionManager;
 if(!cm||!Array.isArray(cm.profiles))return {deleted:0,cancelled:false};
 const idSet=new Set(ids);
 const targets=cm.profiles.filter(p=>idSet.has(p.id));
 if(!targets.length)return {deleted:0,cancelled:false};
 const msg=formatNamePreview(targets.map(p=>p.name))+' 将被永久删除，此操作不可撤销。';
 if(!await confirmBatch(port,win,{title:'删除 '+targets.length+' 个连接配置？',message:msg,okText:'删除',danger:true})){
  return {deleted:0,cancelled:true};
 }
 const removedCurrent=targets.some(p=>p.id===cm.selectedProfile);
 for(let i=cm.profiles.length-1;i>=0;i--){
  if(idSet.has(cm.profiles[i].id))cm.profiles.splice(i,1);
 }
 if(removedCurrent)cm.selectedProfile=null;

 const select=doc.getElementById('connection_profiles');
 const noneLabel=[...(select?.options||select?.children||[])].find(o=>o.value==='')?.textContent||'<None>';
 if(select){
  select.replaceChildren();
  const noneOpt=doc.createElement('option');
  noneOpt.value='';noneOpt.textContent=noneLabel;noneOpt.selected=!cm.selectedProfile;
  select.append(noneOpt);
  const sorted=[...cm.profiles].sort((a,b)=>a.name.localeCompare(b.name));
  for(const profile of sorted){
   const opt=doc.createElement('option');
   opt.value=profile.id;opt.textContent=profile.name;opt.selected=profile.id===cm.selectedProfile;
   select.append(opt);
  }
 }
 if(removedCurrent){
  const details=doc.getElementById('connection_profile_details_content');
  if(details&&!details.classList.contains('hidden'))details.textContent='未选择配置';
 }
 ctx.saveSettingsDebounced?.();
 if(ctx.eventSource&&ctx.eventTypes?.CONNECTION_PROFILE_DELETED){
  for(const profile of targets){
   await ctx.eventSource.emit(ctx.eventTypes.CONNECTION_PROFILE_DELETED,profile);
  }
 }
 if(removedCurrent&&ctx.eventSource&&ctx.eventTypes?.CONNECTION_PROFILE_LOADED){
  await ctx.eventSource.emit(ctx.eventTypes.CONNECTION_PROFILE_LOADED,noneLabel);
 }
 win.toastr?.success('已删除 '+targets.length+' 个连接配置。');
 return {deleted:targets.length,cancelled:false};
}
