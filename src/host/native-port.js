/** ST owns its data, native nodes, attachment lifecycle, writes, and generation. */
export function createNativePort(doc, context) {
  const by = id => doc.getElementById(id);
  const nodes = () => ({
    chat: by('chat'), form: by('send_form'), textarea: by('send_textarea'),
    holder: by('top-settings-holder'), send: by('send_but'), stop: by('mes_stop'),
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
    if (!label || warnedMissing.has(label)) return;
    warnedMissing.add(label);
    console.warn('[CW] missing host element:', label);
  }
  function invoke(node, label = '') {
    if (!node?.isConnected) {
      if (label) warnMissing(label);
      return false;
    }
    if (node.disabled) return false;
    node.click();
    return true;
  }
  function drawer(section) {
    const id = endpoint[section];
    return invoke(by(id)?.querySelector(':scope > .drawer-toggle'), id ? `#${id} > .drawer-toggle` : `drawer:${section}`);
  }
  function extraDrawers() {
    const holder = by('top-settings-holder');
    if (!holder) return [];
    const out = [];
    for (const node of holder.querySelectorAll(':scope > .drawer')) {
      if (!node.isConnected || node.hidden || node.classList.contains('displayNone') || node.style.display === 'none') continue;
      const id = node.id || '';
      if (id && nativeDrawerIds.has(id)) continue;
      const toggle = node.querySelector(':scope > .drawer-toggle');
      if (!toggle?.isConnected || toggle.hidden || toggle.style.display === 'none') continue;
      const panel = node.querySelector(':scope > .drawer-content') || null;
      const iconEl = toggle.querySelector('.drawer-icon,[title],[aria-label]');
      const rawLabel = toggle.getAttribute('title') || toggle.getAttribute('aria-label')
        || iconEl?.getAttribute('title') || iconEl?.getAttribute('aria-label')
        || toggle.textContent?.trim() || id;
      const label = String(rawLabel || '').replace(/\s+/g, ' ').trim();
      if (!label) continue;
      out.push({ id: id || label, label, toggle, panel, drawer: node });
    }
    return out;
  }
  function importHostModule(relPath) {
    return import(new URL(relPath, doc.baseURI).href);
  }
  function subscribe(names, callback) {
    const {eventSource, eventTypes} = context() ?? {};
    const keys = [...new Set(names.map(key => eventTypes?.[key]).filter(Boolean))];
    for (const id of keys) eventSource?.on(id, callback);
    return () => { for (const id of keys) eventSource?.removeListener(id, callback); };
  }
  function info() {
    const ctx = context();
    const group = ctx?.groups?.find(g => String(g.id) === String(ctx?.groupId));
    return { name: group?.name ?? ctx?.characters?.[ctx?.characterId]?.name ?? '', file: ctx?.chatId ?? '', persona: ctx?.name1 ?? 'User', group:String(group?.id??'') };
  }
  function recentReady(){return Boolean(context()?.getRequestHeaders&&(context()?.characters?.length || context()?.groups?.length));}
  const cwPinKey='cw3:pinnedChats';
  function readJsonStore(key){
    try{const out=JSON.parse(context()?.accountStorage?.getItem(key)??'{}');return out&&typeof out==='object'&&!Array.isArray(out)?out:{};}catch{return {};}
  }
  function nativePinStore(){return readJsonStore('pinnedChats');}
  function cwPinStore(){
    const raw=readJsonStore(cwPinKey);
    const pinned=raw.pinned&&typeof raw.pinned==='object'&&!Array.isArray(raw.pinned)?raw.pinned:{};
    const unpinned=raw.unpinned&&typeof raw.unpinned==='object'&&!Array.isArray(raw.unpinned)?raw.unpinned:{};
    return {pinned,unpinned};
  }
  function saveCwPinStore(overlay){
    const store=context()?.accountStorage;if(!store?.setItem)return false;
    try{store.setItem(cwPinKey,JSON.stringify({pinned:overlay.pinned,unpinned:overlay.unpinned}));return true;}catch{return false;}
  }
  function pinStore(){
    const native=nativePinStore(), cw=cwPinStore(), out={};
    for(const [k,v] of Object.entries(native)){
      if(!Object.hasOwn(cw.unpinned,k)&&v&&typeof v==='object')out[k]=v;
    }
    for(const [k,v] of Object.entries(cw.pinned)){
      if(v&&typeof v==='object')out[k]=v;
    }
    return out;
  }
  function pinKey(record){
    const file=String(record?.file??record?.file_name??'').replace(/\.jsonl$/i,'');
    return (record?.group?'group_'+record.group:'')+(record?.avatar?'char_'+record.avatar:'')+'_'+file+'.jsonl';
  }
  function isPinned(record){return Object.hasOwn(pinStore(),pinKey(record));}
  // Keep ST's 'pinnedChats' untouched so its in-memory welcome cache never clobbers CW pins on rename.
  function togglePinned(record){
    const store=context()?.accountStorage;if(!store?.setItem)return false;
    const file=String(record?.file??record?.file_name??'').replace(/\.jsonl$/i,'');
    if(!file||(!record?.group&&!record?.avatar))return false;
    const key=pinKey(record), native=nativePinStore(), cw=cwPinStore();
    const pinnedNow=Object.hasOwn(cw.pinned,key)||(Object.hasOwn(native,key)&&!Object.hasOwn(cw.unpinned,key));
    if(pinnedNow){
      delete cw.pinned[key];
      if(Object.hasOwn(native,key))cw.unpinned[key]=true;
      else delete cw.unpinned[key];
    }else{
      delete cw.unpinned[key];
      if(!Object.hasOwn(native,key))cw.pinned[key]={group:String(record.group??''),avatar:String(record.avatar??''),file_name:file+'.jsonl'};
    }
    return saveCwPinStore(cw);
  }
  /** 读出改名事件涉及的聊天；置顶和收藏都靠它跟着改名。 */
  function renamedChat(first,second){
    let oldFile='',newFile='',group='',avatar='';
    if(first&&typeof first==='object'){
      oldFile=String(first.oldFileName??first.oldName??first.old??'');
      newFile=String(first.newFileName??first.newName??first.new??'');
      group=String(first.group??first.groupId??'');
      // 酒馆的事件里角色字段叫 avatarId；读不到会错记到当前聊天的角色上。
      avatar=group?'':String(first.avatar??first.avatarId??'');
    }else{
      oldFile=String(first??'');
      newFile=String(second??'');
    }
    oldFile=oldFile.replace(/\.jsonl$/i,'');
    newFile=newFile.replace(/\.jsonl$/i,'');
    if(!oldFile||!newFile||oldFile===newFile)return null;
    if(!group&&!avatar){const owner=chatIdentity();group=owner.group;avatar=owner.avatar;}
    return group||avatar?{group,avatar,file:oldFile,newFile}:null;
  }
  /** 删除事件只带文件名，归属按当前聊天算。 */
  function deletedChat(target,isGroup=false){
    const file=String(typeof target==='string'?target:(target?.file_name??target?.file??target?.id??'')).replace(/\.jsonl$/i,'');
    const owner=chatIdentity(), group=isGroup?owner.group:'', avatar=isGroup?'':owner.avatar;
    return file&&(group||avatar)?{group,avatar,file}:null;
  }
  function syncPinnedRename(first,second){
    const moved=renamedChat(first,second);if(!moved)return false;
    const {group,avatar,file:oldFile,newFile}=moved;
    const oldKey=pinKey({group,avatar,file:oldFile}), newKey=pinKey({group,avatar,file:newFile});
    const cw=cwPinStore();
    let changed=false;
    if(Object.hasOwn(cw.pinned,oldKey)){
      delete cw.pinned[oldKey];
      cw.pinned[newKey]={group,avatar,file_name:newFile+'.jsonl'};
      changed=true;
    }
    if(Object.hasOwn(cw.unpinned,oldKey)){
      delete cw.unpinned[oldKey];
      cw.unpinned[newKey]=true;
      changed=true;
    }
    return changed?saveCwPinStore(cw):false;
  }
  function syncPinnedDelete(target,isGroup=false){
    const gone=deletedChat(target,isGroup);if(!gone)return false;
    const key=pinKey(gone), cw=cwPinStore();
    let changed=false;
    if(Object.hasOwn(cw.pinned,key)){delete cw.pinned[key];changed=true;}
    if(Object.hasOwn(cw.unpinned,key)){delete cw.unpinned[key];changed=true;}
    return changed?saveCwPinStore(cw):false;
  }
  function shortTitle(file,name,group){
    if(group||!file||/^\d{10,}$/.test(file))return String(name||file||'');
    const raw=String(file).replace(/\.jsonl$/i,'');
    const stamp=raw.match(/^(?:.*? - )?\d{4}-(\d{1,2})-(\d{1,2})\s*@/);
    if(stamp)return (name||'对话')+' · '+Number(stamp[1])+'月'+Number(stamp[2])+'日';
    return raw
  }
  function activeRecent(keyOnly=false){
    const ctx=context(), raw=ctx?.chatId;
    if(typeof raw!=='string'||!raw)return null;
    const file=raw.replace(/\.jsonl$/i,''), group=String(ctx.groupId??''), base=new URL('./',doc.baseURI);
    const actor=group?ctx.groups?.find(g=>String(g.id)===group):ctx.characters?.[ctx.characterId];
    const avatar=group?'':String(actor?.avatar??'');
    if(!file||(!group&&!avatar)||!actor)return null;
    const key=JSON.stringify([group?'group':'character',group||avatar,file]);
    if(keyOnly)return key;
    const messages=ctx.chat;
    if(!Array.isArray(messages)||!messages.length)return null;
    // Most recent native content. Never reads a different archive or triggers a save.
    let row=null;for(let i=messages.length-1;i>=Math.max(0,messages.length-6);i--){
      const candidate=messages[i];if(!candidate?.is_system&&typeof candidate?.mes==='string'&&candidate.mes.trim()){row=candidate;break;}
    }
    if(!row)return null;
    let avatarUrl=null;
    if(avatar&&ctx.getThumbnailUrl)try{
      const thumb=new URL(ctx.getThumbnailUrl('avatar',avatar),base);if(thumb.origin===base.origin)avatarUrl=thumb.href;
    }catch{}
    return {key,group,avatar,file,label:shortTitle(file,actor.name,group),date:Date.now(),preview:row.mes.slice(0,150),avatarUrl};
  }
  async function readRecents(signal,favorites=[]){
    const ctx=context();
    const base=new URL('./',doc.baseURI);
    const response=await doc.defaultView.fetch(new URL('api/chats/recent',base),{
      method:'POST',headers:ctx.getRequestHeaders(),signal,cache:'no-store',
      body:JSON.stringify({max:15,pinned:[...Object.values(pinStore()),...favorites]})
    });
    if(!response.ok)throw Error('Native recent list unavailable');
    const data=await response.json();if(!Array.isArray(data))return [];
    const characters=new Map(ctx.characters.map(record=>[record.avatar,record]));
    const groups=new Map((ctx.groups??[]).map(record=>[String(record.id),record]));
    return data.flatMap(record=>{
      const group=record.group==null?'':String(record.group);
      const avatar=group?'':String(record.avatar??'');
      const actor=group?groups.get(group):characters.get(avatar);
      const file=typeof record.file_name==='string'?record.file_name.replace(/\.jsonl$/i,''):'';
      if(!file||!actor)return [];
      let thumb=null;
      if(avatar&&ctx.getThumbnailUrl)try{
        const u=new URL(ctx.getThumbnailUrl('avatar',avatar),base);if(u.origin===base.origin)thumb=u.href;
      }catch{}
      return [{key:JSON.stringify([group?'group':'character',group||avatar,file]),group,avatar,file,
        label:shortTitle(file,actor.name,group), date:record.last_mes,preview:typeof record.mes==='string'?record.mes.slice(0,150):'',avatarUrl:thumb,groupPics:group?(actor.members||[]).slice(0,2).map(a=>ctx.getThumbnailUrl?.('avatar',a)).filter(Boolean):null}];
    });
  }
  let cancelArchiveHint=null;
  function closeArchiveHint(){cancelArchiveHint?.();}
  function showArchiveHint(record, owner, operation=''){
    const list=by('select_chat_div'), view=by('shadow_select_chat_popup'), native=by('option_select_chat'), win=doc.defaultView;
    if(!native||!list||!view||!win)return invoke(native);
    closeArchiveHint();
    let marked=null, frame=0, timer=0, initiallyVisible=view.style.display==='block';
    const file=String(record.file??'').replace(/\.jsonl$/i,'');
    if(!file)return false;
    const currentlyVisible=()=>view.style.display==='block';
    const listObserver=new win.MutationObserver(queueFind), viewObserver=new win.MutationObserver(queueFind);
    const onlyOnNewOwner=subscribe(['CHAT_CHANGED'],()=>{if(!sameChat(owner,chatIdentity()))clear();});
    function queueFind(){
      if(frame)return;
      frame=win.requestAnimationFrame(()=>{
        frame=0;
        if(!sameChat(owner,chatIdentity()))return clear();
        if(!currentlyVisible()){if(initiallyVisible)clear();return;}
        initiallyVisible=true;
        if(marked?.isConnected)return;
        const css=win.CSS;
        const selector=css?.escape?'.select_chat_block:is([file_name="'+css.escape(file)+'"],[file_name="'+css.escape(file+'.jsonl')+'"])':null;
        marked=selector?list.querySelector(selector):[...list.querySelectorAll('.select_chat_block[file_name]')].find(row=>row.getAttribute('file_name')?.replace(/\.jsonl$/i,'')===file);
        if(!marked)return;
        marked.setAttribute('data-cwn-archive-target','');
        marked.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
        // Native search still receives focus and remains usable. We never select or write a file.
          listObserver.disconnect();
          // Never perform a destructive action from the recent list. Hand off
          // management to the exact native row; it owns dialogs and file I/O.
          if(operation==='rename')marked.querySelector('.renameChatButton')?.click();
          if(operation==='export')marked.querySelector('.exportChatButton')?.click();
      });
    }
    function clear(){
      listObserver.disconnect();viewObserver.disconnect();onlyOnNewOwner();win.clearTimeout(timer);
      if(frame)win.cancelAnimationFrame(frame);
      marked?.removeAttribute('data-cwn-archive-target');if(cancelArchiveHint===clear)cancelArchiveHint=null;
    }
    cancelArchiveHint=clear;
    listObserver.observe(list,{childList:true});
    viewObserver.observe(view,{attributes:true,attributeFilter:['style']});
    timer=win.setTimeout(clear,6500);
    queueFind();
    if(initiallyVisible)return true;
    if(invoke(native))return true;
    clear();return false;
  }
  // A filename alone is not unique: different characters can have identically named logs.
  // Keep writes and event ordering in ST. Only preflight *names*, not entire chat logs.
  let navigating = false;
  const draftOrEdit = () => !!(by('curEditTextarea') || by('send_textarea')?.value?.trim() ||
    by('file_form_input')?.files?.length || doc.querySelector('#file_form input[type=file]')?.files?.length);
  async function followRecent(record, operation = '') {
    const win = doc.defaultView;
    const skip = message => { win.toastr?.info?.(message); return {ok:false}; };
    if (navigating) return skip('正在切换对话，请稍候。');
    if (!context() || busy() || draftOrEdit()) return skip('请先处理草稿、编辑或生成中的消息。');
    const group = String(record?.group ?? ''), avatar = group ? '' : String(record?.avatar ?? '');
    const file = String(record?.file ?? '').replace(/\.jsonl$/i, '');
    if ((!group && !avatar) || !file) return skip('无法识别这条记录。');
    const belongs = owner => group ? owner.group === group : !owner.group && owner.avatar === avatar;
    const matches = owner => belongs(owner) && owner.file_name.replace(/\.jsonl$/i, '') === file;
    const origin = chatIdentity();
    if (operation && !belongs(origin)) return skip('请先打开对应的聊天再管理记录。');
    if (!operation && matches(origin)) return {ok:true};
    navigating = true;
    try {
      closeArchiveHint();
      const native = await import(new URL('script.js', doc.baseURI).href);
      const groups = await import(new URL('scripts/group-chats.js', doc.baseURI).href);
      const occupied = () => busy() || draftOrEdit() || native.is_send_press || groups.is_group_generating || native.isChatSaving;
      const getGroup = () => context()?.groups?.find(g => String(g.id) === group);
      const getIndex = () => context()?.characters?.findIndex(c=>c?.avatar===avatar) ?? -1;
      const missing = '这条记录已不存在，未切换对话。';
      if (group ? !getGroup()?.chats?.includes(file) : getIndex() < 0) return skip(missing);
      const check = await win.fetch(new URL(group ? 'api/chats/group/info' : 'api/characters/chats', doc.baseURI), {
        method:'POST',headers:context().getRequestHeaders(),cache:'no-store',
        body:JSON.stringify(group ? {id:file} : {avatar_url:avatar,simple:true})
      });
      if (!check.ok) return skip('无法核对聊天记录，请稍后再试。');
      const list = await check.json();
      const isFile = x => x?.file_name === file+'.jsonl' || x?.file_id === file;
      if (!(group ? isFile(list) && getGroup()?.chats?.includes(file) : Array.isArray(list) && list.some(isFile) && getIndex()>=0)) return skip(missing);
      if (!sameChat(chatIdentity(),origin) || occupied()) return skip('对话状态已改变，未继续切换。');
      if (operation) return {ok:!!showArchiveHint(record,origin,operation)};
      if (!belongs(origin)) {
        if (group) await groups.openGroupById(getGroup().id);
        else await context().selectCharacterById(getIndex(),{switchMenu:false});
        if (!belongs(chatIdentity())) return skip('当前聊天正在保存，请稍后再试。');
      }
      if (!matches(chatIdentity())) {
        if (busy() || draftOrEdit() || native.is_send_press || groups.is_group_generating) return skip('请先处理当前对话。');
        if (group) await context().openGroupChat(getGroup().id,file);
        else await context().openCharacterChat(file);
      }
      if (!matches(chatIdentity())) return skip('没有打开指定记录，请稍后重试。');
      if (group) native.setActiveGroup(getGroup().id);
      else native.setActiveCharacter(avatar);
      native.saveSettingsDebounced();
      return {ok:true};
    } catch (error) {
      win.toastr?.warning?.('未能打开指定聊天，请检查连接与原始记录。');
      return {ok:false};
    } finally { navigating = false; }
  }

  const recentRow=()=>by('chat')?.querySelector(':scope > .mes.last_mes');
  function messageData(row){
    const ctx=context(), id=Number(row?.getAttribute('mesid'));
    if(!Number.isInteger(id)||id<0||row!==recentRow()||id!==ctx?.chat?.length-1)return null;
    const data=ctx.chat[id];return data&&!data.is_user&&!data.is_system?{ctx,id,data}:null;
  }
  function projection(row){
    const resolved=messageData(row), data=resolved?.data;
    const count=Array.isArray(data?.swipes)?data.swipes.length:0;
    return {count,current:Math.min(count-1,Math.max(0,Number(data?.swipe_id)||0))};
  }
  const busy=()=>doc.body?.dataset.generating==='true'||context()?.isGenerating?.()===true;
  let swipePending=false;
  async function swipe(row,direction,event){
    const live=messageData(row), model=projection(row), api=live?.ctx.swipe;
    if(!live||busy()||swipePending||(direction==='left'?model.count<2:direction!=='right'||!model.count))return false;
    try{
      if(api?.state&&api.state()!=='none')return false;
      if(typeof api?.to!=='function')return invoke(row.querySelector(direction==='left'?':scope>.swipe_left':':scope>.swipeRightBlock>.swipe_right'));
      const over=direction==='right'&&model.current===model.count-1;
      const options={source:'swipe_picker',message:live.data,forceMesId:live.id,forceDuration:0};
      if(!over)options.forceSwipeId=(model.current+model.count+(direction==='left'?-1:1))%model.count;
      swipePending=true;await api.to(event,direction,options);return true;
    }catch{return false;}finally{swipePending=false;}
  }
  function chatIdentity(){
    const ctx=context(),group=String(ctx?.groupId??''),avatar=group?'':String(ctx?.characters?.[ctx?.characterId]?.avatar??'');
    return {group,avatar,file_name:String(ctx?.getCurrentChatId?.()||ctx?.chatId||''),name:info().name};
  }
  function messageIdentity(index){
    const ctx=context(), msg=ctx?.chat?.[index], owner=chatIdentity();
    if(!Number.isSafeInteger(index)||typeof msg?.mes!=='string'||!(owner.avatar||owner.group)||!owner.file_name)return null;
    return {owner,index,raw:msg.mes,sendDate:String(msg.send_date),user:!!msg.is_user};
  }
  function sameChat(a,b){return a.group===b.group&&a.avatar===b.avatar&&a.file_name.replace(/\.jsonl$/i,'')===String(b.file_name||'').replace(/\.jsonl$/i,'');}
  function findUniqueMessage(q){
    const ctx=context(), record=chatIdentity();if(!sameChat(record,q.owner))return null;
    let index=-1;
    for(let i=0;i<(ctx?.chat?.length??0);i++){const m=ctx.chat[i];if(m?.mes===q.raw&&String(m.send_date)===q.sendDate&&!!m.is_user===!!q.user){if(index>=0)return null;index=i;}}
    return index>=0?messageIdentity(index):null;
  }
  async function revealMessage(source){
    const ctx=context(), currentChat=ctx?.chat, host=by('chat');
    if(!currentChat||!host||!sameChat(chatIdentity(),source.owner))return null;
    const find=()=>host.querySelector(':scope > .mes[mesid="'+source.index+'"]');
    const stable=()=>context()?.chat===currentChat&&sameChat(chatIdentity(),source.owner)&&currentChat[source.index]?.mes===source.raw&&String(currentChat[source.index]?.send_date)===source.sendDate;
    if(!stable())return null;
    if(!find()){
      const first=Number(host.querySelector(':scope > .mes[mesid]')?.getAttribute('mesid'));
      if(!Number.isFinite(first)||source.index>=first)return null;
      try{const mod=await import(new URL('script.js',doc.baseURI).href);if(!stable()||typeof mod.showMoreMessages!=='function')return null;await mod.showMoreMessages(first-source.index+1);}catch{return null;}
    }
    return stable()?find():null;
  }
  async function currentAccount(){
    try{const user=await import(new URL('scripts/user.js',doc.baseURI).href), name=user.getCurrentUserHandle?.();return typeof name==='string'&&name?name:null;}catch{return null;}
  }
  async function searchLibrary(query, signal, emit){
    if(!query||signal.aborted)return;
    const ctx=context();if(!ctx?.getRequestHeaders)throw Error('搜索服务未就绪');
    const base=new URL('./',doc.baseURI), needle=query.toLocaleLowerCase();
    const actors=[
      ...(ctx.characters??[]).filter(a=>a?.avatar).map(a=>({name:String(a.name??''),avatar:String(a.avatar),group:''})),
      ...(ctx.groups??[]).filter(g=>g?.id).map(g=>({name:String(g.name??''),avatar:'',group:String(g.id)}))
    ];
    const fetchLocal=async(rel,body)=>{
      const r=await doc.defaultView.fetch(new URL(rel,base),{method:'POST',headers:ctx.getRequestHeaders(),signal,body:JSON.stringify(body)});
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
          if(signal.aborted)return;
          for(const row of Array.isArray(data)?data:[]){
            const file=typeof row.file_name==='string'?row.file_name.replace(/\.jsonl$/i,''):'';
            if(!file)continue;
            const item={...actor,key:JSON.stringify([actor.group||actor.avatar,file]),file,preview:String(row.preview_message??'').slice(0,170),last:Date.parse(row.last_mes)||0};
            result.push(item);emit('row',item);
          }
        }catch(error){
          if(signal.aborted||error?.name==='AbortError')return;
          failed++;
        }
        if(!signal.aborted)emit('state',{checked:++checked,total:actors.length,failed,done:false});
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
          if(!Array.isArray(items)||signal.aborted)continue;
          for(let i=items.length-1;i>=0;i--){
            const text=String(items[i]?.mes??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' '),found=text.toLocaleLowerCase().indexOf(needle);
            if(found<0)continue;emit('excerpt',{key:a.key,preview:text.slice(Math.max(0,found-42),found+needle.length+65)});break;
          }
        }catch(error){
          if(signal.aborted||error?.name==='AbortError')return;
        }
      }
    };
    await Promise.all(Array.from({length:Math.min(3,top.length)},snippets));
    if(!signal.aborted)emit('state',{checked,total:actors.length,failed,done:true});
  }
  return {
    personaImage:async()=>{
      try{
        const base=new URL('./',doc.baseURI), p=await import(new URL('scripts/personas.js',base).href);
        const url=new URL(p.user_avatar&&p.getUserAvatar?p.getUserAvatar(p.user_avatar):'img/ai4.png',base);return url.origin===base.origin?url.href:'';
      }catch{return '';}
    },
    activeSpeaker:()=>{
      const ctx=context();if(!ctx?.groupId||!Array.isArray(ctx.chat))return '';
      for(let i=ctx.chat.length-1;i>=0;i--){const item=ctx.chat[i];if(!item?.is_user&&!item?.is_system)return String(item?.name??'');}return '';
    },
    searchLibrary,chatToken:()=>context()?.chat,
    avatarUrl(avatar){
      if(!avatar||avatar==='none')return '';
      const ctx=context();
      try{const value=ctx?.getThumbnailUrl?.('avatar',avatar);if(!value)return '';
       const url=new URL(value,doc.baseURI);return url.origin===doc.location.origin?url.href:'';}catch{return ''}
    },
    speakerPortraits(){
      const ctx=context();if(!ctx)return [];
      const group=ctx.groupId==null?null:ctx.groups?.find(g=>String(g.id)===String(ctx.groupId));
      const records=group?(group.members||[]).slice(0,2).map(name=>ctx.characters.find(c=>c?.avatar===name)):[ctx.characters?.[ctx.characterId]];
      return records.filter(Boolean).map(c=>({name:String(c.name||''),avatar:c.avatar}));
    },
    openRecent:followRecent,
    shortTitle,
    actorOptions:()=>{
      const ctx=context();return (ctx?.characters??[]).filter(a=>a?.avatar).map(a=>({name:String(a.name??''),avatar:String(a.avatar),active:!ctx.groupId&&ctx.characters[ctx.characterId]?.avatar===a.avatar}));
    },
    chooseActor:async avatar=>{
      const ctx=context();
      if(!ctx||busy()||by('curEditTextarea')||by('send_textarea')?.value?.trim()||typeof ctx.selectCharacterById!=='function')return false;
      const i=ctx.characters?.findIndex(a=>a?.avatar===avatar)??-1;
      if(i<0)return false;if(!ctx.groupId&&String(i)===String(ctx.characterId))return true;
      await ctx.selectCharacterById(i);return true;
    },
    welcomeState:()=>{
      const ctx=context(), show=!!ctx&&!ctx.groupId&&ctx.characterId==null&&!ctx.chatId&&!ctx.chat?.some(m=>m?.is_user===true);
      return {show,person:String(ctx?.name1??'')};
    },
    canTemporary:()=>{
      const ctx=context();return !!ctx&&!ctx.groupId&&ctx.characterId==null&&!ctx.chatId;
    },
    temporary:async()=>{
      const ctx=context();
      if(!ctx||ctx.groupId||ctx.characterId!=null||ctx.chatId||busy()||by('send_textarea')?.value?.trim())return false;
      try{const native=await import(new URL('script.js',doc.baseURI).href);
        if(context()?.chatId||context()?.characterId!=null||context()?.groupId||busy()||by('send_textarea')?.value?.trim()||typeof native.newAssistantChat!=='function')return false;
        await native.newAssistantChat({temporary:true});return true;
      }catch{return false;}
    },
    chatIdentity,messageIdentity,findUniqueMessage,revealMessage,currentAccount,
    floorEnd:()=>context()?.chat?.length??0,
    previousUserFloor:before=>{
      const list=context()?.chat??[];for(let i=Math.min(before,list.length)-1;i>=0;i--)if(list[i]?.is_user)return i;return null;
    },
    userFloors:(before,count)=>{
      const list=context()?.chat??[], items=[];let i=Math.min(before,list.length);
      while(i>0&&items.length<count){const id=--i; if(list[id]?.is_user)items.push({id,text:String(list[id].mes??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,160)});}
      return {before:i,items};
    },
    swipe,swipeProjection:projection,swipeAvailable:()=>!swipePending&&(!context()?.swipe?.state||context().swipe.state()==='none'),
    regenerate:row=>!busy()&&!swipePending&&!!messageData(row)&&invoke(by('option_regenerate'),'#option_regenerate'),
    fontState:()=>{
      const ctl=by('font_scale');return {ok:Boolean(ctl&&!ctl.disabled&&doc.defaultView.jQuery),value:Number(ctl?.value||1),min:Number(ctl?.min||.5),max:Number(ctl?.max||1.5)};
    },
    adjustFont:step=>{
      const ctl=by('font_scale');if(!ctl||ctl.disabled||!doc.defaultView.jQuery)return false;
      const value=Number(ctl.value),next=Math.max(Number(ctl.min||.5),Math.min(Number(ctl.max||1.5),step===null?1:Math.round(100*(value+step))/100));if(next===value)return true;
      ctl.value=String(next);doc.defaultView.jQuery(ctl).trigger('input',{forced:true});
      ctl.dispatchEvent(new doc.defaultView.Event('change',{bubbles:true}));return true;
    },
    recentReady,readRecents,activeRecent,followRecent,closeArchiveHint,isPinned,pinnedSnapshot:()=>{const view=pinStore();return record=>Object.hasOwn(view,pinKey(record));},togglePinned,syncPinnedRename,syncPinnedDelete,renamedChat,deletedChat,nodes,
    context: () => context(),
    autoScroll: () => {
      const pu = context()?.powerUserSettings;
      return { enabled: Boolean(pu?.auto_scroll_chat_to_bottom), waifuMode: Boolean(pu?.waifuMode) };
    },
    importHostModule, warnMissing, invoke, extraDrawers,
    closeOtherDrawers: keep => {
      for (const [key, id] of Object.entries(endpoint)) {
        if (key !== keep && by(id)?.querySelector(':scope > .drawer-content.openDrawer')) drawer(key);
      }
      for (const extra of extraDrawers()) {
        if (extra.id !== keep && extra.panel?.classList.contains('openDrawer')) invoke(extra.toggle);
      }
    },
    drawer, subscribe, info, drawerPanel: key => by(endpoint[key])?.querySelector(':scope > .drawer-content'),
    ready: () => Boolean(context() && nodes().chat && nodes().textarea && nodes().holder),
    isBusy: () => doc.body?.dataset.generating === 'true' || context()?.isGenerating?.() === true,
    nativeHistory: () => invoke(by('option_select_chat'), '#option_select_chat'),
    nativeNew: () => invoke(by('option_start_new_chat'), '#option_start_new_chat'),
    attachment: () => invoke(by('extensionsMenuButton'), '#extensionsMenuButton'),
    atLast: () => by('chat')?.querySelector(':scope > .mes.last_mes'),
  };
}




