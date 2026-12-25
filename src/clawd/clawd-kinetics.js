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
const GRAVITY=.0024; // 像素每毫秒的平方
/** 按松手的位置和速度算自由落体：vy 是起跳速度，time 是落回 y=0 的毫秒数，x 是落点。 */
export function ballistics(p,velocity,minY=-Infinity){
 const vx=Math.abs(velocity.x)<.16?0:clamp(velocity.x,-2,2);
 // 横着甩也带一点上抛，贴着地面甩才飞得起来；不超过刚好碰到顶的速度。
 const lift=Math.min(Math.max(0,.16*Math.abs(vx)-Math.min(0,velocity.y)),1.4,Math.sqrt(2*GRAVITY*Math.max(0,p.y-minY)));
 const vy=lift<.16?0:-lift;
 const time=(-vy+Math.sqrt(Math.max(0,vy*vy-2*GRAVITY*p.y)))/GRAVITY;
 return {vy,time,x:p.x+vx*time};
}
/** 横向匀速、纵向匀加速的抛物线。落点会避开不能站的地方，或直接用 target。 */
export function flightPath(p,velocity,bounds,clock,quiet=false,target=null){
 const fly=ballistics(p,quiet?{x:0,y:0}:velocity,bounds.minY);
 const end=target===null?groundX(bounds,clamp(fly.x,bounds.minX,bounds.maxX)):clamp(target,bounds.minX,bounds.maxX);
 // 从低处挪到旁边时没有落差，按距离给出时间；重力随之反推，保证同时到达落点。
 const duration=Math.max(135,fly.time,Math.min(580,115+Math.abs(end-p.x)*.66));
 const gravity=-2*(p.y+fly.vy*duration)/duration**2;
 return {end,clock,duration,at(now){
   const t=clamp(now-clock,0,duration);
   return {x:p.x+(end-p.x)*t/duration,
    y:t===duration?0:clamp(p.y+fly.vy*t+gravity*t*t/2,bounds.minY,Math.max(0,p.y)),done:t===duration};
 }};
}
