export function mountPersona(kit){
 const {$,by,host,root,heading,simpleAction,native,more,el,cols,D,borrow,btn,watch,on,defer,section,field,row,switcher,checkbox}=kit;
 const h=heading('用户角色');simpleAction(h,'plus','创建用户角色',()=>native('create_dummy_persona'),'r6mobile');
 const stats=by(':scope > :not(.cwn-r86-page) .user_stats_button');
 more(h,'用户角色操作',[['备份','personas_backup'],['导入','personas_restore'],['网格视图','persona_grid_toggle'],['使用统计',stats?()=>native(stats):null]]).classList.add('r6mobile');
 el('span','r6help','你在聊天中使用的身份，有自己的名字、头像和描述。',h);
 const [L,R]=cols(root,'r6persona'),tools=D(L,'r6flex r6search');const input=borrow(tools,'persona_search_bar');if(input)input.placeholder='搜索…';
 borrow(tools,'persona_sort_order');const list=$('user_avatar_block');
 const mobile=host.dataset.cwnMode==='mobile',current=D(L,'r6current');el('h3','r6label','当前',current);
 const currentBtn=btn(current,'',()=>root.classList.add('editing'),'r6flat r6person');const avatar=el('img','',null,currentBtn);avatar.alt='';const title=el('span','',null,currentBtn);el('span','r6right','›',currentBtn);
 if(mobile)el('h3','r6label','全部',L);
 const pages=$('persona_pagination_container');
 if(pages)borrow(D(L,'c129-persona-pagination'),pages);
 borrow(L,list);
 const head=D(R,'r6flex r6persona-head');btn(head,'‹',()=>root.classList.remove('editing'),'r6mob r6flat');const portrait=el('img','',null,head);portrait.alt='';
 const meta=D(head,'r6left');borrow(meta,'your_name');el('small','','当前用户角色',meta);simpleAction(head,'edit','改名',()=>native('persona_rename_button'));more(head,'编辑用户角色',[['更换头像','persona_set_image_button'],['复制','persona_duplicate_button'],['人设世界书','persona_lore_button'],['同步用户名','sync_name_button'],['删除用户角色','persona_delete_button']]);
 const update=()=>{const n=list?.querySelector('.selected img')||list?.querySelector('img');if(n)avatar.src=portrait.src=n.src;title.textContent=$('your_name')?.textContent?.trim()||'当前角色'};
 update();watch(list,update,{attributes:true,attributeFilter:['class'],childList:true,subtree:true});watch($('your_name'),update,{childList:true,subtree:true});
 on(list,'click',e=>{if(e.target.closest('.avatar-container')){if(host.dataset.cwnMode==='mobile')root.classList.add('editing');defer(update,260)}});
 const desc=section(R,'','r6person-desc');const label=D(desc,'r6flex');el('span','','描述',label);borrow(label,'persona_description_token_count');borrow(desc,'persona_description');
 field(desc,'插入位置','persona_description_position');borrow(desc,'persona_depth_position_settings');
 const personaCommands=$('persona-management-dropdown');
 if(personaCommands&&personaCommands.options.length>1){
  const actions=row(desc,'更多人设操作','','c129-persona-tools');
  borrow(actions,personaCommands);
 }
 const connections=section(R,'绑定情况','c113-connections');
 borrow(connections,'persona_connections_info_block');borrow(connections,'persona_connections_list');
 const [A,B]=cols(R,'r6smallcols');
 const boundaries=section(A,'自动选中'),ctx=kit.port.context();
 const hasActor=ctx?.groupId!=null&&ctx.groupId!==''||!!ctx?.characters?.[ctx.characterId]?.avatar;
 const personaAPI=kit.port.importHostModule('scripts/personas.js').catch(()=>null);
 for(const [id,label,type,note] of [
  ['lock_persona_default','新聊天默认用这个','default',''],
  ['lock_persona_to_char','绑定到当前角色','character',hasActor?'':'请先打开角色或群聊'],
  ['lock_user_name','绑定到当前聊天','chat',hasActor&&ctx.chatId?'':'请先打开聊天']
 ]){
  const nativeNode=$(id);if(!nativeNode)continue;
  const checked=()=>nativeNode.classList.contains('locked');
  const b=switcher(row(boundaries,label,note),label,checked(),async value=>{
   b.disabled=true;
   try{
    const api=await personaAPI;
    if(!b.isConnected)return;
    // 宿主会异步刷新头像列表，固定延时可能读到旧的锁定状态。
    if(api?.setPersonaLockState&&api.isPersonaLocked){
     if(api.isPersonaLocked(type)!==value)await api.setPersonaLockState(value,type);
     b.checked=api.isPersonaLocked(type);
    }else{
     nativeNode.click();
     b.checked=checked();
    }
   }catch(error){
    b.checked=checked();
    console.warn('[CW] 用户角色绑定失败',type,error);
   }finally{b.disabled=false;}
  });
  b.disabled=!!note;
  watch(nativeNode,()=>{if(!b.disabled)b.checked=checked()},{attributes:true,attributeFilter:['class']});
 }
 const options=section(B,'全局设置');checkbox(options,'切换时显示通知','persona_show_notifications');checkbox(options,'允许一个角色绑定多个用户角色','persona_allow_multi_connections');checkbox(options,'自动把选中的用户角色绑定到聊天','persona_auto_lock');
 return {};
}
