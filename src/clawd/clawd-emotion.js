// Legacy A2 rules, evaluated on interaction instead of the old perpetual 200ms tick.
export function createClawdEmotion(now,rand=Math.random){
 let irritability=0,lastDecay=now(),throws=0,lastThrow=0,lockUntil=0,petUntil=0,lastPoke='';
 const pick=a=>a[Math.floor(rand()*a.length)];
 function refresh(){
   const t=now();
   if(lockUntil&&t>=lockUntil){lockUntil=0;irritability=0;lastDecay=t;}
   if(!lockUntil&&irritability){
     const n=Math.floor((t-lastDecay)/1000);
     if(n>0){irritability=Math.max(0,irritability-n);lastDecay+=n*1000;}
   }
   if(throws&&t-lastThrow>15000)throws=0;
   return t;
 }
 function angry(t){
   throws=0;
   const name=pick(['sulk','rage']);
   lockUntil=t+(name==='sulk'?3400:1500);
   return name;
 }
 return {
   locked(){refresh();return !!lockUntil;},
   poke(writing=false){
     const t=refresh();if(lockUntil)return null;
     if(!writing){lastDecay=t;irritability=Math.min(5,irritability+1);}
     const tier=writing?1:irritability;
     if(tier>=5)return angry(t);
     const pool=(tier>=3?['poke2','poke3','poke4']:['poke1','poke2','poke3','poke4']).filter(x=>x!==lastPoke);
     const name=lastPoke=pick(pool);
     return name==='poke1'&&rand()<.34?'poke1Shy':name;
   },
   pet(){
     const t=refresh();if(lockUntil||t<petUntil)return false;
     petUntil=t+2200;irritability=0;lastDecay=t;return true;
   },
   thrown(){
     const t=refresh();if(lockUntil)return;
     throws++;lastThrow=lastDecay=t;
     irritability=Math.min(5,irritability+(throws>=3?2:1));
   },
   landed(){const t=refresh();return throws>=5?angry(t):throws>=3?pick(['stomp','stompSlap']):null;},
   cancel(){if(lockUntil){lockUntil=0;lastDecay=now();}},
 };
}
