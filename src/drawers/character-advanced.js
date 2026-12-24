import {mountAdvancedLayout} from './character-advanced-layout.js';

// The host owns the form, its input listeners, and both native open/close actions.
// Lease just that same subtree into the role-card tab for the life of the view.
export function openCharacterAdvanced(doc,win,{mount,onClose}){
 const popup=doc.getElementById('character_popup'),trigger=doc.getElementById('advanced_div');
 const head=doc.getElementById('character_popup_text'),done=doc.getElementById('character_popup_ok');
 // If a host/plugin opened its own editor, do not steal or fake a second one.
 if(popup.getClientRects().length)return null;
 const life=new AbortController(),signal=life.signal,restore=[];
 const tag=(node,k,v='')=>{
  node.setAttribute(k,v);restore.push(()=>node.removeAttribute(k));
 };
 const origin=doc.createComment('CW character advanced location'),doneOrigin=doc.createComment('CW character advanced finish');
 popup.before(origin);done.before(doneOrigin);head.append(done);
 mount.append(popup);
 tag(popup,'data-cwn-character-advanced');tag(popup,'data-c164-character-editor');
 tag(head.querySelector(':scope > span'),'data-cwn-character-native-label');
 const prompt=doc.getElementById('system_prompt_textarea').closest('#character_popup > .inline-drawer');
 const metadata=doc.getElementById('creator_notes_textarea').closest('#character_popup > .inline-drawer');
 tag(prompt,'data-cwn-character-section','prompt');tag(metadata,'data-cwn-character-section','metadata');
 const unlayout=mountAdvancedLayout(doc,popup,prompt,metadata);
 done.addEventListener('keydown',e=>{
  if(e.key!=='Enter'&&e.key!==' ')return;
  e.preventDefault();e.stopPropagation();done.click();
 },{signal});

 const observer=new win.MutationObserver(()=>{if(popup.style.display==='none')clean(true)});
 function clean(restoreFocus){
  life.abort();observer.disconnect();unlayout();
  doneOrigin.replaceWith(done);
  for(const undo of restore)undo();
  origin.replaceWith(popup);
  // Native Save and close hide the element without always removing this class.
  popup.classList.remove('open');
  onClose(restoreFocus);
 }
 function stop(restoreFocus=true){done.click();clean(restoreFocus)}
 doc.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||e.defaultPrevented||doc.querySelector('dialog[open],.select2-container--open'))return;
  // Protect any genuine nested third-party or legacy dialog rather than closing
  // its parent settings drawer behind it.
  if([...doc.querySelectorAll('#shadow_popup,.TH-popup,[role=dialog][aria-modal=true]')]
     .some(n=>n.getClientRects().length&&win.getComputedStyle(n).visibility!=='hidden'))return;
  e.preventDefault();e.stopImmediatePropagation();stop();
 },{capture:true,signal});
 trigger.click();win.jQuery(popup).stop(true,true);
 observer.observe(popup,{attributes:true,attributeFilter:['style']});
 return stop;
}
