// Native state and component-local settings are deliberately separate. Controls
// are built only while Extensions is visible, not when messages are streamed.
export const isChristmasSeason=(now=new Date())=>{const m=now.getMonth()+1,d=now.getDate();return m===12&&d>=20&&d<=26;};
export const fields=[
 ['外观',[
  ['theme','主题切换','day',[['day','日间'],['night','夜间'],['auto','跟随系统'],['schedule','按时段']]],
  ['dawn','日间开始','07:00','time'],['dusk','夜间开始','19:00','time'],
  ['reading-face','正文字体','system',[['system','跟随风格'],['sans','无衬线'],['serif','宋体'],['kai','楷体'],['mono','等宽'],['hei','黑体'],['custom','自定义']]],
  ['fontFamily','本机字体名称','','text'],['quote-tone','引号内文字变色',false],
  ['weightScope','文字粗细应用范围','chat',[['chat','聊天正文'],['all','正文和界面文字']]],
  ['reading-weight','文字粗细','400',[300,700,50]]]],
 ['圣诞主题',[
  ['noel','启用平安夜来信',isChristmasSeason()],
  ['noelMid','中间楼饰','star-line',[['star-line','微星短线'],['folio-num','信笺页序'],['snow-dot','冰晶微点'],['none','纯留白']]],
  ['noelLights','红银微灯','wire-twinkle',[['wire-twinkle','丝线错峰'],['red-silver','原版红银'],['minimal','极疏'],['still','红银常亮'],['off','关闭']]],
  ['noelIcons','圣诞细线图标',true],['noelSnow','启用微雪',true],['noelDrift','微雪位置','drift',[['drift','扉页与桌面两侧'],['cover','仅扉页飘雪'],['static','扉页静态微雪']]],
  ['noelClawd','圣诞 Clawd 装饰','santa',[['santa','圣诞帽'],['reindeer','麋鹿'],['tree','小松树'],['off','不换装']]]]],
 ['布局',[
  ['layout','设备布局','auto',[['auto','自动'],['desktop','桌面'],['mobile','手机']]],
  ['lines','输入框高度','1',[1,8,1]],['recentSize','侧栏「最近」大小','xl',[['s','小'],['m','中'],['l','大'],['xl','特大']]],
  ['avatars','显示头像',true],['sideSwipe','从屏幕边缘滑动打开侧栏',true]]],
 ['Clawd',[
  ['clawd','显示 Clawd',true],['pile','小 Clawd 堆叠',true],['motion','待机动效',true],['decorations','显示装饰',true],
  ['halloween','万圣节 Clawd',false],['halloweenMotion','节日动画',true]]],
 ['组件',[
  ['genTimer','生成计时',false]]],
 ['背景',[
  ['transparent','使用酒馆背景',false],['blur','半透明阅读层',false],['opacity','阅读层不透明度','68',[0,100,1]],
  ['imageBlur','模糊背景图',false],['radius','模糊半径','8',[0,30,1]],['dim','压暗背景','0',[0,85,1]],
  ['effect','图片效果','none',[['none','不处理'],['gray','黑白'],['soft','低饱和'],['warm','褐色'],['vivid','高饱和']]]]]
];
const colorList=[['bg','页面'],['card','输入框'],['quote','气泡'],['rail','侧栏'],['ink','文字'],['muted','辅助文字'],['line','分隔线'],['accent','强调'],['hover','悬停']];
const colorOK=s=>/^#[a-f\d]{6}$/i.test(s);
const legacy={genTimer:'gen-timer',clawd:'clawd',decorations:'decorations',avatars:'avatars',lines:'composer-lines',recentSize:'recents-size',sideSwipe:'side-swipe',transparent:'bg-transparent',imageBlur:'bg-image-blur',blur:'bg-blur'};
export function readMore(get,state){
 for(const [,rows] of fields)for(const [k,,d,t] of rows){
   if(Object.hasOwn(state,k))continue;
   const v=get('cw3:'+k)??(legacy[k]?get('claude-web:'+legacy[k]):null);
   state[k]=v==null?d:typeof d==='boolean'?v==='on':t==='time'?(/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?v:d):t==='text'?String(v).slice(0,64):typeof t[0]==='number'?String(Math.max(t[0],Math.min(t[1],v.trim()&&Number.isFinite(Number(v))?Number(v):Number(d)))):t.some(([i])=>i===v)?v:d;
 }
 for(const [k] of colorList){const val=get('cw3:tint-'+k);if(val&&colorOK(val))state['tint-'+k]=val}
 return state
}
export function mountLocalSettings({doc,panel,state,onChange}){
 const life=new AbortController(),signal=life.signal;
 const el=(p,tag,c='',label)=>{const n=doc.createElement(tag);if(c)n.className=c;if(label!=null)n.textContent=label;p.append(n);return n};
 const wrap=el(panel,'details','cwn-local-settings');panel.prepend(wrap);
 el(wrap,'summary','','Claude Web');const body=el(wrap,'div','c87-settings');
 const buttons=(p,label,fn)=>{const b=el(p,'button','c87-button',label);b.type='button';b.addEventListener('click',fn,{signal});return b};
 function toggle(p,k,label,value,fn){
   const row=el(p,'label','c87-field',label),n=el(row,'input');n.type='checkbox';n.role='switch';n.checked=value;n.setAttribute('aria-label',label);n.dataset.pref=k;
   n.addEventListener('change',()=>{fn(n.checked);sync()},{signal});return n
 }
 const links={};
 const sync=()=>{for(const [k,[dep,x]] of Object.entries({fontFamily:['reading-face','custom'],dawn:['theme','schedule'],dusk:['theme','schedule'],radius:['imageBlur',true],opacity:['blur',true],halloweenMotion:['halloween',true],noelDrift:['noel',true],noelIcons:['noel',true],noelMid:['noel',true],noelLights:['noel',true],noelSnow:['noel',true],noelClawd:['noel',true]})){if(links[k])links[k].closest('label').hidden=state[dep]!==x||(k==='noelDrift'&&!state.noelSnow)}};
 toggle(body,'enabled','启用 Claude Web',true,v=>{try{localStorage.setItem('cw3:enabled',v?'on':'off');if(!v)location.reload()}catch{winWarning('无法保存，请检查站点存储权限。')}});
 function winWarning(msg){doc.defaultView.toastr?.warning?.(msg)}
 for(const [name,rows] of fields){
   const sect=el(body,'details','c87-group');el(sect,'summary','',name);sect.open=name==='外观';
   if(rows[0][0]==='noel')sect.classList.add('cwn-noel-options');
   for(const [k,label,d,t] of rows){
     if(typeof d==='boolean'){links[k]=toggle(sect,k,label,state[k],v=>onChange(k,v));continue}
     const row=el(sect,'label','c87-field',label);let n,output;
     if(Array.isArray(t)&&Array.isArray(t[0])){n=el(row,'select');for(const [code,text] of t)el(n,'option','',text).value=code}
     else {n=el(row,'input');if(Array.isArray(t)){n.type='range';[n.min,n.max,n.step]=t;output=el(row,'output','',state[k]);n.addEventListener('input',()=>output.value=n.value,{signal})}else{n.type=t;if(t==='text')n.maxLength=64}}
     links[k]=n;n.value=state[k];n.setAttribute('aria-label',label);n.dataset.pref=k;
     n.addEventListener('change',()=>{if(n.type==='time'&&!n.value)n.value=d;onChange(k,n.value);sync()},{signal})
   }
 }
 const tints=el(body,'details','c87-group');el(tints,'summary','','自定义配色');
 const picker={};
 function actual(name){const v=getComputedStyle(doc.documentElement).getPropertyValue('--cwn-'+name).trim();return colorOK(v)?v:/^#[a-f\d]{3}$/i.test(v)?'#'+[...v.slice(1)].map(x=>x+x).join(''):'#ffffff'}
 for(const [k,text] of colorList){const row=el(tints,'label','c87-field',text),n=picker[k]=el(row,'input');n.type='color';n.value=state['tint-'+k]||actual(k);n.addEventListener('change',()=>onChange('tint-'+k,n.value),{signal})}
 const tools=el(tints,'div','c87-tools'),file=el(tools,'input');file.type='file';file.accept='.json';file.hidden=true;
 file.addEventListener('change',async()=>{try{if(!file.files.length)return;const f=file.files[0];if(f.size>16000)throw Error();
    const colors=JSON.parse(await f.text());if(signal.aborted)return;const keys=Object.keys(picker).filter(k=>Object.hasOwn(colors,k));
    if(!keys.length||keys.some(k=>!colorOK(colors[k])))throw Error();
    for(const k of keys){picker[k].value=colors[k];onChange('tint-'+k,colors[k])}
 }catch{winWarning('请选择 CW3 导出的配色 JSON。')}finally{file.value=''}},{signal});
 buttons(tools,'导入',()=>file.click());buttons(tools,'导出',()=>{
   const json=JSON.stringify(Object.fromEntries(Object.keys(picker).map(k=>[k,picker[k].value])),null,2);
   const url=URL.createObjectURL(new Blob([json],{type:'application/json'})),a=doc.createElement('a');a.href=url;a.download='CW3-colors.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2500)
 });
 buttons(tools,'清除自定义',()=>{for(const k of Object.keys(picker)){onChange('tint-'+k,'');picker[k].value=actual(k)}});
 doc.addEventListener('cw3:noel-settings',()=>{
  for(const k of ['noel','noelIcons','noelDrift','noelMid','noelLights','noelSnow','noelClawd']){
   const n=links[k];if(!n)continue;if(n.type==='checkbox')n.checked=state[k];else n.value=state[k];
  }
  sync();
 },{signal});
 sync();return ()=>{life.abort();wrap.remove()};
}
export function disabledEntry(doc){
 const panel=doc.querySelector('#extensions_settings')||doc.querySelector('#extensions-settings-button .drawer-content');
 if(!panel||doc.getElementById('c87-recover'))return false;
 const label=doc.createElement('label');label.id='c87-recover';label.className='checkbox_label';
 const n=doc.createElement('input');n.type='checkbox';n.addEventListener('change',()=>{if(n.checked){localStorage.setItem('cw3:enabled','on');location.reload()}});
 label.append(n,doc.createTextNode('启用 Claude Web'));panel.prepend(label);return true
}
