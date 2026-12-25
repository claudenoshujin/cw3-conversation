import {COLOR_LIST,colorOK} from '../../core/prefs.js';
import {slideMark} from '../../core/motion.js';

export function mountPreferences(kit){
 const {by,many,doc,win,panel,nav,host,phone,root,prefs,changePref,reset,registerCleanup,heading,D,btn,choice,filter,el,on,watch,cols,section,borrow,row,tab,switcher,field,resolveButton,trackLocal}=kit;
 const names=['外观','界面','Clawd','角色处理','聊天','生成与流式','高级','账户和语言'];
 // 这些分组各有固定位置；不在表里的新分组由“界面”页兜底显示，避免漏画。
 const PLACED=['appearance','layout','clawd','components','background'];
 // “外观”里有专门排版的字段，其余字段自动补在“风格”卡片末尾。
 const HAND_DRAWN=['theme','dawn','dusk','reading-face','fontFamily','reading-weight','weightScope','quote-tone'];
 const fold=value=>String(value||'').toLocaleLowerCase().replace(/\s+/g,'');

 function render(active){
  function hop(i){
   if(i===active)return;
   reset();
   render(i);panel.scrollTop=0;
   const links=many(nav,'.r6subnav button');
   for(const mark of ['::before','::after'])slideMark(links[active],links[i],mark);
   root.querySelector('.c113-pref-title')?.focus({preventScroll:true});
  }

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
  mob.after(h);

  const allGroups=prefs.groups();
  const extraGroups=allGroups.filter(g=>!g.theme&&!PLACED.includes(g.id));
  const groupText=ids=>allGroups.filter(g=>ids.includes(g.id)).flatMap(g=>[g.label,...g.fields.map(f=>f.label)]).join(' ');
  const themeGroupTags=allGroups.filter(g=>g.theme).flatMap(g=>[g.label,...[g.theme].flat().map(t=>t.label),...g.fields.map(f=>f.label)]).join(' ');
  const prefAnchors=[
   ['风格、主题、官网、纯白、明暗、日间、夜间、按时段、字体、文字粗细、引号、CW自定义配色、导入导出配色、酒馆原生UI主题、主题文件、主题调色 '+groupText(['appearance'])+' '+themeGroupTags,'#UI-Theme-Block'],
   ['界面、显示、CW布局、侧栏、设备布局、输入框高度、最近对话大小、滑动打开侧栏、头像、显示样式、窗口布局、尺寸、动效、消息信息、生成计时、滑块模式 '+groupText(['layout','components',...extraGroups.map(g=>g.id)]),'[name="themeToggles"],[name="AvatarAndChatDisplay"],[name="FontBlurChatWidthBlock"]'],
   ['Clawd、堆叠、待机动效、装饰、万圣节、节日动画 '+groupText(['clawd']),''],
   ['角色处理、角色列表、角色卡优先级、头像与背景、标签、模糊搜索','[name="CharacterHandlingToggles"]'],
   ['聊天、消息、续写、自动滑动、备选回复','[name="ChatMessageHandlingToggles"]'],
   ['生成、流式、帧率','#smooth_streaming_control,#smooth_streaming_no_think_control,#smooth_streaming_speed_control,div:has(>#streaming_fps)'],
   ['高级、自定义 CSS、脚本编辑器、自动补全','[name="MiscellaneousToggles"],[name="AutoCompleteToggle"],[name="STscriptToggles"]'],
   ['账户、语言、版本','[name="UserSettingsRowTwo"],#UI-language-block,#version_display']
  ];

  const prefSearch=D(h,'c129-pref-search');
  const result=D(null,'c129-pref-result');
  h.after(result);
  result.hidden=true;
  const search=filter(prefSearch,'搜索偏好设置',searchFor);
  const activeSel=prefAnchors[active][1];
  const stockText=activeSel?many(panel,activeSel).map(n=>n.textContent):[];

  function searchFor(value){
   result.replaceChildren();result.hidden=!value;if(!value)return;
   const needle=fold(value);let count=0;
   for(const [i,[tags,selector]] of prefAnchors.entries()){
    const domText=i===active?stockText:(selector?many(panel,selector).map(n=>n.textContent):[]);
    const hay=fold([names[i],tags,...domText].join(' '));
    if(!hay.includes(needle))continue;
    count++;
    btn(result,names[i],()=>{
     if(i===active){search.value='';searchFor('');title.focus({preventScroll:true})}
     else hop(i);
    },'r6flat');
   }
   if(!count)el('small','r6status','没有匹配的设置分区。',result);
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
   const currentTheme=()=>packs.find(t=>prefs.get(t.key))?.key??prefs.get('surface');
   const themeSelect=choice(row(style,'主题'),'主题',[['classic','官网'],['plain','纯白'],...packs.map(t=>[t.key,t.label])],currentTheme(),v=>{
    for(const {key} of packs)changePref(key,key===v);
    if(!packs.some(t=>t.key===v))changePref('surface',v);
   });
   for(const g of themeGroups){
    const ownKeys=new Set([g.theme].flat().map(t=>t.key));
    for(const f of g.fields){
     if(ownKeys.has(f.key))continue;
     const dep=g.deps?.[f.key];
     cwField(style,f,state=>[...ownKeys].some(k=>Boolean(state[k]))&&(dep?dep(state):true));
    }
   }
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
   const syncStyle=()=>{
    themeSelect.value=currentTheme();
    timing.value=timingMode();
    for(const [k,t] of modeTabs)t.classList.toggle('on',host.dataset.cwnTheme===k);
   };
   syncStyle();
   syncHooks.push(syncStyle);
   watch(host,syncStyle,{attributes:true,attributeFilter:['data-cwn-theme']});

   const [L2,R2]=cols(root,'pref-grid');
   const fonts=section(L2,'文字');
   const faceSelect=choice(row(fonts,'正文字体'),'正文字体',[['system','跟风格（默认）'],['serif','宋体'],['sans','无衬线'],['kai','楷体'],['mono','等宽'],['hei','黑体'],['custom','自定义']],prefs.get('reading-face'),v=>changePref('reading-face',v));
   bind('reading-face',faceSelect);
   const fontFamilyDef=appGroup?.fields.find(f=>f.key==='fontFamily');
   if(fontFamilyDef)cwField(fonts,fontFamilyDef,appGroup.deps?.fontFamily);
   const w=D(fonts,'r6type');const bar=D(w,'r6flex');el('span','','文字粗细',bar);
   const out=el('small','',null,bar);
   const range=el('input','',null,w);range.type='range';range.setAttribute('aria-label','文字粗细');range.min='300';range.max='700';range.step='50';range.value=prefs.get('reading-weight');
   const demo=D(w,'r6demo');
   const quote=el('p','','「雾从湖边飘起。」沿着潮湿的木板路绕过树林，远处的灯渐渐亮起来。',demo);
   el('p','','那就先画出路的尽头。',demo);
   const paintWeight=()=>{out.textContent=range.value;demo.style.fontWeight=range.value};
   btn(bar,'恢复默认',()=>{range.value='400';paintWeight();changePref('reading-weight','400')},'r6flat');
   on(range,'input',paintWeight);on(range,'change',()=>{changePref('reading-weight',range.value)});
   paintWeight();
   syncHooks.push(key=>{if(key==='reading-weight'){range.value=prefs.get('reading-weight');paintWeight()}});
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
   function syncPickers(){
    for(const [k] of COLOR_LIST)pickers[k].value=prefs.get('tint-'+k)||actualColor(k);
   }
   for(const [k,text] of COLOR_LIST){
    const cell=el('label','c192-color-item',null,colorGrid);
    el('span','',text,cell);
    const input=pickers[k]=el('input','',null,cell);
    input.type='color';input.setAttribute('aria-label',text);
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
   watch(host,schedulePickers,{attributes:true});
   syncHooks.push(key=>{if(key.startsWith('tint-'))schedulePickers()});
   registerCleanup(()=>win.cancelAnimationFrame(pickerRaf));

   const stTheme=section(R,'酒馆原生 UI 主题');
   field(stTheme,'UI 主题','themes');
   const files=row(stTheme,'主题文件','','c129-theme-files');
   for(const [id,name] of [['ui_preset_import_button','导入'],['ui_preset_export_button','导出'],['ui-preset-update-button','更新'],['ui-preset-save-button','另存为'],['ui-preset-delete-button','删除']])resolveButton(files,id,name,'r6flat');
   borrow(section(R2,'酒馆主题调色','c129-palette'),'color-picker-block');

   syncDeps();
   return;
  }

  if(active===2){
   const [L,R]=cols(root,'pref-grid');
   const clawdGroup=allGroups.find(g=>g.id==='clawd');
   const baseCard=section(L,'常规');
   const holidayCard=section(R,'节日换装');
   for(const f of clawdGroup?.fields||[]){
    const target=f.key==='halloween'||f.key==='halloweenMotion'?holidayCard:baseCard;
    cwField(target,f,clawdGroup.deps?.[f.key]);
   }
   syncDeps();
   return;
  }

  const [left,right]=cols(root,'pref-grid');
  function group(col,label,selectors){
   const inner=section(col,label,'c113-stock-prefs');
   for(const selector of selectors){const node=by(selector);if(node)borrow(inner,node);}
  }
  function rows(name){
   return [...(by('[name="'+name+'"]')?.children||[])].filter(n=>!n.matches('h4,hr,br,script,style'));
  }
  function take(pool,ids){
   const selectors=ids.split(' ').map(id=>'#'+id).join(',');
   const picked=pool.filter(n=>n.matches(selectors)||n.querySelector(selectors));
   for(const n of picked)pool.splice(pool.indexOf(n),1);
   return picked;
  }
  function card(col,label,nodes,cl=''){
   if(!nodes.length)return null;
   const box=section(col,label,'pref-group '+cl);
   for(const node of nodes)borrow(box,node);
   return box;
  }

  if(active===1){
   const layoutGroup=allGroups.find(g=>g.id==='layout');
   const cwLayout=section(left,'CW 布局与侧栏');
   for(const f of layoutGroup?.fields||[]){
    if(f.key==='avatars')continue;
    cwField(cwLayout,f,layoutGroup.deps?.[f.key]);
   }
   const toggles=rows('themeToggles');
   const people=take(toggles,'hotswapEnabled hideChatAvatarsEnabled zoomed_avatar_magnification bogus_folders click_to_edit')
    .filter(n=>!n.matches('#hideChatAvatarsEnabled')&&!n.querySelector('#hideChatAvatarsEnabled'));
   const modes=take(toggles,'enableZenSliders enableLabMode');
   const messages=take(toggles,'messageTimerEnabled messageTimestampsEnabled messageModelIconEnabled mesIDDisplayEnabled messageTokensEnabled messageFirstTokenEnabled messageTokenRateEnabled messageCacheEnabled show_swipe_num_all_messages');

   card(left,'界面与显示',toggles);
   card(left,'显示样式',rows('AvatarAndChatDisplay'));

   card(right,'窗口布局',rows('FontBlurChatWidthBlock'),'pref-layout');
   const peopleBox=section(right,'角色与头像','pref-group');
   prefToggle(peopleBox,'avatars','显示头像');
   for(const node of people)borrow(peopleBox,node);
   const msgBox=card(right,'消息信息',messages)||section(right,'消息信息','pref-group');
   const components=allGroups.find(g=>g.id==='components');
   for(const f of components?.fields||[]){
    const dep=components.deps?.[f.key];
    if(typeof f.default==='boolean')prefToggle(msgBox,f.key,f.label,dep);
    else cwField(msgBox,f,dep);
   }
   card(right,'滑块模式',modes);
   for(const g of extraGroups){
    const box=section(left,g.label);
    for(const f of g.fields)cwField(box,f,g.deps?.[f.key]);
   }
   syncDeps();
  }else if(active===3){
   const characters=rows('CharacterHandlingToggles');
   const priority=take(characters,'prefer_character_prompt prefer_character_jailbreak');
   const images=take(characters,'never_resize_avatars background_thumbnails_animation show_card_avatar_urls');
   card(left,'角色列表',characters);
   card(right,'角色卡优先级',priority);
   card(right,'头像与背景',images);
  }else if(active===4){
   const chatPool=rows('ChatMessageHandlingToggles').flatMap(n=>
    n.matches('.checkbox-container')||n.querySelector('#chat_truncation')
     ?[...n.children].filter(c=>!c.querySelector('#streaming_fps'))
     :[n]
   );
   const chatSend=take(chatPool,'send_on_enter continue_on_send quick_continue quick_impersonate swipes-checkbox gestures-checkbox');
   const chatLoad=take(chatPool,'chat_truncation auto-load-chat-checkbox auto_scroll_chat_to_bottom auto_save_msg_edits confirm_message_delete');
   const chatAuto=take(chatPool,'auto_swipe auto_continue_enabled');
   const chatFormat=take(chatPool,'example_messages_behavior image_overswipe auto_fix_generated_markdown forbid_external_media allow_name2_display allow_name1_display encode_tags pin_styles');
   card(left,'发送与操作',chatSend);
   card(left,'加载与编辑',chatLoad,'pref-layout');
   if(chatAuto.length){
    const autoBox=section(left,'自动滑动与续写','c113-stock-prefs');
    for(const node of chatAuto)borrow(autoBox,node);
   }
   card(right,'消息内容与格式',chatFormat);
   card(right,'群聊与高级消息',chatPool);
  }else if(active===5){
   group(left,'流式显示',['#smooth_streaming_control','#smooth_streaming_no_think_control','#smooth_streaming_speed_control']);
   group(right,'流式刷新',['div:has(>#streaming_fps)']);
  }else if(active===6){
   group(left,'高级设置',['[name="MiscellaneousToggles"]']);
   group(right,'脚本编辑器设置',['[name="STscriptToggles"]']);
   group(right,'脚本自动补全',['[name="AutoCompleteToggle"]']);
  }else{
   group(left,'语言',['#UI-language-block']);
   group(right,'酒馆账户',['#account_controls']);
   group(right,'宿主版本',['#version_display']);
  }
 }

 render(0);
}
