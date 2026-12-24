/** Follow only the owned final row. The short mobile settle window handles native layout rebounds, not user gestures. */
export function createTailLease({win,chat,port,lane,epoch,paintScroll}){
 let row=null, scrollEpoch=0, height=0, lastTop=0, fullHeight=0;
 let settleUntil=0, settleBudget=0;
 const owns=()=>row?.isConnected&&epoch()===scrollEpoch;
 const isSettling=()=>owns()&&settleBudget>0&&win.performance.now()<settleUntil;
 function queuePin(rebound=false){
   lane.request('late-final-row',()=>{
     if(!owns()||port.atLast()!==row)return;
     if(rebound){
       if(!isSettling()||chat.scrollHeight-chat.scrollTop-chat.clientHeight<=2)return;
       --settleBudget;
     }
     chat.scrollTo({top:chat.scrollHeight,behavior:'instant'});lastTop=chat.scrollTop;paintScroll();
   });
 }
 const size=new win.ResizeObserver(([record])=>{
   const now=record.contentRect.height;
   if(height===now)return;
   const initial=height===0;
   height=now;
   if(!owns()||port.atLast()!==row){stop();return;}
   // ResizeObserver already has current layout. Align before the next paint,
   // without changing the observed row or waiting a second frame to scroll.
   // The existing passive scroll listener repaints controls after a move.
   if(initial){queuePin();return;}
   const full=chat.scrollHeight;
   if(full-chat.clientHeight-chat.scrollTop>1){
     chat.scrollTo({top:full,behavior:'instant'});
     lastTop=chat.scrollTop;fullHeight=full;
   }
 });
 function stop(){size.disconnect();row=null;height=0;settleBudget=0;}
 function hold(next,whenPinned,mobileTerminal=false){
   if(!next||!whenPinned){stop();return;}
   if(row===next&&scrollEpoch===epoch())return;
   stop();row=next;scrollEpoch=epoch();lastTop=chat.scrollTop;fullHeight=chat.scrollHeight;
   if(mobileTerminal){settleUntil=win.performance.now()+1100;settleBudget=2;}
   size.observe(row);
 }
 function notice(top,bottom,newFullHeight){
   if(!row)return;
   if(isSettling()&&bottom>2)queuePin(true);
   else if(top<lastTop-8&&bottom>32&&Math.abs(newFullHeight-fullHeight)<3){stop();return;}
   lastTop=top;fullHeight=newFullHeight;
 }
 return {hold,stop,notice,isSettling};
}
