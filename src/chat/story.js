/** Paint only ST-owned plain paragraphs. Never replace message HTML or touch
 * the chat model, tokenizer or composer. Reuse the existing code-decoration
 * lane on mount, history extension and affected-message lifecycle events. */
export function mountStory({chat,root,people,prefs,signal}){
 const enabled=()=>root.hasAttribute('data-c90');
 const valid='.mes[is_system="false"]';
 // 思考卡片要盖住左边头像和时间那一栏。头像、时间或窗口宽度变了，这一栏也会变，展开期间要一直量。
 const resize=new root.ownerDocument.defaultView.ResizeObserver(entries=>{
   for(const {target:details} of entries){
     const block=details.closest('.mes_block');
     if(!block)continue;
     const dx=Math.round(details.getBoundingClientRect().left-block.getBoundingClientRect().left);
     details.style.setProperty('--cwn-head-w',Math.max(0,dx)+'px');
   }
 });
 const track=details=>details.open?resize.observe(details):resize.unobserve(details);
 function mark(row) {
   if (!enabled()||!row.matches(valid))return;
   const body=row.querySelector(':scope>.mes_block>.mes_text');
   if(body.querySelector(':scope>.edit_textarea'))return;
   const paragraphs=body.querySelectorAll(':scope>p:not([id],[style],[data-component])');
   for(const para of paragraphs){
     if(para.childElementCount&&!para.firstElementChild.matches('q,em,strong,br,a,span'))continue;
     const key=para.textContent.trimStart()[0];
     para.toggleAttribute('data-c90-voice',!!key&&'「『“'.includes(key));
   }
   if(row.getAttribute('is_user')==='true')
     row.toggleAttribute('data-c90-wide',paragraphs.length>1||!!body.querySelector(':scope>p>br')||body.textContent.length>90);
   const details=row.querySelector(':scope>.mes_block>.mes_reasoning_details[open]');
   if(details)track(details);
 }
 function handle(e){
   if(!enabled()||e.shiftKey||e.altKey||e.metaKey||e.ctrlKey)return;
   const face=e.target.closest(valid+'[is_user=false]>.mesAvatarWrapper>.avatar');
   if(!face)return;
   e.stopPropagation();e.preventDefault();
   people.open(face);
 }
 chat.addEventListener('click',handle,{capture:true,signal});
 chat.addEventListener('toggle',e=>{
   if(!enabled())return;
   const details=e.target;
   if(details?.matches?.('.mes_reasoning_details'))track(details);
 },{capture:true,signal});
 const offStory=prefs.subscribe(['story'],()=>{if(enabled())for(const row of chat.children)mark(row);});
 function dispose(){
   offStory();
   resize.disconnect();
   for(const node of chat.querySelectorAll('[data-c90-voice]'))node.removeAttribute('data-c90-voice');
   for(const node of chat.querySelectorAll('[data-c90-wide]'))node.removeAttribute('data-c90-wide');
   for(const node of chat.querySelectorAll('.mes_reasoning_details'))node.style.removeProperty('--cwn-head-w');
 }
 return {mark,dispose}
}
