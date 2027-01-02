/** A local greeting renderer; native welcome nodes stay mounted and keep their handlers. */
export function mountWelcome({doc,win,chat,port,lane}){
 const shell=chat.parentElement,hero=doc.createElement('h1'),mark=doc.createElement('span'),text=doc.createElement('span');
 hero.className='cwn-welcome-hero';mark.className='cwn-welcome-mark';mark.setAttribute('aria-hidden','true');text.className='cwn-welcome-line';
 hero.hidden=true;hero.append(mark,text);
 let shown=false,pick=-1,state,lastNotifiedShow=null,lastNotifiedPerson='',lastHasMes=null;
 const hooks=new Set();
 const hasMesRow=()=>{
   for(let n=chat.firstElementChild;n;n=n.nextElementSibling)if(n.classList.contains('mes'))return true;
   return false;
 };
 function heading(name){
   const zh=/zh/i.test(doc.documentElement.lang||win.navigator.language),hour=new Date().getHours();
   const time=hour<5?(zh?'还没睡？':'Still up?'):hour<12?(zh?'早安':'Good morning'):hour<18?(zh?'午安':'Good afternoon'):(zh?'晚上好':'Good evening');
   return zh?[
     hour<5&&name?name+'，'+time:name?time+'，'+name:time,
     name?name+'，今天想做什么？':'今天想做什么？',
     name?'在忙什么呢，'+name+'？':'在忙什么呢？',
     name?'从哪里开始，'+name+'？':'从哪里开始？',
     name?name+'，今天一起做点什么？':'今天一起做点什么？',
     '新的一页，写些什么？',
   ]:[
     hour<5&&name?'Still up, '+name+'?':name?time+', '+name:time,
     name?"What's cooking, "+name+'?':"What's cooking?",
     name?'What are we working on, '+name+'?':'What are we working on?',
     name?'Where should we start, '+name+'?':'Where should we start?',
     name?'What shall we make, '+name+'?':'What shall we make?',
     'A fresh page. What goes on it?',
   ];
 }
 function paint(){
   state=port.welcomeState();
   const hasMes=hasMesRow();
   if(state.show!==shown){shown=state.show;hero.hidden=!shown;shell.toggleAttribute('data-cwn-welcome',shown);}
   const note=shown&&Boolean(chat.querySelector(':scope>.mes[type=assistant_note]'));
   if(shell.hasAttribute('data-cwn-note')!==note)shell.toggleAttribute('data-cwn-note',note);
   if(!shown){
     if(hero.parentNode)hero.remove();
     pick=-1;
     if(lastNotifiedShow===false&&lastNotifiedPerson===state.person&&lastHasMes===hasMes)return;
     lastNotifiedShow=false;lastNotifiedPerson=state.person;lastHasMes=hasMes;
     for(const fn of hooks)fn({hero,...state});
     return;
   }
   lastNotifiedShow=true;lastNotifiedPerson=state.person;lastHasMes=hasMes;
   if(hero.parentElement!==chat){chat.prepend(hero);chat.scrollTop=0;}
   const choices=heading(state.person);
   if(pick<0){
     const last=Number(win.sessionStorage.getItem('cw3:welcome-greeting')??-1);
     const candidates=choices.map((_,i)=>i).filter(i=>i!==last);pick=candidates[Math.floor(Math.random()*candidates.length)];
     win.sessionStorage.setItem('cw3:welcome-greeting',String(pick));
   }
   if(text.textContent!==choices[pick])text.textContent=choices[pick];
   for(const fn of hooks)fn({hero,...state});
 }
 const off=port.subscribe(['APP_READY','CHAT_CHANGED','PERSONA_CHANGED','CHARACTER_MESSAGE_RENDERED','USER_MESSAGE_RENDERED'],()=>lane.request('welcome',paint));
 // 酒馆开临时聊天时不发事件，只清空消息区，欢迎语会一起被清掉。
 const watch=new win.MutationObserver(()=>lane.request('welcome',paint));
 watch.observe(chat,{childList:true});
 paint();
 return {
   onPaint(fn){
     hooks.add(fn);
     fn({hero,...state});
     return ()=>hooks.delete(fn);
   },
   dispose(){off();watch.disconnect();hooks.clear();shell.removeAttribute('data-cwn-welcome');shell.removeAttribute('data-cwn-note');hero.remove();},
 };
}
