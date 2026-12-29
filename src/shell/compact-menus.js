import { makeMenu } from '../core/compact.js';

// Header title menu and attachment keyboard shortcut built on core/compact.js.
// Native composer controls (#extensionsMenuButton, #options_button) open SillyTavern's menus directly.
export function mountCompactMenus({doc,win,port,chat,people,go,openNewChat,temp}){
 const life=new AbortController(),signal=life.signal,menu=makeMenu(doc);
 const find=s=>doc.querySelector(s);
 const hasFloors=()=>find('.cwn-floor-previous')&&port.floorEnd()>0&&!chat.parentElement.matches('[data-cwn-empty-chat],[data-cwn-welcome]');
 const locate={icon:'level',label:'定位楼层',run:()=>find('.cwn-floor-previous')?.dispatchEvent(new win.KeyboardEvent('keydown',{key:'ArrowDown',altKey:true}))};
 function title(anchor){
  menu.open(anchor,'对话选项',()=>[
   {icon:'chat',label:'切换对话',run:port.nativeHistory},{icon:'user',label:'切换角色',run:()=>people.open(anchor)},null,
   {icon:'plus',label:'新建对话',run:openNewChat},...(port.canTemporary()?[{icon:'ghost',label:temp.getAttribute('aria-label'),run:()=>temp.click()}]:[]),
   ...(hasFloors()?[locate]:[]),
   {icon:'gear',label:'更多设置',run:()=>go('preferences')}
  ],{center:true});
 }
 doc.addEventListener('keydown',e=>{
  if(e.ctrlKey&&!e.altKey&&e.key.toLowerCase()==='u'&&(e.target.id==='send_textarea'||menu.visible)&&find('#attachFile')){
    e.preventDefault();e.stopImmediatePropagation();menu.close();find('#attachFile').click()
  }
 },{signal,capture:true});
 const off=port.subscribe(['CHAT_CHANGED'],()=>menu.close());
 return {title,dispose(){off();life.abort();menu.close()}};
}
