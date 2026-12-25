// Native state and component-local settings are deliberately separate. Controls
// are built only while Extensions is visible, not when messages are streamed.
export function mountLocalSettings({doc,panel,prefs,go}){
 const win=doc.defaultView,life=new AbortController(),signal=life.signal;
 const el=(p,tag,c='',label)=>{const n=doc.createElement(tag);if(c)n.className=c;if(label!=null)n.textContent=label;p.append(n);return n};
 const wrap=el(panel,'details','cwn-local-settings');panel.prepend(wrap);
 el(wrap,'summary','','Claude Web');
 const body=el(wrap,'div','c87-settings');

 const row=el(body,'label','c87-field','启用 Claude Web');
 const toggle=el(row,'input');
 toggle.type='checkbox';toggle.role='switch';toggle.checked=prefs.get('enabled');
 toggle.setAttribute('aria-label','启用 Claude Web');
 toggle.addEventListener('change',()=>{
  if(prefs.set('enabled',toggle.checked)&&!toggle.checked)win.location.reload();
 },{signal});

 el(body,'p','c87-settings-note','外观、自定义配色、界面布局、Clawd 与背景层设置已统一归入对应设置页。');

 if(typeof go==='function'){
  const links=[
   ['preferences','偏好设置','外观与配色、界面布局、Clawd'],
   ['background','背景','使用酒馆背景、阅读层透明度、模糊与图片效果'],
  ];
  for(const [route,title,desc] of links){
   const b=el(body,'button','c87-nav-row');
   b.type='button';
   const copy=el(b,'span','c87-nav-copy');
   el(copy,'span','c87-nav-title',title);
   el(copy,'small','c87-nav-desc',desc);
   el(b,'span','c87-nav-arrow','›');
   b.addEventListener('click',()=>go(route),{signal});
  }
 }

 const offPrefs=prefs.subscribe('enabled',(_,val)=>{toggle.checked=Boolean(val)});
 return ()=>{offPrefs();life.abort();wrap.remove()};
}

export function disabledEntry(doc,prefs){
 const label=doc.createElement('label');label.id='c87-recover';label.className='checkbox_label';
 const n=doc.createElement('input');n.type='checkbox';n.addEventListener('change',()=>{if(prefs.set('enabled',true))doc.defaultView.location.reload()});
 label.append(n,doc.createTextNode('启用 Claude Web'));doc.getElementById('extensions_settings').prepend(label);return true
}
