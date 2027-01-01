// 放一朵烟花：先升起一小段光迹，再绽开、下坠、淡出。颜色和形状在 newyear.css，这里只管时间和收尾。
const LIFE=1650;
// 三层各一段动画，只动 transform 和 opacity，交给合成线程跑。
const LAYERS={
 trail:[
  {transform:'translateY(260%)',opacity:0},
  {opacity:.9,offset:.1},
  {transform:'translateY(0)',opacity:0,offset:.26},
  {transform:'translateY(0)',opacity:0},
 ],
 rays:[
  {transform:'scale(.05)',opacity:0,offset:0},
  {transform:'scale(.05)',opacity:1,offset:.23,easing:'cubic-bezier(.1,.75,.25,1)'},
  {transform:'scale(.95)',opacity:.85,offset:.6,easing:'ease-in'},
  {transform:'translateY(5%) scale(1)',opacity:0,offset:.9},
  {transform:'translateY(5%) scale(1)',opacity:0},
 ],
 stars:[
  {transform:'scale(.05)',opacity:0,offset:0},
  {transform:'scale(.05)',opacity:1,offset:.23,easing:'cubic-bezier(.1,.75,.25,1)'},
  {transform:'scale(1)',opacity:1,offset:.66,easing:'ease-in'},
  {transform:'translateY(8%) scale(1.03)',opacity:0},
 ],
};

/** 在 host 的 (x, y) 处放一朵直径约 size 的烟花，播完移除并调用一次 done；返回的 stop 立即移除，不调用 done。 */
export function launchFirework(host,{x,y,size,tone,done}){
 const doc=host.ownerDocument,win=doc.defaultView,burst=doc.createElement('span');
 burst.className='cwny-firework';burst.dataset.tone=tone;
 burst.style.left=x;burst.style.top=y;
 burst.style.width='min('+size+'px,52vw)'; // 手机上按屏宽收小，不盖满半屏
 for(const [name,frames] of Object.entries(LAYERS)){
  const layer=doc.createElement('i');layer.className='is-'+name;burst.append(layer);
  layer.animate?.(frames,{duration:LIFE,fill:'both'});
 }
 host.append(burst);
 const timer=win.setTimeout(()=>{burst.remove();done?.();},LIFE);
 return ()=>{win.clearTimeout(timer);burst.remove();};
}
