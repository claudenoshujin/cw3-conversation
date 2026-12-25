export const ids=['cowboy','shades','wizard'];
const finite=value=>typeof value==='number'&&Number.isFinite(value);
export const clamp=(value,width)=>Math.round(Math.min(Math.max(14,width-46),Math.max(14,finite(value)?value:14))/2)*2;
export function home(width){return {cowboy:{x:clamp(width-80,width),on:[]},shades:{x:clamp(width-46,width),on:[]},wizard:{x:clamp(width-63,width),on:['cowboy','shades']}};}
export function loadPile(value,width){
 if(!value||typeof value!=='object'||!ids.every(id=>finite(value[id]?.dx)))return home(width);
 const result=Object.fromEntries(ids.map(id=>[id,{x:clamp(width/2+value[id].dx,width),on:[...new Set((Array.isArray(value[id].on)?value[id].on:[]).filter(x=>x!==id&&(x==='big'||ids.includes(x))))]}]));
 function cyclic(id,seen=new Set()){if(id==='big')return false;if(seen.has(id))return true;const path=new Set(seen);path.add(id);return result[id].on.some(x=>cyclic(x,path));}
 for(const id of ids)if(cyclic(id))result[id].on=[];
 // 变窄时会一起挤到边上，把地上重叠的挪开。
 const ground=ids.filter(id=>!result[id].on.length);
 ground.forEach((id,i)=>{if(ground.slice(0,i).some(o=>Math.abs(result[o].x-result[id].x)<reach(o)))dropPile(result,id,result[id].x,0,width);});
 return result;
}
export function savePile(state,width){return Object.fromEntries(ids.map(id=>[id,{dx:Math.round(state[id].x-width/2),on:[...state[id].on]}]));}
export function depth(state,id,seen=new Set()){
 if(id==='big')return 13;
 if(seen.has(id)||!state[id].on.length)return 0;const next=new Set(seen);next.add(id);return 14+Math.max(...state[id].on.map(x=>depth(state,x,next)));
}
export function above(state,id,base,seen=new Set()){
 if(id===base)return true;
 if(id==='big'||seen.has(id))return false;
 const next=new Set(seen);next.add(id);return state[id].on.some(x=>above(state,x,base,next));
}
// 离得比 reach 近就算在它上方；地上两只的间距也不小于 reach，所以不会叠进同一个位置。
const reach=other=>other==='big'?37:34;
/** 在 x 处松手会落到谁身上：取最高的，两只挨着就骑在中间。big 是大只所在的 x，不在场时为 null。 */
export function perch(state,id,x,{big=null,absent=null}={}){
 const at=other=>other==='big'?big:state[other].x;
 const near=[...ids,'big'].filter(o=>o!==absent&&(o==='big'?big!==null:!above(state,o,id))&&Math.abs(x-at(o))<reach(o))
   .sort((a,b)=>depth(state,b)-depth(state,a)||Math.abs(x-at(a))-Math.abs(x-at(b)));
 const on=near.filter(o=>depth(state,o)===depth(state,near[0])&&Math.abs(at(o)-at(near[0]))<=40);
 return {on,x:on.reduce((sum,o)=>sum+at(o),0)/on.length};
}
/** 放下 id，身上驮着的跟着走：离地够高就吸到下面那只的正上方，否则落在最近的空地。 */
export function dropPile(state,id,x,y,width,{big=null,absent=null}={}){
 const riders=ids.filter(o=>o!==id&&above(state,o,id)),from=state[id].x;
 state[id].on=[];x=clamp(x,width);
 const spot=perch(state,id,x,{big,absent});
 if(y>=8&&spot.on.length){state[id].on=spot.on;x=clamp(spot.x,width);}
 else{
   const free=pos=>ids.every(o=>o===id||o===absent||riders.includes(o)||state[o].on.length||Math.abs(state[o].x-pos)>=reach(o))&&(big===null||Math.abs(big-pos)>=reach('big'));
   for(let dx=0;dx<width;dx+=2){const p=[clamp(x-dx,width),clamp(x+dx,width)].find(free);if(p!==undefined){x=p;break;}}
 }
 state[id].x=x;
 for(const o of riders)state[o].x=clamp(state[o].x+x-from,width);
}
/** 从下往上，把叠着的都挪回支撑者的正上方。读取旧位置或宽度变化后用。 */
export function align(state,width,big=null){
 for(const id of [...ids].sort((a,b)=>depth(state,a)-depth(state,b))){
   const on=state[id].on.filter(o=>o!=='big'||big!==null);
   if(on.length)state[id].x=clamp(on.reduce((sum,o)=>sum+(o==='big'?big:state[o].x),0)/on.length,width);
 }
}
/** 把 id 从堆里抽走，原来踩着它的重新落到下面。 */
export function unseat(state,id,width,big=null){
 state[id].on=[];
 for(const o of ids)if(state[o].on.includes(id)){
   state[o].on=state[o].on.filter(x=>x!==id);
   dropPile(state,o,state[o].x,Infinity,width,{big,absent:id});
 }
}
