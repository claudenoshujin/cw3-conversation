import {COLOR_LIST,colorOK} from '../core/prefs.js';
// Native state and component-local settings are deliberately separate. Controls
// are built only while Extensions is visible, not when messages are streamed.
export function mountLocalSettings({doc,panel,prefs}){
 const win=doc.defaultView,life=new AbortController(),signal=life.signal;
 const el=(p,tag,c='',label)=>{const n=doc.createElement(tag);if(c)n.className=c;if(label!=null)n.textContent=label;p.append(n);return n};
 const wrap=el(panel,'details','cwn-local-settings');panel.prepend(wrap);
 el(wrap,'summary','','Claude Web');const body=el(wrap,'div','c87-settings');
 const buttons=(p,label,fn)=>{const b=el(p,'button','c87-button',label);b.type='button';b.addEventListener('click',fn,{signal});return b};
 function toggle(p,k,label,value,fn){
   const row=el(p,'label','c87-field',label),n=el(row,'input');n.type='checkbox';n.role='switch';n.checked=value;n.setAttribute('aria-label',label);n.dataset.pref=k;
   n.addEventListener('change',()=>{fn(n.checked);sync()},{signal});return n
 }
 const links={},outputs={};
 const sync=()=>{
   const state=prefs.all();
   for(const group of prefs.groups()){
     for(const [k,visible] of Object.entries(group.deps||{})){
       if(links[k])links[k].closest('label').hidden=!visible(state);
     }
   }
 };
 function winWarning(msg){win?.toastr?.warning?.(msg)}
 toggle(body,'enabled','启用 Claude Web',prefs.get('enabled'),v=>{
   const saved=prefs.set('enabled',v);
   if(!v&&saved)win.location.reload();
 });
 for(const group of prefs.groups()){
   const sect=el(body,'details','c87-group');el(sect,'summary','',group.label);sect.open=group.open;
   if(group.className)sect.classList.add(group.className);
   for(const {key:k,label,default:d,type:t} of group.fields){
     if(typeof d==='boolean'){links[k]=toggle(sect,k,label,prefs.get(k),v=>prefs.set(k,v));continue}
     const row=el(sect,'label','c87-field',label);let n,output;
     if(Array.isArray(t)&&Array.isArray(t[0])){n=el(row,'select');for(const [code,text] of t)el(n,'option','',text).value=code}
     else {n=el(row,'input');if(Array.isArray(t)){n.type='range';[n.min,n.max,n.step]=t;output=el(row,'output','',prefs.get(k));outputs[k]=output;n.addEventListener('input',()=>output.value=n.value,{signal})}else{n.type=t;if(t==='text')n.maxLength=64}}
     links[k]=n;n.value=prefs.get(k);n.setAttribute('aria-label',label);n.dataset.pref=k;
     n.addEventListener('change',()=>{if(n.type==='time'&&!n.value)n.value=d;prefs.set(k,n.value);sync()},{signal})
   }
 }
 const tints=el(body,'details','c87-group');el(tints,'summary','','自定义配色');
 const picker={};
 function actual(name){
   const v=getComputedStyle(doc.documentElement).getPropertyValue('--cwn-'+name).trim();
   if(colorOK(v))return v;
   if(/^#[a-f\d]{3}$/i.test(v))return '#'+[...v.slice(1)].map(x=>x+x).join('');
   const m=v.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
   if(m)return '#'+m.slice(1,4).map(x=>Math.max(0,Math.min(255,Number(x))).toString(16).padStart(2,'0')).join('');
   return '#ffffff';
 }
 function syncPickers(){
   for(const [k] of COLOR_LIST){
     if(picker[k])picker[k].value=prefs.get('tint-'+k)||actual(k);
   }
 }
 for(const [k,text] of COLOR_LIST){const row=el(tints,'label','c87-field',text),n=picker[k]=el(row,'input');n.type='color';n.value=prefs.get('tint-'+k)||actual(k);n.addEventListener('change',()=>prefs.set('tint-'+k,n.value),{signal})}
 const tools=el(tints,'div','c87-tools'),file=el(tools,'input');file.type='file';file.accept='.json';file.hidden=true;
 file.addEventListener('change',async()=>{try{if(!file.files.length)return;const f=file.files[0];if(f.size>16000)throw Error();
    const colors=JSON.parse(await f.text());if(signal.aborted)return;const keys=Object.keys(picker).filter(k=>Object.hasOwn(colors,k));
    if(!keys.length||keys.some(k=>!colorOK(colors[k])))throw Error();
    for(const k of keys){picker[k].value=colors[k];prefs.set('tint-'+k,colors[k])}
 }catch{winWarning('请选择 CW3 导出的配色 JSON。')}finally{file.value=''}},{signal});
 buttons(tools,'导入',()=>file.click());buttons(tools,'导出',()=>{
   const json=JSON.stringify(Object.fromEntries(Object.keys(picker).map(k=>[k,picker[k].value])),null,2);
   const url=URL.createObjectURL(new Blob([json],{type:'application/json'})),a=doc.createElement('a');a.href=url;a.download='CW3-colors.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2500)
 });
 buttons(tools,'清除自定义',()=>{prefs.resetColors();syncPickers()});
 let pickerRaf=0;
 const schedulePickers=()=>{if(!pickerRaf&&win)pickerRaf=win.requestAnimationFrame(()=>{pickerRaf=0;if(!signal.aborted)syncPickers();});};
 const offPrefs=prefs.subscribe('*',(k,val)=>{
   const n=links[k];
   if(n){if(n.type==='checkbox')n.checked=Boolean(val);else{n.value=String(val);if(outputs[k])outputs[k].value=String(val);}}
   if(k.startsWith('tint-')){const name=k.slice(5);if(picker[name])picker[name].value=val||actual(name);}
   else schedulePickers();
   sync();
 });
 const themeObs=win?new win.MutationObserver(schedulePickers):null;
 themeObs?.observe(doc.documentElement,{attributes:true});
 sync();return ()=>{offPrefs();themeObs?.disconnect();if(pickerRaf)win?.cancelAnimationFrame(pickerRaf);life.abort();wrap.remove()};
}
export function disabledEntry(doc,prefs){
 const panel=doc.querySelector('#extensions_settings')||doc.querySelector('#extensions-settings-button .drawer-content');
 if(!panel||doc.getElementById('c87-recover'))return false;
 const label=doc.createElement('label');label.id='c87-recover';label.className='checkbox_label';
 const n=doc.createElement('input');n.type='checkbox';n.addEventListener('change',()=>{
   if(!n.checked)return;
   if(prefs){if(prefs.set('enabled',true))doc.defaultView.location.reload();}
   else{try{doc.defaultView.localStorage.setItem('cw3:enabled','on');doc.defaultView.location.reload();}catch{}}
 });
 label.append(n,doc.createTextNode('启用 Claude Web'));panel.prepend(label);return true
}
