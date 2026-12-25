// 拖把手给列表换顺序，侧栏入口和扩展列表共用。行在页面上的位置就是结果，保存由调用方负责。
// 把手是带 cwn-sort-grip 类的按钮，直接放在行里。
const GRIP='.cwn-sort-grip';
// 移动超过这个距离才算拖动，否则当作点击。
const DRAG_START=4;
// 拖到离边缘这么近时自动滚动，越靠外越快。
const EDGE=48,MAX_STEP=14;
/**
 * groups(row) 返回这一行能放进去的分组；给了 scroller 才会自动滚动，head 是盖在它顶部的固定栏。
 * 返回的 moves(row) 是“上移/下移”菜单项，给不方便拖动的人用。
 */
export function mountDragSort({win,list,groups,commit,cancel,openMenu,closeMenu,scroller,head}){
 const rowsIn=group=>[...group.children].filter(n=>n.querySelector(GRIP));
 let drag=null,dragged=false;
 function place(){
  const {row,y}=drag,all=groups(row),group=all.findLast(g=>g.getBoundingClientRect().top<=y)??all[0];
  const before=rowsIn(group).find(n=>{const b=n.getBoundingClientRect();return n!==row&&y<b.top+b.height/2})??null;
  if(row.parentElement!==group||row.nextElementSibling!==before)group.insertBefore(row,before);
 }
 function follow(){
  if(!drag||!list.isConnected)return;
  const top=head.getBoundingClientRect().bottom+EDGE,bottom=scroller.getBoundingClientRect().bottom-EDGE;
  const over=Math.min(0,drag.y-top)+Math.max(0,drag.y-bottom);
  if(over){scroller.scrollTop+=Math.max(-MAX_STEP,Math.min(MAX_STEP,over/3));place()}
  win.requestAnimationFrame(follow);
 }
 list.addEventListener('click',e=>{
  const grip=e.target.closest(GRIP);
  // 拖完松手时，有的浏览器还会补一次点击；键盘触发的点击 detail 为 0。
  if(grip&&!(dragged&&e.detail))openMenu(grip,grip.parentElement);
 });
 list.addEventListener('pointerdown',e=>{
  const grip=e.target.closest(GRIP);dragged=false;
  drag=grip&&!e.button?{id:e.pointerId,from:e.clientY,y:e.clientY,row:grip.parentElement}:null;
 });
 list.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  // 没拖起来就在列表外松了手，收不到 pointerup。
  if(!e.buttons){drag=null;return}
  drag.y=e.clientY;
  if(!dragged){
   if(Math.abs(drag.y-drag.from)<DRAG_START)return;
   // 由列表接管指针：行会在拖动中换位置，换位会让它自己丢掉指针。
   dragged=true;closeMenu();list.setPointerCapture(e.pointerId);drag.row.toggleAttribute('data-cwn-dragging',true);
   if(scroller)win.requestAnimationFrame(follow);
  }
  place();
 });
 const drop=done=>e=>{
  if(drag?.id!==e.pointerId)return;
  drag.row.removeAttribute('data-cwn-dragging');drag=null;
  if(dragged)done();
 };
 list.addEventListener('pointerup',drop(commit));list.addEventListener('pointercancel',drop(cancel));
 return {moves(row){
  const group=row.parentElement,rows=rowsIn(group),at=rows.indexOf(row);
  const move=before=>{group.insertBefore(row,before);commit()};
  return [
   {icon:'up',label:'上移',keep:true,disabled:at<1,run:()=>move(rows[at-1])},
   {icon:'down',label:'下移',keep:true,disabled:at===rows.length-1,run:()=>move(rows[at+2]??null)},
  ];
 }};
}
