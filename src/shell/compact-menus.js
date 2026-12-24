import { makeMenu } from '../core/compact.js';

// Composer, header title, and keyboard shortcut menus built on core/compact.js.
export function mountCompactMenus({doc,win,port,chat,people,go,openNewChat,header,temp}){
 const life=new AbortController(),signal=life.signal,menu=makeMenu(doc);
 const find=s=>doc.querySelector(s),select=(icon,label,selector)=>({icon,label,disabled:!find(selector)||find(selector).matches(':disabled,.disabled'),run:()=>find(selector)?.click()});
 let fallback=false;
 const nativeButton=(icon,label,s)=>({icon,label,run:()=>{
  // Defer until the compact-menu click has bubbled. ST's outside-click handler
  // otherwise closes its just-opened menu in the same event.
  win.setTimeout(()=>{
   if(signal.aborted)return;const trigger=find(s);if(!trigger)return;
   const added=!trigger.hasAttribute('tabindex');if(added)trigger.tabIndex=0;
   trigger.focus({preventScroll:true});
   if(added)signal.addEventListener('abort',()=>trigger.removeAttribute('tabindex'),{once:true});
   fallback=true;try{trigger.click()}finally{fallback=false}
  },0);
 }});
 const hasFloors=()=>port.floorEnd()>0&&!chat.parentElement?.hasAttribute('data-cwn-empty-chat')&&!chat.parentElement?.hasAttribute('data-cwn-welcome');
 const gen=(icon,label,selector)=>{const item=select(icon,label,selector),offline=find('#send_form')?.classList.contains('no-connection');item.disabled||=!!offline||!hasFloors()||port.isBusy();if(offline)item.detail='未连接 API';return item};
 function showTools(anchor,add){
  const qr=()=>[...doc.querySelectorAll('#qr--bar .qr--button,#qr--popout .qr--button')].filter(n=>!n.closest('[hidden],.displayNone,.qr--hidden,.qrq-hidden-by-plugin')).flatMap(n=>{const label=n.querySelector('.qr--button-label')?.textContent.trim()||n.getAttribute('aria-label')||n.getAttribute('title');return label?[{icon:'chat',label,run:()=>n.isConnected&&n.click()}]:[]});
  const quick=qr();
  const quickAccess=()=>quick.length?{icon:'chat',label:'快捷回复',menu:qr}:find('#qr--settings')?{icon:'chat',label:'配置快捷回复',run:()=>go('extensions','quick-reply')}:{icon:'chat',label:'快捷回复',detail:'未启用',disabled:true};
  const floors=()=>!hasFloors()?[]:[{icon:'level',label:'定位楼层',detail:port.floorEnd()+' 条',run:()=>find('.cwn-floor-previous')?.dispatchEvent(new win.KeyboardEvent('keydown',{key:'ArrowDown',altKey:true}))},select('up','上一条我说的','.cwn-floor-previous'),select('down','回到底部','.cwn-bottom-jump')];
  menu.open(anchor,add?'添加':'对话工具',add?()=>[
    select('paper','添加文件或图片','#attachFile'),null,quickAccess(),nativeButton('plug','所有扩展工具','#extensionsMenuButton')
  ]:()=>[...floors(),null,gen('reply','继续生成','#option_continue'),gen('redo','重新生成','#option_regenerate'),null,nativeButton('more','酒馆原生选项','#options_button')]);
 }
 function title(anchor){
  menu.open(anchor,'对话选项',()=>[
   {icon:'chat',label:'切换对话',run:port.nativeHistory},{icon:'user',label:'切换角色',run:()=>people.open(anchor)},null,
   {icon:'plus',label:'新建对话',run:openNewChat},...(port.canTemporary()?[{icon:'ghost',label:'临时对话',run:()=>temp.click()}]:[]),
   ...(hasFloors()?[{icon:'level',label:'定位楼层',run:()=>find('.cwn-floor-previous')?.dispatchEvent(new win.KeyboardEvent('keydown',{key:'ArrowDown',altKey:true}))}]:[]),
   {icon:'gear',label:'更多设置',run:()=>go('preferences')}
  ]);
 }
 const shell=doc.getElementById('form_sheld');
 shell?.addEventListener('click',e=>{
   if(fallback||e.altKey)return;
   const trigger=e.target.closest?.('#extensionsMenuButton,#options_button');
   if(!trigger)return;
   e.preventDefault();e.stopImmediatePropagation();showTools(trigger,trigger.id==='extensionsMenuButton');
 },{signal,capture:true});
 doc.addEventListener('keydown',e=>{
  if(e.ctrlKey&&!e.altKey&&e.key.toLowerCase()==='u'&&(e.target.id==='send_textarea'||menu.visible)&&find('#attachFile')){
    e.preventDefault();e.stopImmediatePropagation();menu.close();find('#attachFile').click()
  }
 },{signal,capture:true});
 const off=port.subscribe(['CHAT_CHANGED'],()=>menu.close());
 return {title,dispose(){off();life.abort();menu.close()}};
}
