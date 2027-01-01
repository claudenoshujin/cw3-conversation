import { parseRecentTime } from '../core/recent-time.js';
const UPDATE_HOOK_TIMEOUT = 5000;
// 酒馆自己等 300ms 才展开锁定的面板，多留一些余量。
const PINNED_RESTORE_MS = 1000;

// ST 1.18 的 resize 回调在编辑框移除后仍会调用浮窗定位，此时已没有父节点。
export function guardDetachedAutocomplete(port) {
  let stopped = false;
  const restores = [];
  port.importHostModule('scripts/autocomplete/AutoComplete.js').then(({ AutoComplete }) => {
    const proto = AutoComplete?.prototype;
    if (stopped || !proto) return;
    // 宿主构造时已绑定 updatePosition，列表和详情则在每次定位时分别调用。
    for (const key of ['updateFloatingPosition', 'updateFloatingDetailsPosition']) {
      const original = proto[key];
      if (typeof original !== 'function') continue;
      function position(...args) {
        if (this.textarea?.isConnected === false) return;
        return original.apply(this, args);
      }
      proto[key] = position;
      restores.push(() => {
        if (proto[key] === position) proto[key] = original;
      });
    }
  }, () => {}); // 旧版酒馆可能没有此模块。
  return () => { stopped = true; restores.forEach(restore => restore()); };
}

/** ST owns its data, native nodes, attachment lifecycle, writes, and generation. */
export function createNativePort(doc, context) {
  const by = id => doc.getElementById(id);
  const nodes = () => ({
    chat: by('chat'), form: by('send_form'), textarea: by('send_textarea'),
    holder: by('top-settings-holder'),
  });
  const endpoint = Object.freeze({
    characters: 'rightNavHolder', presets: 'ai-config-button', api: 'sys-settings-button',
    preferences: 'user-settings-button', extensions: 'extensions-settings-button',
    world: 'WI-SP-button', formatting: 'advanced-formatting-button', background: 'backgrounds-button',
    persona: 'persona-management-button',
  });
  const nativeDrawerIds = new Set(Object.values(endpoint));
  const warnedMissing = new Set();
  function warnMissing(label) {
    if (warnedMissing.has(label)) return;
    warnedMissing.add(label);
    console.warn('[CW] missing host element:', label);
  }
  function invoke(node, label) {
    if (node) node.click();
    else warnMissing(label);
  }
  function drawer(section) {
    const selector = `#${endpoint[section]} > .drawer-toggle`;
    invoke(doc.querySelector(selector), selector);
  }
  /**
   * 酒馆启动后会重新展开上次锁定的面板，露在侧栏后面，这里在启动阶段把它们收起。
   * 点的是 .drawer-toggle 而不是图标，不会改动锁定记录，停用扩展后照旧。返回停止函数。
   */
  function holdPinnedDrawers() {
    const win = doc.defaultView, pinnable = ['characters', 'presets', 'world'];
    let timer = 0;
    const shut = () => {
      for (const key of pinnable) {
        if (doc.querySelector(`#${endpoint[key]} > .drawer-content.pinnedOpen.openDrawer`)) drawer(key);
      }
    };
    const watch = new win.MutationObserver(shut);
    for (const key of pinnable) {
      const panel = doc.querySelector(`#${endpoint[key]} > .drawer-content`);
      if (panel) watch.observe(panel, { attributes: true, attributeFilter: ['class'] });
    }
    // 酒馆的展开定时器在 APP_READY 之前就排好了，从这里起再等一会儿一定晚于它。
    const off = subscribe(['APP_READY'], () => { win.clearTimeout(timer); timer = win.setTimeout(stop, PINNED_RESTORE_MS); });
    function stop() { watch.disconnect(); win.clearTimeout(timer); off(); }
    shut();
    return stop;
  }
  function extraDrawers() {
    const out = [];
    for (const node of by('top-settings-holder').querySelectorAll(':scope > .drawer')) {
      if (node.hidden || node.classList.contains('displayNone') || node.style.display === 'none') continue;
      const id = node.id;
      if (nativeDrawerIds.has(id)) continue;
      const toggle = node.querySelector(':scope > .drawer-toggle')
        || node.querySelector(':scope > .drawer-header > .drawer-icon[role="button"]')
        || node.querySelector(':scope > .drawer-header');
      if (!toggle || toggle.hidden || toggle.style.display === 'none') continue;
      const panel = node.querySelector(':scope > .drawer-content');
      const iconEl = toggle.matches('.drawer-icon,[title],[aria-label]')
        ? toggle
        : toggle.querySelector('.drawer-icon,[title],[aria-label]');
      const rawLabel = toggle.getAttribute('title') || toggle.getAttribute('aria-label')
        || iconEl?.getAttribute('title') || iconEl?.getAttribute('aria-label')
        || toggle.textContent.trim() || id;
      const label = rawLabel.replace(/\s+/g, ' ').trim();
      if (!label) continue;
      out.push({ id: id || label, label, toggle, panel, drawer: node });
    }
    return out;
  }
  function importHostModule(relPath) {
    return import(new URL(relPath, doc.baseURI).href);
  }
  // 有些扩展更新后要执行自己的升级步骤。酒馆没有导出这个调用，这里照它的规则做，超时也一致。
  async function runExtensionUpdateHook(id, manifest) {
    const hook = manifest?.hooks?.update;
    if (!hook || !manifest.js) return;
    let timer;
    try {
      const module = await importHostModule(`scripts/extensions/${id}/${manifest.js}`);
      await Promise.race([module[hook](), new Promise(done => { timer = setTimeout(done, UPDATE_HOOK_TIMEOUT); })]);
    } catch (error) {
      console.warn('[CW] 扩展的升级步骤出错', id, error);
    } finally {
      clearTimeout(timer);
    }
  }
  function subscribe(names, callback) {
    const {eventSource, eventTypes} = context();
    for (const name of names) eventSource.on(eventTypes[name], callback);
    return () => { for (const name of names) eventSource.removeListener(eventTypes[name], callback); };
  }
  /** 某个事件当前登记的监听函数，按触发顺序排列；扩展自定的事件直接传事件名。 */
  function listenersOf(name) {
    const {eventSource, eventTypes} = context();
    return [...eventSource.events?.[eventTypes[name] ?? name] ?? []];
  }
  function currentActor() {
    const { groupId, groups, characterId, characters } = context();
    return groupId ? groups.find(g => g.id === groupId) : characters[characterId];
  }
  function info() {
    const { chatId, name1, groupId } = context();
    return { name: currentActor()?.name ?? '', file: chatId ?? '', persona: name1, group: groupId ?? '' };
  }
  // 扩展比角色列表先加载，两样都空时还读不到最近聊天。
  const recentReady=()=>Boolean(context().characters.length||context().groups.length);
  const cwPinKey='cw3:pinnedChats';
  const readStore=key=>JSON.parse(context().accountStorage?.getItem(key)??'{}');
  const nativePinStore=()=>readStore('pinnedChats');
  const cwPinStore=()=>({pinned:{},unpinned:{},...readStore(cwPinKey)});
  const touchesPin=(cw,key)=>Object.hasOwn(cw.pinned,key)||Object.hasOwn(cw.unpinned,key);
  function saveCwPinStore(overlay){
    context().accountStorage.setItem(cwPinKey,JSON.stringify(overlay));return true;
  }
  function pinStore(){
    const {pinned,unpinned}=cwPinStore();
    const native=Object.entries(nativePinStore()).filter(([k])=>!Object.hasOwn(unpinned,k));
    return {...Object.fromEntries(native),...pinned};
  }
  const pinKey=({group,avatar,file})=>(group?'group_'+group:'char_'+avatar)+'_'+file+'.jsonl';
  const isPinned=record=>Object.hasOwn(pinStore(),pinKey(record));
  // Keep ST's 'pinnedChats' untouched so its in-memory welcome cache never clobbers CW pins on rename.
  function togglePinned(record){
    const {group,avatar,file}=record, key=pinKey(record), native=Object.hasOwn(nativePinStore(),key), cw=cwPinStore();
    if(isPinned(record)){
      delete cw.pinned[key];
      if(native)cw.unpinned[key]=true;
    }else{
      delete cw.unpinned[key];
      if(!native)cw.pinned[key]={group,avatar,file_name:file+'.jsonl'};
    }
    return saveCwPinStore(cw);
  }
  const bareName=name=>name.replace(/\.jsonl$/i,'');
  /** 读出改名事件涉及的聊天；置顶和收藏都靠它跟着改名。 */
  function renamedChat(event,newName){
    if(typeof event==='string')return {...deletedChat(event),newFile:bareName(newName)};
    // 酒馆的事件里角色字段叫 avatarId；读不到会错记到当前聊天的角色上。
    const {groupId,avatarId,oldFileName,newFileName}=event;
    return {group:groupId||'',avatar:groupId?'':avatarId,file:bareName(oldFileName),newFile:bareName(newFileName)};
  }
  let deleting=null;
  /** 删除事件只带文件名：从侧栏删的按那一条算，其余按当前聊天算。 */
  function deletedChat(name,isGroup=false){
    if(deleting?.file===bareName(name))return deleting;
    const {group,avatar}=chatIdentity();
    return {group:isGroup?group:'',avatar:isGroup?'':avatar,file:bareName(name)};
  }
  function syncPinnedRename(event,newName){
    const {group,avatar,file,newFile}=renamedChat(event,newName);
    const oldKey=pinKey({group,avatar,file}), newKey=pinKey({group,avatar,file:newFile});
    const cw=cwPinStore();if(!touchesPin(cw,oldKey))return false;
    if(Object.hasOwn(cw.pinned,oldKey))cw.pinned[newKey]={group,avatar,file_name:newFile+'.jsonl'};
    else cw.unpinned[newKey]=true;
    delete cw.pinned[oldKey];delete cw.unpinned[oldKey];
    return saveCwPinStore(cw);
  }
  function syncPinnedDelete(name,isGroup){
    const key=pinKey(deletedChat(name,isGroup)), cw=cwPinStore();if(!touchesPin(cw,key))return false;
    delete cw.pinned[key];delete cw.unpinned[key];
    return saveCwPinStore(cw);
  }
  const fileStamp=file=>file.match(/^(?:.*? - )?\d{4}-(\d{1,2})-(\d{1,2})\s*@/);
  function shortTitle(file,name,group){
    if(group||!file||/^\d{10,}$/.test(file))return name||file;
    const stamp=fileStamp(file);
    if(stamp)return name+' · '+Number(stamp[1])+'月'+Number(stamp[2])+'日';
    return file
  }
  // 侧栏已按日期分组，自动命名的聊天只显示角色名；dated 标出哪些名字省掉了日期。
  function recentTitle(file,name,group){
    const dated=!group&&Boolean(fileStamp(file));
    return {dated,label:dated?name:shortTitle(file,name,group)};
  }
  function activeRecent(keyOnly=false){
    const ctx=context(), file=ctx.chatId;
    if(!file)return null;
    const group=ctx.groupId??'', actor=currentActor(), avatar=group?'':actor.avatar;
    const key=JSON.stringify([group?'group':'character',group||avatar,file]);
    if(keyOnly)return key;
    // Most recent native content. Never reads a different archive or triggers a save.
    const row=ctx.chat.slice(-6).findLast(m=>!m.is_system&&m.mes.trim());
    if(!row)return null;
    return {key,group,avatar,file,...recentTitle(file,actor.name,group),date:Date.now(),preview:row.mes.slice(0,150),avatarUrl:avatarUrl(avatar)};
  }
  async function readRecents(signal,favorites){
    const ctx=context();
    const response=await doc.defaultView.fetch('api/chats/recent',{
      method:'POST',headers:ctx.getRequestHeaders(),signal,cache:'no-store',
      body:JSON.stringify({max:15,pinned:[...Object.values(pinStore()),...favorites]})
    });
    if(!response.ok)throw Error('Native recent list unavailable');
    const characters=new Map(ctx.characters.map(record=>[record.avatar,record]));
    const groups=new Map(ctx.groups.map(record=>[record.id,record]));
    return (await response.json()).flatMap(({group='',avatar='',file_name,last_mes,mes})=>{
      const actor=group?groups.get(group):characters.get(avatar), file=bareName(file_name);
      if(!actor)return [];
      return [{key:JSON.stringify([group?'group':'character',group||avatar,file]),group,avatar,file,
        ...recentTitle(file,actor.name,group),date:last_mes,preview:mes.slice(0,150),avatarUrl:avatarUrl(avatar),groupPics:group&&actor.members.slice(0,2).map(avatarUrl)}];
    });
  }
  let cancelArchiveHint=null;
  function closeArchiveHint(){cancelArchiveHint?.();}
  function showArchiveHint(file, owner){
    const list=by('select_chat_div'), view=by('shadow_select_chat_popup'), win=doc.defaultView;
    closeArchiveHint();
    const visible=()=>view.style.display==='block';
    let marked=null, frame=0, initiallyVisible=visible();
    const listObserver=new win.MutationObserver(queueFind), viewObserver=new win.MutationObserver(queueFind);
    const onlyOnNewOwner=subscribe(['CHAT_CHANGED'],()=>{if(!sameChat(owner,chatIdentity()))clear();});
    function queueFind(){
      if(frame)return;
      frame=win.requestAnimationFrame(()=>{
        frame=0;
        if(!visible()){if(initiallyVisible)clear();return;}
        initiallyVisible=true;
        if(marked?.isConnected)return;
        marked=list.querySelector('.select_chat_block[file_name="'+win.CSS.escape(file)+'"]');
        if(!marked)return;
        marked.setAttribute('data-cwn-archive-target','');
        marked.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
        // Native search still receives focus and remains usable. We never select or write a file.
        listObserver.disconnect();
      });
    }
    function clear(){
      listObserver.disconnect();viewObserver.disconnect();onlyOnNewOwner();win.clearTimeout(timer);
      win.cancelAnimationFrame(frame);
      marked?.removeAttribute('data-cwn-archive-target');cancelArchiveHint=null;
    }
    cancelArchiveHint=clear;
    listObserver.observe(list,{childList:true});
    viewObserver.observe(view,{attributes:true,attributeFilter:['style']});
    const timer=win.setTimeout(clear,6500);
    if(initiallyVisible)queueFind();
    else nativeHistory();
  }
  // A filename alone is not unique: different characters can have identically named logs.
  // Keep writes and event ordering in ST. Only preflight *names*, not entire chat logs.
  let navigating = false;
  const onWelcome = () => canTemporary() && context().chat.every(m => !m.is_user && /^(welcome|assistant)/.test(m.extra?.type));
  const welcomeDraft = () => onWelcome() ? by('send_textarea').value : '';
  const draftOrEdit = (allowed = '') => {
    const text = by('send_textarea').value;
    return !!(by('curEditTextarea') || by('file_form_input').files.length || (text.trim() && text !== allowed));
  };
  /** 打开一条对话；manage 再打开历史窗口并标出它。那个窗口只显示当前角色的，别的角色要先切过去。 */
  async function followRecent({group, avatar, file}, manage = false) {
    const win = doc.defaultView;
    const skip = message => { win.toastr.info(message); return {ok:false}; };
    if (navigating) return skip('正在切换对话，请稍候。');
    // 选角后可能还要打开指定记录，只放行启动页原有的文字。
    const draft = manage || group ? '' : welcomeDraft();
    if (busy() || draftOrEdit(draft)) return skip('请先处理草稿、编辑或生成中的消息。');
    const belongs = owner => group ? owner.group === group : !owner.group && owner.avatar === avatar;
    const matches = owner => belongs(owner) && owner.file_name === file;
    const origin = chatIdentity();
    if (!manage && matches(origin)) return {ok:true};
    navigating = true;
    try {
      closeArchiveHint();
      const native = await importHostModule('script.js');
      const groups = await importHostModule('scripts/group-chats.js');
      const occupied = () => busy() || draftOrEdit(draft) || native.is_send_press || groups.is_group_generating;
      const getIndex = () => context().characters.findIndex(c => c.avatar === avatar);
      const missing = '这条记录已不存在，未切换对话。';
      if (group ? !context().groups.find(g => g.id === group)?.chats.includes(file) : getIndex() < 0) return skip(missing);
      const check = await win.fetch(group ? 'api/chats/group/info' : 'api/characters/chats', {
        method:'POST',headers:context().getRequestHeaders(),cache:'no-store',
        body:JSON.stringify(group ? {id:file} : {avatar_url:avatar,simple:true})
      });
      if (!check.ok) return skip('无法核对聊天记录，请稍后再试。');
      const list = await check.json();
      // 角色没有聊天目录时，酒馆返回 {error:true} 而不是数组。
      if (![list].flat().some(x => x.file_id === file)) return skip(missing);
      if (!sameChat(chatIdentity(),origin) || occupied() || native.isChatSaving) return skip('对话状态已改变，未继续切换。');
      if (manage && belongs(origin)) { showArchiveHint(file, origin); return {ok:true}; }
      if (!belongs(origin)) {
        if (group) await groups.openGroupById(group);
        else await context().selectCharacterById(getIndex(),{switchMenu:false});
        if (!belongs(chatIdentity())) return skip('当前聊天正在保存，请稍后再试。');
      }
      if (!matches(chatIdentity())) {
        if (occupied()) return skip('请先处理当前对话。');
        if (group) await context().openGroupChat(group,file);
        else await context().openCharacterChat(file);
      }
      if (!matches(chatIdentity())) return skip('没有打开指定记录，请稍后重试。');
      if (group) native.setActiveGroup(group);
      else native.setActiveCharacter(avatar);
      native.saveSettingsDebounced();
      if (manage) showArchiveHint(file, chatIdentity());
      return {ok:true};
    } catch {
      win.toastr.warning('未能打开指定聊天，请检查连接与原始记录。');
      return {ok:false};
    } finally { navigating = false; }
  }
  const post=async(path,body)=>{
    const response=await doc.defaultView.fetch(path,{method:'POST',headers:context().getRequestHeaders(),cache:'no-store',body:JSON.stringify(body)});
    if(!response.ok)throw Error(path+' '+response.status);
    return response.json();
  };
  /** 侧栏直接处理一条对话的公共步骤：一次只做一件，备好酒馆模块，出错就提示。 */
  async function workOn({key},failed,work){
    const win=doc.defaultView, isOpen=()=>activeRecent(true)===key, wasOpen=isOpen();
    const skip=message=>{win.toastr.info(message);return false;};
    if(navigating)return skip('正在处理另一条对话，请稍候。');
    if(busy()||wasOpen&&draftOrEdit())return skip('请先处理草稿、编辑或生成中的消息。');
    navigating=true;
    try{
      const [native,groups,popup,utils]=await Promise.all(['script.js','scripts/group-chats.js','scripts/popup.js','scripts/utils.js'].map(path=>importHostModule(path)));
      // 弹窗开着时对话可能又变了，动手前再核对一次。
      const changed=()=>(isOpen()!==wasOpen||busy()||native.is_send_press||groups.is_group_generating||native.isChatSaving)&&(skip('对话状态已改变，请重试。'),true);
      return await work({native,groups,popup,utils,wasOpen,isOpen,changed});
    }catch(error){
      console.error('[CW] recent chat action failed:',error);
      win.toastr.error(failed);
      return false;
    }finally{navigating=false;}
  }
  /** 改名。不是当前对话就不用酒馆的 renameChat：它会重载当前对话，正在看的位置会丢。 */
  const renameRecent=item=>workOn(item,'对话没有重命名成功，可能已有同名对话。',async({native,groups,popup,wasOpen,changed})=>{
    const {group,avatar,file}=item, {renderTemplateAsync}=await importHostModule('scripts/templates.js');
    const answer=await popup.callGenericPopup(await renderTemplateAsync('chatRename'),popup.POPUP_TYPE.INPUT,file);
    const name=typeof answer==='string'?answer.trim():'';
    if(!name||name===file||changed())return false;
    if(wasOpen){await native.renameChat(file,name);return true;}
    const {sanitizedFileName:saved=name}=await post('api/chats/rename',{is_group:!!group,avatar_url:avatar||undefined,original_file:file+'.jsonl',renamed_file:name+'.jsonl'});
    const {characters,eventSource,eventTypes}=context(), index=characters.findIndex(c=>c.avatar===avatar);
    if(group)await groups.renameGroupChat(group,file,saved);
    // 角色记着上次打开的对话，不跟着改，下次点开会多出一条空对话。
    else if(characters[index].chat===file)await native.updateRemoteChatName(index,saved);
    await eventSource.emit(eventTypes.CHAT_RENAMED,{avatarId:avatar||undefined,groupId:group||undefined,oldFileName:file+'.jsonl',newFileName:saved+'.jsonl'});
    return true;
  });
  const exportRecent=item=>workOn(item,'对话没有导出成功，请检查连接后重试。',async({native,utils,wasOpen})=>{
    const {group,avatar,file}=item, name=file+'.txt';
    if(wasOpen)await native.saveChatConditional();
    const {result}=await post('api/chats/export',{is_group:!!group,avatar_url:avatar||undefined,file:file+'.jsonl',exportfilename:name,format:'txt'});
    utils.download(result,name,'text/plain');
    doc.defaultView.toastr.success('对话已导出。');
    return true;
  });
  /** 确认后删除一条对话。删当前对话要先切走：内存里还留着它，先删会把内容存进别的文件。 */
  const deleteRecent=item=>workOn(item,'对话没有删除成功，请检查连接后重试。',async({native,groups,popup,utils,wasOpen,isOpen,changed})=>{
    const {group,avatar,file,label}=item, {Popup,POPUP_RESULT}=popup;
    if(await Popup.show.confirm('删除这个对话？','「'+utils.escapeHtml(label)+'」会被永久删除，无法撤销。',{okButton:'删除',cancelButton:'取消'})!==POPUP_RESULT.AFFIRMATIVE||changed())return false;
    // 酒馆的删除函数失败时不抛错，只有真的删掉才发事件。
    let gone=false;
    const off=subscribe([group?'GROUP_CHAT_DELETED':'CHAT_DELETED'],name=>{if(bareName(name)===file)gone=true;});
    deleting={group,avatar,file};
    try{
      if(group)await (wasOpen?groups.deleteGroupChat:groups.deleteGroupChatByName)(group,file);
      else{
        if(wasOpen){
          const time=chat=>parseRecentTime(chat.last_mes??0)??0;
          const [next]=Object.values(await post('api/characters/chats',{avatar_url:avatar})).filter(chat=>chat.file_name&&bareName(chat.file_name)!==file).sort((a,b)=>time(b)-time(a));
          if(next)await context().openCharacterChat(bareName(next.file_name));
          else await native.doNewChat();
          if(isOpen())throw Error('Still on the chat being deleted');
        }
        await native.deleteCharacterChatByName(String(context().characters.findIndex(c=>c.avatar===avatar)),file);
      }
    }finally{off();deleting=null;}
    if(!gone)throw Error('Native delete did not finish');
    return true;
  });

  const recentRow=()=>by('chat').querySelector(':scope > .mes.last_mes');
  function overswipe(index,message){
    if(!message)return 'none';
    if(typeof message.extra?.overswipe_behavior==='string')return message.extra.overswipe_behavior;
    if(message.extra?.swipeable===false||message.extra?.isSmallSys)return 'none';
    if(index===0&&!context().chatMetadata?.tainted)return 'pristine_greeting';
    if(!message.is_user&&!message.is_system)return 'regenerate';
    return 'loop';
  }
  function projection(row){
    const index=Number(row.getAttribute('mesid')), message=context().chat[index];
    const count=message?.swipes?.length??0, current=Number(message?.swipe_id??0);
    const mode=overswipe(index,message);
    const swipeable=Boolean(message)&&message.extra?.swipeable!==false&&!message.extra?.isSmallSys&&!message.is_user;
    return {count,current,swipeable,canGenerate:swipeable&&mode==='regenerate',canLoop:swipeable&&(mode==='loop'||mode==='pristine_greeting')};
  }
  const busy=()=>doc.body.dataset.generating==='true';
  // 执行斜杠命令或没连接 API 时，酒馆也会发 GENERATION_STARTED，却不发结束事件；等它标记“生成中”才算真的开始。
  function onGenerating(fn){
    let pending=false;
    const begin=()=>{if(pending&&busy()){pending=false;fn();}};
    const off=subscribe(['GENERATION_STARTED'],(type,_,dry)=>{
      if(dry===true)return;
      pending=!['quiet','impersonate'].includes(type);begin();
    });
    const watch=new doc.defaultView.MutationObserver(begin);
    watch.observe(doc.body,{attributes:true,attributeFilter:['data-generating']});
    return ()=>{off();watch.disconnect();};
  }
  let swipePending=false;
  function swipeAvailable(){
    const api=context().swipe;
    if(swipePending||!api)return false;
    if(api.state)return api.state()==='none';
    return Boolean(api.left&&api.right&&api.isAllowed?.());
  }
  async function swipe(row,action,event){
    if(busy()||!swipeAvailable()||row!==recentRow()||Number(row.getAttribute('mesid'))!==context().chat.length-1)return;
    if(by('curEditTextarea')){doc.defaultView.toastr.warning('请先完成消息编辑。');return;}
    const {count,current,swipeable,canGenerate,canLoop}=projection(row);
    if(!count||!swipeable)return;
    // 酒馆的 regenerate 会删掉整楼。跳到末尾之后的空位才会保留已有回复；未改动的开场白越界只会回绕，不触发生成。
    let forceSwipeId;
    if(action==='roll'){
      if(!canGenerate)return;
      forceSwipeId=count;
    }else if(action==='left'){
      if(count<2)return;
      forceSwipeId=(current+count-1)%count;
    }else if(current+1<count){
      forceSwipeId=current+1;
    }else if(canGenerate){
      forceSwipeId=count;
    }else if(canLoop&&count>=2){
      forceSwipeId=0;
    }else{
      return;
    }
    const direction=action==='left'?'left':'right';
    const api=context().swipe;
    swipePending=true;
    try{
      if(api.to){
        await api.to(event,direction,{source:'swipe_picker',forceDuration:0,forceSwipeId});
        return;
      }
      // Go-Enhanced 只能逐条翻页。让宿主同步每条回复，末条再右翻一次才会追加。
      const message=context().chat.at(-1);
      if(action==='roll'){
        for(let i=current;i<count-1;i++){
          await api.right(event,{message});
          if(context().chat.at(-1)!==message||row!==recentRow()||busy()||by('curEditTextarea')||
             !api.isAllowed()||message.swipe_id!==i+1||message.swipes.length!==count)return;
        }
      }
      await api[direction](event,{message});
    }finally{swipePending=false;}
  }
  function chatIdentity(){
    const {group,file,name}=info();
    return {group,avatar:group?'':currentActor()?.avatar??'',file_name:file,name};
  }
  function messageIdentity(index){
    const msg=context().chat[index], owner=chatIdentity();
    if(!msg)return null;
    return {owner,index,raw:msg.mes,sendDate:String(msg.send_date),user:!!msg.is_user};
  }
  // 收藏句子里可能有 2.0 存下的旧记录，文件名带 .jsonl。
  function sameChat(a,b){return a.group===b.group&&a.avatar===b.avatar&&a.file_name===bareName(b.file_name);}
  function findUniqueMessage(q){
    if(!sameChat(chatIdentity(),q.owner))return null;
    const same=m=>m.mes===q.raw&&String(m.send_date)===q.sendDate&&!!m.is_user===!!q.user;
    const {chat}=context(), index=chat.findIndex(same);
    return index===chat.findLastIndex(same)?messageIdentity(index):null;
  }
  async function revealMessage(source){
    const host=by('chat'), find=()=>host.querySelector(':scope > .mes[mesid="'+source.index+'"]');
    if(!find()){
      const first=Number(host.querySelector(':scope > .mes[mesid]').getAttribute('mesid'));
      await (await importHostModule('script.js')).showMoreMessages(first-source.index+1);
    }
    const now=messageIdentity(source.index);
    return now&&sameChat(now.owner,source.owner)&&now.raw===source.raw&&now.sendDate===source.sendDate?find():null;
  }
  async function currentAccount(){
    return (await importHostModule('scripts/user.js')).getCurrentUserHandle();
  }
  async function searchLibrary(query, signal, emit){
    const ctx=context();if(!ctx.getRequestHeaders)throw Error('搜索服务未就绪');
    const needle=query.toLocaleLowerCase();
    const actors=[
      ...ctx.characters.map(a=>({name:a.name,avatar:a.avatar,group:''})),
      ...ctx.groups.map(g=>({name:g.name,avatar:'',group:g.id}))
    ];
    const fetchLocal=async(rel,body)=>{
      const r=await doc.defaultView.fetch(rel,{method:'POST',headers:ctx.getRequestHeaders(),signal,body:JSON.stringify(body)});
      if(!r.ok)throw Error('HTTP '+r.status);
      return await r.json();
    };
    const result=[];let next=0,checked=0,failed=0;
    emit('state',{checked,total:actors.length,failed,done:false});
    const search=async()=>{
      while(next<actors.length&&!signal.aborted){
        const actor=actors[next++];
        try{
          const data=await fetchLocal('api/chats/search',actor.group?{query,group_id:actor.group}:{query,avatar_url:actor.avatar});
          for(const row of data){
            const file=row.file_name;
            const item={...actor,key:JSON.stringify([actor.group||actor.avatar,file]),file,preview:row.preview_message.slice(0,170),last:Date.parse(row.last_mes)||0};
            result.push(item);emit('row',item);
          }
        }catch{
          if(signal.aborted)return;
          failed++;
        }
        emit('state',{checked:++checked,total:actors.length,failed,done:false});
      }
    };
    await Promise.all(Array.from({length:Math.min(4,actors.length)},search));
    if(signal.aborted)return;
    const top=result.sort((a,b)=>b.last-a.last).slice(0,30);next=0;
    const snippets=async()=>{
      while(next<top.length&&!signal.aborted){
        const a=top[next++];
        try{
          const items=await fetchLocal(a.group?'api/chats/group/get':'api/chats/get',a.group?{id:a.file}:{ch_name:a.name,file_name:a.file,avatar_url:a.avatar});
          for(let i=items.length-1;i>=0;i--){
            const text=(items[i].mes??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' '),found=text.toLocaleLowerCase().indexOf(needle);
            if(found<0)continue;emit('excerpt',{key:a.key,preview:text.slice(Math.max(0,found-42),found+needle.length+65)});break;
          }
        }catch{/* 取不到正文就留着搜索接口给的预览 */}
      }
    };
    await Promise.all(Array.from({length:Math.min(3,top.length)},snippets));
    if(!signal.aborted)emit('state',{checked,total:actors.length,failed,done:true});
  }
  const canTemporary=()=>{const ctx=context();return !ctx.groupId&&ctx.characterId===undefined;};
  // 'none' 是酒馆给没有头像的角色填的值，群聊没有头像。
  const avatarUrl=avatar=>!avatar||avatar==='none'?'':context().getThumbnailUrl('avatar',avatar);
  const nativeHistory=()=>invoke(by('option_select_chat'),'#option_select_chat');
  function deleteMessage(row) {
    const id = Number(row?.getAttribute?.('mesid'));
    if (!Number.isInteger(id) || id < 0) return false;
    const ctx = context();
    const message = ctx.chat?.[id];
    if (typeof ctx.deleteMessage !== 'function' || !message) return false;
    const confirm = ctx.powerUserSettings?.confirm_message_delete !== false;
    const selectedSwipe = message.swipe_id ?? undefined;
    const swipes = Array.isArray(message.swipes) ? message.swipes : [];
    const canDeleteSwipe = confirm
      && !message.is_user
      && swipes.length > 1
      && id === ctx.chat.length - 1
      && selectedSwipe !== undefined;
    void ctx.deleteMessage(id, canDeleteSwipe ? selectedSwipe : undefined, confirm);
    return true;
  }
  return {
    personaImage:async()=>{const p=await importHostModule('scripts/personas.js');return p.getUserAvatar(p.user_avatar);},
    searchLibrary,avatarUrl,
    speakerPortraits(){
      const {groupId,characters}=context(), actor=currentActor();
      const records=groupId?actor.members.slice(0,2).map(name=>characters.find(c=>c.avatar===name)):[actor];
      return records.filter(Boolean).map(({name,avatar})=>({name,avatar}));
    },
    shortTitle,draftOrEdit,
    actorOptions:()=>{
      const {characters,characterId,groupId}=context();return characters.map((a,i)=>({name:a.name,avatar:a.avatar,active:!groupId&&String(i)===characterId}));
    },
    chooseActor:async avatar=>{
      if(busy()||draftOrEdit(welcomeDraft()))return false;
      const {characters,characterId,groupId,selectCharacterById}=context(), i=characters.findIndex(a=>a.avatar===avatar);
      if(groupId||String(i)!==characterId)await selectCharacterById(i);
      return true;
    },
    // 欢迎页只容得下酒馆自己的开场提示；有了别的消息就按普通对话显示，免得叠在问候语下面。
    welcomeState:()=>({show:onWelcome(),person:context().name1}),
    canTemporary,
    // 和酒馆自己的判断一致：没选角色，当前名字是内置的 Assistant。
    inTemporary:()=>canTemporary()&&context().name2==='Assistant',
    temporary:async()=>(await importHostModule('script.js')).newAssistantChat({temporary:true}),
    // 除了开头那条提示还有别的消息，就先确认：退出后酒馆不留记录。
    async leaveTemporary(){
      if(context().chat.length>1){
        const {Popup,POPUP_RESULT}=await importHostModule('scripts/popup.js');
        if(await Popup.show.confirm('退出临时聊天？','这段对话会被删除。想留着的话，先点对话开头的“保存”。',{okButton:'退出'})!==POPUP_RESULT.AFFIRMATIVE)return;
      }
      invoke(by('option_close_chat'),'#option_close_chat');
    },
    chatIdentity,messageIdentity,findUniqueMessage,revealMessage,currentAccount,
    floorEnd:()=>context().chat.length,
    previousUserFloor:before=>{
      const list=context().chat;
      for(let i=Math.min(before,list.length)-1;i>=0;i--)if(list[i].is_user)return i;
      return null;
    },
    userFloors:(before,count)=>{
      const list=context().chat, items=[];let i=before;
      while(i>0&&items.length<count){const id=--i; if(list[id].is_user)items.push({id,text:list[id].mes.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,160)});}
      return {before:i,items};
    },
    swipe,swipeProjection:projection,swipeAvailable,deleteMessage,
    fontState:()=>{
      const {value,min,max}=by('font_scale');return {ok:true,value:Number(value),min:Number(min),max:Number(max)};
    },
    adjustFont:step=>{
      const ctl=by('font_scale');ctl.value=step===null?1:Number(ctl.value)+step;
      doc.defaultView.jQuery(ctl).trigger('input',{forced:true});
    },
    recentReady,readRecents,activeRecent,followRecent,renameRecent,exportRecent,deleteRecent,closeArchiveHint,isPinned,
    pinnedSnapshot:()=>{const view=pinStore();return record=>Object.hasOwn(view,pinKey(record));},togglePinned,syncPinnedRename,syncPinnedDelete,renamedChat,deletedChat,nodes,context,
    autoScroll: () => {
      const { auto_scroll_chat_to_bottom: enabled, waifuMode } = context().powerUserSettings;
      return { enabled, waifuMode };
    },
    importHostModule, runExtensionUpdateHook, warnMissing, invoke, extraDrawers, holdPinnedDrawers,
    closeOtherDrawers: keep => {
      for (const [key, id] of Object.entries(endpoint)) {
        if (key !== keep && by(id)?.querySelector(':scope > .drawer-content.openDrawer')) drawer(key);
      }
      const extras = extraDrawers();
      for (const extra of extras) {
        if (extra.id !== keep && extra.panel?.classList.contains('openDrawer')) extra.toggle.click();
      }
      // 酒馆的 doNavbarIconClick 只要发现页面里还有未固定的 .openDrawer，就会先等待动画时长再开新面板，
      // 造成切换抽屉时短暂消失。把残留的未固定面板同步收起，让目标抽屉在同一次点击内立即打开。
      const keepPanel = endpoint[keep]
        ? by(endpoint[keep])?.querySelector(':scope > .drawer-content')
        : extras.find(extra => extra.id === keep)?.panel;
      for (const node of doc.querySelectorAll('.openDrawer')) {
        if (node === keepPanel || node.classList.contains('pinnedOpen')) continue;
        const icon = node.closest?.('.drawer')?.querySelector('.openIcon');
        if (icon && !icon.classList.contains('drawerPinnedOpen')) {
          icon.classList.remove('openIcon');
          icon.classList.add('closedIcon');
        }
        node.classList.remove('openDrawer');
        node.classList.add('closedDrawer');
      }
    },
    drawer, subscribe, listenersOf, info, drawerPanel: key => by(endpoint[key]).querySelector(':scope > .drawer-content'),
    isBusy: busy, onGenerating, nativeHistory, atLast: recentRow,
    nativeNew: () => invoke(by('option_start_new_chat'), '#option_start_new_chat'),
  };
}
