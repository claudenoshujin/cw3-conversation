import {openCharacterAdvanced} from '../character-advanced.js';
import {presentGroupManager} from '../group-manager.js';

export function mountCharacter(kit,{showList,remount,autoRender=true}={}){
 const {$,by,many,doc,win,panel,phone,root,life,port,go,bridge,openNative,isVisible,reset,registerCleanup,heading,btn,section,D,el,watch,borrow,more,cols,on,simpleAction,native,row}=kit;
 let stopAdvanced=null,stopGroup=null,groupReturn=null,groupJob=0;

 function characterFormStale(current){
  const form=$('form_create');
  if(!form)return false;
  if(form.getAttribute('actiontype')!=='editcharacter')return true;
  const pole=$('avatar_url_pole');
  return Boolean(pole&&current?.avatar&&pole.value!==current.avatar);
 }

 async function reloadCurrentCharacter(){
  const job=++groupJob;
  reset();panel.scrollTop=0;heading('角色卡','正在载入角色…');
  try{
   const host=await import(new URL('script.js',doc.baseURI).href);
   if(job!==groupJob||life.signal.aborted||!isVisible())return;
   const ctx=win.SillyTavern?.getContext?.(),rawId=ctx?.characterId,id=Number(rawId);
   if(rawId==null||rawId===''||!Number.isInteger(id)||!ctx?.characters?.[id]||ctx?.groupId){showList?.();return}
   if(typeof host.select_selected_character==='function')await host.select_selected_character(rawId);
   else if(port.isBusy()){
    win.toastr?.info?.('正在生成中，暂时无法载入当前角色卡。');
    showList?.();return;
   }else if(typeof host.selectCharacterById==='function')await host.selectCharacterById(id,{switchMenu:false});
   else if(typeof ctx.selectCharacterById==='function')await ctx.selectCharacterById(id,{switchMenu:false});
   if(job!==groupJob||life.signal.aborted||!isVisible())return;
   reset();if(!renderCharacter(true))showList?.();
  }catch(e){
   if(job===groupJob&&!life.signal.aborted&&isVisible())showList?.();
   console.error('CW3 reload character',e);
  }
 }

 function isSpoilerFree(c,node){
  if(c?.powerUserSettings?.spoiler_free_mode)return true;
  if($('spoiler_free_mode')?.checked)return true;
  const wrapper=node?.closest('#descriptionWrapper,#firstMessageWrapper');
  return Boolean(wrapper&&(wrapper.hidden||wrapper.style.display==='none'));
 }

 function renderCharacter(reloaded=false){
  const c=win.SillyTavern.getContext(),current=c.characters?.[c.characterId];
  if(!current||c.groupId||!$('description_textarea')||!$('firstmessage_textarea'))return false;
  if(!reloaded&&characterFormStale(current)){void reloadCurrentCharacter();return true}
  registerCleanup(()=>{stopAdvanced?.(false);stopAdvanced=null});
  const back=()=>showList?.();
  const h=heading('角色卡');btn(h,'‹ 全部角色',back,'r6flat c87-return');
  const project=section(root,'','c87-hero'),line=D(project,'r6flex c87-main');
  const photo=el('img','c87-picture',null,line);photo.alt='';
  photo.src=port.avatarUrl(current.avatar)||$('avatar_load_preview')?.src||'img/ai4.png';
  const title=D(line,'c87-title');el('h3','',current.name||'角色',title);const count=el('small','',null,title);
  const counter=()=>{const n=[...panel.querySelectorAll('[data-token-counter]')].filter(x=>x.dataset.tokenCounter==='description_textarea'||x.dataset.tokenCounter==='firstmessage_textarea').map(x=>parseInt(x.textContent,10));count.textContent=n.length===2&&n.every(Number.isFinite)?'描述 '+n[0]+' · 开场白 '+n[1]+' Token':'当前角色'};
  counter();for(const n of panel.querySelectorAll('[data-token-counter]'))watch(n,counter,{childList:true});
  const actions=D(project,'r6flex c87-hero-actions');
  btn(actions,'开始聊天',()=>go('characters'),'r6primary');
  const fav=$('favorite_button');if(fav)borrow(actions,fav);
  const action=id=>{const x=$('char-management-dropdown'),o=$(id);if(o&&x&&o.parentElement===x){x.selectedIndex=o.index;x.dispatchEvent(new win.Event('change',{bubbles:true}))}};
  more(actions,'角色操作',()=>[
   ['更换头像','add_avatar_button'],['改名',()=>action('renameCharButton')],['导出角色','export_button'],['复制角色','dupe_button'],
   ...[['import_character_info','导入角色卡世界书'],['convert_to_persona','转换为用户角色'],['character_source','来源链接'],['replace_update','替换／更新'],['import_tags','导入标签'],['set_as_assistant','切换欢迎页助手']].filter(([id])=>$(id)&&$(id).style.display!=='none').map(([id,label])=>[label,()=>action(id)]),
   ['删除角色','delete_button']
  ]);
  const navtabs=D(root,'r6tabs');navtabs.setAttribute('role','tablist');navtabs.setAttribute('aria-label','角色卡设置');
  const basicTab=btn(navtabs,'基本',()=>choose(false),'r6tab on');
  const advancedTab=btn(navtabs,'高级设置',()=>choose(true),'r6tab');
  const [L,R]=cols(root,'r6ratio c87-card-columns');
  const main=L.parentElement,advancedMount=D(root,'c164-character-tab-content');
  for(const [button,content,k] of [[basicTab,main,'basic'],[advancedTab,advancedMount,'advanced']]){
   button.id='c164-character-tab-'+k;button.setAttribute('role','tab');
   content.id='c164-character-'+k;content.setAttribute('role','tabpanel');
   content.setAttribute('aria-labelledby',button.id);button.setAttribute('aria-controls',content.id);
   content.tabIndex=0;
   on(button,'keydown',e=>{
    const change=['ArrowLeft','ArrowRight'].includes(e.key)?button===basicTab:e.key==='Home'?false:e.key==='End'?true:null;
    if(change===null)return;
    e.preventDefault();choose(change);(change&&!advancedMount.hidden?advancedTab:basicTab).focus({preventScroll:true});
   });
  }
  const showTab=active=>{
   main.hidden=active;advancedMount.hidden=!active;
   for(const b of [basicTab,advancedTab]){const onTab=b===(active?advancedTab:basicTab);b.classList.toggle('on',onTab);b.tabIndex=onTab?0:-1;b.setAttribute('aria-selected',String(onTab))}
  };
  let basicScroll=0;
  showTab(false);
  function choose(advanced){
   if(!advanced){stopAdvanced?.();return}
   if(stopAdvanced)return;
   basicScroll=panel.scrollTop;showTab(true);
   const stop=openCharacterAdvanced(doc,win,{mount:advancedMount,onClose:(focus)=>{
    stopAdvanced=null;showTab(false);panel.scrollTop=basicScroll;
    if(focus&&basicTab.isConnected)basicTab.focus({preventScroll:true});
   }});
   if(stop){stopAdvanced=stop;panel.scrollTop=0;}else showTab(false);
  }
  for(const [name,id] of [['描述','description_textarea'],['开场白','firstmessage_textarea']]){
   const card=section(L,name,'c87-story'),n=$(id);
   const enhance=n.parentElement?.querySelector('.editor_maximize')||n.parentElement?.previousElementSibling?.querySelector('.editor_maximize');
   const spoilerFree=isSpoilerFree(c,n);
   // Preserve native form membership and direct edit listeners, including
   // serializer ownership when the textarea is outside form_create.
   if(n.form?.id){const owner=n.form.id,prev=n.getAttribute('form');n.setAttribute('form',owner);registerCleanup(()=>{if(prev===null)n.removeAttribute('form');else n.setAttribute('form',prev)})}
   const expandBtn=enhance&&!phone?simpleAction(card.previousElementSibling,'expand','放大'+card.previousElementSibling.textContent.trim(),()=>native(enhance),'r6flat'):null;
   if(phone){
    let revealed=!spoilerFree;
    const preview=btn(card,revealed?(n.value||'点击编辑'):'已隐藏 · 点击显示',()=>{revealed=true;preview.hidden=true;n.hidden=false;n.focus()},'r6flat c87-excerpt');
    const old=n.hidden;n.hidden=true;registerCleanup(()=>{n.hidden=old});
    on(n,'blur',()=>{if(!root.contains(n))return;preview.textContent=revealed?(n.value||'点击编辑'):'已隐藏 · 点击显示';preview.hidden=false;n.hidden=true});
   }else if(spoilerFree){
    const old=n.hidden;n.hidden=true;registerCleanup(()=>{n.hidden=old});
    if(expandBtn)expandBtn.hidden=true;
    const reveal=btn(card,'已开启无剧透模式 · 点击显示',()=>{reveal.hidden=true;n.hidden=false;if(expandBtn)expandBtn.hidden=false;n.focus()},'r6flat c87-excerpt');
   }
   borrow(card,n);
  }
  const moreOptions=section(L);btn(row(moreOptions,'备选开场白'),(current.data?.alternate_greetings?.length||0)+' 条 · 管理',()=>native(by('.open_alternate_greetings')),'r6flat');
  const tags=section(R,'标签'),tag=$('tagInput'),tagList=$('tagList');
  const tagView=$('rm_ch_create_block')?.querySelector('.tags_view')||tag?.parentElement?.querySelector('.tags_view')||by('#form_create .tags_view')||many(panel,'.tags_view').find(n=>!n.closest('#rm_group_chats_block'));
  if(tag||tagView){const tagLine=D(tags,'r6flex r6padded');if(tag)borrow(tagLine,tag);if(tagView)borrow(tagLine,tagView)}
  if(tagList)borrow(tags,tagList);
  const links=section(R,'关联');
  btn(row(links,'角色世界书'),(current.data?.extensions?.world||'未绑定')+' ›',()=>bridge.scope('character'),'r6flat');
  btn(row(links,'聊天世界书'),(c.chatMetadata?.world_info||'未绑定')+' ›',()=>bridge.scope('chat'),'r6flat');
  btn(row(links,'已绑定的用户角色'),'查看 ›',()=>native('char_connections_button'),'r6flat');
  const options=section(R,'其他');const override=$('set_chat_character_settings'),management=$('char-management-dropdown');
  if(override&&management)btn(row(options,'角色设置覆盖'),'设置 ›',()=>{
   management.selectedIndex=override.index;management.dispatchEvent(new win.Event('change',{bubbles:true}));
  },'r6flat');
  const media=by('.open_media_overrides');if(media)btn(row(options,'外部媒体'),'设置 ›',()=>native(media),'r6flat');
  return true;
 }

 async function openGroupManager(id){
  if(!id||port.isBusy())return;
  const backTo={query:$('character_search_bar')?.value||'',scroll:panel.scrollTop};
  openNative();groupReturn=backTo;const job=++groupJob;
  try{
   const hostGroups=await import(new URL('scripts/group-chats.js',doc.baseURI).href);
   if(job!==groupJob||life.signal.aborted)return;
   await hostGroups.openGroupById(String(id));
   if(job!==groupJob||life.signal.aborted)return;
   if(String(win.SillyTavern?.getContext()?.groupId??'')!==String(id)){kit.back();return}
   stopGroup=presentGroupManager(doc,win,panel,kit.nativeBack);
  }catch(e){if(job===groupJob&&!life.signal.aborted)kit.back();console.error('CW3 group manager',e)}
 }

 async function openCharacterCard(id){
  if(!Number.isInteger(id)||!win.SillyTavern?.getContext()?.characters?.[id]||port.isBusy())return;
  const job=++groupJob;
  reset();panel.scrollTop=0;heading('角色卡','正在载入角色…');
  try{
   const host=await import(new URL('script.js',doc.baseURI).href);
   if(job!==groupJob||life.signal.aborted||!isVisible())return;
   await host.selectCharacterById(id);
   if(job!==groupJob||life.signal.aborted||!isVisible())return;
   reset();if(Number(win.SillyTavern.getContext().characterId)!==id||!renderCharacter())showList?.();
  }catch(e){
   if(job===groupJob&&!life.signal.aborted&&isVisible())showList?.();
   console.error('CW3 select character',e);
  }
 }

 if(autoRender)renderCharacter();
 return {
  render:renderCharacter,
  openCharacter:openCharacterCard,
  openGroup:openGroupManager,
  back(renderPage){
   groupJob++;stopGroup?.();stopGroup=null;
   const lastGroup=groupReturn;groupReturn=null;
   remount?.(renderPage||(()=>renderCharacter()));
   if(lastGroup){
    const f=$('character_search_bar');
    if(f&&root.contains(f)&&f.value!==lastGroup.query){f.value=lastGroup.query;f.dispatchEvent(new win.Event('input',{bubbles:true}))}
    panel.scrollTop=lastGroup.scroll;
   }
  },
  dispose(){
   groupJob++;
   stopGroup?.();stopGroup=null;
   stopAdvanced?.(false);stopAdvanced=null;
  }
 };
}
