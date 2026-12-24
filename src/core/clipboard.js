/** Only invoked from a user gesture. Keep the native selection/keyboard context on fallback. */
export async function copyPlainText(doc,win,text){
 // 用局域网 http 地址打开时没有 clipboard，也可能被浏览器拒绝，退回 execCommand。
 try{await win.navigator.clipboard.writeText(text);return true;}catch{}
 const previous=doc.activeElement, selection=win.getSelection(), ranges=[];
 for(let i=0;i<selection.rangeCount;i++)ranges.push(selection.getRangeAt(i).cloneRange());
 const field=doc.createElement('textarea');field.value=text;field.setAttribute('readonly','');field.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
 doc.body.append(field);field.select();
 const copied=doc.execCommand('copy');
 field.remove();previous.focus({preventScroll:true});
 selection.removeAllRanges();for(const r of ranges)selection.addRange(r);
 return copied;
}
