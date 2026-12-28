import {openCharacterAdvanced} from '../character-advanced.js';
import {presentGroupManager} from '../group-manager.js';
import {mountCharacterList} from './character-list.js';

export function mountCharacter(kit){
 const {$,by,doc,win,panel,phone,root,port,go,bridge,openNative,remount,reset,registerCleanup,heading,btn,section,D,el,watch,borrow,more,cols,on,simpleAction,native,row,forward}=kit;
 let stopAdvanced=null,groupReturn=null,groupJob=0;

 function render(){if(!renderCharacter())showList()}
 function showList(){
  reset();panel.scrollTop=0;
  mountCharacterList(kit,{openCharacter,openGroup,showCurrentCharacter(){reset();panel.scrollTop=0;render()}});
 }
 function characterFormStale(current){
  return $('form_create').getAttribute('actiontype')!=='editcharacter'||$('avatar_url_pole').value!==current.avatar;
 }

 async function reloadCurrentCharacter(){
  const job=++groupJob;
  reset();panel.scrollTop=0;heading('角色卡','正在载入角色…');
  try{
   const host=await port.importHostModule('script.js');
   if(job!==groupJob)return;
   host.select_selected_character(port.context().characterId);
   reset();if(!renderCharacter(true))showList();
  }catch(e){
   if(job===groupJob)showList();
   console.error('CW3 reload character',e);
  }
 }

 function renderCharacter(reloaded=false){
  const c=port.context(),current=c.characters[c.characterId];
  if(!current||c.groupId)return false;
  if(!reloaded&&characterFormStale(current)){reloadCurrentCharacter();return true}
  registerCleanup(()=>stopAdvanced?.(false));
  const h=heading('角色卡');btn(h,'全部角色',showList,'c87-return');
  const project=section(root,'','c87-hero'),line=D(project,'r6flex c87-main');
  const photo=el('img','c87-picture',null,line);photo.alt='';
  photo.src=port.avatarUrl(current.avatar)||'img/ai4.png';
  const title=D(line,'c87-title');el('h3','',current.name,title);const count=el('small','',null,title);
  const counters=['description_textarea','firstmessage_textarea'].map(id=>by('[data-token-counter='+id+']'));
  const counter=()=>{const n=counters.map(x=>parseInt(x.textContent,10));count.textContent=n.every(Number.isFinite)?'描述 '+n[0]+' · 开场白 '+n[1]+' Token':'当前角色'};
  counter();for(const n of counters)watch(n,counter);
  const actions=D(project,'r6flex c87-hero-actions');
  btn(actions,'开始聊天',()=>go('characters'),'r6primary');
  borrow(actions,'favorite_button');
  const action=id=>{const x=$('char-management-dropdown');x.selectedIndex=$(id).index;x.dispatchEvent(new win.Event('change',{bubbles:true}))};
  // 酒馆选格式的小框贴着原生导出按钮定位；那个按钮被我们藏了，小框会跑到屏幕左上角，所以直接点格式。
  const exportAs=format=>native(doc.querySelector('.export_format[data-format='+format+']'));
  more(actions,'角色操作',()=>[
   ...($('workbench_card_ai_btn')?[['AI 帮改角色卡','workbench_card_ai_btn','edit']]:[]),
   ['更换头像','add_avatar_button','image'],['改名',()=>action('renameCharButton'),'edit'],['导出为 PNG',()=>exportAs('png'),'download'],['导出为 JSON',()=>exportAs('json'),'download'],['复制角色','dupe_button','clone'],
   ...[['import_character_info','导入角色卡世界书','book'],['convert_to_persona','转换为用户角色','user'],['character_source','来源链接','link'],['replace_update','替换／更新','redo'],['import_tags','导入标签','bookmark'],['set_as_assistant','切换欢迎页助手','chat']].filter(([id])=>$(id).style.display!=='none').map(([id,label,icon])=>[label,()=>action(id),icon]),
   null,['删除角色','delete_button','erase',true]
  ]);
  const navtabs=D(root,'r6tabs');navtabs.setAttribute('role','tablist');navtabs.setAttribute('aria-label','角色卡设置');
  const basicTab=btn(navtabs,'基本',()=>choose(false),'r6tab on');
  const advancedTab=btn(navtabs,'高级设置',()=>choose(true),'r6tab');
  const [L,R]=cols(root,'r6ratio c87-card-columns');
  const main=L.parentElement,advancedMount=D(root);
  for(const [button,content,k] of [[basicTab,main,'basic'],[advancedTab,advancedMount,'advanced']]){
   button.id='c164-character-tab-'+k;button.setAttribute('role','tab');
   content.id='c164-character-'+k;content.setAttribute('role','tabpanel');
   content.setAttribute('aria-labelledby',button.id);button.setAttribute('aria-controls',content.id);
   content.tabIndex=0;
   on(button,'keydown',e=>{
    const change=['ArrowLeft','ArrowRight'].includes(e.key)?button===basicTab:e.key==='Home'?false:e.key==='End'?true:null;
    if(change===null)return;
    e.preventDefault();choose(change);(change?advancedTab:basicTab).focus({preventScroll:true});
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
   stopAdvanced=openCharacterAdvanced(doc,win,{mount:advancedMount,onClose:focus=>{
    stopAdvanced=null;showTab(false);panel.scrollTop=basicScroll;
    if(focus)basicTab.focus({preventScroll:true});
   }});
   if(stopAdvanced)panel.scrollTop=0;else showTab(false);
  }
  for(const [name,id] of [['描述','description_textarea'],['开场白','firstmessage_textarea']]){
   const card=section(L,name,'c87-story'),n=$(id);
   const enhance=n.parentElement.querySelector('.editor_maximize'),spoilerFree=c.powerUserSettings.spoiler_free_mode;
   // Preserve native form membership and direct edit listeners, including
   // serializer ownership when the textarea is outside form_create.
   n.setAttribute('form','form_create');registerCleanup(()=>n.removeAttribute('form'));
   if(phone){
    let revealed=!spoilerFree;
    const preview=btn(card,revealed?(n.value||'点击编辑'):'已隐藏 · 点击显示',()=>{revealed=true;preview.hidden=true;n.hidden=false;n.focus()},'r6flat c87-excerpt');
    n.hidden=true;registerCleanup(()=>{n.hidden=false});
    on(n,'blur',()=>{preview.textContent=revealed?(n.value||'点击编辑'):'已隐藏 · 点击显示';preview.hidden=false;n.hidden=true});
   }else{
    const expandBtn=simpleAction(card.previousElementSibling,'expand','放大'+name,()=>native(enhance),'r6flat');
    if(spoilerFree){
     n.hidden=expandBtn.hidden=true;registerCleanup(()=>{n.hidden=false});
     const reveal=btn(card,'已开启无剧透模式 · 点击显示',()=>{reveal.hidden=true;n.hidden=expandBtn.hidden=false;n.focus()},'r6flat c87-excerpt');
    }
   }
   borrow(card,n);
  }
  const moreOptions=section(L);forward(row(moreOptions,'备选开场白'),(current.data?.alternate_greetings?.length||0)+' 条',()=>native(by('.open_alternate_greetings')));
  const tags=section(R,'标签'),tagLine=D(tags,'r6flex r6padded');
  borrow(tagLine,'tagInput');borrow(tagLine,by('#rm_ch_create_block .tags_view'));borrow(tags,'tagList');
  const links=section(R,'关联');
  forward(row(links,'角色世界书'),(current.data?.extensions?.world||'未绑定'),()=>bridge.scope('character'));
  forward(row(links,'聊天世界书'),(c.chatMetadata?.world_info||'未绑定'),()=>bridge.scope('chat'));
  forward(row(links,'已绑定的用户角色'),'查看',()=>native('char_connections_button'));
  const options=section(R,'其他');
  forward(row(options,'角色设置覆盖'),'设置',()=>action('set_chat_character_settings'));
  forward(row(options,'外部媒体'),'设置',()=>native(by('.open_media_overrides')));
  return true;
 }

 async function openGroup(id){
  if(port.isBusy())return;
  const backTo={query:$('character_search_bar').value,scroll:panel.scrollTop};
  openNative();groupReturn=backTo;const job=++groupJob;
  try{
   const hostGroups=await port.importHostModule('scripts/group-chats.js');
   if(job!==groupJob)return;
   await hostGroups.openGroupById(id);
   if(job!==groupJob)return;
   if(port.context().groupId!==id){kit.back();return}
   registerCleanup(presentGroupManager(doc,win,panel,kit.nativeBack));
  }catch(e){if(job===groupJob)kit.back();console.error('CW3 group manager',e)}
 }

 async function openCharacter(id){
  if(port.isBusy())return;
  const job=++groupJob;
  reset();panel.scrollTop=0;heading('角色卡','正在载入角色…');
  try{
   const host=await port.importHostModule('script.js');
   if(job!==groupJob)return;
   await host.selectCharacterById(id);
   if(job!==groupJob)return;
   reset();if(Number(port.context().characterId)!==id||!renderCharacter())showList();
  }catch(e){
   if(job===groupJob)showList();
   console.error('CW3 select character',e);
  }
 }

 render();
 return {
  back(){
   const lastGroup=groupReturn;groupReturn=null;
   groupJob++;reset();remount(render);
   if(lastGroup){
    const f=$('character_search_bar');
    if(f.value!==lastGroup.query){f.value=lastGroup.query;f.dispatchEvent(new win.Event('input',{bubbles:true}))}
    panel.scrollTop=lastGroup.scroll;
   }
  },
  dispose(){groupJob++}
 };
}
