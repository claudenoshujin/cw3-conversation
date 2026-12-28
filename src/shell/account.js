import {COLOR_LIST} from '../core/prefs.js';
import {icons as menuGlyphs} from '../core/ui-icons.js';
import {routeIcon} from '../core/route-icons.js';
import {leave} from '../core/motion.js';
import {LUKER_OVERLAY_SELECTOR} from '../host/luker.js';
const PAGE_ROWS=[['persona','用户角色设置'],['preferences','偏好设置'],['extensions','扩展'],['formatting','格式化'],['background','背景']];
// 二级面板和菜单的间距，和面板内边距一致，展开后第一项正好对齐触发行。
const SIDE_GAP=4,EDGE=8;
export function scheduleDay(prefs) {
 const now=new Date(),t=now.toTimeString().slice(0,5),a=prefs.get('dawn'),b=prefs.get('dusk');
 return a<=b?t>=a&&t<b:t>=a||t<b
}
export function attachCapabilities({doc,win,root,rail,chat,persona,editRail,port,prefs,go,setRail,appearance,refreshClawd,signal}){
 const $=q=>doc.querySelector(q);
 const on=(n,event,call,cfg={})=>n.addEventListener(event,call,{signal,...cfg});
 let menu=null,side=null,lease=null,alarm=0;
 function closeSide(focus=false){if(!side)return;leave(side);side=null;const from=menu.querySelector('[aria-expanded=true]');from.setAttribute('aria-expanded','false');if(focus)from.focus({preventScroll:true})}
 function close(focus=false){if(!menu)return;closeSide();lease.abort();leave(menu);menu=null;persona.setAttribute('aria-expanded','false');if(focus&&!rail.hidden)persona.focus({preventScroll:true})}
 function show(){
   if(menu){close();return}
   lease=new AbortController();const scope=lease.signal;
   menu=doc.createElement('div');menu.className='c87-account';menu.setAttribute('role','group');menu.setAttribute('aria-label','个人菜单');rail.append(menu);
   persona.setAttribute('aria-expanded','true');
   const r=persona.getBoundingClientRect();
   // topFor 按面板高度算出上边缘；内容增减后会重新对齐。
   const pin=(panel,left,topFor)=>{
     Object.assign(panel.style,{bottom:'auto',left:left+'px',top:'0px'});
     const align=()=>{const n=panel.getBoundingClientRect();panel.style.top=(parseFloat(panel.style.top)-n.top+Math.max(EDGE,topFor(n.height)))+'px'};
     const resize=new win.ResizeObserver(align);resize.observe(panel);scope.addEventListener('abort',()=>resize.disconnect(),{once:true});align()
   };
   const row=(title,fn,desc,box=menu)=>{const b=doc.createElement('button');b.type='button';b.className='c87-opt';b.textContent=title;
     if(desc){const mark=doc.createElement('small');if(typeof desc==='string')mark.textContent=desc;else mark.append(desc);b.append(mark)}
     b.addEventListener('click',fn,{signal:scope});box.append(b);return b};
   const glyph=name=>{const mark=doc.createElement('span');mark.className='cwn-svg';mark.setAttribute('aria-hidden','true');mark.innerHTML=menuGlyphs[name];return mark};
   const glyphRow=(name,title,fn,desc)=>{const b=row(title,fn,desc);b.prepend(glyph(name));return b};
   const pageRow=([key,title])=>row(title,()=>{close(true);go(key)}).prepend(routeIcon(doc,key));
   const enter=(title,fn)=>{menu.replaceChildren();const back=row(title,home);back.classList.add('c87-subhead');back.prepend(glyph('l'));back.focus();fn(menu)};
   // 右边放得下就在旁边展开，放不下（手机）才在原处切换。
   const expand=(from,title,fn)=>{
     const opened=from.getAttribute('aria-expanded')==='true';closeSide();if(opened)return;
     const m=menu.getBoundingClientRect();
     if(win.innerWidth-m.right<m.width+SIDE_GAP+EDGE){enter(title,fn);return}
     const box=side=doc.createElement('div');box.className='c87-account c87-side';box.setAttribute('role','group');box.setAttribute('aria-label',title);rail.append(box);
     from.setAttribute('aria-expanded','true');
     const top=from.getBoundingClientRect().top-SIDE_GAP;
     void fn(box).then(()=>{if(side===box)(box.querySelector('[aria-current]')??box.querySelector('button'))?.focus()});
     pin(box,m.right+SIDE_GAP,height=>Math.min(top,win.innerHeight-EDGE-height))
   };
   const people=async box=>{const label=row('读取中…',()=>{},'',box);label.disabled=true;
    try{
     const api=await port.importHostModule('scripts/personas.js');
     const data=await api.getUserAvatars(false);
     if(scope.aborted||!label.isConnected)return;label.remove();
     for(const item of data){
      const user=port.context().powerUserSettings.personas[item]||item.replace(/\.[^/.]+$/,'');
      const b=row(user,()=>{close(true);void api.setUserAvatar(item)},item===api.user_avatar?'✓':'',box);if(item===api.user_avatar)b.setAttribute('aria-current','true');
      const image=doc.createElement('img');image.alt='';image.src=api.getUserAvatar(item);b.prepend(image)
     }
     // 在旁边展开时，菜单里的“用户角色设置”就在眼前，不重复放入口。
     if(box===menu)row('管理用户角色',()=>{close();go('persona')})
    }catch{label.remove();if(!scope.aborted)row('打开用户角色设置',()=>{close();go('persona')},'',box)}
   };
   const branch=(name,title,fn)=>{const b=glyphRow(name,title,()=>expand(b,title,fn),glyph('r'));b.setAttribute('aria-expanded','false')};
   function home(){menu.replaceChildren();
     const small=doc.createElement('small');small.textContent=port.info().persona;menu.append(small);
     branch('users','切换用户角色',people);
     PAGE_ROWS.forEach(pageRow);
     branch('edit','编辑侧栏',editRail);
     menu.querySelector('button').focus({preventScroll:true})
   }
   home();pin(menu,Math.max(EDGE,Math.min(r.left,win.innerWidth-260)),height=>r.top-EDGE-height);
   // 二级面板里弹出的小菜单开着时，点外面和 Esc 只收小菜单，由它自己处理。
   const popup=()=>doc.querySelector('.cwn-compact:not([inert]),'+LUKER_OVERLAY_SELECTOR);
   on(doc,'pointerdown',e=>{if(!popup()&&![menu,side,persona].some(n=>n?.contains(e.target)))close()},{capture:true,signal:scope});
   on(doc,'keydown',e=>{if(e.key==='Escape'&&!popup()){e.stopPropagation();if(side)closeSide(true);else close(true)}},{capture:true,signal:scope});
   on(win,'resize',()=>close(),{signal:scope})
 }
 on(persona,'click',show);persona.setAttribute('aria-expanded','false');persona.setAttribute('aria-label','个人菜单');
 let begin=null;
 on(doc,'touchstart',e=>{
   const t=e.touches[0];begin=null;
   if(!prefs.get('sideSwipe')||e.touches.length!==1||root.dataset.cwnMode!=='mobile'||$('#top-settings-holder[data-cwn-native-open]'))return;
   if(rail.hidden){
     if(t.clientX>21||e.target.closest('textarea,input,dialog,[contenteditable=true],.drawer-content,.cwn-compact,'+LUKER_OVERLAY_SELECTOR))return;
     begin={x:t.clientX,y:t.clientY,mode:'open'};
   }else{
     if(!e.target.closest('#cwn-rail,.cwn-veil')||e.target.closest('input,textarea,[contenteditable=true],.cwn-sort-grip,.c87-account,.cwn-compact'))return;
     begin={x:t.clientX,y:t.clientY,mode:'close'};
   }
 },{passive:true});
 on(doc,'touchend',e=>{
   if(!begin)return;
   const t=e.changedTouches[0],dx=t.clientX-begin.x,dy=t.clientY-begin.y,mode=begin.mode;
   begin=null;
   if(mode==='open'&&dx>58&&Math.abs(dy)<dx*.5&&rail.hidden)setRail(true);
   else if(mode==='close'&&dx<-58&&Math.abs(dy)<Math.abs(dx)*.5&&!rail.hidden)setRail(false);
 },{passive:true});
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
   root.dataset.cwnFont=prefs.get('reading-face');root.dataset.cwnQuoteTone=prefs.get('quote-tone')?'on':'off';
   // 中文字体没有 550 这一档，浏览器会强行描粗，笔画糊在一起，按 600 显示。
   const weight=prefs.get('reading-weight').replace('550','600');
   root.style.setProperty('--cwn-weight',weight);
   const chosen=prefs.hasStored('reading-weight');enabled('cwnWeight',chosen);
   if(chosen)root.style.setProperty('--r90-weight',weight);
   else root.style.removeProperty('--r90-weight');
   enabled('c87WeightAll',prefs.get('weightScope')==='all');
   const family=prefs.get('fontFamily').replace(/[^\p{L}\p{N} \-_]/gu,'').trim();
   if(family)root.style.setProperty('--c87-family','"'+family+'",serif');else root.style.removeProperty('--c87-family');
   enabled('c87Image',prefs.get('transparent'));enabled('c87Veil',prefs.get('blur'));
   enabled('c87BgBlur',prefs.get('imageBlur')&&Number(prefs.get('radius'))>0);
   root.style.setProperty('--c87-opacity',prefs.get('opacity')+'%');root.style.setProperty('--c87-dim',prefs.get('dim')+'%');
   root.style.setProperty('--c87-radius',(prefs.get('imageBlur')?prefs.get('radius'):0)+'px');
   root.style.setProperty('--c87-effect',({gray:'grayscale(1)',warm:'sepia(.5)',soft:'saturate(.5)',vivid:'saturate(1.45)'})[prefs.get('effect')]||'saturate(1)');
   for(const [k] of COLOR_LIST){
    const val=prefs.get('tint-'+k), name='--user-'+k;
    if(val)root.style.setProperty(name,val);else root.style.removeProperty(name);
   }
 }
 const watched=['theme','dawn','dusk','layout','clawd','pile','motion','decorations','halloween','halloweenMotion','recentSize','reading-face','quote-tone','reading-weight','weightScope','fontFamily','transparent','blur','opacity','dim','imageBlur','radius','effect',...COLOR_LIST.map(([k])=>'tint-'+k)];
 const offPrefs=prefs.subscribe(watched,key=>apply(key));
 apply();
 return {close,dispose(){offPrefs();close();clearTimeout(alarm);for(const key of ['cwnNoPet','cwnNoDecoration','cwnFont','cwnQuoteTone','c87WeightAll','cwnWeight','c87Image','c87Veil','c87BgBlur'])delete root.dataset[key];
   for(const s of ['--c87-family','--c87-opacity','--c87-dim','--c87-radius','--c87-effect','--r90-weight','--cwn-weight',...COLOR_LIST.map(([k])=>'--user-'+k)])root.style.removeProperty(s)
 }}
}
