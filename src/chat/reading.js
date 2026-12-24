/** Reading overlay is scoped and live only when opened. */
export function mountReading({doc, win, chat, port, header, beforeOpen}) {
 const root=doc.documentElement;
 const prefs={story:'cw3:story',spacing:'cw3:reading-spacing', avatars:'cw3:avatars'};
 const read=(own,legacy)=>{try{return win.localStorage.getItem(own)??win.localStorage.getItem(legacy)}catch{return null}};
 const write=(key,value)=>{try{win.localStorage.setItem(key,value)}catch{win.toastr?.warning?.('设置仅在本页有效，本地存储不可用。')}};
 const asSpacing=raw=>{const n=Number(raw);return n>=1.2&&n<=2.2&&Math.abs(n*10-Math.round(n*10))<1e-6?n.toFixed(1):''};
 let spacing=asSpacing(read(prefs.spacing,'claude-web:readingSpacing')), avatar=read(prefs.avatars,'claude-web:avatars');
 root.toggleAttribute('data-c90',read(prefs.story,prefs.story)!=='off');
 // Switching reading modes is explicit, not a per-frame operation. Keep the
 // current paragraph (or, at the tail, the pin) anchored through reflow.
 function switchStory(on){
   const pinned=chat.scrollHeight-chat.clientHeight-chat.scrollTop<8;
   const rect=chat.getBoundingClientRect(), x=rect.left+rect.width*.5, y=rect.top+Math.min(70,rect.height/2);
   const anchor=!pinned&&doc.elementsFromPoint(x,y).find(el=>chat.contains(el)&&el.matches('.mes_text>p,.mes_text,.mes'));
   const pos=anchor&&anchor.getBoundingClientRect().top-rect.top;
   root.toggleAttribute('data-c90',on);write(prefs.story,on?'on':'off');
   chat.dispatchEvent(new win.CustomEvent('cw3-story',{detail:on}));
   if (pinned)chat.scrollTop=chat.scrollHeight;
   else if(anchor?.isConnected)chat.scrollTop+=anchor.getBoundingClientRect().top-chat.getBoundingClientRect().top-pos;
 }
 const validAvatar=()=>avatar==='on'||avatar==='off';
 function paint(){
   chat.toggleAttribute('data-cwn-spacing',!!spacing);if(spacing)chat.style.setProperty('--cwn-reading-spacing',spacing);else chat.style.removeProperty('--cwn-reading-spacing');
   if(validAvatar())chat.dataset.cwnAvatars=avatar;else delete chat.dataset.cwnAvatars;
 }
 paint();
 const mk=(tag,cls,text)=>{const el=doc.createElement(tag);el.className=cls;if(text!=null)el.textContent=text;return el;};
 const button=(label,cls,action,signal)=>{const b=mk('button',cls,label);b.type='button';b.addEventListener('click',action,{signal});return b;};
 const controller=new AbortController();
 const toggle=button('Aa','cwn-reading-trigger',()=>pane?dismiss():open(),controller.signal);
 toggle.setAttribute('aria-label','阅读外观');toggle.setAttribute('aria-expanded','false');
 toggle.setAttribute('aria-haspopup','dialog');header.append(toggle);
 let pane=null, lease;
 function dismiss(refocus=true){
   if(!pane)return;
   lease.abort();pane.remove();pane=null;
   toggle.setAttribute('aria-expanded','false');toggle.removeAttribute('aria-controls');
   if(refocus&&toggle.isConnected)toggle.focus();
 }
 function open(){
   beforeOpen?.();
   lease=new AbortController();const signal=lease.signal;
   pane=mk('aside','cwn-reading-pane');pane.id='cwn-reading-pane';pane.setAttribute('role','dialog');pane.setAttribute('aria-label','阅读外观');
   toggle.setAttribute('aria-controls',pane.id);toggle.setAttribute('aria-expanded','true');
   const title=mk('header','cwn-reading-head','阅读外观'), close=button('×','cwn-reading-close',()=>dismiss(),signal);
   close.setAttribute('aria-label','收起阅读外观');title.append(close);pane.append(title);
   const font=mk('section','cwn-reading-row'), label=mk('span','','字号'), steps=mk('div','cwn-reading-steps');
   const change=delta=>{port.adjustFont(delta);paintFont();};
   const minus=button('−','',()=>change(-.05),signal), reset=button('100%','',()=>change(null),signal), plus=button('＋','',()=>change(.05),signal);
   minus.setAttribute('aria-label','缩小字号');plus.setAttribute('aria-label','放大字号');reset.setAttribute('aria-label','恢复默认字号');
   steps.append(minus,reset,plus);font.append(label,steps);pane.append(font);
   function paintFont(){const f=port.fontState();reset.textContent=Math.round(100*f.value)+'%';plus.disabled=!f.ok||f.value>=f.max;minus.disabled=!f.ok||f.value<=f.min;reset.disabled=!f.ok;}
   paintFont();
   const row=mk('section','cwn-reading-spacing'), caption=mk('label','cwn-reading-row','正文行距'), range=mk('input','cwn-reading-range');
   const value=mk('output',''), bounds=mk('div','cwn-reading-row cwn-reading-bounds');
   range.id='cwn-reading-range';Object.assign(range,{type:'range',min:'1.2',max:'2.2',step:'0.1'});caption.htmlFor=range.id;value.htmlFor=range.id;
   caption.append(value);bounds.append(mk('span','','紧凑 · 1.2'),mk('span','','宽松 · 2.2'));
   const resetSpacing=button('恢复主题行距','cwn-reading-reset',()=>{spacing='';write(prefs.spacing,'');paintSpacing();},signal);
   function paintSpacing(){paint();range.value=spacing||'1.5';value.textContent=spacing?spacing+' 倍':'跟随主题';range.setAttribute('aria-valuetext',value.textContent);resetSpacing.disabled=!spacing;}
   range.addEventListener('input',()=>{spacing=asSpacing(range.value);paintSpacing();},{signal});
   range.addEventListener('change',()=>write(prefs.spacing,spacing),{signal});
   paintSpacing();row.append(caption,range,bounds,resetSpacing);pane.append(row);
   const avatars=mk('label','cwn-reading-row cwn-reading-avatars','显示头像'), check=mk('input','');
   check.type='checkbox';check.setAttribute('role','switch');check.checked=validAvatar()?avatar==='on':!doc.body.classList.contains('hideChatAvatars');
   check.addEventListener('change',()=>{avatar=check.checked?'on':'off';paint();write(prefs.avatars,avatar);chat.dispatchEvent(new CustomEvent('cw3-avatars',{detail:check.checked}));},{signal});
   const story=mk('label','cwn-reading-row cwn-reading-avatars','长文排版'), mode=mk('input','c90-switch');
   mode.type='checkbox';mode.setAttribute('role','switch');mode.checked=root.hasAttribute('data-c90');
   mode.addEventListener('change',()=>switchStory(mode.checked),{signal});story.append(mode);
   avatars.append(check);pane.append(story,avatars);doc.body.append(pane);
   doc.addEventListener('pointerdown',e=>{if(!pane.contains(e.target)&&!toggle.contains(e.target))dismiss(false);},{capture:true,signal});
   doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!doc.querySelector('dialog[open]')){e.preventDefault();e.stopImmediatePropagation();dismiss();}},{capture:true,signal});
   close.focus();
 }
 return {avatars(v){avatar=v?'on':'off';paint();},close:dismiss,dispose(){root.removeAttribute('data-c90');dismiss(false);controller.abort();toggle.remove();chat.style.removeProperty('--cwn-reading-spacing');delete chat.dataset.cwnAvatars;chat.removeAttribute('data-cwn-spacing');}};
}
