// Local composer coordinates. No DOM dependency or work outside one gesture.
export const clamp=(n,low,high)=>Math.max(low,Math.min(high,n));
export function clawdLimits({body,pose,frame,form,viewport,header,rail,qr=[],companions=[]}){
 const bx=body.left-pose.x,by=body.top-pose.y,w=body.width,h=body.height;
 const left=Math.max(frame.left,viewport.left,rail?.right??-Infinity)+6;
 const right=Math.min(frame.right,viewport.right)-6;
 const top=Math.max(viewport.top,header?.bottom??-Infinity)+16;
 const minX=Math.min(0,left-bx),maxX=Math.max(minX,right-w-bx);
 const airMinX=left+ w<=right?left-bx:minX;
 const minY=Math.min(0,top-by);
 const groundBottom=by+h;
 let a=clamp(form.left+5-bx,airMinX,maxX),b=clamp(form.right-5-w-bx,a,maxX);
 const strips=qr.filter(r=>r.width>0&&r.height>0&&r.top<groundBottom&&r.bottom>by-10)
  .map(r=>[r.left-w-bx-4,r.right-bx+4]);
 function avoid(segments,cuts){
   let free=segments;
   for(const [l,r] of cuts)free=free.flatMap(([x,y])=>{
     if(r<=x||l>=y)return [[x,y]];
     return [[x,Math.min(y,l)],[Math.max(x,r),y]].filter(([lo,hi])=>hi>=lo);
   });
   return free;
 }
 const noQr=avoid([[a,b]],strips);
 const low=companions.filter(r=>r.top<groundBottom&&r.bottom>by-10).map(r=>[r.left-w-bx-3,r.right-bx+3]);
 const all=avoid(noQr.length?noQr:[[a,b]],low);
 return {minX:airMinX,maxX,minY,ground:all.length?all:noQr.length?noQr:[[a,b]]};
}
export function groundX(bounds,x){
 let pick=0,gap=Infinity;
 for(const [a,b] of bounds.ground){const v=clamp(x,a,b),d=Math.abs(x-v);if(d<gap){pick=v;gap=d;}}
 return pick;
}
// 只留最近 100 毫秒的轨迹点，用来算松手那一刻的速度。
export function trackPoint(samples,point){
 samples.push(point);while(samples.length>2&&point.at-samples[0].at>100)samples.shift();
}
// 松手前停住超过 85 毫秒就算放下，不算甩。速度单位是像素每毫秒，向上为负。
export function throwSpeed(samples,at){
 const last=samples.at(-1),first=samples[0];
 if(!last||!(at-last.at<=85))return {x:0,y:0};
 const dt=Math.max(22,last.at-first.at);
 return {x:(last.x-first.x)/dt,y:(last.y-first.y)/dt};
}
/** 按住期间让页面里的 iframe 不接鼠标：角色卡的状态栏会抢走指针，拖到上面就断。样式在 base-shell.css。 */
export const holdPointer=(doc,on)=>doc.documentElement.toggleAttribute('data-cwn-clawd-held',on);
const GRAVITY=0.0024; // 像素每毫秒的平方 (px/ms²)
const MAX_VX=2.2;
const MAX_VY=1.55;
const WALL_BOUNCE=0.58;
const CEIL_BOUNCE=0.45;
const GROUND_BOUNCE=0.40;
const GROUND_DAMP=0.72;
const MAX_BOUNCES=2;
const MIN_BOUNCE_VY=0.34;
const STATIC_BOUNCE_VY=0.5;
const STATIC_GROUND_BOUNCE=0.28;
const MAX_SEGMENTS=10;
const MAX_DURATION=1650;
const SKID_MIN_VX=0.12;
const ZERO_VEL={x:0,y:0};
const EPS=1e-9;
const TIE_EPS=1e-7;
const cleanZero=n=>(n===0?0:n);
/** 抓取拖动时的自然钟摆倾角（度，[-28, 28]）：按手部水平速度平滑逼近，静止时趋近 0。 */
export function dragTilt(vx,prev=0,dt=16){
 const v=Number.isFinite(vx)?vx:0;
 const p=Number.isFinite(prev)?prev:0;
 const step=Number.isFinite(dt)?Math.max(1,dt):16;
 const target=clamp(-v*18,-28,28);
 const alpha=1-Math.exp(-step/45);
 return cleanZero(clamp(p+(target-p)*alpha,-28,28));
}
/** 按松手的位置和速度算自由落体：vy 是起跳速度，time 是落回 y=0 的毫秒数，x 是落点。 */
export function ballistics(p,velocity,minY=-Infinity){
 const vel=velocity&&typeof velocity==='object'?velocity:ZERO_VEL;
 const vx=Math.abs(vel.x)<0.16?0:clamp(vel.x,-MAX_VX,MAX_VX);
 // 横着甩也带一点上抛，贴着地面甩才飞得起来；不超过刚好碰到顶的速度。
 const lift=Math.min(Math.max(0,0.18*Math.abs(vx)-Math.min(0,vel.y)),MAX_VY,Math.sqrt(2*GRAVITY*Math.max(0,p.y-minY)));
 const vy=lift<0.16?0:-lift;
 const time=(-vy+Math.sqrt(Math.max(0,vy*vy-2*GRAVITY*p.y)))/GRAVITY;
 return {vy:cleanZero(vy),time:cleanZero(time),x:cleanZero(p.x+vx*time)};
}
function singleArc(startX,startY,vel,bounds,clock,quiet,target,minX,maxX,minY){
 const fly=ballistics({x:startX,y:startY},quiet?ZERO_VEL:vel,minY);
 const end=cleanZero(target===null?clamp(groundX(bounds,startX),minX,maxX):clamp(target,minX,maxX));
 // 从低处挪到旁边时没有落差，按距离给出时间；重力随之反推，保证同时到达落点。
 const duration=Math.min(MAX_DURATION,Math.max(135,fly.time,Math.min(580,115+Math.abs(end-startX)*0.66)));
 const H=Math.max(0,startY-minY),S=Math.max(0,-startY);
 const maxUp=duration>0?(2*(H+Math.sqrt(H*H+H*S)))/duration:0;
 const vy0=Math.max(fly.vy,-maxUp);
 const gravity=duration>0?(-2*(startY+vy0*duration))/(duration*duration):0;
 const vxConst=duration>0?(end-startX)/duration:0;
 const impactSpeed=cleanZero(Math.max(0,vy0+gravity*duration));
 return {
   end,clock,duration,bounces:0,wallHits:0,ceilHits:0,events:[],impactSpeed,
   at(now){
     if(duration<=0||!(now<clock+duration))return {x:end,y:0,vx:0,vy:0,skidding:false,done:true};
     const t=Math.max(0,now-clock);
     return {
       x:cleanZero(clamp(startX+vxConst*t,minX,maxX)),
       y:cleanZero(clamp(startY+vy0*t+0.5*gravity*t*t,minY,0)),
       vx:cleanZero(vxConst),
       vy:cleanZero(vy0+gravity*t),
       skidding:false,
       done:false,
     };
   },
 };
}
/** 精确解析分段抛物线运动引擎：支持撞墙/撞顶/落地弹跳、贴地刹车微滑与禁区收敛。 */
export function flightPath(p,velocity,bounds,clock,quiet=false,target=null,options={}){
 const opts=options&&typeof options==='object'?options:{};
 const vel=velocity&&typeof velocity==='object'?{x:Number(velocity.x)||0,y:Number(velocity.y)||0}:ZERO_VEL;
 const minX=bounds.minX,maxX=Math.max(minX,bounds.maxX),minY=Math.min(0,bounds.minY);
 const startX=clamp(p.x,minX,maxX),startY=clamp(p.y,minY,0);
 if(quiet===true||target!==null||opts.bounce===false){
   return singleArc(startX,startY,vel,bounds,clock,quiet===true,target,minX,maxX,minY);
 }
 let x=startX,y=startY;
 let vx=maxX-minX<=1e-6||Math.abs(vel.x)<0.16?0:clamp(vel.x,-MAX_VX,MAX_VX);
 const lift=Math.min(Math.max(0,0.18*Math.abs(vx)-Math.min(0,vel.y)),MAX_VY);
 let vy=-minY<=1e-6||lift<0.16?0:-lift;
 const hasForbidden=!(bounds.ground?.length===1&&bounds.ground[0][0]<=minX+0.5&&bounds.ground[0][1]>=maxX-0.5);
 const airLimit=hasForbidden?MAX_DURATION-140:MAX_DURATION;
 const segments=[],events=[];
 let t0=0,bounces=0,wallHits=0,ceilHits=0,impactSpeed=0;
 const maxIter=MAX_SEGMENTS+6;
 for(let iter=0;iter<maxIter&&segments.length<MAX_SEGMENTS&&t0<airLimit-TIE_EPS;iter++){
   const rem=airLimit-t0;
   const dtLeft=vx<0?(minX-x)/vx:Infinity;
   const dtRight=vx>0?(maxX-x)/vx:Infinity;
   let dtCeil=Infinity;
   if(vy<0&&-minY>1e-6){
     if(y<=minY+EPS){dtCeil=0;}
     else{
       const dc=vy*vy-2*GRAVITY*(y-minY);
       if(dc>1e-12)dtCeil=(2*(y-minY))/(-vy+Math.sqrt(dc));
     }
   }
   let dtGround=Infinity;
   if(y<-EPS){
     const dg=vy*vy-2*GRAVITY*y;
     dtGround=vy>0?(-2*y)/(vy+Math.sqrt(dg)):(-vy+Math.sqrt(dg))/GRAVITY;
   }else if(vy<0){
     dtGround=(-2*vy)/GRAVITY;
   }else{
     dtGround=0;
   }
   const dtEvent=Math.min(dtLeft,dtRight,dtCeil,dtGround);
   // 时长不足以到达下一撞击事件，或在最后一段仍未触地：交由下方兜底平滑着陆，绝不半空截断。
   if(dtEvent>rem+TIE_EPS)break;
   if(segments.length===MAX_SEGMENTS-1&&dtGround>dtEvent+TIE_EPS&&dtEvent>EPS)break;
   const dt=Math.max(0,dtEvent);
   const nextX=clamp(x+vx*dt,minX,maxX);
   const nextY=clamp(y+vy*dt+0.5*GRAVITY*dt*dt,minY,0);
   // 临近总时长上限的半空撞墙/撞顶不再展开，留足余量给下方兜底平滑落地。
   if(dtGround>dtEvent+TIE_EPS&&nextY<-1&&rem-dt<Math.min(240,Math.max(80,-nextY*0.45)))break;
   const nextVy=vy+GRAVITY*dt;
   if(dt>EPS){
     segments.push({t0,t1:t0+dt,x0:x,y0:y,vx,vy,ax:0,g:GRAVITY,skidding:false});
     t0+=dt;
   }
   x=nextX;y=nextY;vy=nextVy;
   const hitLeft=dtLeft<=dtEvent+TIE_EPS&&vx<0;
   const hitRight=dtRight<=dtEvent+TIE_EPS&&vx>0;
   const hitCeil=dtCeil<=dtEvent+TIE_EPS&&vy<0;
   const hitGround=dtGround<=dtEvent+TIE_EPS;
   if(hitLeft){
     const oldVx=vx;
     x=minX;wallHits++;
     events.push({t:cleanZero(t0),kind:'wall',x:cleanZero(minX),y:cleanZero(y),speed:cleanZero(Math.abs(oldVx)),side:-1});
     vx=-oldVx*WALL_BOUNCE;
     if(Math.abs(vx)<0.06)vx=0;
   }else if(hitRight){
     const oldVx=vx;
     x=maxX;wallHits++;
     events.push({t:cleanZero(t0),kind:'wall',x:cleanZero(maxX),y:cleanZero(y),speed:cleanZero(Math.abs(oldVx)),side:1});
     vx=-oldVx*WALL_BOUNCE;
     if(Math.abs(vx)<0.06)vx=0;
   }
   if(hitCeil){
     const oldVy=vy;
     y=minY;ceilHits++;
     events.push({t:cleanZero(t0),kind:'ceil',x:cleanZero(x),y:cleanZero(minY),speed:cleanZero(Math.abs(oldVy))});
     vy=-oldVy*CEIL_BOUNCE;
     vx*=0.9;
   }
   if(hitGround){
     y=0;
     const oldVy=Math.max(0,vy);
     if(dt>EPS||oldVy>1e-6){
       impactSpeed=Math.max(impactSpeed,oldVy);
       events.push({t:cleanZero(t0),kind:'ground',x:cleanZero(x),y:0,speed:cleanZero(oldVy)});
     }
     let nextBounceVy=0;
     if(vx===0){
       if(oldVy>=STATIC_BOUNCE_VY&&bounces<1)nextBounceVy=-oldVy*STATIC_GROUND_BOUNCE;
     }else if(oldVy>=MIN_BOUNCE_VY&&bounces<MAX_BOUNCES){
       nextBounceVy=-oldVy*GROUND_BOUNCE;
     }
     const bounceTime=nextBounceVy<0?(-2*nextBounceVy)/GRAVITY:0;
     if(nextBounceVy<0&&t0+bounceTime<=airLimit&&segments.length<MAX_SEGMENTS-1){
       vy=nextBounceVy;
       if(vx!==0)vx*=GROUND_DAMP;
       bounces++;
     }else{
       vy=0;
       break;
     }
   }
 }
 // 若因极端窄屏或超大视口仍在半空，补一段重力修正着陆弧，保证不瞬移且不越界。
 if(y<-1e-6){
   const dg=vy*vy-2*GRAVITY*y;
   const freeFall=vy>0?(-2*y)/(vy+Math.sqrt(dg)):(-vy+Math.sqrt(dg))/GRAVITY;
   const remBudget=Math.max(0,MAX_DURATION-t0);
   const landMs=Math.min(remBudget,freeFall);
   const landX=clamp(groundX(bounds,clamp(x+vx*landMs,minX,maxX)),minX,maxX);
   if(landMs>EPS){
     const H=Math.max(0,y-minY),S=Math.max(0,-y);
     const maxUp=(2*(H+Math.sqrt(H*H+H*S)))/landMs;
     const vyFit=Math.max(vy,-maxUp);
     const gFit=(-2*(y+vyFit*landMs))/(landMs*landMs);
     const vxFit=(landX-x)/landMs;
     const endVy=Math.max(0,vyFit+gFit*landMs);
     segments.push({t0,t1:t0+landMs,x0:x,y0:y,vx:vxFit,vy:vyFit,ax:0,g:gFit,skidding:false});
     t0+=landMs;
     x=landX;y=0;vx=0;vy=0;
     impactSpeed=Math.max(impactSpeed,endVy);
     events.push({t:cleanZero(t0),kind:'ground',x:cleanZero(landX),y:0,speed:cleanZero(endVy)});
   }else{
     y=0;vx=0;vy=0;
   }
 }
 // 弹跳结束后若有残余水平速度，追加匀减速贴地刹车微滑段。
 let stopX=clamp(x,minX,maxX);
 if(Math.abs(vx)>=SKID_MIN_VX&&t0<MAX_DURATION-40){
   const dir=Math.sign(vx);
   const idealMs=clamp(Math.abs(vx)*220,80,210);
   const rawX=stopX+0.5*vx*idealMs;
   const clampedX=clamp(rawX,minX,maxX);
   const snappedX=clamp(groundX(bounds,clampedX),minX,maxX);
   const rawDist=Math.abs(clampedX-stopX);
   const snapDelta=(snappedX-stopX)*dir;
   let skidEnd=null;
   if(snapDelta>0.5){
     if(snapDelta<=rawDist+Math.max(4,rawDist*0.25))skidEnd=snappedX;
     else if(rawDist>0.5)skidEnd=clampedX;
   }
   if(skidEnd!==null){
     const dist=skidEnd-stopX;
     const needsHop=Math.abs(clamp(groundX(bounds,skidEnd),minX,maxX)-skidEnd)>0.5;
     const availMs=MAX_DURATION-t0-(needsHop?130:0);
     if(availMs>=40){
       const naturalMs=(2*Math.abs(dist))/Math.abs(vx);
       const skidMs=Math.min(availMs,clamp(naturalMs,80,210));
       const v0=(2*dist)/skidMs;
       const ax=-v0/skidMs;
       events.push({t:cleanZero(t0),kind:'skid',x:cleanZero(stopX),y:0,speed:cleanZero(Math.abs(vx)),dir});
       segments.push({t0,t1:t0+skidMs,x0:stopX,y0:0,vx:v0,vy:0,ax,g:0,skidding:true});
       t0+=skidMs;
       stopX=skidEnd;
     }
   }
 }
 // 最终落点修正：若落在 QR 按钮或禁区，追加一段平滑小跳收敛到合法地面。
 const end=cleanZero(clamp(groundX(bounds,clamp(stopX,minX,maxX)),minX,maxX));
 const gap=end-stopX;
 if(Math.abs(gap)>0.5){
   const maxHop=Math.max(0,MAX_DURATION-t0);
   const desiredHop=clamp(130+Math.abs(gap)*0.9,130,260);
   const hopDur=maxHop>=130?Math.min(desiredHop,maxHop):maxHop;
   if(hopDur>EPS){
     const hopH=Math.min(Math.max(0,-minY),clamp(8+Math.abs(gap)*0.14,8,28));
     const vxHop=gap/hopDur;
     const vyHop=(-4*hopH)/hopDur;
     const gHop=(8*hopH)/(hopDur*hopDur);
     segments.push({t0,t1:t0+hopDur,x0:stopX,y0:0,vx:vxHop,vy:vyHop,ax:0,g:gHop,skidding:false});
     t0+=hopDur;
   }
 }
 const duration=cleanZero(t0);
 return {
   end,clock,duration,bounces,wallHits,ceilHits,events,impactSpeed:cleanZero(impactSpeed),
   at(now){
     if(duration<=0||!(now<clock+duration))return {x:end,y:0,vx:0,vy:0,skidding:false,done:true};
     const t=Math.max(0,now-clock);
     let seg=segments[segments.length-1];
     for(let i=0;i<segments.length;i++){
       if(t<segments[i].t1){seg=segments[i];break;}
     }
     const dt=t-seg.t0;
     return {
       x:cleanZero(clamp(seg.x0+seg.vx*dt+0.5*seg.ax*dt*dt,minX,maxX)),
       y:cleanZero(clamp(seg.y0+seg.vy*dt+0.5*seg.g*dt*dt,minY,0)),
       vx:cleanZero(seg.vx+seg.ax*dt),
       vy:cleanZero(seg.vy+seg.g*dt),
       skidding:Boolean(seg.skidding),
       done:false,
     };
   },
 };
}
