/** Only invoked from a user gesture. Keep the native selection/keyboard context on fallback. */
export async function copyPlainText(doc,win,value){
 const text=String(value??'');
 if(win.navigator.clipboard?.writeText){
   try{await win.navigator.clipboard.writeText(text);return true;}catch{}
 }
 const previous=doc.activeElement, selection=win.getSelection(), ranges=[];
 if(selection)for(let i=0;i<selection.rangeCount;i++)ranges.push(selection.getRangeAt(i).cloneRange());
 const field=doc.createElement('textarea');field.value=text;field.setAttribute('readonly','');field.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
 doc.body.append(field);field.select();
 try{return doc.execCommand?.('copy')===true;}
 catch{return false;}
 finally{
   field.remove();previous?.focus?.({preventScroll:true});
   if(selection&&ranges.length){selection.removeAllRanges();for(const r of ranges)try{selection.addRange(r);}catch{}}
 }
}
