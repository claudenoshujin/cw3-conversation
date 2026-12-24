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
// 大小 Clawd 共用的下落时长，单位毫秒。
export const fallTime=(height,distance=0,extra=0)=>clamp(115+Math.sqrt(Math.max(0,height))*13+distance*.66+extra,135,580);
export function flightPath(p,velocity,bounds,clock,quiet=false,target=null){
 const vx=quiet?0:clamp(velocity.x,-1.2,1.2),vy=quiet?0:clamp(velocity.y,-1.15,1.15);
 const drift=Math.abs(vx)<.16?0:vx*110;
 const peak=clamp(p.x+drift,bounds.minX,bounds.maxX);
 const end=target===null?groundX(bounds,peak):clamp(target,bounds.minX,bounds.maxX),height=-p.y;
 const carries=target===null&&Math.abs(peak-p.x)>.5;
 const distance=carries?Math.abs(peak-p.x)+Math.abs(end-peak):Math.abs(end-p.x);
 const arch=quiet?0:clamp(Math.max(0,-vy)*51+(Math.abs(vx)>.22?9:0),0,58);
 const duration=fallTime(height,distance,arch*1.3);
 return {end,clock,duration,at(now){
   const t=clamp((now-clock)/duration,0,1);
   const phase=.49,u=clamp((t-phase)/(1-phase),0,1);
   const x=!carries?p.x+(end-p.x)*(t*t*(3-2*t)):t<phase?p.x+(peak-p.x)*(1-(1-t/phase)**2):peak+(end-peak)*(u*u*(3-2*u));
   return {x,
    y:clamp(p.y*(1-t*t)-arch*4*t*(1-t),bounds.minY,0),done:t===1};
 }};
}

