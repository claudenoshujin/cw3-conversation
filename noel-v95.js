// R9-I presentation only: the current CW3 navigation, compose, actions and data remain authoritative.
export function mountNoel(doc,{prefs}){
 const win=doc.defaultView,root=doc.documentElement,header=doc.querySelector('.cwn-header'),sheld=doc.getElementById('sheld');
 if(!header||!sheld)return ()=>{};
 const create=(name,cl,text)=>{const n=doc.createElement(name);n.className=cl;if(text)n.textContent=text;return n};
 const icon=(cls)=>{const n=create('span',cls);n.setAttribute('aria-hidden','true');return n};
 let link=null,active=null,ready=false;
 const stopLink=()=>{link?.remove();link=null;ready=false;};
 function clear(){
  if(active){for(const n of Object.values(active))n.remove();active=null}
  delete root.dataset.cwNoelIcons;delete root.dataset.cwNoelMid;delete root.dataset.cwNoel;delete root.dataset.cwNoelClawd;
 }
 function mount(){
  const led=icon('nv95-led-host'),snow=icon('nv95-snow'),holly=icon('nv95-holly');

  // R7 snow is stationary, not an animation. All twelve flecks belong to this decorative surface.
  const flakes=[[4,15,10],[7,21,5],[12,19,7],[6,26,12],[2,32,6],[8,69,8],[4,74,5],[5,32,9],[2,40,6],[9,45,11],[11,49,7],[4,56,7]];
  for(const [i,[x,y,size]] of flakes.entries()){
   const bit=create('i','');bit.style.setProperty(i<7?'right':'left',x+'%');bit.style.top=y+'%';bit.style.setProperty('--n179-size',size+'px');bit.style.setProperty('--drift',(25+i%6*3)+'s');bit.style.setProperty('--lead',-(i*7%31)+'s');snow.append(bit);
  }
  led.append(icon('v95-wire'));header.append(led);sheld.prepend(snow);
  doc.querySelector('#cwn-rail .cwn-brand-label')?.append(holly);
  return {led,snow,holly};
 }
 function apply(){
  if(!prefs.noel){clear();stopLink();return;}
  if(!link){
   const pending=doc.createElement('link');link=pending;pending.rel='stylesheet';
   pending.href=new URL('./noel-v95.css?v=r190-r9i',import.meta.url).href;
   pending.addEventListener('load',()=>{if(link!==pending)return;ready=true;apply();},{once:true});
   pending.addEventListener('error',()=>{if(link===pending){stopLink();clear();win.toastr?.warning?.('圣诞主题未能加载。');}},{once:true});
   doc.head.append(pending);
  }
  if(!ready)return;
  if(!active)active=mount();
  if(root.dataset.cwNoel!=='r9i')root.dataset.cwNoel='r9i';
  if(root.dataset.cwNoelClawd!==prefs.noelClawd)root.dataset.cwNoelClawd=prefs.noelClawd;
  if(active.led.dataset.noelLights!==prefs.noelLights)active.led.dataset.noelLights=prefs.noelLights;
  if(root.dataset.cwNoelMid!==prefs.noelMid)root.dataset.cwNoelMid=prefs.noelMid;
  root.toggleAttribute("data-cw-noel-icons",prefs.noelIcons);
  active.snow.dataset.drift=prefs.noelDrift;
  active.snow.hidden=!prefs.noelSnow;
 }
 doc.addEventListener('cw3:noel-settings',apply);
 apply();
 return ()=>{doc.removeEventListener('cw3:noel-settings',apply);clear();stopLink();};
}
