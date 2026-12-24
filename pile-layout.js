export const ids=['cowboy','shades','wizard'];
const finite=value=>typeof value==='number'&&Number.isFinite(value);
export const clamp=(value,width)=>Math.round(Math.min(Math.max(14,width-46),Math.max(14,finite(value)?value:14))/2)*2;
export function home(width){return {cowboy:{x:clamp(width-74,width),on:[]},shades:{x:clamp(width-46,width),on:[]},wizard:{x:clamp(width-60,width),on:['cowboy','shades']}};}
export function loadPile(value,width){
 if(!value||typeof value!=='object'||!ids.every(id=>finite(value[id]?.dx)))return home(width);
 const result=Object.fromEntries(ids.map(id=>[id,{x:clamp(width/2+value[id].dx,width),on:[...new Set((Array.isArray(value[id].on)?value[id].on:[]).filter(x=>x!==id&&(x==='big'||ids.includes(x))))]}]));
 function cyclic(id,seen=new Set()){if(id==='big')return false;if(seen.has(id))return true;const path=new Set(seen);path.add(id);return result[id].on.some(x=>cyclic(x,path));}
 for(const id of ids)if(cyclic(id))result[id].on=[];
 return result;
}
export function savePile(state,width){return Object.fromEntries(ids.map(id=>[id,{dx:Math.round(state[id].x-width/2),on:[...state[id].on]}]));}
export function depth(state,id,seen=new Set()){
 if(id==='big')return 13;
 if(seen.has(id)||!state[id].on.length)return 0;const next=new Set(seen);next.add(id);return 14+Math.max(...state[id].on.map(x=>depth(state,x,next)));
}
export function unseat(state,id){
 state[id].on=[];
 for(const side of ids)if(side!==id)state[side].on=state[side].on.filter(x=>x!==id);
}
export function dropPile(state,id,x,y,width){
 unseat(state,id);x=clamp(x,width);
 const overlap=ids.filter(other=>other!==id&&Math.abs(x-state[other].x)<27).sort((a,b)=>depth(state,b)-depth(state,a));
 if(y<8||!overlap.length){
   const free=pos=>ids.every(other=>other===id||state[other].on.length||Math.abs(state[other].x-pos)>=34);
   if(!free(x)){for(let dx=2;dx<width;dx+=2){const p=[clamp(x-dx,width),clamp(x+dx,width)].find(free);if(p!==undefined){x=p;break;}}}
 }else{
   const top=depth(state,overlap[0]);
   state[id].on=overlap.filter(other=>depth(state,other)===top);
 }
 state[id].x=x;
}