import {hostActions} from './routes.js';
import {icons} from '../core/ui-icons.js';
import {makeMenu} from '../core/compact.js';
import {createPageKit} from './pages/page-kit.js';
import {mountApi} from './pages/api.js';
import {mountFormatting} from './pages/formatting.js';
import {mountWorld} from './pages/world.js';
import {mountCharacter} from './pages/character.js';
import {mountCharacterList} from './pages/character-list.js';
import {mountPersona} from './pages/persona.js';
import {mountBackground} from './pages/background.js';
import {mountExtensions} from './pages/extensions.js';
import {mountPreferences} from './pages/preferences.js';

// A drawer owns its view only while it is open. A lease moves a live ST node
// with its listeners and value, then returns it to its exact marker on exit.
export function dress({doc,win,key,panel,head,nav,chooser,close,port,go,prefs,changePref,initialPlugin}){
 const host=doc.documentElement,phone=host.dataset.cwnMode==='mobile';
 const life=new AbortController(),menu=makeMenu(doc),root=doc.createElement('div');
 let visible=true,activePage=null;

 const bridge=hostActions({doc,win,port,key,panel,go,showNative:()=>openNative(),presentPlugin:id=>activePage?.launchExtension?.(id)});
 const kit=createPageKit({
  doc,win,key,panel,head,nav,chooser,close,port,go,prefs,changePref,phone,menu,root,life,bridge,openNative,
  isVisible:()=>visible,onBack:()=>back(),
 });
 const nativeBack=kit.btn(head,'‹ 返回',back,'r6back');
 nativeBack.hidden=true;
 head.prepend(nativeBack);
 kit.setNativeBack(nativeBack);

 function openNative(id){
  release();
  panel.dataset.cwnOriginal='';
  nativeBack.hidden=false;
  head.classList.remove('r6head');
  if(id)kit.native(id);
  panel.scrollTop=0;
 }
 function release(){
  activePage?.dispose?.();
  visible=false;
  kit.reset();
  root.remove();
  delete panel.dataset.cwnLive;
  head.classList.remove('r6head');
  for(const n of head.querySelectorAll('.r6extra'))n.remove();
  chooser.classList.remove('r6burger');
  chooser.innerHTML=icons.v;
  nav.querySelector('.r6subnav')?.remove();
 }
 function renderIntoShell(fn){
  panel.dataset.cwnLive=key;
  head.classList.add('r6head');
  chooser.classList.add('r6burger');
  chooser.innerHTML=icons.menu||icons.list||'☰';
  root.className='cwn-r86-page r6-'+key;
  panel.append(root);
  panel.scrollTop=0;
  try{
   const result=fn();
   const h=root.querySelector('.r6heading');
   if(phone&&h){
    for(const a of kit.many(h,'.r6mobile')){
     a.classList.add('r6extra');close.before(a);kit.trackLocal(a);
    }
   }
   return result;
  }catch(e){console.error('CW3 drawer: '+key,e);openNative();return null}
 }

 function mountCharactersPage(){
  let list=null;
  const showList=()=>{
   kit.reset();panel.scrollTop=0;
   list=mountCharacterList(kit,{
    openCharacter:id=>card.openCharacter(id),
    openGroup:id=>card.openGroup(id),
    showCurrentCharacter:()=>{kit.reset();panel.scrollTop=0;if(!card.render())showList()},
   });
   return list;
  };
  const card=mountCharacter(kit,{autoRender:false,showList,remount:fn=>renderIntoShell(fn)});
  const render=()=>{if(!card.render())showList()};
  render();
  return {
   back:()=>card.back(render),
   dispose:()=>{list?.dispose?.();list=null;card.dispose()},
  };
 }

 const pages={
  api:()=>mountApi(kit),
  formatting:()=>mountFormatting(kit),
  world:()=>mountWorld(kit,{remount:fn=>renderIntoShell(fn)}),
  characters:()=>mountCharactersPage(),
  persona:()=>mountPersona(kit),
  background:()=>mountBackground(kit),
  extensions:()=>mountExtensions(kit,{remount:fn=>renderIntoShell(fn)}),
  preferences:()=>mountPreferences(kit),
 };

 function show(){
  renderIntoShell(()=>{activePage=pages[key]?.()||null});
 }
 function back(){
  delete panel.dataset.cwnOriginal;
  nativeBack.hidden=true;
  visible=true;
  if(activePage?.back){activePage.back();return}
  show();
 }

 show();
 if(initialPlugin==='quick-reply'&&key==='extensions')bridge.plugin('quick-reply','快捷回复');
 kit.on(nativeBack,'pointerdown',e=>e.stopPropagation());
 return ()=>{life.abort();release();activePage=null;nativeBack.remove();delete panel.dataset.cwnOriginal};
}
