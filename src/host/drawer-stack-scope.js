// Scope ST's original drawer stacking rule without changing its declaration, order or specificity.
const NAV='#top-settings-holder';
const DRAWER_FLAG='data-cwn-native-stack-drawer';
const CHAR_FLAG='data-cwn-native-stack-character';
const TARGET='.drawer-content.openDrawer:not(.fillLeft):not(.fillRight)';
const MARKERS='.drawer-content,#character_popup';
const SM=':has(.drawer-content.openDrawer:not(.fillLeft):not(.fillRight))';
const base=[
 'body:has(.drawer-content.maximized) #top-settings-holder'+SM,
 'body:has(.drawer-content.open) #top-settings-holder'+SM,
 'body:has(#character_popup.open) #top-settings-holder'+SM,
];
const canonical=s=>s.split(/,(?![^()]*\))/).map(v=>v.replace(/\s+/g,'')).sort().join(',');
const signature=canonical(base.join(','));
// Repeated selectors intentionally retain the native selector weights (1,6,1 and 2,5,1).
const local='body '+NAV+('['+DRAWER_FLAG+']').repeat(6)+', body '+NAV+NAV+('['+CHAR_FLAG+']').repeat(5);
const off=()=>({dispose(){},inspect:()=>({active:false})});

export function mountScopedDrawerStack(doc) {
 const win=doc.defaultView,holder=doc.querySelector(NAV),body=doc.body;
 if(!win?.MutationObserver||!holder||!body)return off();
 const rules=[];
 for(const sheet of doc.styleSheets){
  if(!sheet.href||sheet.disabled)continue;
  try{
   const url=new URL(sheet.href,doc.baseURI);
   if(url.origin!==win.location.origin||!url.pathname.endsWith('/style.css'))continue;
   for(const rule of sheet.cssRules){
    if(rule.selectorText?.includes(".drawer-content.maximized")&&canonical(rule.selectorText)===signature&&rule.style.length===1&&
      rule.style.getPropertyValue('z-index').trim()==='4005'&&!rule.style.getPropertyPriority('z-index'))rules.push(rule);
   }
  }catch{} // Unknown, inaccessible or upgraded hosts keep the original behavior.
 }
 if(rules.length!==1)return off();
 const rule=rules[0], original=rule.selectorText;
 try{
  rule.selectorText=local;
  if(canonical(rule.selectorText)!==canonical(local)){rule.selectorText=original;return off();}
 }catch{try{rule.selectorText=original;}catch{}return off();}
 const activeDrawers=new Set(),activeCharacters=new Set(),targets=new Set();
 let disposed=false;
 function track(node){
  if(node.nodeType!==1)return false;
  let changed=false;
  function flip(set,on){
   const has=set.has(node);if(has===on)return;
   changed=true;if(on)set.add(node);else set.delete(node);
  }
  const connected=body.contains(node);
  const drawer=connected&&node.classList.contains('drawer-content');
  flip(activeDrawers,drawer&&(node.classList.contains('open')||node.classList.contains('maximized')));
  flip(activeCharacters,connected&&node.id==='character_popup'&&node.classList.contains('open'));
  flip(targets,drawer&&node!==holder&&holder.contains(node)&&node.matches(TARGET));
  return changed;
 }
 function paint(){
  const any=targets.size!==0;
  holder.toggleAttribute(DRAWER_FLAG,any&&activeDrawers.size!==0);
  holder.toggleAttribute(CHAR_FLAG,any&&activeCharacters.size!==0);
 }
 function scan(n){
  if(n.nodeType!==1)return false;
  let changed=track(n);
  for(const child of n.querySelectorAll(MARKERS))changed=track(child)||changed;
  return changed;
 }
 scan(body);paint();
 const changes=new win.MutationObserver(records=>{
  let changed=false;
  for(const record of records){
   if(record.type==='attributes'){
    const n=record.target;
    if(n.id==='character_popup'||n.classList.contains('drawer-content')||activeDrawers.has(n)||activeCharacters.has(n)||targets.has(n))changed=track(n)||changed;
   }else{
    // Text or pseudo changes from translations/chat do not examine any subtree.
    for(const n of record.addedNodes)changed=scan(n)||changed;
    for(const n of record.removedNodes)changed=scan(n)||changed;
   }
  }
  if(changed)paint();
 });
 changes.observe(body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','id']});
 return {
  inspect:()=>({active:!disposed&&canonical(rule.selectorText)===canonical(local),targets:targets.size,drawers:activeDrawers.size,characters:activeCharacters.size}),
  dispose(){
   if(disposed)return;disposed=true;
   changes.disconnect();
   if(canonical(rule.selectorText)===canonical(local)){try{rule.selectorText=original;}catch{}}
   holder.removeAttribute(DRAWER_FLAG);holder.removeAttribute(CHAR_FLAG);
   activeDrawers.clear();activeCharacters.clear();targets.clear();
  }
 };
}
