/** Follow only the owned final row. The short mobile settle window handles native layout rebounds, not user gestures. */
export function createTailLease({win,chat,port,lane,epoch,paintScroll}){
 let row=null, chatToken=null, scrollEpoch=0, height=0, lastTop=0, fullHeight=0, live=false;
 let settleUntil=0, settleBudget=0;
 const owns=()=>live&&epoch()===scrollEpoch&&row?.isConnected&&chatToken===port.chatToken();
 const isSettling=()=>owns()&&settleBudget>0&&win.performance.now()<settleUntil;
 function queuePin(rebound=false){
   const expected=row, expectedEpoch=scrollEpoch;
   lane.request('late-final-row',()=>{
     if(!owns()||expected!==row||expectedEpoch!==scrollEpoch||port.atLast()!==row)return;
     if(rebound){
       if(!isSettling()||chat.scrollHeight-chat.scrollTop-chat.clientHeight<=2)return;
       --settleBudget;
     }
     chat.scrollTo({top:chat.scrollHeight,behavior:'instant'});lastTop=chat.scrollTop;paintScroll();
   });
 }
 const size=new win.ResizeObserver(records=>{
   for(const r of records){
     if(!live||r.target!==row)continue;
     const now=r.contentRect.height;
     if(height===now)continue;
     const initial=height===0;
     height=now;
     if(!owns()||port.atLast()!==row){stop();return;}
     // ResizeObserver already has current layout. Align before the next paint,
     // without changing the observed row or waiting a second frame to scroll.
     // The existing passive scroll listener repaints controls after a move.
     if(initial){queuePin();continue;}
     const full=chat.scrollHeight;
     if(full-chat.clientHeight-chat.scrollTop>1){
       chat.scrollTo({top:full,behavior:'instant'});
       lastTop=chat.scrollTop;fullHeight=full;
     }
   }
 });
 function stop(){
   if(!live)return;
   size.disconnect();live=false;row=null;chatToken=null;height=0;settleUntil=0;settleBudget=0;
 }
 function hold(next,whenPinned,mobileTerminal=false){
   if(!next?.isConnected||!whenPinned){stop();return;}
   if(live&&row===next&&chatToken===port.chatToken()&&scrollEpoch===epoch())return;
   stop();row=next;chatToken=port.chatToken();scrollEpoch=epoch();lastTop=chat.scrollTop;fullHeight=chat.scrollHeight;live=true;
   if(mobileTerminal){settleUntil=win.performance.now()+1100;settleBudget=2;}
   size.observe(row);
 }
 function notice(top,bottom,newFullHeight){
   if(!live)return;
   if(isSettling()&&bottom>2)queuePin(true);
   else if(top<lastTop-8&&bottom>32&&Math.abs(newFullHeight-fullHeight)<3){stop();return;}
   lastTop=top;fullHeight=newFullHeight;
 }
 return {hold,stop,notice,isSettling};
}
