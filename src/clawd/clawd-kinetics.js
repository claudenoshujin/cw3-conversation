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
export function throwDrift(speed){const v=clamp(speed,-1.2,1.2);return Math.abs(v)<.16?0:v*110;}
export function flightPath(p,velocity,bounds,clock,quiet=false,target=null){
 const vx=quiet?0:clamp(velocity.x,-1.2,1.2),vy=quiet?0:clamp(velocity.y,-1.15,1.15);
 const peak=clamp(p.x+throwDrift(vx),bounds.minX,bounds.maxX);
 const end=target===null?groundX(bounds,peak):clamp(target,bounds.minX,bounds.maxX),height=-p.y;
 const carries=target===null&&Math.abs(peak-p.x)>.5;
 const distance=carries?Math.abs(peak-p.x)+Math.abs(end-peak):Math.abs(end-p.x);
 const arch=quiet?0:clamp(Math.max(0,-vy)*51+(Math.abs(vx)>.22?9:0),0,58);
 const duration=clamp(115+Math.sqrt(Math.max(0,height))*13+distance*.66+arch*1.3,135,580);
 return {end,clock,duration,at(now){
   const t=clamp((now-clock)/duration,0,1);
   const phase=.49,u=clamp((t-phase)/(1-phase),0,1);
   const x=!carries?p.x+(end-p.x)*(t*t*(3-2*t)):t<phase?p.x+(peak-p.x)*(1-(1-t/phase)**2):peak+(end-peak)*(u*u*(3-2*u));
   return {x,
    y:clamp(p.y*(1-t*t)-arch*4*t*(1-t),bounds.minY,Math.max(0,p.y)),done:t===1};
 }};
}

