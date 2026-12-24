// A temporary editorial view: leases whole native sections, never fields.
export function mountAdvancedLayout(doc,popup,prompt,metadata){
 const z=id=>doc.getElementById(id);
 const sections=[
  ['setting','角色设定',[z('personality_div'),z('scenario_div'),z('mes_example_div'),z('talkativeness_div')]],
  ['prompt','提示词',[prompt,z('depth_prompt_div')]],
  ['profile','作者信息',[metadata]],
 ];
 if(sections.some(([, ,nodes])=>nodes.some(n=>n?.parentElement!==popup)))return ()=>{};
 const life=new AbortController(),signal=life.signal,loans=[];
 const make=(tag,cls)=>{const n=doc.createElement(tag);n.className=cls;return n};
 const layout=make('div','c99-advanced-layout'),nav=make('nav','c99-advanced-nav');
 const body=make('div','c99-advanced-main');
 nav.setAttribute('role','tablist');nav.setAttribute('aria-label','高级定义分区');
 layout.append(nav,body);popup.append(layout);
 popup.dataset.cwnCharacterLayout='sections';
 const choices=sections.map(([key,label,nodes])=>{
  const t=make('button','c99-advanced-tab'),p=make('section','c99-advanced-pane');
  t.id='c99-character-tab-'+key;t.type='button';t.setAttribute('role','tab');
  t.textContent=label;t.setAttribute('aria-controls','c99-character-pane-'+key);t.dataset.cwnCharacterPage=key;
  p.id='c99-character-pane-'+key;p.dataset.cwnCharacterPane=key;
  p.setAttribute('role','tabpanel');p.setAttribute('aria-labelledby',t.id);p.tabIndex=0;
  nav.append(t);body.append(p);
  for(const n of nodes){const m=doc.createComment('CW advanced section');n.before(m);loans.push([n,m]);p.append(n)}
  return {t,p,scroll:0,key}
 });
 let selected=null;
 function choose(choice,focus=false){
  if(selected){selected.scroll=body.scrollTop}
  selected=choice;
  for(const x of choices){
   const show=x===choice;x.t.setAttribute('aria-selected',String(show));x.t.tabIndex=show?0:-1;x.p.hidden=!show;
  }
  body.scrollTop=choice.scroll;
  if(focus)choice.t.focus({preventScroll:true})
 }
 for(const [i,x] of choices.entries()){
  x.t.addEventListener('click',()=>choose(x),{signal});
  x.t.addEventListener('keydown',e=>{
   const advance=['ArrowDown','ArrowRight'].includes(e.key),retreat=['ArrowUp','ArrowLeft'].includes(e.key);
   const j=e.key==='Home'?0:e.key==='End'?choices.length-1:advance?(i+1)%choices.length:retreat?(i+choices.length-1)%choices.length:-1;
   if(j<0)return;e.preventDefault();e.stopPropagation();choose(choices[j],true)
  },{signal});
 }
 choose(choices[0]);
 return ()=>{
  life.abort();delete popup.dataset.cwnCharacterLayout;
  for(const [n,m] of loans){if(m.isConnected){if(n.isConnected)m.replaceWith(n);else m.remove()}}
  layout.remove();
 }
}

