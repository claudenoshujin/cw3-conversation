// Same 4.4s stepped idle cycle as clr-blink. There is no per-frame callback.
// The clock remains anchored if a task runs late; never replay stale phases.
const period=4400,shut=4000,wide=4100,half=4200,reopen=4300;
export function createIdleBlink({win,eye,allowed}){
 let start=null,timer=0,frame='';
 function paint(next){
   if(frame===next)return;
   frame=next;
   if(next)eye.dataset.cwnIdleEye=next;else delete eye.dataset.cwnIdleEye;
 }
 function stop(){
   if(timer)win.clearTimeout(timer);
   timer=0;start=null;paint('');
 }
 function tick(){
   timer=0;
   if(start===null||!allowed()){stop();return;}
   const t=(win.performance.now()-start)%period;
   const next=t<shut?shut:t<wide?wide:t<half?half:t<reopen?reopen:period+shut;
   paint(t<shut||t>=reopen?'':t<wide||t>=half?'closed':'wide');
   timer=win.setTimeout(tick,Math.max(1,Math.ceil(next-t)));
 }
 return {
   update(){
     if(!allowed()){stop();return;}
     if(start!==null)return;
     start=win.performance.now();
     timer=win.setTimeout(tick,shut);
   },
   stop,
 };
}
