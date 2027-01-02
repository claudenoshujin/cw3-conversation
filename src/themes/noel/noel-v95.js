// R9-I presentation only: the current CW3 navigation, compose, actions and data remain authoritative.
export const isChristmasSeason=(now=new Date())=>{const m=now.getMonth()+1,d=now.getDate();return m===12&&d>=20&&d<=26;};

const NOEL_KEYS=['noel','noelMid','noelLights','noelIcons','noelSnow','noelDrift','noelClawd','decorations'];
const christmasDress=()=>import('./noel-pile-art.js').then(art=>art.christmasPileCells);

export function mountNoel({doc,port,lane,prefs,welcome,dressPile}){
 const win=doc.defaultView,root=doc.documentElement,header=doc.querySelector('.cwn-header'),sheld=doc.getElementById('sheld'),chat=doc.getElementById('chat');
 if(!header||!sheld||!prefs)return ()=>{};
 const unregisterPrefs=prefs.registerGroup('noel',{
  label:'圣诞主题',
  className:'cwn-noel-options',
  theme:{key:'noel',label:'圣诞'},
  order:15,
  fields:[
   ['noel','启用平安夜来信',isChristmasSeason],
   ['noelMid','中间楼饰','star-line',[['star-line','微星短线'],['folio-num','信笺页序'],['snow-dot','冰晶微点'],['none','纯留白']]],
   ['noelLights','红银微灯','wire-twinkle',[['wire-twinkle','丝线错峰'],['red-silver','原版红银'],['minimal','极疏'],['still','红银常亮'],['off','关闭']]],
   ['noelIcons','圣诞细线图标',true],
   ['noelSnow','启用微雪',true],
   ['noelDrift','微雪位置','drift',[['drift','扉页与桌面两侧'],['cover','仅扉页飘雪'],['static','扉页静态微雪']]],
   ['noelClawd','圣诞 Clawd','santa',[['santa','圣诞老人'],['reindeer','麋鹿'],['tree','小松树'],['off','不换装']],{costume:true}],
  ],
  deps:{
   noelMid:s=>s.noel,
   noelLights:s=>s.noel,
   noelIcons:s=>s.noel,
   noelSnow:s=>s.noel,
   noelDrift:s=>s.noel&&s.noelSnow,
   noelClawd:s=>s.noel,
  },
 });
 const create=(name,cl,text)=>{const n=doc.createElement(name);n.className=cl;if(text)n.textContent=text;return n};
 const icon=(cls)=>{const n=create('span',cls);n.setAttribute('aria-hidden','true');return n};
 let link=null,active=null,ready=false,folio=null,welcomeState={hero:null,show:false,person:''};
 const stopLink=()=>{link?.remove();link=null;ready=false;};
 function setFolio(row){
  if(folio===row)return;
  folio?.removeAttribute('data-n179-letter');
  folio=row||null;
  folio?.setAttribute('data-n179-letter','');
 }
 function syncFolio(){
  if(!active||!chat){setFolio(null);return;}
  let first=null;
  for(let n=chat.firstElementChild;n;n=n.nextElementSibling){
   if(n.classList.contains('mes')&&n.getAttribute('is_user')==='false'&&n.getAttribute('is_system')==='false'){first=n;break;}
  }
  setFolio(first);
 }
 function paintWelcome(){
  if(!active||!welcomeState.hero)return;
  const {bow,issue,letter,caption}=active;
  if(bow.parentElement!==welcomeState.hero)welcomeState.hero.append(bow,issue,letter,caption);
  if(!welcomeState.show)return;
  const now=new Date(),m=now.getMonth()+1,d=now.getDate(),isEve=m===12&&d===24,isXmas=m===12&&d>=24&&d<=26;
  const person=welcomeState.person;
  const issueText=isEve?'12 月 24 日 · ✦ · 平安夜特刊':isXmas?`${m} 月 ${d} 日 · ✦ · 圣诞特刊`:`${m} 月 ${d} 日 · ✦ · 节日特刊`;
  const captionText=isEve?'今晚拆开哪一封平安夜来信，接着往下写？':'今天拆开哪一封来信，接着往下写？';
  const greetingText=isXmas?(person?'圣诞快乐，'+person+'。':'圣诞快乐。'):(person?'节日安好，'+person+'。':'节日安好。');
  if(issue.textContent!==issueText)issue.textContent=issueText;
  if(caption.textContent!==captionText)caption.textContent=captionText;
  if(letter.textContent!==greetingText)letter.textContent=greetingText;
 }
 function clear(){
  dressPile(null);
  setFolio(null);
  if(active){for(const n of Object.values(active))n.remove();active=null}
  delete root.dataset.cwNoelIcons;delete root.dataset.cwNoelMid;delete root.dataset.cwNoel;delete root.dataset.cwNoelClawd;
 }
 function mount(){
  const led=icon('nv95-led-host'),snow=icon('nv95-snow'),snowCap=icon('nv95-snow-cap'),holly=icon('nv95-holly');
  const bow=icon('nv95-cover-bow'),issue=icon('nv95-cover-issue'),letter=create('span','nv95-cover-greeting'),caption=icon('nv95-cover-caption');

  // 雪花只落在左右两侧 12% 以内，正文在它上层：[离边百分比, 静止高度, 大小, 是否细晶雪花]。
  const flakes=[
   [2.5,14,5.5,0],[6.5,22,12,1],[11,18,4.5,0],[4.5,29,6.5,0],[1.5,38,11,1],[8.5,64,5,0],[2,73,13.5,1],[10,48,6,0],[3.5,85,4.5,0],[7.5,80,11.5,1],[12,34,5,0],
   [3,17,5,0],[8,27,13,1],[1.5,42,6,0],[9.5,52,4.5,0],[4.5,61,11.5,1],[11.5,70,5.5,0],[2.5,79,6.5,0],[6,12,11,1],[10.5,88,4.5,0],[5,45,5.5,0],[12,24,12,1]
  ];
  for(const [i,[x,y,size,crystal]] of flakes.entries()){
   const bit=create('i',crystal?'nv95-crystal':'');
   bit.style.setProperty(i<flakes.length/2?'right':'left',x+'%');
   bit.style.top=y+'%';
   bit.style.setProperty('--n179-size',size+'px');
   bit.style.setProperty('--drift',(19+i%7*3)+'s');
   bit.style.setProperty('--lead',-(i*5%29)+'s');
   bit.style.setProperty('--sway',(i%2?1:-1)*(7+i%4*3)+'px');
   snow.append(bit);
  }
  led.append(icon('v95-wire'));header.append(led);sheld.prepend(snow);
  doc.getElementById('send_form')?.prepend(snowCap);
  doc.querySelector('#cwn-rail .cwn-brand-label')?.append(holly);
  return {led,snow,snowCap,holly,bow,issue,letter,caption};
 }
 function apply(){
  if(!prefs.get('noel')){clear();stopLink();return;}
  if(!link){
   const pending=doc.createElement('link');link=pending;pending.rel='stylesheet';
   pending.href=new URL('./noel-v95.css',import.meta.url).href;
   pending.addEventListener('load',()=>{if(link!==pending)return;ready=true;apply();},{once:true});
   pending.addEventListener('error',()=>{if(link===pending){stopLink();clear();win.toastr.warning('圣诞主题未能加载。');}},{once:true});
   doc.head.append(pending);
  }
  if(!ready)return;
  if(!active)active=mount();
  if(root.dataset.cwNoel!=='r9i')root.dataset.cwNoel='r9i';
  const clawd=prefs.get('noelClawd'),lights=prefs.get('noelLights'),mid=prefs.get('noelMid');
  if(root.dataset.cwNoelClawd!==clawd)root.dataset.cwNoelClawd=clawd;
  dressPile(clawd!=='off'&&prefs.get('decorations')?christmasDress:null);
  if(active.led.dataset.noelLights!==lights)active.led.dataset.noelLights=lights;
  if(root.dataset.cwNoelMid!==mid)root.dataset.cwNoelMid=mid;
  root.toggleAttribute('data-cw-noel-icons',prefs.get('noelIcons'));
  if(active.snowCap&&!active.snowCap.isConnected)doc.getElementById('send_form')?.prepend(active.snowCap);
  active.snow.dataset.drift=prefs.get('noelDrift');
  active.snow.hidden=!prefs.get('noelSnow');
  if(active.snowCap)active.snowCap.hidden=!prefs.get('noelSnow');
  paintWelcome();
  syncFolio();
 }
 const offWelcome=welcome.onPaint(state=>{welcomeState=state;paintWelcome();});
 const offPort=port.subscribe(['CHAT_CHANGED','MORE_MESSAGES_LOADED','MESSAGE_DELETED','CHARACTER_MESSAGE_RENDERED'],()=>{if(active)lane.request('noel-folio',syncFolio);});
 const offPrefs=prefs.subscribe(NOEL_KEYS,apply);
 apply();
 return ()=>{offPrefs();offPort();offWelcome();unregisterPrefs();clear();stopLink();};
}
