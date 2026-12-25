function templateActions(kit,p,kind){
 const {by,more,native}=kit;
 const labels=[['update','更新','check'],['rename','重命名','edit'],['new','另存为','clone'],['import','导入','fileImport'],['export','导出','download'],['restore','恢复默认','reset'],null,['delete','删除','erase',true]];
 more(p,'模板管理',labels.map(item=>{
  if(!item)return null;
  const [action,label,icon,warn]=item;
  return [label,()=>native(by('[data-preset-manager-'+action+'="'+kind+'"]')),icon,warn];
 }));
}

export function mountFormatting(kit){
 const {by,root,phone,openNative,heading,more,D,el,resolveButton,btn,native,borrow,tab,cols,section,field,checkbox,row,simpleAction}=kit;
 const h=heading('格式化');
 const transfer=[['导入设置','af_master_import','fileImport'],['导出设置','af_master_export','download']];
 if(phone)more(h,'全部格式化设置',transfer).classList.add('r6mobile');
 else for(const [label,id] of transfer)resolveButton(h,id,label);
 if(by(':scope > #tt-assistant')){
  btn(h,'TT 应用助手',()=>{
   openNative();
   const back=by('#tt-assistant .ttia-return');
   if(back&&!back.hidden)native(back);
  });
 }
 const tabs=D(root,'r6tabs'),pages=[];borrow(root,'advanced-formatting-cc-notice');const showAt=i=>pages.forEach((e,num)=>{e.hidden=num!==i});
 for(const [i,title] of ['上下文','格式指引','系统提示词','推理与其他'].entries()){
  const b=tab(tabs,title,()=>showAt(i));if(!i)b.classList.add('on');const x=D(root);pages.push(x);x.hidden=!!i;
 }
 const top=D(pages[0],'r6toolbar r6flex');el('span','','模板',top);borrow(top,'context_presets');
 btn(top,'保存',()=>native(by('#ContextSettings [data-preset-manager-update="context"]')));templateActions(kit,top,'context');
 const derived=el('label','r6flex','按模型元数据自动推导',top);borrow(derived,'context_derived');
 const [L,R]=cols(pages[0],'r6ratio');
 const story=section(L,'故事字符串','r6story');borrow(story,'context_story_string');
 const first=section(R,'模板选项');
 field(first,'故事字符串位置','context_story_string_position');
 borrow(first,'context_story_string_inject_settings');
 field(first,'示例分隔符','context_example_separator');field(first,'聊天开始标记','context_chat_start');
 const ctx=section(R,'上下文格式');for(const [id,label] of [['always-force-name2-checkbox','始终把角色名加进提示词'],['single_line','每次只生成一行'],['collapse-newlines-checkbox','折叠连续的换行'],['trim_spaces','修剪空格'],['trim_sentences_checkbox','修剪不完整的句子'],['context_use_stop_strings','分隔符作为终止字符串'],['context_names_as_stop_strings','名字作为终止字符串']])checkbox(ctx,label,id);
 const instruct=section(pages[1],'','r6raw');borrow(instruct,'InstructSettingsColumn');
 const sy=section(pages[2],'','r6raw');borrow(sy,by('#SystemPromptColumn>h4'));borrow(sy,'SystemPromptBlock');
 const ot=section(pages[3],'停止字符串与分词');
 field(ot,'自定义停止字符串','custom_stopping_strings');checkbox(ot,'处理宏','custom_stopping_strings_macro');field(ot,'分词器','tokenizer');field(ot,'Token 填充','token_padding');
 const reasoning=section(pages[3],'推理行为');
 for(const [name,id] of [['自动解析','reasoning_auto_parse'],['自动展开','reasoning_auto_expand'],['显示隐藏推理的耗时','reasoning_show_hidden'],['加进提示词','reasoning_add_to_prompts']])checkbox(reasoning,name,id);
 field(reasoning,'最多加入次数','reasoning_max_additions');
 const format=section(pages[3],'推理格式');
 const formats=row(format,'推理预设');borrow(formats,'reasoning_select');templateActions(kit,formats,'reasoning');
 for(const [name,id] of [['前缀','reasoning_prefix'],['后缀','reasoning_suffix'],['与消息正文的分隔符','reasoning_separator']])field(format,name,id);
 const other=section(pages[3],'其他格式设置');
 borrow(row(other,'按模型匹配上下文模板'),by('[name="bindModelPresetBlock"]'));
 field(other,'不使用 Markdown 的字符串','markdown_escape_strings');field(other,'回复预填','start_reply_with');
 checkbox(other,'在聊天里显示回复前缀','chat-show-reply-prefix-checkbox');
 simpleAction(story.previousElementSibling,'expand','放大格式模板',()=>native(by('#ContextSettings .editor_maximize')),'r6flat');
}
