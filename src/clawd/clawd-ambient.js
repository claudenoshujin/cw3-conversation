const short={around:2100,spin:1200,lean:1900,hide:2900,tramp:1600,scratch:1300,crouch:1300,heart:1900,point:1500,facepalm:1900};
const quiet=['around','point','scratch','facepalm'];
// Relative frequency, cooldown in minutes and duration. Variants share a cooldown.
const long=[
 ['stretch',1,4,3200],['polish',3,4,9000],['walkLoop',6,1,0],['butterfly',1,10,9000],
 ['plant plantWilt',1,10,8400],['eat',.3,30,8400],['onFire',.5,15,3400],
 ['glowstick glowstickPump',.5,10,3000],['glowstick2 glowstick2Pump glowstick2Alt',.5,10,3000],
 ['rickroll',.3,5,5200],['siren',.25,15,2500],['sirenBlue',.25,15,2500],
];
// 两次动作之间的间隔（毫秒）；被打断后至少再等 soonest 才动。
const opening=5000,gap=()=>6000+Math.random()*6000,soonest=1500;
const pick=list=>list[Math.floor(Math.random()*list.length)];
export function createAmbient({win,allowed,load,play,walk,riders,trick=()=>null}){
 const cooldown=new Map();
 let timer=0,due=0,first=true,last='',ticket=0,neglect=Infinity;
 function cancel(){win.clearTimeout(timer);ticket++;}
 function schedule(){
   cancel();if(!allowed())return;
   const id=ticket;
   // 滚动和失焦会反复重排，沿用原定时间，否则永远轮不到。
   due||=Date.now()+(first?opening:gap());
   timer=win.setTimeout(async()=>{
     due=0;
     if(!allowed())return;
     first=false;
     const now=Date.now();
     let next=pick((riders()?quiet:Object.keys(short)).filter(x=>x!==last)),ms=short[next],group='ambient';
     if(now>=neglect&&!riders()){
       next='neglected';ms=6800;group='reaction';neglect=now+240000;
     }else if(!riders()&&Math.random()<.4){
       const extra=trick();
       const pool=(extra?[...long,extra]:long).filter(([key])=>!(cooldown.get(key)>now));
       const meal=[7,8,12,13,18,19].includes(new Date().getHours());
       const weight=([key,w])=>key==='eat'&&meal?3:w;
       let n=Math.random()*pool.reduce((sum,item)=>sum+weight(item),0);
       const item=pool.find(row=>(n-=weight(row))<0);
       if(item){
         const [key,,minutes,duration]=item;
         cooldown.set(key,now+minutes*60000);
         next=pick(key.split(' '));ms=duration;group='activity';
       }
     }
     const loaded=await load(group);
     if(id!==ticket||!allowed())return;
     if(!loaded||riders()&&!quiet.includes(next))return schedule();
     last=next;
     if(next==='walkLoop'){if(!walk())schedule();}
     else play(next,ms);
   },Math.max(soonest,due-Date.now()));
 }
 return {schedule,cancel,poke(){neglect=Date.now()+60000;}};
}
