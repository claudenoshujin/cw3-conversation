const INLINE_VOICE_TAGS = new Set(['Q', 'EM', 'STRONG', 'BR', 'A', 'SPAN']);

function isSpaceCode(code, ch) {
  if (code <= 32) return code === 32 || (code >= 9 && code <= 13);
  return code === 0x3000 || code === 0x00a0 || (code >= 0x1680 && /\s/.test(ch));
}

function scanFirstNonSpace(text) {
  if (!text) return '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (!isSpaceCode(code, text[i])) return text[i];
  }
  return '';
}

function firstNonSpaceChar(root) {
  if (root.firstChild !== undefined) {
    let cur = root.firstChild;
    while (cur) {
      if (cur.nodeType === 3) {
        const ch = scanFirstNonSpace(cur.data);
        if (ch) return ch;
      }
      if (cur.firstChild) { cur = cur.firstChild; continue; }
      while (cur && cur !== root && !cur.nextSibling) cur = cur.parentNode;
      if (!cur || cur === root) break;
      cur = cur.nextSibling;
    }
    return '';
  }
  const kids = root.childNodes;
  if (!kids.length) return scanFirstNonSpace(root.textContent);
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (node.nodeType === 3) {
      const ch = scanFirstNonSpace(node.data ?? node.textContent);
      if (ch) return ch;
      continue;
    }
    if (node.nodeType !== 1) continue;
    const childList = node.childNodes;
    if (!childList.length) {
      const ch = scanFirstNonSpace(node.textContent);
      if (ch) return ch;
      continue;
    }
    const own = Object.getOwnPropertyDescriptor(node, 'textContent')?.value;
    if (own) {
      const ch = scanFirstNonSpace(own);
      if (ch) return ch;
    }
    for (let i = childList.length - 1; i >= 0; i--) stack.push(childList[i]);
  }
  return '';
}

function textLengthExceeds(root, limit) {
  let total = 0;
  if (root.firstChild !== undefined) {
    let cur = root.firstChild;
    while (cur) {
      if (cur.nodeType === 3) {
        total += cur.data.length;
        if (total > limit) return true;
      }
      if (cur.firstChild) { cur = cur.firstChild; continue; }
      while (cur && cur !== root && !cur.nextSibling) cur = cur.parentNode;
      if (!cur || cur === root) break;
      cur = cur.nextSibling;
    }
    return false;
  }
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (node.nodeType === 3) {
      total += (node.data ?? node.textContent).length;
      if (total > limit) return true;
      continue;
    }
    if (node.nodeType !== 1) continue;
    const kids = node.childNodes;
    if (!kids.length) {
      total += node.textContent.length;
      if (total > limit) return true;
      continue;
    }
    const own = Object.getOwnPropertyDescriptor(node, 'textContent')?.value;
    if (own) {
      total += own.length;
      if (total > limit) return true;
    }
    for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
  }
  return false;
}

function hasDirectParaBreak(body) {
  for (const child of body.children) {
    if (child.tagName !== 'P') continue;
    for (const inner of child.children) if (inner.tagName === 'BR') return true;
  }
  return false;
}

/** Paint only ST-owned plain paragraphs. Never replace message HTML or touch
 * the chat model, tokenizer or composer. Reuse the existing code-decoration
 * lane on mount, history extension and affected-message lifecycle events. */
export function mountStory({chat,root,prefs,signal}){
 const enabled=()=>root.hasAttribute('data-c90');
 const isOpen=d=>Boolean(d.open??d.hasAttribute('open'));
 // 思考卡片要盖住左边头像和时间那一栏。头像、时间或窗口宽度变了，这一栏也会变，展开期间要一直量。
 const resize=new root.ownerDocument.defaultView.ResizeObserver(entries=>{
   for(const {target:details} of entries){
     const block=details.closest('.mes_block');
     if(!block)continue;
     const dx=Math.round(details.getBoundingClientRect().left-block.getBoundingClientRect().left);
     details.style.setProperty('--cwn-head-w',Math.max(0,dx)+'px');
   }
 });
 const track=details=>isOpen(details)?resize.observe(details):resize.unobserve(details);
 function mark(row) {
   if (!enabled()||!row.classList?.contains('mes')||row.getAttribute('is_system')!=='false')return;
   let block=null;
   for(const c of row.children)if(c.classList.contains('mes_block')){block=c;break;}
   if(!block)return;
   let body=null,details=null;
   for(const c of block.children){
     if(c.classList.contains('mes_text'))body=c;
     else if(c.classList.contains('mes_reasoning_details')&&isOpen(c))details=c;
   }
   if(!body)return;
   const paragraphs=[];
   for(const c of body.children){
     if(c.nodeType!==1)continue;
     if(c.classList.contains('edit_textarea'))return;
     if(c.tagName==='P'&&!c.id&&!c.hasAttribute('style')&&!c.hasAttribute('data-component'))paragraphs.push(c);
   }
   for(const para of paragraphs){
     const firstEl=para.firstElementChild;
     if(firstEl&&!INLINE_VOICE_TAGS.has(firstEl.tagName))continue;
     const key=firstNonSpaceChar(para);
     const voice=!!key&&'「『“'.includes(key);
     if(para.hasAttribute('data-c90-voice')!==voice)para.toggleAttribute('data-c90-voice',voice);
   }
   if(row.getAttribute('is_user')==='true'){
     const wide=paragraphs.length>1||hasDirectParaBreak(body)||textLengthExceeds(body,90);
     if(row.hasAttribute('data-c90-wide')!==wide)row.toggleAttribute('data-c90-wide',wide);
   }
   if(details)track(details);
 }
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
