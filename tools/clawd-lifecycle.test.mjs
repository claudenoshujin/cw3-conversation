import test from 'node:test';
import assert from 'node:assert/strict';
import {createAmbient} from '../src/clawd/clawd-ambient.js';
import {continuesClip,pickStickPair} from '../src/clawd/clawd.js';

async function withTime(run){
 let now=1000,seq=0;
 const originalNow=Date.now,originalRandom=Math.random,jobs=new Map();
 const win={setTimeout(fn,ms){const id=++seq;jobs.set(id,{fn,at:now+ms});return id;},clearTimeout(id){jobs.delete(id);}};
 async function advance(ms){
   const until=now+ms;
   for(;;){
     const job=[...jobs.entries()].sort((a,b)=>a[1].at-b[1].at)[0];
     if(!job||job[1].at>until)break;
     now=job[1].at;jobs.delete(job[0]);await job[1].fn();
   }
   now=until;
 }
 Date.now=()=>now;Math.random=()=>.5;
 try{await run({win,advance,now:()=>now,jobs});}
 finally{Date.now=originalNow;Math.random=originalRandom;}
}

test('2.0 Clawd idle starts at 18s and repeats after 22–36s without rescheduling drift',async()=>{
 await withTime(async({win,advance,now})=>{
   const played=[];let idle;
   idle=createAmbient({win,riders:()=>false,allowed:()=>true,load:async()=>true,canNeglect:()=>false,
     play(clip,ms){played.push([clip,now()]);idle.cancel();win.setTimeout(()=>idle.schedule(),ms);}});
   idle.schedule();await advance(3000);idle.schedule();await advance(14999);assert.equal(played.length,0);
   await advance(1);assert.equal(played.length,1);assert.equal(played[0][1],19000);
   await advance(28999);assert.equal(played.length,1);
   await advance(1);assert.equal(played.length,2);assert.equal(played[1][1],48000);
   assert.notEqual(played[1][0],played[0][0]);
 });
});

test('2.0 neglect starts without a prior poke, shares no sleep/idle deadline, and respects cooldown',async()=>{
 await withTime(async({win,advance,now})=>{
   const played=[];let eligible=true,idle;
   idle=createAmbient({win,riders:()=>false,allowed:()=>true,load:async()=>true,allowIdle:()=>false,canNeglect:()=>eligible,
     play(clip,ms){played.push([clip,now(),ms]);idle.cancel();win.setTimeout(()=>idle.schedule(),ms);}});
   idle.schedule();await advance(59999);assert.deepEqual(played,[]);
   await advance(1);assert.deepEqual(played,[['neglected',61000,6800]]);
   await advance(10000);idle.poke();await advance(60000);assert.equal(played.length,1);
   eligible=false;idle.schedule();await advance(200000);assert.equal(played.length,1);
   eligible=true;idle.schedule();await advance(1499);assert.equal(played.length,1);
   await advance(1);assert.equal(played.length,2);assert.equal(played[1][0],'neglected');
   assert.ok(played[1][1]-played[0][1]>=240000);
 });
});

test('a stale asynchronous ambient art load cannot play after the pointer cancels it',async()=>{
 await withTime(async({win,jobs})=>{
   let resolve,plays=0;const pending=new Promise(r=>resolve=r);
   const idle=createAmbient({win,riders:()=>false,allowed:()=>true,load:()=>pending,play:()=>plays++});
   idle.schedule();const job=[...jobs.values()][0];Date.now=()=>job.at;
   const loading=job.fn();idle.cancel();resolve(true);await loading;
   assert.equal(plays,0);
 });
});

test('legacy glowstick palette contains all 42 nonrepeating ordered color pairs',()=>{
 const pairs=new Set(),colors=new Set();
 for(let first=0;first<7;first++)for(let second=0;second<6;second++){
   let values=[(first+.5)/7,(second+.5)/6];
   const [a,b]=pickStickPair(()=>values.shift());assert.notEqual(a,b);
   colors.add(a);colors.add(b);pairs.add(a+b);
 }
 assert.equal(colors.size,7);assert.equal(pairs.size,42);
});

test('connected clips preserve orientation and props; interrupted clips do not',()=>{
 for(const [a,b] of [['write','sitWrite'],['sitWrite','done'],['writeHeld','doneHeld'],['grab','drag'],['grab','dragSwing'],['sleep','wake'],['tilt','untilt'],['peek','peekOut'],['compose','writeSend'],['writeSend','errorFall'],['errorFall','errorSlump']])
   assert.equal(continuesClip(a,b),true,a+' → '+b);
 for(const [a,b] of [['plant','press'],['butterfly','write'],['letter','pet'],['glowstick','grab'],['write','fly']])
   assert.equal(continuesClip(a,b),false,a+' → '+b);
});

