const short={around:2100,spin:1200,lean:1900,hide:2900,tramp:1600,scratch:1300,crouch:1300,heart:1900,point:1500,facepalm:1900};
const quiet=['around','point','scratch','facepalm'];
// Relative frequency, cooldown in minutes and duration. Variants share a cooldown.
const long=[
 ['polish',3,4,9000],['walkLoop',3,2,0],['butterfly',1,10,9000],
 ['plant plantWilt',1,10,8400],['eat',.3,30,8400],['onFire',.5,15,3400],
 ['glowstick glowstickPump',.5,10,3000],['glowstick2 glowstick2Pump glowstick2Alt',.5,10,3000],
 ['rickroll',.3,5,5200],['siren',.25,15,2500],['sirenBlue',.25,15,2500],
];
// 两次动作之间的间隔（毫秒）；被打断后至少再等 soonest 才动。
const opening=18000,gap=()=>22000+Math.round(Math.random()*14000),soonest=1500;
const pick=list=>list[Math.floor(Math.random()*list.length)];
export function createAmbient({win,allowed,load,play,walk,riders,canNeglect=()=>true,allowIdle=()=>true}){
 const cooldown=new Map();
 let timer=0,due=0,first=true,last='',ticket=0,neglect=Date.now()+60000,nextNeglect=0;
 const neglectDue=()=>Math.max(neglect,nextNeglect);
 function cancel(){win.clearTimeout(timer);ticket++;}
 function schedule(){
   cancel();if(!allowed())return;
   const id=ticket;
   // 滚动和失焦会反复重排，沿用原定时间，否则永远轮不到。
   due||=Date.now()+(first?opening:gap());
   const neglectEligible=canNeglect()&&!riders(),idleEligible=allowIdle();
   if(!neglectEligible&&!idleEligible)return;
   timer=win.setTimeout(async()=>{
     if(id!==ticket||!allowed())return;
     const now=Date.now();
     const isNeglected=now>=neglectDue()&&canNeglect()&&!riders();
     if(!isNeglected&&(!allowIdle()||now<due))return schedule();
     const normalDue=due;
     let next=pick((riders()?quiet:Object.keys(short)).filter(x=>x!==last)),ms=short[next],group='ambient',choice=null;
     if(isNeglected){
       next='neglected';ms=6800;group='reaction';
     }else if(!riders()&&Math.random()<.3){
       const pool=long.filter(([key])=>!(cooldown.get(key)>now));
       const date=new Date(now),minute=date.getHours()*60+date.getMinutes();
       const meal=minute>=690&&minute<=780||minute>=1050&&minute<=1170;
       const weight=([key,w])=>key==='eat'&&meal?3:w;
       let n=Math.random()*pool.reduce((sum,item)=>sum+weight(item),0);
       const item=pool.find(row=>(n-=weight(row))<0);
       if(item){
         const [key,,minutes,duration]=item;
         next=pick(key.split(' '));ms=duration;group='activity';
         // Cool only a clip that actually starts, including interrupted CSS loads.
         choice=[key,minutes];
       }
     }
     const loaded=await load(group);
     if(id!==ticket||!allowed())return;
     if(!loaded||riders()&&!quiet.includes(next)||(isNeglected?!canNeglect():!allowIdle()))return schedule();
     if(isNeglected){nextNeglect=now+240000;due=normalDue;}
     else{
       first=false;due=now+gap()+(group==='activity'?ms:0);
       if(choice)cooldown.set(choice[0],now+choice[1]*60000);
     }
     last=next;
     if(next==='walkLoop'){if(!walk())schedule();else due=0;}
     else play(next,ms);
   },Math.max(soonest,Math.min(idleEligible?due:Infinity,neglectEligible?neglectDue():Infinity)-Date.now()));
 }
 return {schedule,cancel,poke(){neglect=Date.now()+60000;schedule();}};
}
