import {hostActions} from './routes.js';
import {icons} from '../core/ui-icons.js';
import {makeMenu} from '../core/compact.js';
import {createPageKit} from './pages/page-kit.js';

const pageLoaders={
 api:()=>import('./pages/api.js').then(m=>m.mountApi),
 formatting:()=>import('./pages/formatting.js').then(m=>m.mountFormatting),
 world:()=>import('./pages/world.js').then(m=>m.mountWorld),
 characters:()=>import('./pages/character.js').then(m=>m.mountCharacter),
 persona:()=>import('./pages/persona.js').then(m=>m.mountPersona),
 background:()=>import('./pages/background.js').then(m=>m.mountBackground),
 extensions:()=>import('./pages/extensions.js').then(m=>m.mountExtensions),
 preferences:()=>import('./pages/preferences.js').then(m=>m.mountPreferences),
};
const resolvedPages=new Map(),inflightPages=new Map();

export function getCachedDrawerPage(key){return resolvedPages.get(key)??null}

export function loadDrawerPage(key){
 if(resolvedPages.has(key))return Promise.resolve(resolvedPages.get(key));
 if(inflightPages.has(key))return inflightPages.get(key);
 const load=pageLoaders[key];
 if(!load)return Promise.reject(new Error('Unknown drawer page: '+key));
 const pending=load().then(
  fn=>{inflightPages.delete(key);resolvedPages.set(key,fn);return fn},
  err=>{inflightPages.delete(key);throw err},
 );
 inflightPages.set(key,pending);
 return pending;
}

// A drawer owns its view only while it is open. A lease moves a live ST node
// with its listeners and value, then returns it to its exact marker on exit.
export function dress({doc,win,key,panel,head,nav,chooser,close,port,go,prefs,changePref,clawdActions,initialPlugin}){
 const phone=doc.documentElement.dataset.cwnMode==='mobile';
 const life=new AbortController(),menu=makeMenu(doc),root=doc.createElement('div');
 let activePage=null,mountPage=resolvedPages.get(key)??null,disposed=false;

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
  activePage=null;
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
 function mount(){
  if(!mountPage)return;
  remount(()=>{activePage=mountPage(kit)});
 }
 function back(){
  delete panel.dataset.cwnOriginal;
  nativeBack.hidden=true;
  if(activePage?.back)activePage.back();else mount();
 }

 if(mountPage){
  mount();
  if(initialPlugin)activePage?.launchExtension(initialPlugin);
 }else{
  loadDrawerPage(key).then(fn=>{
   if(disposed)return;
   mountPage=fn;
   mount();
   if(initialPlugin)activePage?.launchExtension(initialPlugin);
  },e=>{if(!disposed){console.error('CW3 drawer: '+key,e);openNative()}});
 }
 return ()=>{disposed=true;life.abort();release();delete panel.dataset.cwnOriginal};
}
