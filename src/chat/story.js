/** Paint only ST-owned plain paragraphs. Never replace message HTML or touch
 * the chat model, tokenizer or composer. Reuse the existing code-decoration
 * lane on mount, history extension and affected-message lifecycle events. */
export function mountStory({chat,doc,win,port,root,people,prefs,signal}){
 const enabled=()=>root.hasAttribute('data-c90');
 const direct=':scope>.mes_block>';
 const valid='.mes[is_system="false"]';
 const seen=new WeakMap();
 function mark(row) {
   if (!enabled()||row.parentElement!==chat||!row.matches(valid))return;
   const body=row.querySelector(direct+'.mes_text');
   if(!body||body.querySelector(':scope>.edit_textarea'))return;
   const user=row.getAttribute('is_user')==='true';
   const paragraphs=body.querySelectorAll(':scope>p:not([id],[style],[data-component])');
   for(const para of paragraphs){
     if(para.childElementCount&&!para.firstElementChild.matches('q,em,strong,br,a,span'))continue;
     const key=para.textContent.trimStart()[0];
     if(seen.has(para)&&seen.get(para)===key)continue;
     seen.set(para,key);para.toggleAttribute('data-c90-voice',!!key&&'「『“'.includes(key));
   }
   if(user){
     row.toggleAttribute('data-c90-wide',paragraphs.length>1||!!body.querySelector(':scope>p>br')||body.textContent.length>90);
     return;
   }
 }
 function handle(e){
   if(!enabled()||e.shiftKey||e.altKey||e.metaKey||e.ctrlKey||e.button>0)return;
   const face=e.target.closest('.mesAvatarWrapper>.avatar');
   if(!face)return;
   const row=e.target.closest(valid+'[is_user=false]');
   if(!row||row.parentElement!==chat)return;
   if(face.parentElement.parentElement!==row)return;
   e.stopPropagation();e.preventDefault();
   people.open(face);
 }
 chat.addEventListener('click',handle,{capture:true,signal});
 const offStory=prefs.subscribe(['story'],()=>{if(enabled())for(const row of chat.children)mark(row);});
 function dispose(){
   offStory();
   for(const node of chat.querySelectorAll(':scope>.mes>.mes_block>.c90-lead'))node.remove();
   for(const node of chat.querySelectorAll('[data-c90-voice]'))node.removeAttribute('data-c90-voice');
   for(const node of chat.querySelectorAll('[data-c90-wide]'))node.removeAttribute('data-c90-wide');
 }
 return {mark,dispose}
}
