import * as hostExtensions from '/scripts/extensions.js';
import {hostActions} from './routes.js?v=r189';
import {resolveExtensionSource,nativeStandaloneComponents,nativeExtensionLabels} from './extension-sources.js?v=r189';
import {icons} from './ui-icons.js?v=r125';
import {makeMenu} from './compact.js';
import {presentWorldEditor} from './world-editor.js?v=r154';
import {openCharacterAdvanced} from './character-advanced.js';
import {presentGroupManager} from './group-manager.js';

// A drawer owns its view only while it is open. A lease moves a live ST node
// with its listeners and value, then returns it to its exact marker on exit.
export function dress({doc,win,key,panel,head,nav,chooser,close,port,go,prefs,changePref,initialPlugin}){
 const $=id=>doc.getElementById(id),host=doc.documentElement,phone=host.dataset.cwnMode==='mobile';
 const life=new AbortController(),menu=makeMenu(doc),root=doc.createElement('div');
 const localNodes=[],loan=[],mobs=[],forget=[];
 const by=s=>panel.querySelector(s),many=(n,s)=>[...n.querySelectorAll(s)];
 let visible=true,stopWorld=null,worldReturn=null,stopAdvanced=null,stopGroup=null,groupReturn=null,groupJob=0;
 let extensionReturn=null,launchExtension=null;
 const bridge=hostActions({doc,win,port,key,panel,go,showNative:()=>openNative(),presentPlugin:id=>launchExtension?.(id)});
 function el(tag,cl='',text=null,parent=root){const n=doc.createElement(tag);if(cl)n.className=cl;if(text!==null)n.textContent=text;parent?.append(n);return n}
 const D=(p,c='')=>el('div',c,null,p);
 let inner=new AbortController();
 function on(n,k,f,opt={}){if(n)n.addEventListener(k,f,{signal:n.classList?.contains('r6back')?life.signal:inner.signal,...opt})}
 function watch(n,fn,opts={childList:true}){if(!n)return;const m=new win.MutationObserver(fn);m.observe(n,opts);mobs.push(m)}
 function borrow(parent,id){const n=typeof id==='string'?$(id):id;if(!n?.parentNode||root.contains(n))return n;
   const stub=doc.createComment('cw3 mount');n.before(stub);loan.push([n,stub]);parent.append(n);return n;}
 function btn(p,text,fn,cl=''){const b=el('button','r6btn '+cl,text,p);b.type='button';on(b,'click',e=>{e.preventDefault();e.stopPropagation();fn?.(b,e)});return b}
 function svg(p,key){if(!icons[key])return;const n=el('span','r6svg',null,p);n.innerHTML=icons[key];return n}
 function glyph(b,key,label){
  b.replaceChildren();b.classList.add('c125-simple-action');
  if(key==='grid')b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></svg>';
  else if(key==='expand')b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/></svg>';
  else svg(b,key);
  b.title=label;b.setAttribute('aria-label',label);return b
 }
 function simpleAction(p,key,label,fn,cl=''){return glyph(btn(p,'',fn,cl),key,label)}
 function native(id){let n=typeof id==='string'?$(id):id;return n&&!n.disabled&&n.isConnected&&n.click()}
 function openNative(id){release();panel.dataset.cwnOriginal='';nativeBack.hidden=false;head.classList.remove('r6head');if(id)native(id);panel.scrollTop=0;}
 function reset(){stopAdvanced?.(false);stopAdvanced=null;inner.abort();inner=new AbortController();
    menu.close();for(const obs of mobs.splice(0))obs.disconnect();for(const fn of forget.splice(0))fn();
    for(const [n,stub] of loan.splice(0).reverse()){if(stub.isConnected){if(n.isConnected)stub.replaceWith(n);else stub.remove()}}
    for(const n of localNodes.splice(0))n.remove();root.replaceChildren()
 }
 function release(){groupJob++;stopGroup?.();stopGroup=null;stopWorld?.();stopWorld=null;visible=false;reset();root.remove();delete panel.dataset.cwnLive;head.classList.remove('r6head');for(const n of head.querySelectorAll('.r6extra'))n.remove();chooser.classList.remove('r6burger');chooser.innerHTML=icons.v;nav.querySelector('.r6subnav')?.remove()}
 function back(){
  stopWorld?.();stopWorld=null;delete panel.dataset.cwnOriginal;nativeBack.hidden=true;visible=true;
  groupJob++;stopGroup?.();stopGroup=null;
  const saved=worldReturn,lastGroup=groupReturn;groupReturn=null;show();
  if(lastGroup){const f=$('character_search_bar');if(f&&root.contains(f)&&f.value!==lastGroup.query){f.value=lastGroup.query;f.dispatchEvent(new win.Event('input',{bubbles:true}))}panel.scrollTop=lastGroup.scroll}
  if(saved){panel.scrollTop=saved.pos;[...root.querySelectorAll('[data-cwn-wi-id]')].find(n=>n.dataset.cwnWiId===saved.id)?.focus({preventScroll:true})}
 }
 const nativeBack=btn(head,'‹ 返回',back,'r6back');nativeBack.hidden=true;head.prepend(nativeBack);
 function section(p,label='',cl=''){const s=D(p,'r6sect '+cl);if(label)el('h3','r6label',label,s);return D(s,'r6card')}
 function cols(p,cl=''){const x=D(p,'r6cols '+cl);return[D(x,'r6col'),D(x,'r6col')]}
 function row(p,text,note='',cl=''){const r=D(p,'r6row '+cl),left=D(r,'r6left');if(text)el('span','r6labelText',text,left);if(note)el('small','',note,left);return D(r,'r6control')}
 function field(p,text,id,note='',cl=''){if(!$(id))return;const ctrl=row(p,text,note,cl);return borrow(ctrl,id)}
 function more(p,label,items){const b=btn(p,'⋯',anchor=>{const list=typeof items==='function'?items():items;menu.open(anchor,label,()=>list.filter(x=>x&&x[1]).map(([name,f,ico])=>({label:name,icon:ico||'right',run:()=>typeof f==='function'?f():native(f)})))},'r6more');b.title=label;b.setAttribute('aria-label',label);return b}
 function tab(p,name,handler){const b=btn(p,name,()=>{for(const t of many(p,'.r6tab'))t.classList.toggle('on',t===b);handler()},'r6tab');return b}
 function heading(title,desc=''){const b=D(root,'r6heading r6flex');el('h2','',title,b);if(desc)el('span','r6help',desc,b);return b}
 function defer(fn,ms=0){const id=win.setTimeout(()=>{if(visible&&!life.signal.aborted&&root.isConnected)fn()},ms);forget.push(()=>win.clearTimeout(id))}
 function checkbox(p,label,id,note=''){if(!$(id))return;const n=field(p,label,id,note,'r6check');if(n){const s=n.closest('.r6row');on(s,'click',e=>{if(!e.target.closest('input,button,a,select,textarea,label'))n.click()})}return n}
 function choice(p,label,options,value,fn){const s=el('select','',null,p);s.setAttribute('aria-label',label);for(const [v,l] of options){const o=el('option','',l,s);o.value=v;o.selected=value===v}on(s,'change',()=>fn(s.value));return s}
 function switcher(p,label,checked,fn){const s=el('input','',null,p);s.type='checkbox';s.role='switch';s.setAttribute('aria-label',label);s.checked=checked;on(s,'change',()=>fn(s.checked));return s}
 function filter(p,hint,fn){const n=el('input','r6filter',null,p);n.placeholder=hint;n.type='search';n.setAttribute('aria-label',hint);on(n,'input',()=>fn(n.value.trim().toLocaleLowerCase()));return n}
 function resolveButton(p,id,label,cl=''){const x=$(id);if(!x)return;const b=btn(p,label,()=>native(id),cl);b.disabled=x.disabled||x.classList.contains('disabled');watch(x,()=>{b.disabled=x.disabled||x.classList.contains('disabled')},{attributes:true,attributeFilter:['disabled','class']});return b}
 function show(){
  panel.dataset.cwnLive=key;head.classList.add('r6head');chooser.classList.add('r6burger');chooser.innerHTML=icons.menu||icons.list||'☰';root.className='cwn-r86-page r6-'+key;panel.append(root);panel.scrollTop=0;
  try{({api,formatting,world,characters,persona,background,extensions,preferences})[key]();const h=root.querySelector('.r6heading');if(phone&&h){for(const a of many(h,'.r6mobile')){a.classList.add('r6extra');close.before(a);localNodes.push(a)}}
  }catch(e){console.error('CW3 drawer: '+key,e);openNative()}
 }
 function api(){
  // Keep the complete native provider subtree intact. This preserves native
  // form ownership, conditional data-source/data-type branches, and handlers.
  const main=$('main_api'),stock=main?.closest('#main-API-selector-block')?.parentElement;
  if(!main||!stock){openNative();return}
  heading('API 连接','选择服务、模型与连接配置');
  const [L,R]=cols(root,'c113-api-grid');
  const connection=section(L,'接口与模型','c113-api-source');
  const lease=borrow(connection,stock);
  lease.classList.add('c113-api-host');forget.push(()=>lease.classList.remove('c113-api-host'));
  function currentLabel(){
   const source=main.value==='openai'?$('chat_completion_source'):main.value==='textgenerationwebui'?$('textgen_type'):main;
   return source?.selectedOptions[0]?.textContent.trim()||'';
  }
  const summary=el('span','c113-api-provider','',connection.previousElementSibling);
  const paint=()=>{summary.textContent=currentLabel();lease.dataset.c113Api=main.value};
  paint();forget.push(()=>delete lease.dataset.c113Api);
  for(const select of [main,$('chat_completion_source'),$('textgen_type')].filter(Boolean)){
   on(select,'change',paint);
   const q=win.jQuery?.(select);if(q){q.on('change.cw3Api113',paint);forget.push(()=>q.off('change.cw3Api113',paint))}
  }
  const profiles=section(R,'连接配置');const opts=D(profiles,'r6flex r6padded c113-api-profiles');
  if($('connection_profiles')){
   borrow(opts,'connection_profiles');resolveButton(opts,'update_connection_profile','保存');
   more(opts,'配置操作',[['查看详情','view_connection_profile'],['新建配置','create_connection_profile'],['编辑配置','edit_connection_profile'],['重新载入','reload_connection_profile'],['删除配置','delete_connection_profile']].filter(([,id])=>$(id)));
  }else{el('small','','连接管理器未启用',opts);btn(opts,'管理扩展',()=>go('extensions'),'r6flat')}
  const options=section(R,'连接选项');checkbox(options,'自动连接上次的服务器','auto-connect-checkbox');
  const secrets=$('viewSecrets');if(secrets)borrow(row(options,'API 密钥','','c113-api-secret-row'),secrets);
 }
 // R113-advanced-panels
 function templateActions(p, kind){
   const labels=[['update','更新'],['rename','重命名'],['new','另存为'],['import','导入'],['export','导出'],['restore','恢复默认'],['delete','删除']];
   more(p,'模板管理',labels.map(([action,label])=>{const target=by('[data-preset-manager-'+action+'="'+kind+'"]');return [label,target?()=>native(target):null]}));
 }
 function formatting(){
  heading('格式化');
  const toolbar=D(root,'c129-format-tools');
  const actions=D(toolbar,'c129-format-actions');
  el('span','c129-tools-title','全部格式化设置',actions);
  for(const [id,label] of [['af_master_import','导入设置'],['af_master_export','导出设置']])resolveButton(actions,id,label,'r6flat');
  if(by(':scope > #tt-assistant')){
    btn(toolbar,'TT 应用助手',()=>{
      openNative();
      const back=by('#tt-assistant .ttia-return');
      if(back&&!back.hidden)native(back);
    },'r6flat c189-tt-assistant');
  }
  const nativeNote=$('advanced-formatting-cc-notice');
  if(nativeNote)borrow(toolbar,nativeNote);
  const tabs=D(root,'r6tabs'),pages=[];const showAt=i=>pages.forEach((e,num)=>{e.hidden=num!==i});
  for(const [i,title] of ['上下文','格式指引','系统提示词','推理与其他'].entries()){
   const b=tab(tabs,title,()=>showAt(i));if(!i)b.classList.add('on');const x=D(root,'r6format-view');pages.push(x);x.hidden=!!i;
  }
  const top=D(pages[0],'r6toolbar r6flex');el('span','','模板',top);borrow(top,'context_presets');
  const save=by('#ContextSettings [data-preset-manager-update="context"]')||by('#ContextSettings .fa-save,#ContextSettings .fa-floppy-disk');
  if(save)btn(top,'保存',()=>native(save));templateActions(top,'context');
  const derived=el('label','r6flex','按模型元数据自动推导',top);borrow(derived,'context_derived');
  const [L,R]=cols(pages[0],'r6ratio');
  const story=section(L,'故事字符串','r6story');borrow(story,'context_story_string');
  const first=section(R,'模板选项');
  field(first,'故事字符串位置','context_story_string_position');
  if($('context_story_string_inject_settings'))borrow(first,'context_story_string_inject_settings');
  field(first,'示例分隔符','context_example_separator');field(first,'聊天开始标记','context_chat_start');
  const ctx=section(R,'上下文格式');for(const [id,label] of [['always-force-name2-checkbox','始终把角色名加进提示词'],['single_line','每次只生成一行'],['collapse-newlines-checkbox','折叠连续的换行'],['trim_spaces','修剪空格'],['trim_sentences_checkbox','修剪不完整的句子'],['context_use_stop_strings','分隔符作为终止字符串'],['context_names_as_stop_strings','名字作为终止字符串']])checkbox(ctx,label,id);
  const instruct=section(pages[1],'','r6raw');borrow(instruct,'InstructSettingsColumn');
  const sy=section(pages[2],'','r6raw');const systemColumn=$('SystemPromptColumn');
  const systemHeader=systemColumn?.querySelector(':scope>h4');const systemBlock=$('SystemPromptBlock');
  if(systemHeader)borrow(sy,systemHeader);if(systemBlock)borrow(sy,systemBlock);
  const ot=section(pages[3],'停止字符串与分词');
  field(ot,'自定义停止字符串','custom_stopping_strings');checkbox(ot,'处理宏','custom_stopping_strings_macro');field(ot,'分词器','tokenizer');field(ot,'Token 填充','token_padding');
  const reasoning=section(pages[3],'推理行为');
   for(const [name,id] of [['自动解析','reasoning_auto_parse'],['自动展开','reasoning_auto_expand'],['显示隐藏推理的耗时','reasoning_show_hidden'],['加进提示词','reasoning_add_to_prompts']]) checkbox(reasoning,name,id);
   field(reasoning,'最多加入次数','reasoning_max_additions');
   const format=section(pages[3],'推理格式');
   const formats=row(format,'推理预设');borrow(formats,'reasoning_select');templateActions(formats,'reasoning');
   for(const [name,id] of [['前缀','reasoning_prefix'],['后缀','reasoning_suffix'],['与消息正文的分隔符','reasoning_separator']]) field(format,name,id,'','r6vertical');
  const other=section(pages[3],'其他格式设置');
  const bind=by('[name="bindModelPresetBlock"]');if(bind)borrow(row(other,'按模型匹配上下文模板'),bind);
  field(other,'不使用 Markdown 的字符串','markdown_escape_strings');field(other,'回复预填','start_reply_with');
  checkbox(other,'在聊天里显示回复前缀','chat-show-reply-prefix-checkbox');
  const wide=by('#ContextSettings .editor_maximize');if(wide)simpleAction(story.previousElementSibling,'expand','放大格式模板',()=>native(wide),'r6flat');
 }

 function world(){
  heading('世界书');
  const top=D(root,'r6flex r6worldtitle');el('h3','','正在生效',top);
  const activation=$('wiActivationSettings');
   if(activation){const details=el('details','c113-world-activation',null,root);
     el('summary','','激活设置',details);borrow(D(details,'r6card'),activation);
   }
  const context=win.SillyTavern.getContext(),scope=section(root,'','r6worldscopes');
  const primary=$('world_info'),pick=$('world_editor_select');
  const values=()=>[...primary?.selectedOptions||[]].map(x=>x.textContent.trim()).filter(Boolean);
  const title=context.characters[context.characterId]?.name;
  const first=row(scope,'全局');
   const listbox=el('details','c113-world-picker',null,first);
   const summary=el('summary','',values().join('、')||'未绑定',listbox);
   const fields=D(listbox,'c113-world-options');
   const selectWorlds=()=>{
     fields.replaceChildren();
     if(![...primary?.options||[]].some(o=>o.value&&!o.disabled))el('small','','尚无世界书',fields);
     for(const option of primary?.options||[]){
       if(!option.value||option.disabled)continue;
       const label=el('label','',null,fields),tick=el('input','',null,label);
       tick.type='checkbox';tick.checked=option.selected;
       el('span','',option.textContent,label);
       on(tick,'change',()=>{option.selected=tick.checked;primary.dispatchEvent(new win.Event('change',{bubbles:true}));summary.textContent=values().join('、')||'未绑定';});
     }
     summary.textContent=values().join('、')||'未绑定';
   };
   on(listbox,'toggle',()=>{if(listbox.open)selectWorlds()});
   watch(primary,()=>{if(listbox.open)selectWorlds();else summary.textContent=values().join('、')||'未绑定'});
  btn(row(scope,'当前角色'+(title?' · '+title:'')),(context.characters[context.characterId]?.data?.extensions?.world||'未绑定')+'   ›',()=>bridge.scope('character'),'r6flat');
  btn(row(scope,'当前聊天'),(context.chatMetadata?.world_info||'未绑定')+'   ›',()=>bridge.scope('chat'),'r6flat');
  const settle=()=>{if(visible&&root.isConnected&&panel.dataset.cwnLive==='world'){
    const state={filter:f.value,pos:panel.scrollTop};reset();worldReturn=state;world();panel.scrollTop=state.pos;
  }};
  on(doc,'close',()=>defer(settle,170),{capture:true,once:true});
  const bar=D(root,'r6flex r6worldtitle all');const label=el('h3','','全部世界书',bar);
  const bookAction=(icon,label,run)=>{
   const button=btn(bar,'',run,'c125-book-action');
   svg(button,icon);button.title=label;button.setAttribute('aria-label',label);
   return button;
  };
  bookAction('fileImport','导入世界书',()=>native('world_import_button'));
  bookAction('add','新建世界书',createBook);
  const search=D(root,'r6flex r6search');const list=D(root,'r6books');
  const box=D(search,'c94-drawer-search');svg(box,'search');
  const f=filter(box,'搜索世界书',q=>{for(const n of list.children)n.hidden=!n.dataset.name.includes(q)});
  if(worldReturn){f.value=worldReturn.filter;worldReturn=null}
  function createBook(){native('world_create_button')}
  function editBook(value){
   const saved={filter:f.value,pos:panel.scrollTop,id:value};
   const editor=$('wi-holder');
   if(!editor||!pick){openNative();return}
   reset();root.classList.add('c114-world-edit');forget.push(()=>root.classList.remove('c114-world-edit'));
   const bar=D(root,'r6flex c114-world-toolbar');
   const leave=()=>{stopWorld?.();stopWorld=null;reset();worldReturn=saved;world();panel.scrollTop=saved.pos;
    const restore=[...root.querySelectorAll('[data-cwn-wi-id]')].find(n=>n.dataset.cwnWiId===saved.id)||root.querySelector('[data-c154-world-open]');
    restore?.focus({preventScroll:true})};
   const back=btn(bar,'‹ 全部世界书',leave,'r6flat c114-world-back');
   borrow(root,editor);panel.scrollTop=0;
   stopWorld=presentWorldEditor(doc,win,panel,pick,back);
   back.textContent='‹ 全部世界书';
   if(value){pick.value=value;pick.dispatchEvent(new win.Event('change',{bubbles:true}))}
   else if(win.jQuery?.fn.select2&&pick?.classList.contains('select2-hidden-accessible'))win.jQuery(pick).select2('open');
   else{pick.focus();try{pick.showPicker?.()}catch{/* browser takes over from the native control */}}
  }
  btn(search,'选书编辑',()=>editBook(''),'r6flat').setAttribute('data-c154-world-open','');
  function render(){
   const options=[...pick?.options||[]].filter(x=>x.value!==''&&x.value!=='None'&&x.index>=1);
   label.textContent='全部世界书  '+options.length;list.replaceChildren();
   for(const opt of options){
     const b=btn(list,'',()=>editBook(opt.value),'r6book');b.dataset.cwnWiId=opt.value;
     svg(b,'book');el('span','',opt.textContent,b);el('span','r6right','›',b);b.dataset.name=opt.textContent.trim().toLocaleLowerCase();b.hidden=!b.dataset.name.includes(f.value.toLocaleLowerCase())
   }
  }
  render();watch(pick,render)
 }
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
   if(job!==groupJob||life.signal.aborted||!visible)return;
   const ctx=win.SillyTavern?.getContext?.(),rawId=ctx?.characterId,id=Number(rawId);
   if(rawId==null||rawId===''||!Number.isInteger(id)||!ctx?.characters?.[id]||ctx?.groupId){reset();characters(true);return}
   if(typeof host.select_selected_character==='function')await host.select_selected_character(rawId);
   else if(port.isBusy()){
    win.toastr?.info?.('正在生成中，暂时无法载入当前角色卡。');
    reset();characters(true);return;
   }else if(typeof host.selectCharacterById==='function')await host.selectCharacterById(id,{switchMenu:false});
   else if(typeof ctx.selectCharacterById==='function')await ctx.selectCharacterById(id,{switchMenu:false});
   if(job!==groupJob||life.signal.aborted||!visible)return;
   reset();if(!renderCharacter(true))characters(true);
  }catch(e){
   if(job===groupJob&&!life.signal.aborted&&visible){reset();characters(true)}
   console.error('CW3 reload character',e);
  }
 }
 function renderCharacter(reloaded=false){
  const c=win.SillyTavern.getContext(),current=c.characters?.[c.characterId];
  if(!current||c.groupId||!$('description_textarea')||!$('firstmessage_textarea'))return false;
  if(!reloaded&&characterFormStale(current)){void reloadCurrentCharacter();return true}
  const back=()=>{reset();panel.scrollTop=0;characters(true)};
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
    e.preventDefault();choose(change);(change&&!advancedMount.hidden?advancedTab:basicTab).focus({preventScroll:true})
   });
  }
  const showTab=active=>{
   main.hidden=active;advancedMount.hidden=!active;
   for(const b of [basicTab,advancedTab]){const on=b===(active?advancedTab:basicTab);b.classList.toggle('on',on);b.tabIndex=on?0:-1;b.setAttribute('aria-selected',String(on))}
  };
  let basicScroll=0;
  showTab(false);
  function choose(advanced){
   if(!advanced){stopAdvanced?.();return}
   if(stopAdvanced)return;
   basicScroll=panel.scrollTop;showTab(true);
   const stop=openCharacterAdvanced(doc,win,{mount:advancedMount,onClose:(focus)=>{
    stopAdvanced=null;showTab(false);panel.scrollTop=basicScroll;
    if(focus&&basicTab.isConnected)basicTab.focus({preventScroll:true})
   }});
   if(stop){stopAdvanced=stop;panel.scrollTop=0;}else showTab(false);
  }
  for(const [name,id] of [['描述','description_textarea'],['开场白','firstmessage_textarea']]){
   const card=section(L,name,'c87-story'),n=$(id);
   const enhance=n.parentElement?.querySelector('.editor_maximize')||n.parentElement?.previousElementSibling?.querySelector('.editor_maximize');
   // Preserve native form membership and direct edit listeners, including
   // serializer ownership when the textarea is outside form_create.
   if(n.form?.id){const owner=n.form.id,prev=n.getAttribute('form');n.setAttribute('form',owner);forget.push(()=>{if(prev===null)n.removeAttribute('form');else n.setAttribute('form',prev)})}
   if(phone){const preview=btn(card,n.value||'点击编辑',()=>{preview.hidden=true;n.hidden=false;n.focus()},'r6flat c87-excerpt');const old=n.hidden;n.hidden=true;forget.push(()=>n.hidden=old);on(n,'blur',()=>{if(!root.contains(n))return;preview.textContent=n.value||'点击编辑';preview.hidden=false;n.hidden=true})}
   borrow(card,n);if(enhance&&!phone)simpleAction(card.previousElementSibling,'expand','放大'+card.previousElementSibling.textContent.trim(),()=>native(enhance),'r6flat')
  }
  const moreOptions=section(L);btn(row(moreOptions,'备选开场白'),(current.data?.alternate_greetings?.length||0)+' 条 · 管理',()=>native(by('.open_alternate_greetings')),'r6flat');
  const tags=section(R,'标签'),tag=$('tagInput'),tagList=$('tagList');
  const tagView=$('rm_ch_create_block')?.querySelector('.tags_view')||tag?.parentElement?.querySelector('.tags_view')||by('#form_create .tags_view')||many(panel,'.tags_view').find(n=>!n.closest('#rm_group_chats_block'));
  if(tag||tagView){const line=D(tags,'r6flex r6padded');if(tag)borrow(line,tag);if(tagView)borrow(line,tagView)}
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
  return true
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
   if(String(win.SillyTavern?.getContext()?.groupId??'')!==String(id)){back();return}
   stopGroup=presentGroupManager(doc,win,panel,nativeBack);
  }catch(e){if(job===groupJob&&!life.signal.aborted)back();console.error('CW3 group manager',e)}
 }
 async function openCharacterCard(id){
  if(!Number.isInteger(id)||!win.SillyTavern?.getContext()?.characters?.[id]||port.isBusy())return;
  const job=++groupJob;
  reset();panel.scrollTop=0;heading('角色卡','正在载入角色…');
  try{
   const host=await import(new URL('script.js',doc.baseURI).href);
   if(job!==groupJob||life.signal.aborted||!visible)return;
   await host.selectCharacterById(id);
   if(job!==groupJob||life.signal.aborted||!visible)return;
   reset();characters(Number(win.SillyTavern.getContext().characterId)!==id);
  }catch(e){
   if(job===groupJob&&!life.signal.aborted&&visible){reset();characters(true)}
   console.error('CW3 select character',e);
  }
 }
 // Keep the actual right-menu forms in their original DOM and run ST's
 // create-mode transition. Native upload, validation, save and back stay live.
 function stageCreation(type){
  const group=type==='group',form=by(group?'#rm_group_chats_block':'#rm_ch_create_block');
  const start=$(group?'rm_button_group_chats':'rm_button_create');
  if(!form||!start)return openNative(start?.id);
  reset();native(start);panel.dataset.c114Creation=type;
  const label=group?'新建群聊':'创建角色',originalLabel=[...head.childNodes].find(n=>n.nodeType===3&&n.nodeValue?.trim());
  if(originalLabel?.nodeType===3){const old=originalLabel.nodeValue;originalLabel.nodeValue=label;forget.push(()=>originalLabel.nodeValue=old)}
  const title=heading(label,'完成后由酒馆保存');
  const leave=()=>{reset();panel.scrollTop=0;characters(true)};
  btn(title,'‹ 全部角色',leave,'r6flat c114-creation-back');
  const card=section(root,group?'群聊设置':'新角色资料','c114-creation-surface');
  borrow(card,form);panel.scrollTop=0;
  forget.push(()=>delete panel.dataset.c114Creation);
  const check=()=>{if(form.style.display==='none'||(!group&&$('form_create')?.getAttribute('actiontype')==='editcharacter'))defer(leave)};
  watch(form,check,{attributes:true,attributeFilter:['style']});
  if(!group&&$('form_create'))watch($('form_create'),check,{attributes:true,attributeFilter:['actiontype']});
 }
 // R114-batch-surfaces
 function characters(listOnly=false){
  if(!listOnly&&renderCharacter())return;
  // Start at the collection, not the edit form of the active conversation.
  if(by('#rm_print_characters_block')?.closest('.right_menu')?.style.display==='none'||!$('rm_print_characters_block')?.getClientRects().length)native('rm_button_characters');
  const h=heading('角色卡'),search=borrow(h,'character_search_bar');if(search)search.placeholder='搜索角色名、标签、创作者备注';
  el('span','r6help','一个角色就是一张卡，写上设定，就能开始对话。',h);
  simpleAction(h,'fileImport','导入角色',()=>native('character_import_button'),'r6desk');more(h,'角色卡操作',[['导入角色','character_import_button'],['从 URL 导入','external_import_button'],['新建群聊',()=>stageCreation('group')],['批量管理',()=>toggleBulk()],['切换网格／列表',()=>native('charListGridToggle')]]);
  const bar=D(root,'r6charbar r6flex');
  const actor=port.info();
  if(actor.group)btn(bar,'当前群聊 · 成员管理',()=>openGroupManager(actor.group),'r6primary c100-current-group');
  else if(actor.name)btn(bar,'当前角色',()=>{reset();panel.scrollTop=0;characters()});
  simpleAction(bar,'plus','创建角色',()=>stageCreation('character'));simpleAction(bar,'users','新建群聊',()=>stageCreation('group'));
  const charMenu=$('rm_characters_block')||$('rm_print_characters_block')?.closest('.right_menu');
  const tags=charMenu?.querySelector('.rm_tag_filter, #rm_tag_filter')||$('rm_tag_filter')||by('.rm_tag_filter:has(.filterByFolder)')||by('.rm_tag_filter');
  const isTagActive=n=>!!n&&(n.classList.contains('selected')||n.classList.contains('excluded')||n.classList.contains('is-selected')||n.getAttribute('aria-pressed')==='true'||n.dataset.state==='SELECTED'||n.dataset.state==='EXCLUDED');
  const filterSyncs=[];
  let syncCount=null;
  const syncFilters=()=>{for(const fn of filterSyncs)fn();syncCount?.()};
  for(const [name,sel,toggle] of [['文件夹','.filterByFolder',true],['标签','.manageTags',false],['收藏','.filterByFavorites',true]]){
   const target=()=>tags?.querySelector(sel);
   if(!target())continue;
   const b=btn(bar,name,()=>{const cur=target();if(!cur)return;native(cur);if(toggle){syncFilters();defer(syncFilters)}});
   if(toggle)filterSyncs.push(()=>b.classList.toggle('on',isTagActive(target())));
  }
  if(tags){syncFilters();watch(tags,syncFilters,{attributes:true,attributeFilter:['class','data-state','aria-pressed'],childList:true,subtree:true})}
  const sort=D(bar,'r6flex r6sorting');el('span','','排序',sort);borrow(sort,'character_sort_order');const mode=simpleAction(bar,'grid','切为网格',()=>native('charListGridToggle'),'r6flat c114-grid-toggle');
  const syncGrid=()=>{const on=doc.body.classList.contains('charListGrid');glyph(mode,on?'list':'grid',on?'切为列表':'切为网格');mode.setAttribute('aria-pressed',String(on))};
  syncGrid();watch(doc.body,syncGrid,{attributes:true,attributeFilter:['class']});
  const pagination=$('rm_print_characters_pagination');
  const line=D(root,'r6flex r6worldtitle');const count=el('h3','','全部角色',line);borrow(line,'rm_print_characters_pagination');if(phone)line.append(sort);
  const list=borrow(root,'rm_print_characters_block');
  if(!list)return openNative();
  const bulk=D(null,'c114-bulk-toolbar');list.before(bulk);
  // The stock context menu and tag dialog sit outside the drawer; exempt
  // their pointer starts from ST's outside-close without blocking click handlers.
  // BulkEditOverlay inserts its dialog lazily on the first use. A
  // drawer-local capture gate keeps its pointer starts off ST's html listener.
  for(const name of ['mousedown','touchstart'])on(doc,name,e=>{
   if(e.target?.closest?.('#character_context_menu,#bulk_tag_popup'))e.stopPropagation()
  },{capture:true,passive:true});
  bulk.classList.add('c155-character-bulk');
  el('strong','','批量管理',bulk);
  const status=$('bulkSelectedCount'),feedback=el('span','c155-bulk-count','已选 0 个',bulk);
  feedback.setAttribute('aria-live','polite');feedback.setAttribute('aria-atomic','true');
  btn(bulk,'全选 / 清除',()=>native('bulkSelectAllButton'),'r6flat');
  const actions=btn(bulk,'操作',(_b,e)=>{
    const item=list.querySelector('.character_select:has(.bulk_select_checkbox:checked)');
    if(!item)return;
    const box=actions.getBoundingClientRect(),x=e.clientX||box.left,y=e.clientY||box.bottom;
    item.dispatchEvent(new win.MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:x,clientY:y}));
  },'r6flat');
  btn(bulk,'完成',()=>toggleBulk(),'r6flat');
  const syncBulk=()=>{
   bulk.hidden=!list.classList.contains('bulk_select');
   if(bulk.hidden)return;
   const count=Number.parseInt(status?.textContent.trim()??'',10)||0;
   const label='已选 '+count+' 个';if(feedback.textContent!==label)feedback.textContent=label;
   actions.disabled=!list.querySelector('.bulk_select_checkbox:checked');
  };
  function toggleBulk(){native('bulkEditButton');syncBulk()}
  syncBulk();watch(list,syncBulk,{attributes:true,attributeFilter:['class']});
  on(list,'click',()=>defer(syncBulk),{capture:true});
  if(status)watch(status,syncBulk,{childList:true,subtree:true});
  forget.push(()=>{if(list.classList.contains('bulk_select'))native('bulkEditButton')});
  const isFiltered=()=>Boolean(search?.value?.trim()||tags?.querySelector('.selected,.excluded,.is-selected,[aria-pressed="true"],[data-state="SELECTED"],[data-state="EXCLUDED"]'));
  const isPaginated=()=>Boolean(pagination?.querySelector('li.paginationjs-next:not(.disabled),li.paginationjs-prev:not(.disabled)'));
  const updateCount=pageCount=>{
   const ctx=win.SillyTavern?.getContext?.();
   const total=(Array.isArray(ctx?.characters)?ctx.characters.filter(Boolean).length:0)+(Array.isArray(ctx?.groups)?ctx.groups.filter(Boolean).length:0);
   if(!isFiltered())count.textContent='全部角色   '+(total||pageCount);
   else if(isPaginated())count.textContent=total?'本页 '+pageCount+'（共 '+total+'）':'本页 '+pageCount;
   else count.textContent=total?'已筛选 '+pageCount+' / '+total:'已筛选 '+pageCount;
  };
  syncCount=()=>updateCount(many(list,':scope > :is(.character_select,.group_select)').length);
  const decorate=()=>{
   const rows=many(list,':scope > :is(.character_select,.group_select)');
   updateCount(rows.length);
   for(const r of rows){
    if(r.querySelector('.r6charactions'))continue;
    const n=r.querySelector('.ch_name');if(n)n.title=n.textContent.trim();
    const gid=r.dataset.grid||r.getAttribute('grid');
    // SillyTavern 1.18 flashes a newly created group using its legacy [grid] selector.
    if(gid&&/^\d+$/.test(gid)&&!r.hasAttribute('grid'))r.setAttribute('grid',gid)
    const b=gid?more(r,'群聊操作',[['管理成员',()=>openGroupManager(gid)]]):more(r,'角色操作',[['查看角色卡',()=>openCharacterCard(Number(r.dataset.chid))]]);
    b.classList.add('r6charactions');b.setAttribute('aria-label',(n?.textContent.trim()||'角色')+'，更多操作');localNodes.push(b);
   }
  };
  decorate();watch(list,decorate);
  if(pagination)watch(pagination,syncCount,{childList:true,subtree:true});
  if(search)on(search,'input',()=>defer(syncCount,200));
  on(list,'click',e=>{if(list.classList.contains('bulk_select')||e.target.closest('.r6charactions'))return;const group=e.target.closest('.group_select[data-grid]');if(group){e.preventDefault();e.stopPropagation();openGroupManager(group.dataset.grid);return}const character=e.target.closest('.character_select[data-chid]');if(character){e.preventDefault();e.stopPropagation();openCharacterCard(Number(character.dataset.chid))}},{capture:true});
 }
 function persona(){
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
  const boundaries=section(A,'自动选中');for(const [id,label] of [['lock_persona_default','新聊天默认用这个'],['lock_persona_to_char','绑定到当前角色'],['lock_user_name','绑定到当前聊天']]){
   const nativeNode=$(id);if(!nativeNode)continue;
   const checked=()=>nativeNode.classList.contains('locked');
   const b=switcher(row(boundaries,label),label,checked(),()=>{nativeNode.click();defer(()=>b.checked=checked(),300)});watch(nativeNode,()=>b.checked=checked(),{subtree:true,attributes:true,attributeFilter:['class']})
  }
  const options=section(B,'全局设置');checkbox(options,'切换时显示通知','persona_show_notifications');checkbox(options,'允许一个角色绑定多个用户角色','persona_allow_multi_connections');checkbox(options,'自动把选中的用户角色绑定到聊天','persona_auto_lock');
 }
 function background(){
  const h=heading('背景');simpleAction(h,'plus','添加背景',()=>native('add_background_button_top'));more(h,'背景操作',[['新建文件夹','bg_add_folder_button'],['批量管理',()=>toggleBackgroundBatch()],['回到顶部',()=>panel.scrollTo({top:0,behavior:'instant'})]]);
  const options=D(root,'r6bgoptions'),fit=field(options,'填充方式','background_fitting','','c164-bg-row');
  if(fit&&!phone){
   const openFit=()=>{
    paintFit();if(fit.disabled)return;
    menu.open(trigger,'填充方式',()=>[...fit.options].map(option=>({
     label:option.textContent.trim(),checked:option.selected,disabled:option.disabled,run:()=>{
      if(fit.value!==option.value){
       fit.value=option.value;
       // The original SillyTavern selector persists on input.
       fit.dispatchEvent(new win.Event('input',{bubbles:true}));
       fit.dispatchEvent(new win.Event('change',{bubbles:true}));
      }
      paintFit();trigger.focus({preventScroll:true});
     }
    })));
   };
   const trigger=btn(fit.parentElement,'',openFit,'c164-bg-fit');
   const value=el('span','c164-bg-value','',trigger);svg(trigger,'v');
   trigger.setAttribute('aria-haspopup','menu');trigger.setAttribute('aria-expanded','false');
   const paintFit=()=>{
    const label=fit.selectedOptions[0]?.textContent.trim()||''; if(value.textContent!==label)value.textContent=label;
    trigger.setAttribute('aria-label','填充方式：'+value.textContent);
    trigger.disabled=fit.disabled;
   };
   fit.classList.add('c164-bg-surrogate-source');
   on(trigger,'keydown',e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!menu.visible)openFit()}});
   on(fit,'change',paintFit);on(fit,'input',paintFit);
   const live=win.jQuery?.(fit);
   live?.on('change.cw164Fit input.cw164Fit',paintFit);
   watch(fit,paintFit,{attributes:true,attributeFilter:['disabled'],childList:true,subtree:true});
   forget.push(()=>{fit.classList.remove('c164-bg-surrogate-source');live?.off('.cw164Fit')});
   paintFit();
  }else if(fit){
   const prior=fit.getAttribute('aria-label');
   fit.setAttribute('aria-label','填充方式');
   forget.push(()=>prior===null?fit.removeAttribute('aria-label'):fit.setAttribute('aria-label',prior));
  }
  const auto=row(options,'按聊天内容自动选择','让 AI 选一张适合的背景');
  btn(auto,'✧  自动选择',()=>native('auto_background'),'r6flat');
  const tools=D(root,'r6flex r6bgtools'),nav=D(tools,'r6flex r6seg'),tabs=$('bg_tabs');
  for(const [i,label] of ['全局','聊天'].entries()){
   const b=tab(nav,label,()=>tabs?.querySelectorAll('[role=tab] a')[i]?.click());b.classList.toggle('on',tabs?.querySelectorAll('[role=tab]')[i]?.classList.contains('ui-tabs-active')??!i)
  }
  borrow(tools,'bg-filter');
  const display=D(root,'c129-bg-display');
  el('span','c129-tools-title','背景显示',display);
  const sort=$( 'bg-sort');
  if(sort){
    const holder=D(display,'c129-bg-sort');
    el('label','','排序',holder).htmlFor=sort.id;
    borrow(holder,sort);
  }
  const zoom=D(display,'c129-bg-zoom');
  for(const [id,label,g] of [['bg_thumb_zoom_out','缩小缩略图','−'],['bg_thumb_zoom_in','放大缩略图','＋']]){
    const target=$(id);if(!target)continue;
    const b=resolveButton(zoom,id,g,'r6flat');
    b.title=label;b.setAttribute('aria-label',label);
  }
  borrow(root,tabs);
  const control=$('bg_selection_mode_button'),bgcount=$('bg_group_select_count'),modeBar=D(null,'c114-bulk-toolbar');
  tabs?.before(modeBar);
  const title=el('strong','','批量管理',modeBar);
  const tally=el('span','','未选择背景',modeBar);tally.setAttribute('aria-live','polite');
  const add=$('bg_group_add_to_folder_button'),remove=$('bg_folder_remove_selected_button');
  const addBtn=btn(modeBar,'加入文件夹',()=>native(add),'r6flat');
  const removeBtn=btn(modeBar,'移出文件夹',()=>native(remove),'r6flat');
  btn(modeBar,'完成',()=>toggleBackgroundBatch(),'r6flat');
  const syncBatch=()=>{const active=control?.classList.contains('active')&&control.style.display!=='none';
    modeBar.hidden=!active;root.classList.toggle('c114-bg-bulk',!!active);
    tally.textContent=bgcount?.textContent.trim()?'已选 '+bgcount.textContent.trim().replace(/[()]/g,''):'未选择背景';
    addBtn.hidden=!add||add.style.display==='none';removeBtn.hidden=!remove||remove.style.display==='none';
  };
  function toggleBackgroundBatch(){
    if(!control||control.style.display==='none')return;
    native(control);syncBatch();
  }
  syncBatch();watch(control,syncBatch,{attributes:true,attributeFilter:['class','style']});
  for(const node of [add,remove,bgcount])watch(node,syncBatch,{attributes:true,attributeFilter:['style'],childList:true});
  forget.push(()=>{if(control?.classList.contains('active'))native(control)});

  on(tabs,'click',e=>{const t=e.target.closest('.r6photo');if(!t)return;e.stopPropagation();e.preventDefault();const n=t.closest('.bg_example');menu.open(t,'背景操作',()=>many(n,'.jg-button').filter(x=>x.title&&!x.classList.contains('displayNone')).map(x=>({label:x.title,icon:'right',run:()=>native(x)})))},{capture:true});
  function decorate(){for(const x of many(tabs,'.bg_example')){if(x.querySelector('.r6photo'))continue;const k=el('button','r6btn r6photo','⋯',x);k.type='button';k.setAttribute('aria-label','背景操作');localNodes.push(k)}}
  decorate();for(const n of [$('bg_menu_content'),$('bg_custom_content')])watch(n,decorate)
 }

 function reopenExtensionList(){
  const backTo=extensionReturn;reset();if(backTo)backTo();else extensions();
 }
 function extHeading(host,title,note='',item=null){
  const h=D(host,'c130-ext-heading');
  if(item){
   const badge=D(h,'c130-ext-badge');const ico=item.id==='third-party/cw3-conversation'?'branch':item.third?'plug':'gear';svg(badge,ico);badge.setAttribute('aria-hidden','true');
  }
  const text=D(h,'c130-ext-heading-text');
  const titleNode=el('h2','',title,text);titleNode.tabIndex=-1;
  if(note)el('span','c130-ext-note',note,text);
  if(item?.version)el('span','c130-ext-version','v'+item.version,h);
  return titleNode;
 }
 function extSubpage(title,note='',item=null){
  const frame=D(root,'c130-ext-subpage'),backWrap=D(frame,'c130-ext-backline');
  const backBtn=btn(backWrap,'',reopenExtensionList,'r6flat c130-ext-back');
  svg(backBtn,'l');el('span','','返回扩展',backBtn);
  const titleNode=extHeading(frame,title,note,item);
  panel.scrollTop=0;titleNode.focus({preventScroll:true});
  return frame;
 }

 // Keyboard activation goes to the original native controls; nothing writes regex state independently.
 function wireRegexKeys(native){
  const pane=native.querySelector('.regex_settings');
  if(!pane)return ()=>{};
  const controls='.menu_button:not(button,input,select,textarea,a),.regex-toggle-on,.regex-toggle-off';
  const bulk='input.regex_bulk_checkbox';
  const names=['role','tabindex','aria-label','data-c178-regex-key'];
  const saved=new Map(),keyLife=new win.AbortController();
  const restore=(node,attrs)=>attrs.forEach((v,i)=>{if(v===null)node.removeAttribute(names[i]);else node.setAttribute(names[i],v);});
  function sync(){
   for(const [n,attrs] of saved)if(!pane.contains(n)){restore(n,attrs);saved.delete(n);}
   for(const n of pane.querySelectorAll(controls+','+bulk)){
    if(!saved.has(n)){
     saved.set(n,names.map(k=>n.getAttribute(k)));
     if(!n.matches(bulk)){
      if(!n.hasAttribute('role'))n.setAttribute('role','button');
      if(!n.hasAttribute('tabindex'))n.tabIndex=0;
      n.setAttribute('data-c178-regex-key','');
     }
    }
    const title=n.matches(bulk)?n.closest('.regex-script-label')?.querySelector('.regex_script_name')?.textContent:n.getAttribute('title');
    if(saved.get(n)[2]===null&&title&&n.getAttribute('aria-label')!==title)n.setAttribute('aria-label',title);
   }
  }
  sync();
  const watcher=new win.MutationObserver(sync);
  watcher.observe(pane,{childList:true,subtree:true,attributes:true,attributeFilter:['title']});
  pane.addEventListener('keydown',e=>{
   if(e.defaultPrevented||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!['Enter',' '].includes(e.key))return;
   const n=e.target.closest('[data-c178-regex-key]');
   if(!n||!pane.contains(n)||n.closest('[disabled],.disabled,.not_focusable,[aria-disabled=true]'))return;
   // The host also handles Enter on .menu_button at document level.
   e.preventDefault();e.stopPropagation();
   const more=n.matches('.regex_script_expand')?n.closest('.regex-script-label'):null;
   n.click();
   if(more)win.requestAnimationFrame(()=>{
    if(keyLife.signal.aborted||!pane.contains(more)||!more.querySelector('input[name="regex_expand"]:checked'))return;
    for(const action of more.querySelectorAll('.regex_script_buttons [data-c178-regex-key]')){
     if(!action.getClientRects().length||action.matches('[disabled],.disabled,[aria-disabled=true]'))continue;
     action.focus({preventScroll:true});break;
    }
   });
  },{signal:keyLife.signal});
  return ()=>{keyLife.abort();watcher.disconnect();for(const [n,a] of saved)restore(n,a);saved.clear();};
 }

 function pluginDetail(item,visit){
   const source=item.id===visit.core?{node:by('.cwn-local-settings')}:
    item.component?{node:item.node}:resolveExtensionSource(doc,panel,item);
   reset();
   const stage=D(root,'c130-ext-subpage c130-ext-detail c153-detail');stage.dataset.extensionDetail=item.id;
   const header=D(stage,'c153-detail-header');
   const backBtn=btn(header,'',reopenExtensionList,'r6flat c130-ext-back');
   backBtn.setAttribute('aria-label','返回扩展');svg(backBtn,'l');el('span','c153-detail-back-label','返回扩展',backBtn);
   const origin=item.component?'酒馆宿主组件':item.third?'第三方扩展':'酒馆原生扩展组件';
   const title=extHeading(header,item.label,origin,item);
   const grid=D(stage,'c130-ext-detail-grid'),main=D(grid,'c130-ext-detail-main');
   const settings=section(main,'扩展设置','c114-plugin-pane c153-settings');
   if(source.node?.isConnected){
    const n=source.node;
    if(n.tagName==='DETAILS'){
     const was=n.open;forget.push(()=>{n.open=was});borrow(settings,n);n.open=true;
    }else{
     borrow(settings,n);
     if(item.id==='regex'&&n.id==='regex_container')forget.push(wireRegexKeys(n));
     const drawer=n.matches('.inline-drawer')?n:n.querySelector('.inline-drawer');
     const region=drawer?.querySelector(':scope>.inline-drawer-content');
     const trigger=drawer?.querySelector(':scope>.inline-drawer-toggle');
     if(trigger&&region&&win.getComputedStyle(region).display==='none')native(trigger);
    }
   }else if(item.component||!item.manifest){
    el('p','c153-note r6status','这个组件的设置当前未加载。',settings);
   }else if(extensionDisabled(item)){
    el('p','c153-note r6status','此扩展已停用。启用并重新加载后再查看设置。',settings);
   }else if(source.openChatu){
    actionLine(settings,'打开智绘姬设置','gear',()=>{
     if(typeof win.showChatuSettingsPanel==='function'&&$('ch-settings-modal')){go('extensions');win.showChatuSettingsPanel();}
     else win.toastr?.warning?.('智绘姬设置还未加载，请稍后再试。');
    });
   }else if(source.route){
    el('p','c153-note r6status','这个扩展的设置由酒馆对应页面管理。',settings);
    const [id,label,to]=source.route;
    actionLine(settings,label,'gear',()=>to?go(to):native(id));
   }else if(!item.manifest.js||item.id==='token-counter'){
    el('p','c153-note r6status','这个扩展没有独立设置。',settings);
   }else{
    el('p','c153-note r6status','当前没能接入这个扩展的设置。',settings);
    actionLine(settings,'查看酒馆原生扩展设置','gear',()=>bridge.reveal(source.native||$('extensions_settings')));
   }
   const side=section(D(grid,'c130-ext-detail-actions'),'此扩展','c130-ext-options');
   if(!item.component&&item.manifest){
    const sw=switcher(row(side,'启用这个扩展','重新加载后生效'),'启用 '+item.label,!extensionDisabled(item),enabled=>changeExtension(item,enabled,sw));
    if(item.id!==visit.core){
     switcher(row(side,'在扩展列表显示','只影响列表，不会停用扩展'),'在扩展列表显示',!visit.hidden.has(item.id),visible=>visit.setHidden(item.id,!visible));
    }
   }
   actionLine(side,'管理扩展','gear',()=>native('extensions_details'));
   panel.scrollTop=0;title.focus({preventScroll:true});
   return true;
 }
 function extensionDisabled(item){
  return (hostExtensions.extension_settings.disabledExtensions||[]).includes(item.id);
 }
 async function changeExtension(item,enabled,input){
  input.checked=!extensionDisabled(item);
  try{
   const {Popup,POPUP_RESULT}=await import('/scripts/popup.js');
   const action=enabled?'启用':'停用';
   if(await Popup.show.confirm(action+'扩展','「'+item.label+'」将在酒馆重新加载后'+action+'。',{okButton:action})!==POPUP_RESULT.AFFIRMATIVE)return;
  }catch{win.toastr?.warning?.('无法打开扩展确认窗。未修改扩展。');return}
  await (enabled?hostExtensions.enableExtension:hostExtensions.disableExtension)(item.id,true);
 }
 function actionLine(parent,label,icon,fn,cls=''){
  const b=btn(parent,'',fn,'r6flat c130-ext-action '+cls);
  if(icon)svg(b,icon);
  el('span','',label,b);svg(b,'r');return b;
 }
 function extensionCatalog(){
  const orderId='cw3:plugins:order',hiddenKey='cw3:drawer:hidden-extensions',core='third-party/cw3-conversation';
  function readArray(k){try{const a=JSON.parse(win.localStorage.getItem(k)||'[]');return Array.isArray(a)?a:[]}catch{return []}}
  const write=(k,value)=>{try{win.localStorage.setItem(k,JSON.stringify(value))}catch{}};
  const hidden=new Set(readArray(hiddenKey));hidden.delete(core);
  function setHidden(id,value){if(id===core)return;if(value)hidden.add(id);else hidden.delete(id);write(hiddenKey,[...hidden])}
  const m=hostExtensions,ranked=readArray(orderId);
  const nativeLabels=nativeExtensionLabels;
  const localAliases={'third-party/st-chatu8':'智绘姬 文生图','third-party/Extension-TypingIndicator':'正在输入 输入提示','quick-reply':'快捷回复 QR quick replies','third-party/JS-Slash-Runner':'酒馆助手 Tavern Helper JS Slash Runner'};
  const stockList=m.extensionNames.map(id=>{
   const a=m.getExtensionManifest(id)||{},name=a.display_name||id.split('/').at(-1);
   return{id,label:id===core?'Claude Web':nativeLabels[id]||name,sourceName:name,manifest:m.getExtensionManifest(id),aliases:[name,localAliases[id]],version:a.version,third:id.startsWith('third-party/'),update:a.isUpToDate===false}
  });
  const labels=new Map(),labelKey=s=>s.trim().toLocaleLowerCase();
  for(const item of stockList){const key=labelKey(item.sourceName);labels.set(key,(labels.get(key)||0)+1)}
  for(const item of stockList)item.sourceNameUnique=labels.get(labelKey(item.sourceName))===1;
  const rank=id=>ranked.indexOf(id)<0?(id===core?0:1e6):ranked.indexOf(id);
  stockList.sort((a,b)=>Number(b.third)-Number(a.third)||rank(a.id)-rank(b.id)||a.label.localeCompare(b.label,'zh-CN'));
  return {m,core,orderId,write,hidden,setHidden,stockList};
 }
 function extensions(initial={}){
   let query=String(initial.query||''),mode=initial.mode||0;
  const desktopPage=phone?null:D(root,'c130-ext-list c132-ext-page');
  const desktopLayout=desktopPage?D(desktopPage,'c130-ext-layout c132-ext-layout'):null;
  const main=desktopLayout?D(desktopLayout,'c132-ext-main'):root;
  const h=phone?heading('扩展'):D(main,'r6heading r6flex c132-ext-head');
  if(!phone)el('h2','','扩展',h);
  const tabs=D(main,'r6tabs');
  const box=D(h,'c94-drawer-search');svg(box,'search');
  const search=filter(box,'搜索扩展',v=>{query=v;refresh()});search.value=query;
  el('span','r6help','点击名称打开扩展的设置。',h);
  let sortMode=false;
  const sortBtn=btn(h,'',()=>{sortMode=!sortMode;paintSort();refresh()},'c87-sort-toggle c94-drawer-sort');
  function paintSort(){
    sortBtn.setAttribute('aria-pressed',String(sortMode));
    sortBtn.setAttribute('aria-label',sortMode?'完成排序':'排序和隐藏');
    sortBtn.title=sortBtn.getAttribute('aria-label');
    if(sortMode)sortBtn.textContent='完成';else sortBtn.innerHTML='<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 8 3-3 3 3m-6 4 3 3 3-3"/></svg>';
  }
  paintSort();

  const [L,R]=phone?cols(root,'r6ratio'):[D(main,'r6col'),D(desktopLayout,'c130-ext-aside c132-ext-management')];
   if(phone)L.classList.add('c153-ext-rows');
  if(!phone){
   const shortcuts=section(R,'管理','c130-ext-launch');
   actionLine(shortcuts,'管理扩展','gear',()=>native('extensions_details'),'c130-ext-manage');
  }
  const ctl=section(R,'选项',phone?'':'c130-ext-options');
  checkbox(ctl,'扩展有更新时通知我','extensions_notify_updates','打开酒馆时检查一次');
  const catalog=extensionCatalog(),{m,core,orderId,write,hidden,setHidden,stockList}=catalog;
  function snapshot(focus=null){
    const seed={query:search.value,mode,pos:panel.scrollTop,focus};
   extensionReturn=()=>extensions(seed);
  }
  function extras(){
   snapshot('.c131-old-extras');reset();
   const frame=extSubpage('Extras API','酒馆内置的旧版扩展服务连接。');
   const fields=section(frame,'连接参数','c113-extras');
   const carrier=$('extensions_url')?.parentElement;
   if(carrier&&panel.contains(carrier)){
    borrow(fields,carrier);carrier.classList.add('c164-extras-fields');
    forget.push(()=>carrier.classList.remove('c164-extras-fields'));
   }
   const status=$('extensions_status')?.parentElement;
   if(status&&panel.contains(status)){
    borrow(fields,status);status.classList.add('c164-extras-status');
    forget.push(()=>status.classList.remove('c164-extras-status'));
   }
   if(!carrier)el('small','r6status','当前酒馆未提供 Extras API。',fields);
   panel.scrollTop=0;
  }
  if(phone){
   btn(row(ctl,'旧版 Extras API'),'打开',extras,'r6flat c131-old-extras').setAttribute('aria-label','旧版 Extras API');
   btn(row(ctl,'管理扩展','使用酒馆原生启停与版本管理。'),'打开',()=>native('extensions_details'),'r6flat').setAttribute('aria-label','管理扩展');
  }else actionLine(ctl,'旧版 Extras API','plug',extras,'c131-old-extras');
  const names=['全部','有更新','已停用','已隐藏'];
  const tabsButtons=names.map((name,i)=>tab(tabs,name,()=>{mode=i;paintTabs();refresh()}));
  const install=simpleAction(h,'plus','安装扩展',()=>native('third_party_extension_button'),phone?'c187-install':'c132-ext-install');
  install.setAttribute('aria-label','安装扩展');
  function paintTabs(){tabsButtons.forEach((b,i)=>{b.classList.toggle('on',i===mode);b.setAttribute('aria-pressed',String(i===mode))})}
  let paintLife;forget.push(()=>paintLife?.abort());
  function mbtn(p,text,run,cl=''){
   const b=el('button','r6btn '+cl,text,p);b.type='button';
   on(b,'click',e=>{e.preventDefault();e.stopPropagation();run?.(b,e)},{signal:paintLife.signal});return b;
  }

   const components=nativeStandaloneComponents(doc,panel,stockList);
  function openItem(item){
    snapshot(item.id);return pluginDetail(item,{core,hidden,setHidden});
   }
   launchExtension=id=>{
    const item=stockList.find(x=>x.id===id);return item?openItem(item):false;
   };
  function refresh(){
   paintLife?.abort();paintLife=new AbortController();menu.close();L.replaceChildren();
   const disabled=m.extension_settings.disabledExtensions||[];
   if(sortMode){
    const sorted=section(L,'排序和隐藏','c87-sort');
    for(const [i,item] of stockList.entries()){
     const cell=D(sorted,'r6row');el('span','',item.label,cell);
     const move=step=>{const j=i+step;if(j<0||j>=stockList.length||stockList[j].third!==item.third)return;
        [stockList[i],stockList[j]]=[stockList[j],stockList[i]];write(orderId,stockList.map(r=>r.id));refresh()};
     for(const [v,text] of [[-1,'↑'],[1,'↓']]){
      const action=mbtn(cell,text,()=>move(v),'r6flat');action.disabled=i+v<0||i+v>=stockList.length||stockList[i+v].third!==item.third;
      action.setAttribute('aria-label',item.label+(v<0?' 上移':' 下移'));
     }
     if(item.id!==core)mbtn(cell,hidden.has(item.id)?'显示':'隐藏',()=>{setHidden(item.id,!hidden.has(item.id));refresh()},'r6flat');
    }
    return;
   }
   const q=String(query||'').trim().toLocaleLowerCase();

    const matches=[...stockList,...components].filter(r=>(!q||[r.label,r.id,r.version,...r.aliases].some(v=>String(v||'').trim().toLocaleLowerCase().includes(q)))&&(mode===0?!hidden.has(r.id):mode===1?r.update:mode===2?disabled.includes(r.id):hidden.has(r.id)));
    function list(items,title,kind){
     const parent=section(L,title,'r6apps c153-group');parent.parentElement.dataset.extensionGroup=kind;
     el('span','c153-count',String(items.length),parent.previousElementSibling);
     if(!items.length){el('small','r6status',mode===1?'没有已知更新。可在原生管理中检查。':'没有符合条件的扩展。',parent);return}
     const pinned=kind==='native-pinned';
     const pinIcons={regex:'terminal','quick-reply':'reply','connection-manager':'plug'};
     for(const item of items){
      const b=D(parent,'r6row r6app');b.dataset.extensionId=item.id;
      if(!pinned){
       const icon=D(b,'r6appicon');icon.textContent=item.label.slice(0,1);
       if(item.third&&item.id!==core)icon.style.background=item.label.includes('QR')?'#9c6836':'#388362';
       icon.setAttribute('aria-hidden','true');
      }
      const goTo=mbtn(b,'',()=>openItem(item),'r6flat r6apptitle c153-identity'+(pinned?' c178-native-open':''));
      if(pinned){
       const mark=el('span','c178-native-mark',null,goTo);mark.setAttribute('aria-hidden','true');svg(mark,pinIcons[item.id]);
       goTo.setAttribute('aria-label','打开 '+item.label+' 设置');
      }
      el('span',pinned?'c178-native-name':'',item.label,goTo);if(item.version)el('small',pinned?'c178-native-version':'','v'+item.version,goTo);
      if(pinned){const cue=svg(goTo,'r');cue.classList.add('c178-native-cue');cue.setAttribute('aria-hidden','true');}
      if(!item.component&&item.id!==core){
       const tail=mbtn(b,'⋯',anchor=>menu.open(anchor,'扩展操作',()=>[
        {label:hidden.has(item.id)?'在列表显示':'在列表隐藏',icon:'right',run:()=>{setHidden(item.id,!hidden.has(item.id));refresh()}},
        {label:'管理扩展',icon:'right',run:()=>native('extensions_details')}
       ]),'r6more');
       tail.title=item.label+' 操作';tail.setAttribute('aria-label',tail.title);
      }
      if(!item.component&&item.manifest){
       const hit=pinned?el('label','c178-native-switch',null,b):b;
       const cb=el('input','',null,hit);cb.type='checkbox';cb.role='switch';cb.setAttribute('aria-label',item.label);cb.checked=!disabled.includes(item.id);
       on(cb,'change',()=>changeExtension(item,cb.checked,cb),{signal:paintLife.signal});
       if(pinned&&hit.previousElementSibling?.classList.contains('r6more'))b.insertBefore(hit,hit.previousElementSibling);
      }
      if(!pinned){const access=mbtn(b,'',()=>openItem(item),'r6flat c153-go');access.setAttribute('aria-label','打开 '+item.label+' 设置');svg(access,'r');}
     }
    }
    const nativeItems=matches.filter(x=>!x.third&&!x.component);
    const firstNative=['regex','quick-reply','connection-manager'];
    const pinned=!q&&mode===0?firstNative.flatMap(id=>nativeItems.filter(x=>x.id===id)):[];
    if(pinned.length)list(pinned,'常用原生','native-pinned');
    list(matches.filter(x=>x.third),'我添加的','third-party');
    list(nativeItems.filter(item=>!pinned.includes(item)),'酒馆原生扩展组件','system');
    if(matches.some(x=>x.component))list(matches.filter(x=>x.component),'其他宿主设置','host');
   }
  paintTabs();refresh();if(initial.pos)panel.scrollTop=initial.pos;
  if(initial.focus){
   const focus=initial.focus.startsWith('.')?root.querySelector(initial.focus):
    [...many(L,'.r6app')].find(n=>n.dataset.extensionId===initial.focus)?.querySelector('.r6apptitle');
   focus?.focus({preventScroll:true});
  }
 }
 function preferences(active=0){
  const names=['外观','界面','角色处理','聊天','生成与流式','高级','账户和语言'];
  function hop(i){
   if(i===active)return;
   reset();nav.querySelector('.r6subnav')?.remove();
   preferences(i);panel.scrollTop=0;
   root.querySelector('.c113-pref-title')?.focus({preventScroll:true});
  }
  const h=heading(names[active],active?'设置与操作由酒馆保存。':'色彩、显示方式、尺寸与动效。');
  const title=h.querySelector('h2');title.classList.add('c113-pref-title');title.tabIndex=-1;
  const nested=D(null,'r6subnav');nav.querySelector('[data-path=preferences]')?.after(nested);
  names.forEach((s,i)=>{const b=btn(nested,s,()=>hop(i),i===active?'on':'');if(i===active)b.setAttribute('aria-current','page')});
  const mob=D(root,'r6mob r6prefsel');choice(mob,'偏好设置',names.map((s,i)=>[String(i),s]),String(active),v=>hop(+v));
  const prefAnchors=[
    ['主题、颜色、字体、显示、尺寸、动效','#UI-Theme-Block'],
    ['界面与窗口布局','[name="themeToggles"]'],
    ['角色处理、标签、模糊搜索','[name="CharacterHandlingToggles"]'],
    ['聊天、消息、续写、自动滑动','[name="ChatMessageHandlingToggles"]'],
    ['生成、流式、帧率','label[for="streaming_fps"]'],
    ['高级、自定义 CSS、脚本和自动补全','[name="MiscellaneousToggles"],[name="AutoCompleteToggle"],[name="STscriptToggles"]'],
    ['账户与语言、版本','[name="UserSettingsRowTwo"],#UI-language-block,#version_display']
  ];
  const prefSearch=D(root,'c129-pref-search'),result=D(prefSearch,'c129-pref-result');
  const search=filter(prefSearch,'搜索偏好设置',searchFor);prefSearch.prepend(search);result.hidden=true;
  const fold=value=>String(value||'').toLocaleLowerCase().replace(/\s+/g,'');
  function searchFor(value){
    result.replaceChildren();result.hidden=!value;if(!value)return;
    const needle=fold(value);let count=0;
    for(const [i,[tags,selector]] of prefAnchors.entries()){
      const hay=fold([names[i],tags,...many(panel,selector).map(n=>n.textContent)].join(' '));
      if(!hay.includes(needle))continue;
      count++;
      btn(result,names[i],()=>{if(i===active){search.value='';searchFor('');root.querySelector('.c113-pref-title')?.focus({preventScroll:true})}else hop(i)},'r6flat');
    }
    if(!count)el('small','r6status','没有匹配的设置分区。',result);
  }
  on(search,'keydown',e=>{if(e.key==='Enter'&&result.firstElementChild?.tagName==='BUTTON'){e.preventDefault();result.firstElementChild.click()}});
  if(active){
   const [left,right]=cols(root);
   function group(col,label,selectors){
    const blocks=selectors.flatMap(selector=>{const node=by(selector);return node?[node]:[];});
    if(!blocks.length)return;
    const inner=section(col,label,'c113-stock-prefs');
    for(const node of blocks)borrow(inner,node);
   }
   if(active===1){
    group(left,'界面与显示',['[name="themeToggles"]','[name="AvatarAndChatDisplay"]']);
    group(right,'窗口布局',['[name="FontBlurChatWidthBlock"]']);
   }else if(active===2){
    group(left,'角色处理',['[name="CharacterHandlingToggles"]']);
   }else if(active===3){
    group(left,'聊天和消息',['[name="ChatMessageHandlingToggles"]']);
   }else if(active===4){
    group(left,'流式显示',['#smooth_streaming_control','#smooth_streaming_no_think_control','#smooth_streaming_speed_control']);
    group(right,'流式刷新',['.range-block-range:has(> #streaming_fps)']);
   }else if(active===5){
    group(left,'高级设置',['[name="MiscellaneousToggles"]']);
    group(right,'脚本编辑器设置',['[name="STscriptToggles"]']);
    group(right,'脚本自动补全',['[name="AutoCompleteToggle"]']);
   }else{
    group(left,'语言',['#UI-language-block']);
    group(right,'酒馆账户',['#account_controls']);
    group(right,'宿主版本',['#version_display']);
   }
   return
  }
  const [L,R]=cols(root),style=section(L,'风格');
  const opts=[['classic','官网'],['plain','纯白']];
  const read=(k,v)=>{try{return win.localStorage.getItem('cw3:'+k)||v}catch{return v}};
  const save=(k,v)=>{try{win.localStorage.setItem('cw3:'+k,v)}catch{}};
  choice(row(style,'风格预设'),'风格预设',opts,read('surface','classic'),v=>{save('surface',v);host.dataset.cwnPaper=v});
  const timing=choice(row(style,'主题切换'),'主题切换',[['manual','关闭（手动）'],['auto','跟随系统'],['schedule','按时段']],['auto','schedule'].includes(prefs.theme)?prefs.theme:'manual',v=>changePref('theme',v==='manual'?host.dataset.cwnTheme:v));
  const seg=D(row(style,'当前明暗'),'r6seg r6flex');
  for(const [k,s] of [['day','日间'],['night','夜间']]){
    const t=tab(seg,s,()=>{timing.value='manual';changePref('theme',k)});t.classList.toggle('on',host.dataset.cwnTheme===k);
  }
  const fonts=section(L,'文字');
  choice(row(fonts,'字体'),'字体',[['system','跟风格（默认）'],['serif','宋体'],['sans','无衬线'],['kai','楷体'],['mono','等宽'],['hei','黑体'],['custom','自定义']],prefs['reading-face'],v=>changePref('reading-face',v));
  const w=D(fonts,'r6type');const bar=D(w,'r6flex');el('span','','文字粗细',bar);
  const out=el('small','',null,bar);const range=el('input','',null,w);range.type='range';range.setAttribute('aria-label','文字粗细');range.min='300';range.max='700';range.step='50';range.value=read('reading-weight','400');
  const demo=D(w,'r6demo');const quote=el('p','','「雾从湖边飘起。」沿着潮湿的木板路绕过树林，远处的灯渐渐亮起来。',demo);el('p','','那就先画出路的尽头。',demo);
  const paint=()=>{out.textContent=range.value;demo.style.fontWeight=range.value};
  btn(bar,'恢复默认',()=>{range.value='400';paint();changePref('reading-weight','400')},'r6flat');
  on(range,'input',paint);on(range,'change',()=>{changePref('reading-weight',range.value)});paint();
  choice(row(fonts,'作用范围'),'作用范围',[['chat','聊天正文'],['all','正文和界面文字']],prefs.weightScope,v=>changePref('weightScope',v));
  if(phone){
  const quoteControl=row(fonts,'引号内文字变色');quoteControl.classList.add('c173-quote-control');
  const quoteSwitch=el('button','c173-quote-switch',null,quoteControl);
  quoteSwitch.type='button';quoteSwitch.setAttribute('role','switch');quoteSwitch.setAttribute('aria-label','引号内文字变色');
  quoteSwitch.setAttribute('aria-checked',String(read('quote-tone','off')==='on'));
  quote.classList.add('c173-quote-preview');
  on(quoteSwitch,'click',()=>{const v=quoteSwitch.getAttribute('aria-checked')!=='true';quoteSwitch.setAttribute('aria-checked',String(v));changePref('quote-tone',v);quote.toggleAttribute('data-c173-preview-muted',v);});
  }else{
  switcher(row(fonts,'引号内文字变色'),'引号内文字变色',read('quote-tone','off')==='on',v=>{changePref('quote-tone',v);quote.style.color=v?'var(--muted)':''});
  }
  const theme=section(L,'主题');field(theme,'UI 主题','themes');
  const files=row(theme,'主题文件','','c129-theme-files');
  for(const [id,name] of [['ui_preset_import_button','导入'],['ui_preset_export_button','导出'],['ui-preset-update-button','更新'],['ui-preset-save-button','另存为'],['ui-preset-delete-button','删除']])resolveButton(files,id,name,'r6flat');
  const palette=$('color-picker-block');
  if(palette)borrow(section(L,'主题调色','c129-palette'),palette);
  const display=section(R,'显示样式');for(const [id,name,note] of [['avatar_style','头像样式','头像在对话中的显示方式'],['chat_display','聊天风格'],['media_display','媒体样式','人物和媒体消息的显示方式'],['toastr_position','通知']])field(display,name,id,note);checkbox(display,'视觉小说模式','waifuMode','开启后在背景上显示人物立绘。');
  const dims=section(R,'尺寸');
  for(const [id,name] of [['chat_width_slider','页面宽度'],['font_scale','字体比例'],['blur_strength','模糊程度'],['shadow_width','文字阴影宽度']]){
    const line=row(dims,name);borrow(line,id);borrow(line,id+'_counter')
  }
  const av=section(R,'动效');checkbox(av,'减少动态效果','reduced_motion');checkbox(av,'快速界面','fast_ui_mode');checkbox(av,'关闭阴影','noShadowsmode');
  btn(row(av,'更多 CW 设置'),'扩展  ›',()=>go('extensions'),'r6flat');
  btn(row(av,'更多界面设置'),'查看',()=>hop(1),'r6flat');
 }
 show();if(initialPlugin==='quick-reply'&&key==='extensions')bridge.plugin('quick-reply','快捷回复');on(nativeBack,'pointerdown',e=>e.stopPropagation());
 return ()=>{life.abort();release();nativeBack.remove();delete panel.dataset.cwnOriginal}
}
