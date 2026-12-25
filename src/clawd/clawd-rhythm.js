/** Input and token events drive the rig. Never sample the chat on an animation frame. */
export function bindRhythm({win,textarea,flex,listen,port,active,writing,compose}){
 let previous=textarea.value,selection=0,composing=false,dip,lastKey=-Infinity;
 function commit(text){
   previous=textarea.value;
   if(!active()||!previous||!text)return;
   const mark=text.match(/[?？!！](?=[^?？!！]*$)/)?.[0];
   if(!compose(mark?/[!！]/.test(mark)?'wow':'tilt':'compose'))return;
   const now=win.performance.now();
   dip?.cancel();
   dip=flex.animate([{translate:'0 3px'},{translate:'0 0'}],{
     duration:Math.max(50,Math.min(100,(now-lastKey)*.6)),easing:'steps(1,end)'});
   lastKey=now;
 }
 listen(textarea,'compositionstart',()=>{composing=true;});
 listen(textarea,'compositionend',e=>{composing=false;commit(e.data);});
 listen(textarea,'beforeinput',()=>{if(!composing){previous=textarea.value;selection=textarea.selectionEnd-textarea.selectionStart;}});
 listen(textarea,'input',e=>{
   if(composing||e.isComposing)return;
   const changed=previous!==textarea.value;
   const length=textarea.value.length-previous.length+selection;selection=0;
   previous=textarea.value;
   if(!previous){compose('');return;}
   if(!changed||!e.inputType?.startsWith('insert')||e.inputType==='insertCompositionText')return;
   const end=textarea.selectionStart;
   commit(e.data??textarea.value.slice(Math.max(0,end-length),end));
 });
 let rate=1,at=0,changedAt=0,last=0,chars=0,quiet=0;
 function speed(next){
   if(rate===next)return;
   rate=next;changedAt=win.performance.now();
   for(const a of flex.parentElement.getAnimations({subtree:true})){
     if(/-(write|sitWrite)/.test(a.animationName))a.updatePlaybackRate(rate);
   }
 }
 function reset(){
   win.clearTimeout(quiet);dip?.cancel();
   rate=1;last=chars=0;at=changedAt=win.performance.now();
 }
 const off=port.subscribe(['STREAM_TOKEN_RECEIVED'],text=>{
   if(!writing()||!active()||typeof text!=='string')return;
   chars+=Math.max(0,text.length-last);last=text.length;
   const now=win.performance.now();
   if(now-at>=250){
     const cps=chars*1000/(now-at);
     if(now-changedAt>=800)speed(cps>=(rate===1.6?24:32)?1.6:cps>=(rate>=1?9:12)?1:.6);
     at=now;chars=0;
   }
   win.clearTimeout(quiet);quiet=win.setTimeout(()=>speed(.6),600);
 });
 return {reset,slow:()=>speed(.6),dispose(){off();reset();}};
}
