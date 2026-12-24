import {resolveExtensionSource} from './extension-sources.js?v=r189';
// Companion commands for host panels. Never reimplement persistence or
// duplicate the form control. An anchor resolves the live node on each visit.
export function hostActions({doc,win,port,key,panel,go,showNative=()=>{},close=()=>{},presentPlugin}){
 const ctx=()=>win.SillyTavern.getContext();
 const id=x=>doc.getElementById(x),find=s=>doc.querySelector(s);
 const when=fn=>win.requestAnimationFrame(()=>{if(panel.isConnected&&panel.classList.contains('openDrawer'))fn()});
 function reveal(node,action='focus'){
   if(!node)return false;showNative();
   for(let p=node.parentElement;p&&p!==panel;p=p.parentElement){
     if(p.tagName==='DETAILS')p.open=true;
     if(p.classList.contains('inline-drawer-content')&&!p.getClientRects().length)p.closest('.inline-drawer')?.querySelector('.inline-drawer-toggle')?.click()
   }
   if(action==='click')node.click();
   if(action==='picker'&&node.classList.contains('select2-hidden-accessible')&&win.jQuery?.fn.select2)win.jQuery(node).select2('open');
   if(action==='focus'||action==='picker'&&!node.classList.contains('select2-hidden-accessible'))node.focus({preventScroll:true});
   when(()=>node.isConnected&&node.scrollIntoView({block:'center',behavior:'instant'}));return true
 }

 function plugin(name,label){
   if(presentPlugin?.(name))return true;
   if(name==='third-party/cw3-conversation'){
     const n=find('.cwn-local-settings');showNative();if(n){n.open=true;when(()=>n.scrollIntoView({block:'start'}));return true}return false
   }
   // The stock view can still open an exact, named component; never open the total manager as a fallback.
   if(!name)return false;
   const source=resolveExtensionSource(doc,panel,{id:name,third:name.startsWith('third-party/'),sourceName:label});
   const trigger=source.node?.matches('.inline-drawer-toggle')?source.node:
    source.node?.querySelector('.inline-drawer-toggle');
   if(!trigger)return false;
   const contents=trigger.closest('.inline-drawer')?.querySelector(':scope>.inline-drawer-content');
   return reveal(trigger,contents&&win.getComputedStyle(contents).display==='none'?'click':'focus');
 }
 function scope(kind){
   if(kind==='global')return reveal(id('world_info'),'picker');
   if(kind==='activation')return reveal(id('world_info_depth'));
   if(kind==='character'&&ctx().groupId){go('characters');return true}
   const n=kind==='character'?id('world_button'):find('#rightNavHolder .chat_lorebook_button')||find('.chat_lorebook_button');
   if(!n)return false;
   // A plain click jumps to a currently attached book. Shift is the host
   // action for choosing or unlinking a book instead, even when one exists.
   n.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,shiftKey:true,view:win}));return true
 }
 const groups={
  api:[['连接配置','connection_profiles'],['接口来源','main_api'],['模型','model_openai_select'],['自动连接','auto-connect-checkbox'],['状态检查','openai_bypass_status_check'],['附加参数','custom_prompt_post_processing']],
  formatting:[['上下文','context_presets'],['格式指引','instruct_presets'],['系统提示词','sysprompt_select'],['推理与其他','reasoning_select']],
  world:[['全局',()=>scope('global')],['当前角色',()=>scope('character')],['当前聊天',()=>scope('chat')],['激活设置',()=>scope('activation')],['选书编辑','world_editor_select','picker']],
  characters:[['全部角色','rm_button_characters','click'],['基本','description_textarea'],['高级定义','advanced_div','click'],['备选开场白','.open_alternate_greetings','click'],['角色世界书',()=>scope('character')],['聊天世界书',()=>scope('chat')],['绑定用户角色','char_connections_button','click']],
  persona:[['用户角色','persona_search_bar'],['描述','persona_description'],['默认与绑定','lock_persona_default'],['全局设置','persona_show_notifications']],
  background:[['填充方式','background_fitting'],['按聊天自动选择','auto_background'],['搜索背景','bg-filter'],['批量管理','bg_selection_mode_button','click']],
  extensions:[['Claude Web',()=>plugin('third-party/cw3-conversation','Claude Web')],['管理扩展','extensions_details','click'],['安装扩展','third_party_extension_button','click'],['旧版 Extras API','extensions_url']],
  preferences:[['界面','themes'],['角色处理','tag_import_setting'],['聊天','chat_display'],['生成与流式','streaming_fps'],['高级','fast_ui_mode'],['账户与语言','ui_language_select']]
 };
 function entries(){
  return (groups[key]||[]).flatMap(([label,target,action])=>{
    if(typeof target==='function')return [{label,run:target}];
    const n=target[0]==='.'?find(target):id(target);if(!n||!panel.contains(n))return [];
    return [{label,run:()=>reveal(n,action)}]
  })
 }
 return {entries,plugin,scope,reveal}
}
export function mountHostCommands(input){
 const {doc,panel,key}=input,bar=doc.createElement('div'),tools=hostActions(input);bar.className='c87-tools c87-nav';bar.role='group';bar.setAttribute('aria-label','常用操作');
 const add=({label,run})=>{const x=doc.createElement('button');x.type='button';x.className='c87-button';x.textContent=label;x.addEventListener('click',run);bar.append(x)};
 const list=tools.entries();if(key==='extensions'){
  const links=Array.from(panel.querySelectorAll('.inline-drawer-toggle')).map(n=>n.textContent.trim()).filter(l=>/^(酒馆助手|QR助手|花瓣|高级预设)/.test(l));
  list.splice(1,0,...links.map(label=>({label,run:()=>tools.plugin('',label)})))
 }
 for(const item of list)add(item);panel.prepend(bar);return ()=>bar.remove()
}