export function mountPreferences(kit,options={}){
 const {$,by,many,win,panel,nav,host,phone,root,go,prefs,changePref,reset,heading,D,btn,choice,filter,el,on,cols,section,borrow,row,tab,switcher,field,resolveButton,checkbox}=kit;
 const names=['外观','界面','角色处理','聊天','生成与流式','高级','账户和语言'];
 function render(active=0){
  function hop(i){
   if(i===active)return;
   reset();nav.querySelector('.r6subnav')?.remove();
   render(i);panel.scrollTop=0;
   root.querySelector('.c113-pref-title')?.focus({preventScroll:true});
  }
  const grouped=active===1||active===2;
  const h=heading(names[active],grouped?'':active?'设置与操作由酒馆保存。':'色彩、显示方式、尺寸与动效。');
  const title=h.querySelector('h2');title.classList.add('c113-pref-title');title.tabIndex=-1;
  const nested=D(null,'r6subnav'),parent=nav.querySelector('[data-path=preferences]');
  parent?.after(nested);
  if(parent){
   parent.setAttribute('aria-expanded','true');
   on(parent,'click',()=>{
    nested.hidden=!nested.hidden;
    parent.setAttribute('aria-expanded',String(!nested.hidden));
   });
  }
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
  if(grouped){
   h.classList.add('pref-heading');
   const titles=D(h,'pref-titles');
   el('small','','偏好设置',titles);
   titles.append(title);
   h.append(prefSearch);
   mob.after(h);
  }
  const stockText=grouped?many(panel,prefAnchors[active][1]).map(n=>n.textContent):[];
  const fold=value=>String(value||'').toLocaleLowerCase().replace(/\s+/g,'');
  function searchFor(value){
   result.replaceChildren();result.hidden=!value;if(!value)return;
   const needle=fold(value);let count=0;
   for(const [i,[tags,selector]] of prefAnchors.entries()){
    const hay=fold([names[i],tags,...(i===active&&grouped?stockText:many(panel,selector).map(n=>n.textContent))].join(' '));
    if(!hay.includes(needle))continue;
    count++;
    btn(result,names[i],()=>{if(i===active){search.value='';searchFor('');root.querySelector('.c113-pref-title')?.focus({preventScroll:true})}else hop(i)},'r6flat');
   }
   if(!count)el('small','r6status','没有匹配的设置分区。',result);
  }
  on(search,'keydown',e=>{if(e.key==='Enter'&&result.firstElementChild?.tagName==='BUTTON'){e.preventDefault();result.firstElementChild.click()}});
  if(active){
   const [left,right]=cols(root,grouped?'pref-grid':'');
   function group(col,label,selectors){
    const blocks=selectors.flatMap(selector=>{const node=by(selector);return node?[node]:[];});
    if(!blocks.length)return;
    const inner=section(col,label,'c113-stock-prefs');
    for(const node of blocks)borrow(inner,node);
   }
   // 借整行，保留宿主的标签、帮助按钮和事件。未知设置仍随默认分组展示。
   function rows(name){
    return [...(by('[name="'+name+'"]')?.children||[])].filter(n=>!n.matches('h4,hr,br,script,style'));
   }
   function take(pool,ids){
    const selectors=ids.split(' ').map(id=>'#'+id).join(',');
    const picked=pool.filter(n=>n.matches(selectors)||n.querySelector(selectors));
    for(const n of picked)pool.splice(pool.indexOf(n),1);
    return picked;
   }
   function card(col,label,icon,nodes,cl=''){
    if(!nodes.length)return;
    const box=section(col,label,'pref-group '+cl);
    kit.svg(box.previousElementSibling,icon);
    for(const node of nodes)borrow(box,node);
   }
   if(active===1){
    const toggles=rows('themeToggles');
    const people=take(toggles,'hotswapEnabled hideChatAvatarsEnabled zoomed_avatar_magnification bogus_folders click_to_edit');
    const modes=take(toggles,'enableZenSliders enableLabMode');
    const messages=take(toggles,'messageTimerEnabled messageTimestampsEnabled messageModelIconEnabled mesIDDisplayEnabled messageTokensEnabled messageFirstTokenEnabled messageTokenRateEnabled messageCacheEnabled show_swipe_num_all_messages');
    card(left,'界面与显示','sun',toggles);
    card(left,'角色与头像','card',people);
    card(left,'显示样式','list',rows('AvatarAndChatDisplay'));
    card(right,'窗口布局','adjust',rows('FontBlurChatWidthBlock'),'pref-layout');
    card(right,'消息信息','chat',messages);
    card(right,'滑块模式','level',modes);
   }else if(active===2){
    const characters=rows('CharacterHandlingToggles');
    const priority=take(characters,'prefer_character_prompt prefer_character_jailbreak');
    const images=take(characters,'never_resize_avatars background_thumbnails_animation show_card_avatar_urls');
    card(left,'角色列表','card',characters);
    card(right,'角色卡优先级','book',priority);
    card(right,'头像与背景','user',images);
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
   return;
  }
  const [L,R]=cols(root),style=section(L,'风格');
  // 主题包在自己的设置分组里登记，这里只负责列出来；没选主题包时才看底色。
  const packs=prefs.groups().flatMap(g=>g.theme||[]);
  const opts=[['classic','官网'],['plain','纯白'],...packs.map(t=>[t.key,t.label])];
  choice(row(style,'主题'),'主题',opts,packs.find(t=>prefs.get(t.key))?.key??prefs.get('surface'),v=>{
   for(const {key} of packs)changePref(key,key===v);
   if(!packs.some(t=>t.key===v))changePref('surface',v);
  });
  const timing=choice(row(style,'明暗切换'),'明暗切换',[['manual','关闭（手动）'],['auto','跟随系统'],['schedule','按时段']],['auto','schedule'].includes(prefs.get('theme'))?prefs.get('theme'):'manual',v=>changePref('theme',v==='manual'?host.dataset.cwnTheme:v));
  const seg=D(row(style,'当前明暗'),'r6seg r6flex');
  for(const [k,s] of [['day','日间'],['night','夜间']]){
   const t=tab(seg,s,()=>{timing.value='manual';changePref('theme',k)});t.classList.toggle('on',host.dataset.cwnTheme===k);
  }
  const fonts=section(L,'文字');
  choice(row(fonts,'字体'),'字体',[['system','跟风格（默认）'],['serif','宋体'],['sans','无衬线'],['kai','楷体'],['mono','等宽'],['hei','黑体'],['custom','自定义']],prefs.get('reading-face'),v=>changePref('reading-face',v));
  const w=D(fonts,'r6type');const bar=D(w,'r6flex');el('span','','文字粗细',bar);
  const out=el('small','',null,bar);const range=el('input','',null,w);range.type='range';range.setAttribute('aria-label','文字粗细');range.min='300';range.max='700';range.step='50';range.value=prefs.get('reading-weight');
  const demo=D(w,'r6demo');const quote=el('p','','「雾从湖边飘起。」沿着潮湿的木板路绕过树林，远处的灯渐渐亮起来。',demo);el('p','','那就先画出路的尽头。',demo);
  const paint=()=>{out.textContent=range.value;demo.style.fontWeight=range.value};
  btn(bar,'恢复默认',()=>{range.value='400';paint();changePref('reading-weight','400')},'r6flat');
  on(range,'input',paint);on(range,'change',()=>{changePref('reading-weight',range.value)});paint();
  choice(row(fonts,'作用范围'),'作用范围',[['chat','聊天正文'],['all','正文和界面文字']],prefs.get('weightScope'),v=>changePref('weightScope',v));
  const quoteOn=prefs.get('quote-tone');
  if(phone){
   const quoteControl=row(fonts,'引号内文字变色');quoteControl.classList.add('c173-quote-control');
   const quoteSwitch=el('button','c173-quote-switch',null,quoteControl);
   quoteSwitch.type='button';quoteSwitch.setAttribute('role','switch');quoteSwitch.setAttribute('aria-label','引号内文字变色');
   quoteSwitch.setAttribute('aria-checked',String(quoteOn));
   quote.classList.add('c173-quote-preview');
   quote.toggleAttribute('data-c173-preview-muted',quoteOn);
   on(quoteSwitch,'click',()=>{const v=quoteSwitch.getAttribute('aria-checked')!=='true';quoteSwitch.setAttribute('aria-checked',String(v));changePref('quote-tone',v);quote.toggleAttribute('data-c173-preview-muted',v);});
  }else{
   quote.style.color=quoteOn?'var(--SmartThemeQuoteColor)':'';
   switcher(row(fonts,'引号内文字变色'),'引号内文字变色',quoteOn,v=>{changePref('quote-tone',v);quote.style.color=v?'var(--SmartThemeQuoteColor)':''});
  }
  const theme=section(L,'主题');field(theme,'UI 主题','themes');
  const files=row(theme,'主题文件','','c129-theme-files');
  for(const [id,name] of [['ui_preset_import_button','导入'],['ui_preset_export_button','导出'],['ui-preset-update-button','更新'],['ui-preset-save-button','另存为'],['ui-preset-delete-button','删除']])resolveButton(files,id,name,'r6flat');
  const palette=$('color-picker-block');
  if(palette)borrow(section(L,'主题调色','c129-palette'),palette);
  const display=section(R,'显示样式');for(const [id,name,note] of [['avatar_style','头像样式','头像在对话中的显示方式'],['chat_display','聊天风格'],['media_display','媒体样式','人物和媒体消息的显示方式'],['toastr_position','通知']])field(display,name,id,note);checkbox(display,'视觉小说模式','waifuMode','开启后在背景上显示人物立绘。');
  const dims=section(R,'尺寸');
  for(const [id,name] of [['chat_width_slider','页面宽度'],['font_scale','字体比例'],['blur_strength','模糊程度'],['shadow_width','文字阴影宽度']]){
   const line=row(dims,name);borrow(line,id);borrow(line,id+'_counter');
  }
  const av=section(R,'动效');checkbox(av,'减少动态效果','reduced_motion');checkbox(av,'快速界面','fast_ui_mode');checkbox(av,'关闭阴影','noShadowsmode');
  btn(row(av,'更多 CW 设置'),'扩展  ›',()=>go('extensions'),'r6flat');
  btn(row(av,'更多界面设置'),'查看',()=>hop(1),'r6flat');
 }
 render(options.active??0);
 return {};
}
