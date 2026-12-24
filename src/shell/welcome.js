/** A local greeting renderer; native welcome nodes stay mounted and keep their handlers. */
export function mountWelcome({doc,win,chat,port,lane,active}){
 const shell=chat.parentElement,hero=doc.createElement('h1'),mark=doc.createElement('span'),text=doc.createElement('span');
 hero.className='cwn-welcome-hero';mark.className='cwn-welcome-mark';mark.setAttribute('aria-hidden','true');text.className='cwn-welcome-line';
 hero.hidden=true;hero.append(mark,text);
 let shown=false,person='',pick=-1,lastState={show:false,person:''};
 const hooks=new Set();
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
   if(active.aborted)return;
   const state=port.welcomeState();
   lastState=state;
   if(state.show!==shown){shown=state.show;hero.hidden=!shown;shell?.toggleAttribute('data-cwn-welcome',shown);}
   if(!shown){hero.remove();pick=-1;for(const fn of hooks)fn({hero,show:false,person:state.person});return;}
   if(hero.parentElement!==chat){chat.prepend(hero);chat.scrollTop=0;}
   const choices=heading(state.person);
   if(pick<0){
     let last=-1;try{last=Number(win.sessionStorage.getItem('cw3:welcome-greeting')??-1);}catch{}
     const candidates=choices.map((_,i)=>i).filter(i=>i!==last);pick=candidates[Math.floor(Math.random()*candidates.length)];
     try{win.sessionStorage.setItem('cw3:welcome-greeting',String(pick));}catch{}
   }
   if(person!==state.person||text.textContent!==choices[pick]){person=state.person;text.textContent=choices[pick];}
   for(const fn of hooks)fn({hero,show:true,person:state.person});
 }
 const off=port.subscribe(['APP_READY','CHAT_CHANGED','PERSONA_CHANGED','CHARACTER_MESSAGE_RENDERED','USER_MESSAGE_RENDERED'],()=>lane.request('welcome',paint));
 paint();
 return {
   hero,
   onPaint(fn){
     hooks.add(fn);
     fn({hero,show:shown,person:lastState.person});
     return ()=>hooks.delete(fn);
   },
   dispose(){off();hooks.clear();shell?.removeAttribute('data-cwn-welcome');hero.remove();},
 };
}