import {COLOR_LIST} from '../core/prefs.js';
import {icons as menuGlyphs} from '../core/ui-icons.js';
// 带图标文件的入口：主题按 data-cwn-action 换图。
const PAGE_ROWS=[['preferences','偏好设置','preferences.svg'],['extensions','扩展','extensions.svg'],['formatting','格式化','format.svg'],['background','背景','background.svg']];
// All browser listeners are passive or scoped to the active interaction.
// No document-wide mutation observer, no interval, no 2.x runtime.
export function scheduleDay(s,now=new Date()) {
 const get=k=>typeof s?.get==='function'?s.get(k):s[k];
 const stamp=n=>n.getHours()*60+n.getMinutes(),minutes=v=>Number(v.slice(0,2))*60+Number(v.slice(3));
 const a=minutes(get('dawn')),b=minutes(get('dusk')),t=stamp(now);
 return a<=b?t>=a&&t<b:t>=a||t<b
}
export function attachCapabilities({doc,win,root,rail,chat,persona,editRail,port,prefs,go,setRail,appearance,refreshPersona,paintHeader,refreshClawd,signal}){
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
   const glyphRow=(glyph,title,fn,desc)=>{const mark=doc.createElement('span');mark.className='cwn-svg';mark.innerHTML=menuGlyphs[glyph];row(title,fn,desc).prepend(mark)};
   const pageRow=([key,title,asset])=>{const item=row(title,()=>{close();go(key)}),image=doc.createElement('img');
     item.dataset.cwnAction=key;image.className='cwn-icon';image.alt='';image.src=new URL('../../icons/'+asset,import.meta.url);item.prepend(image)};
   const enter=(title,fn)=>{menu.replaceChildren();const back=row('‹  '+title,home);back.classList.add('c87-subhead');back.focus();fn()};
   const people=async()=>{const label=row('读取中…',()=>{});label.disabled=true;
    try{
     const api=await port.importHostModule('scripts/personas.js');
     const data=await api.getUserAvatars(false);
     if(scope.aborted||!label.isConnected)return;label.remove();
     for(const item of data){
      const user=port.context()?.powerUserSettings?.personas?.[item]||item.replace(/\.[^/.]+$/,'');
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
     glyphRow('users','切换用户角色',()=>enter('切换用户角色',people),'›');
     glyphRow('user','用户角色设置',()=>{close();go('persona')});
     PAGE_ROWS.forEach(pageRow);
     glyphRow('edit','编辑侧栏',()=>{close();void editRail()});
     glyphRow('sun','主题',()=>enter('主题',()=>{for(const [k,label] of Object.entries(themes)) row(label,()=>{prefs.set('theme',k);close(true)},prefs.get('theme')===k?'✓':'')}),themes[prefs.get('theme')]);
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
   if(!prefs.get('sideSwipe')||e.touches.length!==1||root.dataset.cwnMode!=='mobile'||!rail.hidden||!t||t.clientX>21||e.target.closest('textarea,input,dialog,[contenteditable=true],.drawer-content,.cwn-compact')||$('#top-settings-holder[data-cwn-native-open]'))return;
   begin={x:t.clientX,y:t.clientY}
 },{passive:true});
 on(doc,'touchend',e=>{if(!begin)return;const t=e.changedTouches[0],dx=t.clientX-begin.x,dy=t.clientY-begin.y;begin=null;if(dx>58&&Math.abs(dy)<dx*.5&&rail.hidden)setRail(true)},{passive:true});
 on(doc,'touchcancel',()=>begin=null,{passive:true});
 function timer(){
   clearTimeout(alarm);if(prefs.get('theme')!=='schedule')return;
   const d=new Date(),next=t=>{const n=new Date(d);n.setHours(+t.slice(0,2),+t.slice(3),0,0);if(n<=d)n.setDate(n.getDate()+1);return n-d};
   alarm=win.setTimeout(()=>{appearance();timer()},Math.min(next(prefs.get('dawn')),next(prefs.get('dusk')))+75)
 }
 on(doc,'visibilitychange',()=>{if(!doc.hidden&&prefs.get('theme')==='schedule'){appearance();timer()}});
 function apply(key='all'){
   const enabled=(k,v)=>{if(v)root.dataset[k]='on';else delete root.dataset[k]};
   if(['theme','dawn','dusk','layout','all'].includes(key)){appearance();timer()}
   if(['clawd','pile','motion','decorations','halloween','halloweenMotion','all'].includes(key)){
     enabled('cwnNoPet',!prefs.get('clawd'));enabled('cwnNoDecoration',!prefs.get('decorations'));
     root.dataset.cwnMotion=prefs.get('motion')&&prefs.get('clawd')&&(!prefs.get('halloween')||prefs.get('halloweenMotion'))?'on':'off';if(key!=='all')refreshClawd()
   }
   if(key==='all'||key==='recentSize')rail.dataset.c87Size=prefs.get('recentSize');
   if(key==='all'||key==='lines'){root.style.setProperty('--c87-lines',String(prefs.get('lines')));$('#send_textarea')?.classList.toggle('c87-lines',Number(prefs.get('lines'))>1)}
   root.dataset.cwnFont=prefs.get('reading-face');root.dataset.cwnPaper=prefs.get('surface');root.dataset.cwnQuoteTone=prefs.get('quote-tone')?'on':'off';
   const weight=prefs.get('reading-weight');
   root.style.setProperty('--cwn-weight',weight);
   if(prefs.hasStored('reading-weight'))root.style.setProperty('--r90-weight',weight);
   else root.style.removeProperty('--r90-weight');
   enabled('c87WeightAll',prefs.get('weightScope')==='all');
   const family=prefs.get('fontFamily').replace(/[^\p{L}\p{N} \-_]/gu,'').trim();
   if(family)root.style.setProperty('--c87-family','"'+family+'",serif');else root.style.removeProperty('--c87-family');
   enabled('c87Image',prefs.get('transparent'));enabled('c87Veil',prefs.get('blur'));
   root.style.setProperty('--c87-opacity',prefs.get('opacity')+'%');root.style.setProperty('--c87-dim',prefs.get('dim')+'%');
   root.style.setProperty('--c87-radius',(prefs.get('imageBlur')?prefs.get('radius'):0)+'px');
   root.style.setProperty('--c87-effect',({gray:'grayscale(1)',warm:'sepia(.5)',soft:'saturate(.5)',vivid:'saturate(1.45)'})[prefs.get('effect')]||'saturate(1)');
   for(const [k] of COLOR_LIST){
    const val=prefs.get('tint-'+k), name='--user-'+k;
    if(val)root.style.setProperty(name,val);else root.style.removeProperty(name);
   }
 }
 const watched=['theme','dawn','dusk','layout','clawd','pile','motion','decorations','halloween','halloweenMotion','recentSize','lines','reading-face','surface','quote-tone','reading-weight','weightScope','fontFamily','transparent','blur','opacity','dim','imageBlur','radius','effect',...COLOR_LIST.map(([k])=>'tint-'+k)];
 const offPrefs=prefs.subscribe(watched,key=>apply(key));
 apply();
 return {apply,close,dispose(){offPrefs();close();clearTimeout(alarm);$('#send_textarea')?.classList.remove('c87-lines');for(const key of ['cwnNoPet','cwnNoDecoration','cwnFont','cwnPaper','cwnQuoteTone','c87WeightAll','c87Image','c87Veil'])delete root.dataset[key];
   for(const s of ['--c87-lines','--c87-family','--c87-opacity','--c87-dim','--c87-radius','--c87-effect','--r90-weight','--cwn-weight',...COLOR_LIST.map(([k])=>'--user-'+k)])root.style.removeProperty(s)
 }}
}
