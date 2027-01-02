/** 跳转后守住目标楼层：状态栏等内容晚于跳转才长高时重新对齐，直到页面被别的滚动移走。 */
const TOP_GAP=20;
export function createRowHold({win,chat}){
 let row=null, top=0, height=0, anchoring='', gap=TOP_GAP;
 // 酒馆可能刚在同一帧里滚走（如发送新消息），先认出来，不抢回去。
 const size=new win.ResizeObserver(()=>{notice();align();});
 function align(){
   if(!row)return;
   if(!row.isConnected){stop();return;}
   const drift=row.getBoundingClientRect().top-chat.getBoundingClientRect().top-gap;
   if(drift)chat.scrollTop+=drift;
   top=chat.scrollTop;height=chat.scrollHeight;
 }
 function stop(){
   if(!row)return;
   size.disconnect();row=null;chat.style.overflowAnchor=anchoring;
 }
 function hold(next,offset=TOP_GAP){
   stop();row=next;gap=offset;
   // 浏览器自带的滚动锚定可能选中上一楼，和这里互相拉扯；守住期间由这里负责。
   anchoring=chat.style.overflowAnchor;chat.style.overflowAnchor='none';
   align();
   for(const node of chat.children)size.observe(node);
 }
 /** 滚轮停在 iframe 上时外层收不到手势，只能从位置变化认出来；内容变矮造成的位移不算。 */
 function notice(){
   if(row&&Math.abs(chat.scrollTop-top)>1&&chat.scrollHeight>=height)stop();
 }
 return {hold,stop,notice};
}
