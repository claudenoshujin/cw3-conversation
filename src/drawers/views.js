import {hostActions} from './routes.js';
import {icons} from '../core/ui-icons.js';
import {makeMenu} from '../core/compact.js';
import {createPageKit} from './pages/page-kit.js';
import {mountApi} from './pages/api.js';
import {mountFormatting} from './pages/formatting.js';
import {mountWorld} from './pages/world.js';
import {mountCharacter} from './pages/character.js';
import {mountPersona} from './pages/persona.js';
import {mountBackground} from './pages/background.js';
import {mountExtensions} from './pages/extensions.js';
import {mountPreferences} from './pages/preferences.js';

const pages={api:mountApi,formatting:mountFormatting,world:mountWorld,characters:mountCharacter,persona:mountPersona,background:mountBackground,extensions:mountExtensions,preferences:mountPreferences};

// A drawer owns its view only while it is open. A lease moves a live ST node
// with its listeners and value, then returns it to its exact marker on exit.
export function dress({doc,win,key,panel,head,nav,chooser,close,port,go,prefs,changePref,clawdActions,initialPlugin}){
 const phone=doc.documentElement.dataset.cwnMode==='mobile';
 const life=new AbortController(),menu=makeMenu(doc),root=doc.createElement('div');
 let activePage=null;

 const nativeBack=doc.createElement('button');
 nativeBack.type='button';nativeBack.className='r6btn r6back';nativeBack.textContent='‹ 返回';nativeBack.hidden=true;
 nativeBack.addEventListener('click',back,{signal:life.signal});
 head.prepend(nativeBack);
 const bridge=hostActions({doc,win,port,panel,go,showNative:openNative});
 const kit=createPageKit({doc,win,panel,head,nav,port,go,prefs,changePref,clawdActions,phone,menu,root,bridge,openNative,nativeBack,back,remount});

 function openNative(){
  release();
  panel.dataset.cwnOriginal='';
  nativeBack.hidden=false;
  panel.scrollTop=0;
 }
 function release(){
  activePage?.dispose?.();
  kit.reset();
  root.remove();
  delete panel.dataset.cwnLive;
  head.classList.remove('r6head');
  chooser.classList.remove('r6burger');
  chooser.innerHTML=icons.v;
 }
 function remount(render){
  panel.dataset.cwnLive=key;
  head.classList.add('r6head');
  chooser.classList.add('r6burger');
  chooser.innerHTML=icons.list;
  root.className='cwn-r86-page r6-'+key;
  panel.append(root);
  panel.scrollTop=0;
  try{
   render();
   if(phone)for(const a of kit.many(root.querySelector('.r6heading'),'.r6mobile')){
    a.classList.add('r6extra');close.before(a);kit.trackLocal(a);
   }
  }catch(e){console.error('CW3 drawer: '+key,e);openNative()}
 }
 function mount(){remount(()=>{activePage=pages[key](kit)})}
 function back(){
  delete panel.dataset.cwnOriginal;
  nativeBack.hidden=true;
  if(activePage?.back)activePage.back();else mount();
 }

 mount();
 if(initialPlugin)activePage?.launchExtension(initialPlugin);
 return ()=>{life.abort();release();delete panel.dataset.cwnOriginal};
}
