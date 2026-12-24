/** A local greeting renderer; native welcome nodes stay mounted and keep their handlers. */
export function mountWelcome({doc,win,chat,port,lane,active}){
 const shell=chat.parentElement,hero=doc.createElement('h1'),mark=doc.createElement('span'),text=doc.createElement('span');
 hero.className='cwn-welcome-hero';mark.className='cwn-welcome-mark';mark.setAttribute('aria-hidden','true');text.className='cwn-welcome-line';
 const decor=(cls,label='')=>{const n=doc.createElement('span');n.className=cls;n.setAttribute('aria-hidden','true');n.textContent=label;return n;};
 const letter=doc.createElement('span');letter.className='nv95-cover-greeting';
 const issue=decor('nv95-cover-issue'),caption=decor('nv95-cover-caption');
 hero.hidden=true;hero.append(mark,decor('nv95-cover-bow'),issue,text,letter,caption);
 let shown=false,person='',pick=-1;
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
   if(state.show!==shown){shown=state.show;hero.hidden=!shown;shell?.toggleAttribute('data-cwn-welcome',shown);}
   if(!shown){hero.remove();pick=-1;return;}
   if(hero.parentElement!==chat){chat.prepend(hero);chat.scrollTop=0;}
   const choices=heading(state.person);
   if(pick<0){
     let last=-1;try{last=Number(win.sessionStorage.getItem('cw3:welcome-greeting')??-1);}catch{}
     const candidates=choices.map((_,i)=>i).filter(i=>i!==last);pick=candidates[Math.floor(Math.random()*candidates.length)];
     try{win.sessionStorage.setItem('cw3:welcome-greeting',String(pick));}catch{}
   }
   const now=new Date(),m=now.getMonth()+1,d=now.getDate(),isEve=m===12&&d===24,isXmas=m===12&&d>=24&&d<=26;
   const issueText=isEve?'12 月 24 日 · ✦ · 平安夜特刊':isXmas?`${m} 月 ${d} 日 · ✦ · 圣诞特刊`:`${m} 月 ${d} 日 · ✦ · 节日特刊`;
   const captionText=isEve?'今晚拆开哪一封平安夜来信，接着往下写？':'今天拆开哪一封来信，接着往下写？';
   const greetingText=isXmas?(state.person?'圣诞快乐，'+state.person+'。':'圣诞快乐。'):(state.person?'节日安好，'+state.person+'。':'节日安好。');
   if(issue.textContent!==issueText)issue.textContent=issueText;
   if(caption.textContent!==captionText)caption.textContent=captionText;
   if(letter.textContent!==greetingText)letter.textContent=greetingText;
   if(person!==state.person||text.textContent!==choices[pick]){person=state.person;text.textContent=choices[pick];}
 }
 const off=port.subscribe(['APP_READY','CHAT_CHANGED','PERSONA_CHANGED','CHARACTER_MESSAGE_RENDERED','USER_MESSAGE_RENDERED'],()=>lane.request('welcome',paint));
 paint();
 return ()=>{off();shell?.removeAttribute('data-cwn-welcome');hero.remove();};
}