import {COLOR_LIST,colorOK} from '../../core/prefs.js';
import {slideMark} from '../../core/motion.js';
import {icons} from '../../core/ui-icons.js';

const PAGES=['外观','界面','Clawd','消息','聊天','角色','高级','账户和语言'];
// 酒馆原生设置放在哪：[页, 列, 卡片标题, 控件 id, 卡片样式]。同一页按这里的顺序从上往下排。
// 没写进来的原生项（酒馆或扩展新增的）自动归到“高级 → 其他”，避免漏掉。
const GROUP='pref-group',SLIDERS='pref-group pref-layout',STOCK='c113-stock-prefs';
const REPLACED='#hideChatAvatarsEnabled,#chat_width_slider';
const NATIVE_CARDS=[
 ['界面',0,'尺寸','font_scale',SLIDERS],
 ['界面',0,'通知与声音','toastr_position message_complete_notification message_complete_notification_detail_mode play_message_sound play_sound_unfocused',GROUP],
 ['界面',1,'动效与模糊','reduced_motion fast_ui_mode noShadowsmode background_thumbnails_animation blur_strength shadow_width',SLIDERS],
 ['界面',1,'面板与滑块','movingUImode MovingUI-presets-block immersiveKeepTopBar enableZenSliders enableLabMode',STOCK],
 ['消息',0,'显示样式','chat_display media_display waifuMode pin_styles',GROUP],
 ['消息',0,'头像','avatar_style zoomed_avatar_magnification',GROUP],
 ['消息',0,'流式显示','smooth_streaming_control smooth_streaming_no_think_control smooth_streaming_speed_control stream_fade_in streaming_fps',STOCK],
 ['消息',1,'消息信息','messageTimerEnabled messageTimestampsEnabled messageModelIconEnabled mesIDDisplayEnabled messageTokensEnabled messageFirstTokenEnabled messageTokenRateEnabled messageCacheEnabled show_swipe_num_all_messages',GROUP],
 ['消息',1,'编辑与操作','click_to_edit expandMessageActions auto_save_msg_edits confirm_message_delete',GROUP],
 ['消息',1,'内容与格式','auto_fix_generated_markdown encode_tags forbid_external_media message_media_lazy_load allow_name2_display allow_name1_display',GROUP],
 ['聊天',0,'发送与输入','send_on_enter expand_composer_on_long_draft continue_on_send quick_continue quick_impersonate impersonate_settings_block restore_user_input enable_auto_select_input enable_md_hotkeys compact_input_area',GROUP],
 ['聊天',1,'加载与滚动','chat_truncation auto-load-chat-checkbox auto_scroll_chat_to_bottom auto_scroll_to_new_message_top',SLIDERS],
 ['聊天',1,'备选回复','swipes-checkbox gestures-checkbox arrow-key-swipes image_overswipe',GROUP],
 ['聊天',1,'自动滑动与续写','auto_swipe auto_continue_enabled',STOCK],
 ['聊天',1,'群聊','disable_group_trimming show_group_chat_queue',GROUP],
 ['角色',0,'角色列表','aux_field fuzzy_search_checkbox hotswapEnabled bogus_folders spoiler_free_mode',GROUP],
 ['角色',1,'导入','tag_import_setting world_import_dialog',GROUP],
 ['角色',1,'提示词','prefer_character_prompt prefer_character_jailbreak example_messages_behavior',GROUP],
 ['角色',0,'图片','never_resize_avatars show_card_avatar_urls',GROUP],
 ['高级',0,'TauriTavern','tauritavern_settings',GROUP],
 ['高级',0,'维护','reload_chat data_maid_button luker_mobile_keep_alive luker_open_external_links_in_browser luker_endpoint_settings_row',GROUP],
 ['高级',0,'调试与实验','console_log_prompts request_token_probabilities experimental_macro_engine relaxed_api_urls debug_menu',GROUP],
 ['高级',1,'脚本','stscript_parser_flag_strict_escaping stscript_parser_flag_replace_getvar stscript_autocomplete_state stscript_autocomplete_autoHide stscript_autocomplete_showInAllMacroFields stscript_matching stscript_autocomplete_style stscript_autocomplete_select stscript_autocomplete_font_scale stscript_autocomplete_width_left stscript_autocomplete_width_right',STOCK],
 ['高级',0,'其他','',GROUP],
 ['高级',1,'自定义样式','CustomCSS-block',STOCK],
 ['账户和语言',0,'语言','UI-language-block',STOCK],
 ['账户和语言',1,'酒馆账户','account_controls',STOCK],
 ['账户和语言',1,'宿主版本','version_display luker_update_controls',STOCK],
];

export function mountPreferences(kit){
 const {by,many,doc,win,panel,nav,host,phone,root,prefs,changePref,clawdActions,reset,registerCleanup,heading,D,btn,choice,filter,el,on,watch,cols,section,borrow,row,tab,switcher,field,resolveButton,trackLocal}=kit;
 const names=PAGES;
 // 这些分组各有固定位置；不在表里的新分组由“界面”页兜底显示，避免漏画。
 const PLACED=['appearance','layout','clawd','components','background'];
 // “外观”里有专门排版的字段，其余字段自动补在“风格”卡片末尾。
 const HAND_DRAWN=['theme','dawn','dusk','reading-face','fontFamily','reading-weight','weightScope','quote-tone'];
 const fold=value=>String(value||'').toLocaleLowerCase().replace(/\s+/g,'');

 // 每个原生项只归一张卡片。
 function nativeCards(){
  const rows=name=>[...(by('[name="'+name+'"]')?.children||[])].filter(n=>!n.matches('h4,hr,br,script,style'));
  const stockBlocks=['themeToggles','AvatarAndChatDisplay','FontBlurChatWidthBlock','CharacterHandlingToggles','ChatMessageHandlingToggles','MiscellaneousToggles'].flatMap(rows);
  const lukerShell=by('#user-settings-block-content.luker-us-shell');
  const lukerSkip='h4,h5,hr,br,script,style,.luker-us-card-title,.luker-us-hint,.luker-us-banner,#UI-presets-block,#color-picker-block,#customCSS_builtin_notice,#customCSS_draft_notice,[data-us-env-hidden="true"]';
  const pool=(!stockBlocks.length&&lukerShell?[
   ...[...lukerShell.querySelectorAll('.luker-us-card')].flatMap(card=>[...card.children]).filter(n=>!n.matches(lukerSkip)&&!n.querySelector('#UI-presets-block,#color-picker-block')),
   ...['#UI-language-block','#account_controls','#version_display','#luker_update_controls'].map(by).filter(Boolean)
  ]:[
   ...stockBlocks.flatMap(n=>n.matches('.checkbox-container')||n.querySelector('#chat_truncation')?[...n.children]:[n]),
   ...['[name="STscriptToggles"]','[name="AutoCompleteToggle"]','#tauritavern_settings','#UI-language-block','#account_controls','#version_display'].map(by).filter(Boolean)
  // “显示头像”由我们自己的开关代替，“页面宽度”改为直接拖动输入框边缘。
  ]).filter(n=>!n.matches(REPLACED)&&!n.querySelector(REPLACED));
  const cards=NATIVE_CARDS.map(([page,col,label,ids,cl])=>{
   const nodes=[];
   for(const id of ids.split(' ').filter(Boolean)){
    const i=pool.findIndex(n=>n.id===id||n.querySelector('#'+id));
    if(i>=0)nodes.push(...pool.splice(i,1));
   }
   return {page,col,label,nodes,cl};
  });
  cards.find(c=>c.label==='其他').nodes.push(...pool);
  return cards;
 }

 function render(active,focusCard=''){
  function hop(i,cardTitle=''){
   if(i===active&&!cardTitle)return;
   if(i===active){
    highlightCard(cardTitle);
    return;
   }
   reset();
   render(i,cardTitle);if(!cardTitle)panel.scrollTop=0;
   const links=many(nav,'.r6subnav button');
   for(const mark of ['::before','::after'])slideMark(links[active],links[i],mark);
   if(!cardTitle)root.querySelector('.c113-pref-title')?.focus({preventScroll:true});
  }
  let pulseTimer=0,pulseNode=null;
  function highlightCard(cardTitle){
   if(!cardTitle)return;
   const head=[...root.querySelectorAll('.r6sect > .r6label')].find(n=>n.textContent.trim()===cardTitle);
   const target=head?.parentElement;
   if(!target)return;
   win.clearTimeout?.(pulseTimer);
   pulseNode?.classList.remove('cwn-pref-hit');
   pulseNode=target;
   target.scrollIntoView?.({behavior:'smooth',block:'nearest'});
   target.classList.add('cwn-pref-hit');
   pulseTimer=win.setTimeout?.(()=>{target.classList.remove('cwn-pref-hit');if(pulseNode===target)pulseNode=null;},1600)||0;
  }
  registerCleanup(()=>{win.clearTimeout?.(pulseTimer);pulseNode?.classList.remove('cwn-pref-hit');});

  const bindings=new Map();
  const depChecks=[];
  const syncHooks=[];
  const bind=(key,input,output=null)=>{bindings.set(key,{input,output})};
  const syncDeps=()=>{
   const state=prefs.all();
   for(const check of depChecks)check(state);
  };
  const offPrefs=prefs.subscribe('*',(key,val)=>{
   const item=bindings.get(key);
   if(item){
    if(item.input.type==='checkbox')item.input.checked=Boolean(val);
    else{item.input.value=String(val);if(item.output)item.output.value=String(val);}
   }
   syncDeps();
   for(const fn of syncHooks)fn(key,val);
  });
  registerCleanup(offPrefs);

  function cwField(parent,def,dep=null,note=''){
   const {key:k,label,default:d,type:t}=def;
   let control,output=null,line;
   if(typeof d==='boolean'){
    line=row(parent,label,note,'r6check');
    control=switcher(line,label,Boolean(prefs.get(k)),v=>changePref(k,v));
    const r=line.closest('.r6row');
    on(r,'click',e=>{if(!e.target.closest('input,button,a,select,textarea,label'))control.click()});
   }else if(Array.isArray(t)&&Array.isArray(t[0])){
    line=row(parent,label,note);
    control=choice(line,label,t,prefs.get(k),v=>changePref(k,v));
   }else if(Array.isArray(t)){
    line=row(parent,label,note,'c192-range-row');
    control=el('input','',null,line);
    control.type='range';control.min=String(t[0]);control.max=String(t[1]);control.step=String(t[2]);
    control.value=String(prefs.get(k));control.setAttribute('aria-label',label);
    output=el('output','c192-range-val',control.value,line);
    on(control,'input',()=>{output.value=control.value});
    on(control,'change',()=>changePref(k,control.value));
   }else{
    line=row(parent,label,note,t==='time'?'c192-time-row':'');
    control=el('input','',null,line);
    control.type=t||'text';
    if(control.type==='text'){control.maxLength=64;control.placeholder='输入已安装的字体名称';}
    control.value=String(prefs.get(k));control.setAttribute('aria-label',label);
    on(control,'change',()=>{
     if(control.type==='time'&&!control.value)control.value=d;
     changePref(k,control.value);
    });
   }
   bind(k,control,output);
   const hostRow=line.closest('.r6row');
   if(dep)depChecks.push(state=>{hostRow.hidden=!dep(state)});
   return {row:hostRow,control,output};
  }

  function prefToggle(box,key,label,dep=null){
   const wrap=el('label','checkbox_label',null,box);
   const input=el('input','',null,wrap);
   input.type='checkbox';input.role='switch';input.checked=Boolean(prefs.get(key));input.setAttribute('aria-label',label);
   el('span','',label,wrap);
   on(input,'change',()=>changePref(key,input.checked));
   bind(key,input);
   if(dep)depChecks.push(state=>{wrap.hidden=!dep(state)});
   return wrap;
  }

  const h=heading(names[active]);
  h.classList.add('pref-heading');
  const title=h.querySelector('h2');title.classList.add('c113-pref-title');title.tabIndex=-1;
  const titles=D(h,'pref-titles');
  el('small','','偏好设置',titles);
  titles.append(title);

  const nested=D(null,'r6subnav'),parent=nav.querySelector('[data-path=preferences]');
  parent.after(nested);trackLocal(nested);
  parent.setAttribute('aria-expanded','true');
  on(parent,'click',()=>{
   nested.hidden=!nested.hidden;
   parent.setAttribute('aria-expanded',String(!nested.hidden));
  });
  names.forEach((s,i)=>{
   const b=btn(nested,s,()=>hop(i),i===active?'on':'');
   if(i===active)b.setAttribute('aria-current','page');
  });

  const mob=D(root,'r6mob r6prefsel');
  choice(mob,'偏好设置',names.map((s,i)=>[String(i),s]),String(active),v=>hop(+v));

  const allGroups=prefs.groups();
  const extraGroups=allGroups.filter(g=>!g.theme&&!PLACED.includes(g.id));
  const groupText=ids=>allGroups.filter(g=>ids.includes(g.id)).flatMap(g=>[g.label,...g.fields.map(f=>f.label)]).join(' ');
  const themeGroupTags=allGroups.filter(g=>g.theme).flatMap(g=>[g.label,...[g.theme].flat().map(t=>t.label),...g.fields.filter(f=>!f.costume).map(f=>f.label)]).join(' ');
  const cards=nativeCards();
  // 自绘内容和别称；酒馆原生项的文字由 cards 提供。
  const keywords={
   外观:'风格、主题、官网、明暗、日间、夜间、按时段、文字粗细、引号、CW自定义配色、导入导出配色、酒馆原生UI主题、主题文件、主题调色 '+groupText(['appearance'])+' '+themeGroupTags+' '+(by('#color-picker-block')?.textContent||''),
   界面:'显示、CW布局、侧栏、窗口布局 '+groupText(['layout',...extraGroups.map(g=>g.id)]),
   Clawd:'堆叠、待机动效、装饰、万圣节、节日动画 '+groupText(['clawd'])+' '+allGroups.flatMap(g=>g.fields.filter(f=>f.costume).map(f=>f.label)).join(' '),
   消息:'显示头像、生成计时、生成、流式、帧率 '+groupText(['components']),
   聊天:'续写、自动滑动',
   角色:'角色处理、角色卡优先级、标签、模糊搜索',
   高级:'自定义 CSS、自动补全',
   账户和语言:'版本'
  };
  // 构建卡片级搜索索引：每条记录对应「分区 · 卡片」，点击可直达并短暂高亮。
  const appGroupRef=allGroups.find(g=>g.id==='appearance');
  const layoutGroupRef=allGroups.find(g=>g.id==='layout');
  const clawdGroupRef=allGroups.find(g=>g.id==='clawd');
  const compGroupRef=allGroups.find(g=>g.id==='components');
  const cardKeywords={
   动效与模糊:'阴影 减弱动态效果 模糊 动效',
   流式显示:'平滑流式 帧率',
   消息信息:'生成计时 生成',
   自动滑动与续写:'续写 自动滑动',
   角色列表:'角色处理 标签 模糊搜索',
   提示词:'角色卡优先级',
   脚本:'自动补全',
   自定义样式:'自定义 CSS',
   宿主版本:'版本',
   TauriTavern:'TT DOM 虚拟化 同步',
  };
  const cardIndex=[
   {page:0,card:'风格',hay:fold('外观 风格 主题 官网 明暗 日间 夜间 跟随系统 按时段 '+(appGroupRef?.fields.filter(f=>!['reading-face','fontFamily','reading-weight','weightScope','quote-tone'].includes(f.key)).map(f=>f.label).join(' ')||'')+' '+allGroups.filter(g=>g.theme).flatMap(g=>[g.theme].flat().map(t=>t.label)).join(' '))},
   {page:0,card:'文字',hay:fold('外观 文字 正文字体 宋体 无衬线 楷体 等宽 黑体 自定义 字重 文字粗细 引号 变色 作用范围')},
   {page:0,card:'CW 自定义配色',hay:fold('外观 CW 自定义配色 颜色 取色 导入导出配色 '+COLOR_LIST.map(c=>c[1]).join(' '))},
   {page:0,card:'酒馆原生 UI 主题',hay:fold('外观 酒馆原生 UI 主题 主题文件 导入 导出 另存为')},
   {page:0,card:'酒馆主题调色',hay:fold('外观 酒馆主题调色 调色 '+(by('#color-picker-block')?.textContent||''))},
   ...allGroups.filter(g=>g.theme).map(g=>({page:0,card:g.label,hay:fold('外观 主题 '+g.label+' '+[g.theme].flat().map(t=>t.label).join(' ')+' '+g.fields.filter(f=>!f.costume).map(f=>f.label).join(' '))})),
   {page:1,card:'布局与侧栏',hay:fold('界面 显示 CW布局 侧栏 窗口布局 栏宽 输入框高度 还原默认 '+(layoutGroupRef?.fields.map(f=>f.label).join(' ')||''))},
   ...extraGroups.map(g=>({page:1,card:g.label,hay:fold('界面 '+g.label+' '+g.fields.map(f=>f.label).join(' '))})),
   {page:2,card:'常规',hay:fold('Clawd 常规 堆叠 待机动效 装饰 翻看历史 位置 还原默认 归位 '+(clawdGroupRef?.fields.filter(f=>!f.costume).map(f=>f.label).join(' ')||''))},
   {page:2,card:'节日换装',hay:fold('Clawd 节日换装 万圣节 圣诞 节日动画 互斥 优先级 '+allGroups.flatMap(g=>g.fields.filter(f=>f.costume).map(f=>f.label)).join(' '))},
   {page:2,card:'外观预览与互动',hay:fold('Clawd 外观预览 互动 摸头 哄好 戳戳 拖拽 投掷 叠罗汉')},
   ...cards.filter(c=>c.nodes.length||c.label==='头像'||c.label==='消息信息').map(c=>({
    page:names.indexOf(c.page),
    card:c.label,
    hay:fold([c.page,c.label,cardKeywords[c.label]||'',c.label==='头像'?'显示头像':'',c.label==='消息信息'?(compGroupRef?.fields.map(f=>f.label).join(' ')||''):'',...c.nodes.map(n=>n.textContent)].join(' '))
   })),
  ];

  const prefSearch=D(h,'c129-pref-search');
  const result=D(null,'c129-pref-result');
  h.after(result,mob);
  result.hidden=true;
  const search=filter(prefSearch,'搜索偏好设置',searchFor);

  function searchFor(value){
   result.replaceChildren();result.hidden=!value;if(!value)return;
   const needle=fold(value),seen=new Set();let count=0;
   for(const item of cardIndex){
    if(item.page<0||!item.hay.includes(needle))continue;
    const key=item.page+':'+item.card;
    if(seen.has(key))continue;
    seen.add(key);count++;
    const chip=btn(result,'',()=>{
     search.value='';searchFor('');
     hop(item.page,item.card);
    },'r6flat cwn-pref-hit-chip');
    el('span','cwn-pref-hit-page',names[item.page]+' · ',chip);
    el('span','',item.card,chip);
    if(count>=12)break;
   }
   if(!count)el('small','r6status','没有匹配的设置项。',result);
  }
  on(search,'keydown',e=>{
   if(e.key==='Enter'&&result.firstElementChild?.tagName==='BUTTON'){
    e.preventDefault();result.firstElementChild.click();
   }
  });

  if(active===0){
   const [L,R]=cols(root,'pref-grid');
   const style=section(L,'风格');
   const themeGroups=allGroups.filter(g=>g.theme);
   const packs=themeGroups.flatMap(g=>g.theme);
   const currentTheme=()=>packs.find(t=>prefs.get(t.key))?.key??'classic';
   const themeSelect=choice(row(style,'主题'),'主题',[['classic','官网'],...packs.map(t=>[t.key,t.label])],currentTheme(),v=>{
    for(const {key} of packs)changePref(key,key===v);
   });
   const timingMode=()=>['auto','schedule'].includes(prefs.get('theme'))?prefs.get('theme'):'manual';
   const timing=choice(row(style,'明暗切换'),'明暗切换',[['manual','关闭（手动）'],['auto','跟随系统'],['schedule','按时段']],timingMode(),v=>changePref('theme',v==='manual'?host.dataset.cwnTheme:v));
   const appGroup=allGroups.find(g=>g.id==='appearance');
   for(const k of ['dawn','dusk']){
    const def=appGroup?.fields.find(f=>f.key===k);
    if(def)cwField(style,def,appGroup.deps?.[k]);
   }
   const seg=D(row(style,'当前明暗'),'r6seg r6flex');
   const modeTabs=[];
   for(const [k,s] of [['day','日间'],['night','夜间']]){
    const t=tab(seg,s,()=>{timing.value='manual';changePref('theme',k)});
    modeTabs.push([k,t]);
   }
   for(const f of appGroup?.fields||[]){
    if(!HAND_DRAWN.includes(f.key))cwField(style,f,appGroup.deps?.[f.key]);
   }
   // 主题自带的选项各成一张卡片，只在选中该主题时出现。
   for(const g of themeGroups){
    const ownKeys=[g.theme].flat().map(t=>t.key),fields=g.fields.filter(f=>!ownKeys.includes(f.key)&&!f.costume);
    if(!fields.length)continue;
    const inUse=state=>ownKeys.some(k=>Boolean(state[k]));
    const box=section(L,g.label);
    depChecks.push(state=>{box.parentElement.hidden=!inUse(state)});
    for(const f of fields){
     const dep=g.deps?.[f.key];
     cwField(box,f,state=>inUse(state)&&(dep?dep(state):true));
    }
   }
   const syncStyle=()=>{
    themeSelect.value=currentTheme();
    timing.value=timingMode();
    for(const [k,t] of modeTabs)t.classList.toggle('on',host.dataset.cwnTheme===k);
   };
   syncStyle();
   syncHooks.push(syncStyle);
   watch(host,syncStyle,{attributes:true,attributeFilter:['data-cwn-theme']});

   const fonts=section(L,'文字');
   const faceSelect=choice(row(fonts,'正文字体'),'正文字体',[['system','跟风格（默认）'],['serif','宋体'],['sans','无衬线'],['kai','楷体'],['mono','等宽'],['hei','黑体'],['custom','自定义']],prefs.get('reading-face'),v=>changePref('reading-face',v));
   bind('reading-face',faceSelect);
   const fontFamilyDef=appGroup?.fields.find(f=>f.key==='fontFamily');
   if(fontFamilyDef)cwField(fonts,fontFamilyDef,appGroup.deps?.fontFamily);
   const w=D(fonts,'r6type');const bar=D(w,'r6flex');el('span','','文字粗细',bar);
   const out=el('small','',null,bar);
   const WEIGHTS=['300','400','500','600','700'];
   const snapWeight=v=>{const n=Math.round(Number(v)/100)*100;return String(Math.max(300,Math.min(700,Number.isFinite(n)?n:400)))};
   const range=el('input','',null,w);range.type='range';range.hidden=true;range.tabIndex=-1;range.setAttribute('aria-label','文字粗细');range.min='300';range.max='700';range.step='100';range.value=snapWeight(prefs.get('reading-weight'));
   const weightSeg=D(w,'r6seg cwn-weight-seg');weightSeg.setAttribute('role','group');weightSeg.setAttribute('aria-label','文字粗细档位');
   const weightButtons=new Map();
   const demo=D(w,'r6demo');
   const quote=el('p','','「雾从湖边飘起。」沿着潮湿的木板路绕过树林，远处的灯渐渐亮起来。',demo);
   el('p','','那就先画出路的尽头。',demo);
   const paintWeight=(animateFrom=null)=>{
    const cur=snapWeight(range.value);
    range.value=cur;
    out.textContent=cur;
    demo.style.setProperty('font-weight',cur,'important');
    for(const [val,b] of weightButtons){
     const on=val===cur;
     b.classList.toggle('on',on);
     b.setAttribute('aria-pressed',String(on));
    }
    if(animateFrom&&weightButtons.get(cur)!==animateFrom)slideMark(animateFrom,weightButtons.get(cur));
   };
   for(const val of WEIGHTS){
    const b=btn(weightSeg,val,()=>{
     const prev=[...weightButtons.values()].find(x=>x.classList.contains('on'));
     range.value=val;paintWeight(prev);changePref('reading-weight',val);
    },'r6tab');
    weightButtons.set(val,b);
   }
   btn(bar,'恢复默认',()=>{const prev=[...weightButtons.values()].find(x=>x.classList.contains('on'));range.value='400';paintWeight(prev);changePref('reading-weight','400')},'r6flat');
   on(range,'input',()=>paintWeight());on(range,'change',()=>{paintWeight();changePref('reading-weight',range.value)});
   paintWeight();
   syncHooks.push(key=>{if(key==='reading-weight'){range.value=snapWeight(prefs.get('reading-weight'));paintWeight()}});
   const scopeSelect=choice(row(fonts,'作用范围'),'作用范围',[['chat','聊天正文'],['all','正文和界面文字']],prefs.get('weightScope'),v=>changePref('weightScope',v));
   bind('weightScope',scopeSelect);
   const quoteOn=prefs.get('quote-tone');
   if(phone){
    const quoteControl=row(fonts,'引号内文字变色');quoteControl.classList.add('c173-quote-control');
    const quoteSwitch=el('button','c173-quote-switch',null,quoteControl);
    quoteSwitch.type='button';quoteSwitch.setAttribute('role','switch');quoteSwitch.setAttribute('aria-label','引号内文字变色');
    quoteSwitch.setAttribute('aria-checked',String(quoteOn));
    quote.classList.add('c173-quote-preview');
    quote.toggleAttribute('data-c173-preview-muted',quoteOn);
    on(quoteSwitch,'click',()=>{
     const v=quoteSwitch.getAttribute('aria-checked')!=='true';
     quoteSwitch.setAttribute('aria-checked',String(v));
     changePref('quote-tone',v);
     quote.toggleAttribute('data-c173-preview-muted',v);
    });
    syncHooks.push(key=>{
     if(key==='quote-tone'){
      const v=Boolean(prefs.get('quote-tone'));
      quoteSwitch.setAttribute('aria-checked',String(v));
      quote.toggleAttribute('data-c173-preview-muted',v);
     }
    });
   }else{
    quote.style.color=quoteOn?'var(--SmartThemeQuoteColor)':'';
    const qRow=row(fonts,'引号内文字变色','','r6check');
    const qSw=switcher(qRow,'引号内文字变色',quoteOn,v=>{changePref('quote-tone',v);quote.style.color=v?'var(--SmartThemeQuoteColor)':''});
    on(qRow.closest('.r6row'),'click',e=>{if(!e.target.closest('input,button,a,select,textarea,label'))qSw.click()});
    bind('quote-tone',qSw);
    syncHooks.push(key=>{if(key==='quote-tone')quote.style.color=prefs.get('quote-tone')?'var(--SmartThemeQuoteColor)':''});
   }

   const paletteBox=section(R,'CW 自定义配色','c192-cw-palette');
   const colorGrid=D(paletteBox,'c192-color-grid');
   const pickers={};
   function actualColor(name){
    const v=win.getComputedStyle(host).getPropertyValue('--cwn-'+name).trim();
    if(colorOK(v))return v;
    if(/^#[a-f\d]{3}$/i.test(v))return '#'+[...v.slice(1)].map(x=>x+x).join('');
    const m=v.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
    if(m)return '#'+m.slice(1,4).map(x=>Math.max(0,Math.min(255,Number(x))).toString(16).padStart(2,'0')).join('');
    return '#ffffff';
   }
   const pickerCells={};
   function syncPickers(){
    for(const [k] of COLOR_LIST){
     const custom=prefs.get('tint-'+k);
     pickers[k].value=custom||actualColor(k);
     pickerCells[k]?.toggleAttribute('data-cwn-dirty',Boolean(custom));
    }
   }
   for(const [k,text] of COLOR_LIST){
    const cell=pickerCells[k]=D(colorGrid,'c192-color-item');
    const id='cwn-tint-'+k;
    const hit=el('label','c192-color-hit',null,cell);hit.htmlFor=id;
    el('span','',text,hit);
    el('i','c192-color-dot',null,hit).setAttribute('aria-hidden','true');
    const right=D(cell,'c192-color-right');
    const resetOne=btn(right,'',()=>{host.style.removeProperty('--user-'+k);changePref('tint-'+k,'');syncPickers();},'r6flat c192-color-reset-one');
    resetOne.innerHTML=icons.reset;resetOne.title='恢复「'+text+'」默认色';resetOne.setAttribute('aria-label','恢复'+text+'默认色');
    const input=pickers[k]=el('input','',null,right);
    input.id=id;input.type='color';input.setAttribute('aria-label',text);
    on(input,'input',()=>{host.style.setProperty('--user-'+k,input.value);cell.setAttribute('data-cwn-dirty','');});
    on(input,'change',()=>changePref('tint-'+k,input.value));
   }
   syncPickers();
   const colorTools=D(paletteBox,'c192-color-tools');
   const fileInput=el('input','',null,colorTools);fileInput.type='file';fileInput.accept='.json';fileInput.hidden=true;
   let alive=true;
   registerCleanup(()=>{alive=false});
   on(fileInput,'change',async()=>{
    try{
     if(!fileInput.files.length)return;
     const f=fileInput.files[0];if(f.size>16000)throw Error();
     const colors=JSON.parse(await f.text());if(!alive)return;
     const keys=Object.keys(pickers).filter(k=>Object.hasOwn(colors,k));
     if(!keys.length||keys.some(k=>!colorOK(colors[k])))throw Error();
     for(const k of keys)changePref('tint-'+k,colors[k]);
    }catch{win.toastr.warning('请选择 CW3 导出的配色 JSON。')}
    finally{fileInput.value=''}
   });
   btn(colorTools,'导入',()=>fileInput.click());
   btn(colorTools,'导出',()=>{
    const json=JSON.stringify(Object.fromEntries(Object.keys(pickers).map(k=>[k,pickers[k].value])),null,2);
    const url=URL.createObjectURL(new Blob([json],{type:'application/json'})),a=doc.createElement('a');
    a.href=url;a.download='CW3-colors.json';a.click();win.setTimeout(()=>URL.revokeObjectURL(url),2500);
   });
   btn(colorTools,'清除自定义',()=>prefs.resetColors(),'r6flat c192-color-reset');
   let pickerRaf=0;
   const schedulePickers=()=>{pickerRaf||=win.requestAnimationFrame(()=>{pickerRaf=0;syncPickers()})};
   watch(host,schedulePickers,{attributes:true,attributeFilter:['data-cwn-theme','data-cw-noel','data-cw-newyear']});
   syncHooks.push(key=>{if(key.startsWith('tint-'))schedulePickers()});
   registerCleanup(()=>win.cancelAnimationFrame(pickerRaf));

   const stTheme=section(R,'酒馆原生 UI 主题');
   field(stTheme,'UI 主题','themes');
   const files=row(stTheme,'主题文件','','c129-theme-files');
   for(const [id,name] of [['ui_preset_import_button','导入'],['ui_preset_export_button','导出'],['ui-preset-update-button','更新'],['ui-preset-save-button','另存为'],['ui-preset-delete-button','删除']])resolveButton(files,id,name,'r6flat');
   borrow(section(R,'酒馆主题调色','c129-palette'),'color-picker-block');

   syncDeps();
   if(focusCard)win.requestAnimationFrame?.(()=>highlightCard(focusCard));
   return;
  }

  if(active===2){
   const [L,R]=cols(root,'pref-grid');
   const clawdGroup=allGroups.find(g=>g.id==='clawd');
   const baseCard=section(L,'常规');
   const holidayCard=section(R,'节日换装');
   for(const f of clawdGroup?.fields||[])if(!f.costume){
    const note=f.key==='motion'?'关闭后待机表演与投掷弹跳将同步暂停':'';
    cwField(baseCard,f,clawdGroup.deps?.[f.key],note);
   }
   const posSlot=row(baseCard,'Clawd 位置','恢复默认站位与右侧叠罗汉');
   const posRow=posSlot.closest('.r6row');
   const resetPos=btn(posSlot,'还原默认',()=>{
    clawdActions?.resetPosition?.();
    syncPosReset();
    win.toastr?.info?.('Clawd 已还原默认位置');
   },'r6flat');
   const syncPosReset=()=>{resetPos.disabled=!clawdActions?.isMoved?.()};
   syncPosReset();
   depChecks.push(state=>{posRow.hidden=!state.clawd;if(state.clawd)syncPosReset();});

   for(const g of allGroups)for(const f of g.fields)if(f.costume)cwField(holidayCard,f,g.deps?.[f.key]);
   // 主题自带的换装：主题开着、又没选“不换装”时生效。
   const themeCostume=state=>{
    for(const g of allGroups)if(g.theme&&[g.theme].flat().some(t=>state[t.key]))for(const f of g.fields)if(f.costume&&state[f.key]&&state[f.key]!=='off')return {value:state[f.key],preview:f.preview};
    return null;
   };
   const conflictNote=el('p','cwn-clawd-notice','万圣节换装当前优先于主题换装，关闭万圣节开关后主题装扮会立即生效。',holidayCard);
   const themeHint=el('p','cwn-clawd-notice cwn-clawd-notice-muted','在「外观 → 风格」选择节日主题后，这里会出现对应的换装。',holidayCard);
   depChecks.push(state=>{
    holidayCard.parentElement.hidden=!state.clawd;
    conflictNote.hidden=!(state.clawd&&state.halloween&&themeCostume(state));
    themeHint.hidden=!(state.clawd&&!allGroups.some(g=>[g.theme??[]].flat().some(t=>state[t.key])));
   });

   const previewCard=section(R,'外观预览与互动');
   const stage=D(previewCard,'cwn-clawd-preview-stage');
   const badge=el('span','cwn-clawd-preview-badge','',stage);
   const deck=D(stage,'cwn-clawd-preview-deck');
   el('span','','输入框顶边预览',deck);
   const previewBig=el('button','cwn-clawd-preview-big',null,deck);
   previewBig.type='button';
   on(previewBig,'click',()=>{
    previewBig.animate?.([{transform:'scale(1.14,0.86)'},{offset:.5,transform:'scale(0.95,1.06)'},{transform:'scale(1,1)'}],{duration:220,easing:'ease-out'});
    paintPreview('pet');
    win.clearTimeout?.(petResetTimer);
    petResetTimer=win.setTimeout?.(()=>paintPreview('idle'),750)||0;
   });
   previewBig.setAttribute('aria-label','试戳大 Clawd 预览');
   const previewPile=D(deck,'cwn-clawd-preview-pile');
   const offMask=el('div','cwn-clawd-preview-off','已关闭显示 Clawd',stage);
   let petResetTimer=0;
   registerCleanup(()=>win.clearTimeout?.(petResetTimer));

   const costumeName={default:'普通装扮',halloween:'万圣节装扮',santa:'圣诞 · 圣诞老人',reindeer:'圣诞 · 麋鹿',tree:'圣诞 · 小松树'};
   const previewBigSvg=(costume,pose,night,ownHat)=>{
    const eye='#141413',hatDark=night?'#36303f':'#1a1820';
    const eyes=pose==='pet'
      ?`<rect x="3" y="11" width="1" height="1" fill="${eye}"/><rect x="4" y="10" width="1" height="1" fill="${eye}"/><rect x="5" y="11" width="1" height="1" fill="${eye}"/><rect x="10" y="11" width="1" height="1" fill="${eye}"/><rect x="11" y="10" width="1" height="1" fill="${eye}"/><rect x="12" y="11" width="1" height="1" fill="${eye}"/>`
      :`<rect x="4" y="10" width="1" height="2" fill="${eye}"/><rect x="11" y="10" width="1" height="2" fill="${eye}"/>`;
    const hat=ownHat??(costume==='halloween'
      ?`<rect x="10" y="2" width="3" height="1" fill="${hatDark}"/><rect x="8" y="3" width="4" height="1" fill="${hatDark}"/><rect x="6" y="4" width="6" height="2" fill="${hatDark}"/><rect x="4" y="6" width="9" height="1" fill="#c9b3f7"/><rect x="8" y="6" width="2" height="1" fill="#ffcd73"/><rect x="1" y="7" width="14" height="1" fill="${hatDark}"/>`
      :costume==='santa'
      ?`<rect x="5" y="2" width="5" height="1" fill="#c23b3e"/><rect x="4" y="3" width="8" height="2" fill="#c23b3e"/><rect x="3" y="5" width="9" height="2" fill="#c23b3e"/><rect x="12" y="5" width="2" height="2" fill="#fff9ef"/><rect x="2" y="7" width="12" height="1" fill="#fff9ef"/>`
      :costume==='reindeer'
      ?`<rect x="3" y="3" width="1" height="3" fill="#aa7446"/><rect x="1" y="4" width="2" height="1" fill="#aa7446"/><rect x="4" y="6" width="1" height="2" fill="#aa7446"/><rect x="12" y="3" width="1" height="3" fill="#aa7446"/><rect x="13" y="4" width="2" height="1" fill="#aa7446"/><rect x="11" y="6" width="1" height="2" fill="#aa7446"/>`
      :costume==='tree'
      ?`<rect x="7" y="3" width="2" height="1" fill="#ebba44"/><rect x="6" y="4" width="4" height="1" fill="#2c7561"/><rect x="5" y="5" width="6" height="1" fill="#2c7561"/><rect x="8" y="5" width="1" height="1" fill="#bd2039"/><rect x="4" y="6" width="8" height="1" fill="#2c7561"/><rect x="5" y="6" width="1" height="1" fill="#bd2039"/><rect x="3" y="7" width="10" height="1" fill="#2c7561"/><rect x="9" y="7" width="1" height="1" fill="#ebba44"/>`
      :'');
    const heart=pose==='pet'?'<rect x="7" y="3" width="1" height="1" fill="#cc4f45"/><rect x="9" y="3" width="1" height="1" fill="#cc4f45"/><rect x="6" y="4" width="5" height="1" fill="#cc4f45"/><rect x="7" y="5" width="3" height="1" fill="#cc4f45"/><rect x="8" y="6" width="1" height="1" fill="#cc4f45"/>':'';
    return `<svg viewBox="0 1 16 17" aria-hidden="true" shape-rendering="crispEdges"><rect x="3" y="16" width="1" height="2" fill="#d97757"/><rect x="5" y="16" width="1" height="2" fill="#d97757"/><rect x="10" y="16" width="1" height="2" fill="#d97757"/><rect x="12" y="16" width="1" height="2" fill="#d97757"/><rect x="2" y="8" width="12" height="8" fill="#d97757"/><rect x="0" y="11" width="2" height="2" fill="#d97757"/><rect x="14" y="11" width="2" height="2" fill="#d97757"/>${eyes}${hat}${heart}</svg>`;
   };
   const previewPileSvg=(kind,night)=>{
    const hatDark=night?'#36303f':'#1a1820';
    if(kind==='halloween'){
     return `<svg viewBox="0 0 38 22" aria-hidden="true" shape-rendering="crispEdges"><rect x="3" y="11" width="10" height="9" fill="#ece7de"/><rect x="5" y="14" width="1" height="2" fill="#2b1d17"/><rect x="10" y="14" width="1" height="2" fill="#2b1d17"/><rect x="21" y="12" width="12" height="8" fill="#2b2239"/><rect x="23" y="13" width="8" height="5" fill="#d97757"/><rect x="25" y="14" width="1" height="1" fill="#fff9ef"/><rect x="28" y="14" width="1" height="1" fill="#fff9ef"/><rect x="12" y="5" width="12" height="7" fill="#d97757"/><rect x="14" y="7" width="1" height="2" fill="#2b1d17"/><rect x="21" y="7" width="1" height="2" fill="#2b1d17"/><rect x="14" y="1" width="8" height="3" fill="${hatDark}"/><rect x="11" y="4" width="14" height="1" fill="${hatDark}"/></svg>`;
    }
    if(kind==='christmas'){
     return `<svg viewBox="0 0 38 22" aria-hidden="true" shape-rendering="crispEdges"><rect x="2" y="12" width="12" height="8" fill="#d97757"/><rect x="3" y="9" width="2" height="3" fill="#8b5e3c"/><rect x="11" y="9" width="2" height="3" fill="#8b5e3c"/><rect x="7" y="15" width="2" height="2" fill="#c23b3e"/><rect x="22" y="12" width="12" height="8" fill="#fffaf0"/><rect x="22" y="15" width="12" height="2" fill="#c23b3e"/><rect x="24" y="9" width="8" height="3" fill="#33292a"/><rect x="12" y="6" width="12" height="6" fill="#d97757"/><rect x="17" y="0" width="2" height="1" fill="#e8b64a"/><rect x="15" y="1" width="6" height="2" fill="#3f7d5c"/><rect x="13" y="3" width="10" height="3" fill="#3f7d5c"/></svg>`;
    }
    return `<svg viewBox="0 0 38 22" aria-hidden="true" shape-rendering="crispEdges"><rect x="2" y="12" width="12" height="8" fill="#d97757"/><rect x="3" y="10" width="10" height="2" fill="#8b5e3c"/><rect x="5" y="14" width="1" height="2" fill="#2b1d17"/><rect x="10" y="14" width="1" height="2" fill="#2b1d17"/><rect x="22" y="12" width="12" height="8" fill="#d97757"/><rect x="23" y="14" width="10" height="2" fill="#1f1d1b"/><rect x="12" y="6" width="12" height="6" fill="#d97757"/><rect x="14" y="2" width="8" height="4" fill="#5b8fb9"/><rect x="15" y="8" width="1" height="2" fill="#2b1d17"/><rect x="20" y="8" width="1" height="2" fill="#2b1d17"/></svg>`;
   };

   function paintPreview(pose='idle'){
    const s=prefs.all(),night=host.dataset.cwnTheme==='night';
    const themed=!s.halloween&&s.decorations?themeCostume(s):null,own=themed?.preview?.[themed.value];
    const activeCostume=s.halloween?'halloween':themed?.value??'default';
    const pileMode=s.halloween?'halloween':themed?'christmas':'default';
    badge.textContent=(own?.label??costumeName[activeCostume]??'普通装扮')+' · 点它试戳';
    previewBig.innerHTML=previewBigSvg(activeCostume,pose,night,own?.hat);
    previewPile.hidden=!s.pile;
    previewPile.innerHTML=own?.pile??previewPileSvg(pileMode,night);
    offMask.hidden=Boolean(s.clawd);
   }
   on(previewPile,'click',()=>{
    previewPile.animate?.([{translate:'0 0'},{offset:.35,translate:'0 -5px'},{translate:'0 0'}],{duration:240,easing:'ease-out'});
   });
   paintPreview();
   syncHooks.push(key=>{if(['clawd','pile','decorations','halloween'].includes(key)||allGroups.some(g=>g.theme&&g.fields.some(f=>f.key===key)))paintPreview();});
   watch(host,()=>paintPreview(),{attributes:true,attributeFilter:['data-cwn-theme','data-cw-noel','data-cw-noel-clawd','data-cwn-halloween']});

   const tips=D(previewCard,'cwn-clawd-tips');
   for(const [head,desc] of [
    ['轻点戳戳','大只 1–5 下递进；小只连戳会抗议'],
    ['长按摸头','按住约 0.5 秒抚摸，可哄好清零怨气'],
    ['拖拽投掷','甩出弹跳可撞散同伴，高速甩落骑乘者'],
    ['叠罗汉','拖到同伴或大只头顶松手，自动吸附'],
   ]){
    const chip=D(tips,'cwn-clawd-tip');
    el('strong','',head,chip);
    el('span','',desc,chip);
   }

   syncDeps();
   if(focusCard)win.requestAnimationFrame?.(()=>highlightCard(focusCard));
   return;
  }

  const columns=cols(root,'pref-grid');
  if(active===1){
   const layoutGroup=allGroups.find(g=>g.id==='layout');
   const cwLayout=section(columns[0],'布局与侧栏');
   for(const f of layoutGroup?.fields||[]){
    if(f.key!=='avatars')cwField(cwLayout,f,layoutGroup.deps?.[f.key]);
   }
   if(!phone){
    const resetSize=btn(row(cwLayout,'对话栏宽与输入框高度','桌面可拖动输入框边缘调整，双击还原'),'还原默认',()=>{
     changePref('chatWidth','');changePref('composerHeight','');syncSizeReset();
    },'r6flat');
    const syncSizeReset=()=>{resetSize.disabled=!prefs.get('chatWidth')&&!prefs.get('composerHeight')};
    syncSizeReset();
    syncHooks.push(key=>{if(key==='chatWidth'||key==='composerHeight')syncSizeReset()});
   }
  }
  // 这两张卡片里还有我们自己的选项，排在酒馆原生项前面。
  const own={
   头像:box=>prefToggle(box,'avatars','显示头像'),
   消息信息:box=>{
    const components=allGroups.find(g=>g.id==='components');
    for(const f of components?.fields||[]){
     const dep=components.deps?.[f.key];
     if(typeof f.default==='boolean')prefToggle(box,f.key,f.label,dep);
     else cwField(box,f,dep);
    }
   }
  };
  for(const {page,col,label,nodes,cl} of cards){
   if(page!==names[active]||!nodes.length&&!own[label])continue;
   const box=section(columns[col],label,cl);
   own[label]?.(box);
   for(const node of nodes)borrow(box,node);
  }
  if(active===1){
   for(const g of extraGroups){
    const box=section(columns[0],g.label);
    for(const f of g.fields)cwField(box,f,g.deps?.[f.key]);
   }
  }
  syncDeps();
  if(focusCard)win.requestAnimationFrame?.(()=>highlightCard(focusCard));
 }

 render(0);
}
