/** 排版变化前记下读到哪里；变化后调用返回的函数回到原处，原本贴着底部就继续贴底。 */
export function holdView(chat){
 if(chat.scrollHeight-chat.clientHeight-chat.scrollTop<8)return ()=>{chat.scrollTop=chat.scrollHeight;};
 const rect=chat.getBoundingClientRect(),x=rect.left+rect.width*.5,y=rect.top+Math.min(70,rect.height/2);
 const node=chat.ownerDocument.elementsFromPoint(x,y).find(el=>chat.contains(el)&&el.matches('.mes_text>p,.mes_text,.mes'));
 if(!node)return ()=>{};
 const offset=()=>node.getBoundingClientRect().top-chat.getBoundingClientRect().top, before=offset();
 return ()=>{chat.scrollTop+=offset()-before;};
}
