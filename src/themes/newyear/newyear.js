// 元旦主题：灯笼、翻页日历、屋檐和烟花，给 Clawd 系上围巾、教它放烟花。只管装饰，不碰导航、输入和聊天数据。
import {launchFirework} from './newyear-fireworks.js';
import {newYearPreview} from './newyear-preview.js';

export const isNewYearSeason=(now=new Date())=>{const m=now.getMonth()+1,d=now.getDate();return (m===12&&d===31)||(m===1&&d<=3);};

const KEYS=['newyear','newyearLanterns','newyearFireworks','newyearClawd','decorations'];
const WEEKDAYS=['星期日','星期一','星期二','星期三','星期四','星期五','星期六'];
// 欢迎页的开场烟花：[水平位置, 离顶部距离, 大小, 颜色, 延时毫秒]，绕开正中的问候语，后几朵放在屋檐上空。
const OPENING=[['17%','26%',260,'red',400],['83%','32%',320,'gold',1100],['33%','68%',240,'gold',1900],['72%','70%',290,'red',2600],['14%','62%',200,'gold',3300]];
const POP_SIZE=120;
// Clawd 放烟花：举起仙女棒后多久放出。动作画在 newyear-clawd.css，时间要对得上。
const FIREWORK_DELAY=900;
// 仙女棒火星在右手图层里的位置（图层自身 3px 宽，随 Clawd 缩放）。
const SPARK={x:49.5,y:9,unit:3};
const newYearDress=()=>import('./newyear-pile-art.js').then(art=>art.newYearPileCells);

export function newYearCopy(now,person){
 const m=now.getMonth()+1,d=now.getDate(),name=person?'，'+person:'';
 if(m===12&&d===31)return {greeting:'明年见'+name+'。',caption:'今年的最后一页，写点什么？'};
 if(m===1&&d<=3)return {greeting:'新年快乐'+name+'。',caption:'新的一年，从哪一页写起？'};
 return {greeting:'新的一页'+name+'。',caption:'今天从哪里写起？'};
}

export function mountNewYear({doc,lane,prefs,welcome,dressPile,teachClawd}){
 const win=doc.defaultView,root=doc.documentElement,header=doc.querySelector('.cwn-header'),sheld=doc.getElementById('sheld');
 if(!header||!sheld||!prefs)return ()=>{};
 const unregisterPrefs=prefs.registerGroup('newyear',{
  label:'元旦主题',
  theme:{key:'newyear',label:'元旦'},
  order:14,
  fields:[
   // 已经手动选了圣诞的人，不在元旦期间自动换掉。
   ['newyear','启用元旦主题',()=>isNewYearSeason()&&!prefs.get('noel')],
   ['newyearLanterns','灯笼',true],
   ['newyearFireworks','烟花',true],
   ['newyearClawd','元旦 Clawd','sparkler',[['sparkler','围巾和仙女棒'],['off','不换装']],{costume:true,preview:newYearPreview}],
  ],
  deps:{newyearLanterns:s=>s.newyear,newyearFireworks:s=>s.newyear,newyearClawd:s=>s.newyear},
 });
 const create=(name,cl,parent)=>{const n=doc.createElement(name);n.className=cl;parent?.append(n);return n;};
 const decor=(cl,parent)=>{const n=create('span',cl,parent);n.setAttribute('aria-hidden','true');return n;};
 let link=null,active=null,ready=false,greeted=false,welcomeState={hero:null,show:false,person:''};
 const timers=new Set(),pops=new Set();
 const still=()=>root.dataset.cwnMotion==='off'||win.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const dressed=()=>prefs.get('newyearClawd')!=='off'&&prefs.get('decorations');
 const canLaunch=()=>active&&prefs.get('newyearFireworks')&&!doc.hidden&&!still();

 function quiet(){
  for(const id of timers)win.clearTimeout(id);
  timers.clear();
  for(const stop of pops)stop();
  pops.clear();
 }
 function fire(host,options){const stop=launchFirework(host,{...options,done:()=>pops.delete(stop)});pops.add(stop);}
 function openShow(){
  if(greeted||!canLaunch())return;
  greeted=true;
  for(const [x,y,size,tone,delay] of OPENING){
   const id=win.setTimeout(()=>{timers.delete(id);if(canLaunch()&&welcomeState.show)fire(active.sky,{x,y,size,tone});},delay);
   timers.add(id);
  }
 }
 // Clawd 闲着时偶尔举起仙女棒，在棒尖上空放一朵小烟花；中途被打断就不放。
 const trick={clip:'firework',ms:3200,weight:5,minutes:1,run(button){
  const id=win.setTimeout(()=>{
   timers.delete(id);
   if(!canLaunch()||!dressed()||button.dataset.clawdClip!=='firework')return;
   const hand=button.querySelector('.clr-p-clawR').getBoundingClientRect(),scale=hand.width/SPARK.unit;
   if(!scale)return; // Clawd 被隐藏，量不到位置
   fire(active.pop,{x:hand.left+SPARK.x*scale+'px',y:hand.top+SPARK.y*scale-POP_SIZE*.6+'px',size:POP_SIZE,tone:'gold'});
  },FIREWORK_DELAY);
  timers.add(id);
 }};
 function paintWelcome(){
  if(!active)return;
  const {hero,show,person}=welcomeState;
  active.sky.hidden=!show;
  if(!show){if(greeted)quiet();greeted=false;return;}
  const {calendar,greeting,caption,month,day,week}=active,now=new Date(),copy=newYearCopy(now,person);
  if(calendar.parentElement!==hero)hero.append(calendar,greeting,caption);
  for(const [node,text] of [[month,now.getMonth()+1+' 月'],[day,String(now.getDate())],[week,WEEKDAYS[now.getDay()]],[greeting,copy.greeting],[caption,copy.caption]])
   if(node.textContent!==text)node.textContent=text;
  openShow();
 }
 function mount(){
  const lanterns=decor('cwny-lanterns',header);
  for(const side of ['left','right'])for(const size of ['big','small'])create('i','cwny-lantern is-'+size+' is-'+side,lanterns);
  const mark=decor('cwny-mark',doc.querySelector('#cwn-rail .cwn-brand-label'));
  const sky=decor('cwny-sky');sheld.prepend(sky);create('i','cwny-roofs',sky);
  const calendar=decor('cwny-calendar'),greeting=create('span','cwny-greeting'),caption=decor('cwny-caption');
  const month=create('i','cwny-month',calendar),day=create('i','cwny-day',calendar),week=create('i','cwny-week',calendar);
  return {lanterns,mark,sky,calendar,greeting,caption,month,day,week,pop:decor('cwny-pop',doc.body)};
 }
 function clear(){
  quiet();greeted=false;
  if(active){dressPile(null);teachClawd(null);for(const n of Object.values(active))n.remove();active=null;}
  delete root.dataset.cwNewyear;delete root.dataset.cwNewyearClawd;
 }
 const stopLink=()=>{link?.remove();link=null;ready=false;};
 function apply(){
  if(!prefs.get('newyear')){clear();stopLink();return;}
  if(!link){
   const pending=doc.createElement('link');link=pending;pending.rel='stylesheet';
   pending.href=new URL('./newyear.css',import.meta.url).href;
   pending.addEventListener('load',()=>{if(link!==pending)return;ready=true;apply();},{once:true});
   pending.addEventListener('error',()=>{if(link===pending){stopLink();clear();win.toastr.warning('元旦主题未能加载。');}},{once:true});
   doc.head.append(pending);
  }
  if(!ready)return;
  active??=mount();
  if(root.dataset.cwNewyear!=='on')root.dataset.cwNewyear='on';
  const clawd=prefs.get('newyearClawd');
  if(root.dataset.cwNewyearClawd!==clawd)root.dataset.cwNewyearClawd=clawd;
  dressPile(dressed()?newYearDress:null);
  teachClawd(dressed()&&prefs.get('newyearFireworks')?trick:null);
  active.lanterns.hidden=active.mark.hidden=!prefs.get('newyearLanterns');
  if(!prefs.get('newyearFireworks'))quiet();
  paintWelcome();
 }
 const offWelcome=welcome.onPaint(state=>{welcomeState=state;if(active)lane.request('newyear-welcome',paintWelcome);});
 const offPrefs=prefs.subscribe(KEYS,apply);
 apply();
 return ()=>{offPrefs();offWelcome();unregisterPrefs();clear();stopLink();};
}
