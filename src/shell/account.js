// All browser listeners are passive or scoped to the active interaction.
// No document-wide mutation observer, no interval, no 2.x runtime.
export function scheduleDay(s,now=new Date()) {
 const stamp=n=>n.getHours()*60+n.getMinutes(),minutes=s=>Number(s.slice(0,2))*60+Number(s.slice(3));
 const a=minutes(s.dawn),b=minutes(s.dusk),t=stamp(now);
 return a<=b?t>=a&&t<b:t>=a||t<b
}
export function attachCapabilities({doc,win,root,rail,chat,persona,editRail,port,prefs,go,setRail,change,appearance,reading,refreshPersona,paintHeader,refreshClawd,signal}){
 const $=q=>doc.querySelector(q),Life=()=>new AbortController();
 const on=(n,event,call,cfg={})=>n?.addEventListener(event,call,{signal,...cfg});
 const option=(p,label,fn,scope,icon='')=>{let b=doc.createElement('button');b.type='button';b.className='c87-opt';b.textContent=label;
   if(icon){let span=doc.createElement('small');span.textContent=icon;b.append(span)}
   b.addEventListener('click',fn,{signal:scope});p.append(b);return b};
 let menu=null,lease=null,alarm=0;
 function close(focus=false){lease?.abort();menu?.remove();lease=null;menu=null;persona.setAttribute('aria-expanded','false');if(focus&&!rail.hidden)persona.focus({preventScroll:true})}
 function show(){
   if(menu){close();return}
   lease=Life();const scope=lease.signal;
   menu=doc.createElement('div');menu.className='c87-account';menu.setAttribute('role','group');menu.setAttribute('aria-label','个人菜单');rail.append(menu);
   persona.setAttribute('aria-expanded','true');
   const r=persona.getBoundingClientRect();
   menu.style.bottom='auto';menu.style.left=Math.max(8,Math.min(r.left,win.innerWidth-260))+'px';menu.style.top='0px';const align=()=>{if(!menu)return;const n=menu.getBoundingClientRect();menu.style.top=(parseFloat(menu.style.top)-n.top+Math.max(8,r.top-8-n.height))+'px'};const resize=new ResizeObserver(align);resize.observe(menu);scope.addEventListener('abort',()=>resize.disconnect(),{once:true});
   const row=(title,fn,desc)=>option(menu,title,fn,scope,desc);
   const enter=(title,fn)=>{menu.replaceChildren();const back=row('‹  '+title,home);back.classList.add('c87-subhead');back.focus();fn()};
   const people=async()=>{const label=row('读取中…',()=>{});label.disabled=true;
    try{
     const api=await import(new URL('scripts/personas.js',doc.baseURI).href);
     const data=await api.getUserAvatars(false);
     if(scope.aborted||!label.isConnected)return;label.remove();
     for(const item of data){
      const user=win.SillyTavern.getContext().powerUserSettings?.personas?.[item]||item.replace(/\.[^/.]+$/,'');
      const b=row(user,async()=>{if(item===api.user_avatar){close();return}b.disabled=true;
        try{await api.setUserAvatar(item);close();refreshPersona();paintHeader()}
        catch{b.disabled=false;win.toastr?.warning?.('无法切换，请在用户角色设置中重试。')}
      },item===api.user_avatar?'✓':'');
      const image=doc.createElement('img');image.alt='';image.src=api.getUserAvatar(item);b.prepend(image)
     }
     row('管理用户角色',()=>{close();go('persona')})
    }catch{label.remove();if(!scope.aborted)row('打开用户角色设置',()=>{close();go('persona')})}
   };
   const themes={day:'日间',night:'夜间',auto:'跟随系统',schedule:'按时段'};
   function home(){menu.replaceChildren();
     const small=doc.createElement('small');small.textContent=port.info().persona;menu.append(small);
     row('切换用户角色',()=>enter('切换用户角色',people),'›');
     row('用户角色设置',()=>{close();go('persona')});
     row('设置',()=>{close();go('preferences')});
     row('编辑侧栏',()=>{close();void editRail()});
     row('主题',()=>enter('主题',()=>{for(const [k,label] of Object.entries(themes)) row(label,()=>{change('theme',k);close(true)},prefs.theme===k?'✓':'')}),themes[prefs.theme]);
     menu.querySelector('button')?.focus({preventScroll:true})
   }
   home();align();
   on(doc,'pointerdown',e=>{if(!menu.contains(e.target)&&!persona.contains(e.target))close()},{capture:true,signal:scope});
   on(doc,'keydown',e=>{if(e.key==='Escape'){e.stopPropagation();close(true)}},{capture:true,signal:scope});
   on(win,'resize',()=>close(),{signal:scope})
 }
 on(persona,'click',show);persona.setAttribute('aria-expanded','false');persona.setAttribute('aria-label','个人菜单');
 let begin=null;
 on(doc,'touchstart',e=>{
   const t=e.touches[0];begin=null;
   if(!prefs.sideSwipe||e.touches.length!==1||root.dataset.cwnMode!=='mobile'||!rail.hidden||!t||t.clientX>21||e.target.closest('textarea,input,dialog,[contenteditable=true],.drawer-content,.cwn-compact')||$('#top-settings-holder[data-cwn-native-open]'))return;
   begin={x:t.clientX,y:t.clientY}
 },{passive:true});
 on(doc,'touchend',e=>{if(!begin)return;const t=e.changedTouches[0],dx=t.clientX-begin.x,dy=t.clientY-begin.y;begin=null;if(dx>58&&Math.abs(dy)<dx*.5&&rail.hidden)setRail(true)},{passive:true});
 on(doc,'touchcancel',()=>begin=null,{passive:true});
 function timer(){
   clearTimeout(alarm);if(prefs.theme!=='schedule')return;
   const d=new Date(),next=t=>{const n=new Date(d);n.setHours(+t.slice(0,2),+t.slice(3),0,0);if(n<=d)n.setDate(n.getDate()+1);return n-d};
   alarm=win.setTimeout(()=>{appearance();timer()},Math.min(next(prefs.dawn),next(prefs.dusk))+75)
 }
 on(doc,'visibilitychange',()=>{if(!doc.hidden&&prefs.theme==='schedule'){appearance();timer()}});
 function apply(key='all'){
   const enabled=(k,v)=>{if(v)root.dataset[k]='on';else delete root.dataset[k]};
   if(['theme','dawn','dusk','layout','all'].includes(key)){appearance();timer()}
   if(key==='all'||key==='avatars')reading.avatars?.(prefs.avatars);
   if(['clawd','pile','motion','decorations','halloween','halloweenMotion','all'].includes(key)){
     enabled('cwnNoPet',!prefs.clawd);enabled('cwnNoDecoration',!prefs.decorations);
     root.dataset.cwnMotion=prefs.motion&&prefs.clawd&&(!prefs.halloween||prefs.halloweenMotion)?'on':'off';if(key!=='all')refreshClawd()
   }
   if(key==='all'||key==='recentSize')rail.dataset.c87Size=prefs.recentSize;
   if(key==='all'||key==='lines'){root.style.setProperty('--c87-lines',String(prefs.lines));$('#send_textarea')?.classList.toggle('c87-lines',Number(prefs.lines)>1)}
   root.dataset.cwnFont=prefs['reading-face'];root.dataset.cwnQuoteTone=prefs['quote-tone']?'on':'off';
   root.style.setProperty('--cwn-weight',prefs['reading-weight']);
   try{
     if(win.localStorage.getItem('cw3:reading-weight')!==null) root.style.setProperty('--r90-weight',prefs['reading-weight']);
     else root.style.removeProperty('--r90-weight');
   }catch{}
   enabled('c87WeightAll',prefs.weightScope==='all');
   const family=prefs.fontFamily.replace(/[^\p{L}\p{N} \-_]/gu,'').trim();
   if(family)root.style.setProperty('--c87-family','"'+family+'",serif');else root.style.removeProperty('--c87-family');
   enabled('c87Image',prefs.transparent);enabled('c87Veil',prefs.blur);
   root.style.setProperty('--c87-opacity',prefs.opacity+'%');root.style.setProperty('--c87-dim',prefs.dim+'%');
   root.style.setProperty('--c87-radius',(prefs.imageBlur?prefs.radius:0)+'px');
   root.style.setProperty('--c87-effect',({gray:'grayscale(1)',warm:'sepia(.5)',soft:'saturate(.5)',vivid:'saturate(1.45)'})[prefs.effect]||'saturate(1)');
   for(const prop in prefs)if(prop.startsWith('tint-')){
    const name='--cwn-'+prop.slice(5);if(prefs[prop])root.style.setProperty(name,prefs[prop]);else root.style.removeProperty(name)
   }
 }
 apply();
 return {apply,close,dispose(){close();clearTimeout(alarm);$('#send_textarea')?.classList.remove('c87-lines');for(const key of ['cwnNoPet','cwnNoDecoration','cwnFont','cwnQuoteTone','c87WeightAll','c87Image','c87Veil'])delete root.dataset[key];
   for(const s of ['--c87-lines','--c87-family','--c87-opacity','--c87-dim','--c87-radius','--c87-effect','--r90-weight','--cwn-weight',...Object.keys(prefs).filter(k=>k.startsWith('tint-')).map(k=>'--cwn-'+k.slice(5))])root.style.removeProperty(s)
 }}
}
