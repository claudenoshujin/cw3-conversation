/** Local visual frames, with no host or interaction code. */
const palette={'#':'#d97757',s:'#bf684c',o:'#2b1d17',Z:'#1f1d1b',w:'#fbf8f1',B:'#5b8fb9',b:'#3f6f99',y:'#e8b64a',Y:'#fff3c4',n:'#8b5e3c',l:'#cc4f45'};
const body=['..############..','..############..','..############..','################','################','..############..','..############..','..############..'];
const cowboy=['.....nnnnnn.....','....nnnnnnnn....','....llllllll....','.nnnnnnnnnnnnnn.'];
const wizard=['...........b....','..........Bb....','.........BBB....','.......BBBBB....','......ByBBBBB...','.....BBBBBByBB..','..BBBBBBBBBBBB..'];
const eyes={shut:[[3,2,'oo'],[11,2,'oo']],half:[[4,2,'o'],[11,2,'o']],open:[[4,1,'o'],[4,2,'o'],[11,1,'o'],[11,2,'o']]};
const shades=[[3,1,'ZZZZ'],[9,1,'ZZZZ'],[7,1,'ZZ'],[3,2,'ZZZ'],[10,2,'ZZZ'],[4,1,'w'],[10,1,'w']];
const wand=[[0,3,'n'],[1,2,'n'],[2,1,'n'],[2,-1,'.y.'],[2,0,'yYy'],[2,1,'.y.']];
const legs={stand:['...#.#....#.#...','...#.#....#.#...'],walkA:['...#.#....#.#...','...#........#...'],walkB:['...#.#....#.#...','.....#....#.....'],dangleA:['...#.#....#.#...','...#.#..........','...#.#..........'],dangleB:['...#.#....#.#...','..........#.#...','..........#.#...']};
const cache=new Map();
export function pileArt(id,{eyes:eye='shut',pose='crouch',face=0}={},costume=null,night=false){
 const key=[id,eye,pose,face,costume?'costume':'core',Boolean(costume&&night)].join('-');
 if(cache.has(key))return cache.get(key);
 const pixels=[];
 function put(x,y,color){if(!color||x<0||x>=22||y<(!costume?0:-8)||y>=18)return;
   pixels.push('<path fill="'+color+'" d="M'+x+' '+y+'h1v1h-1z"/>');}
 const row=(text,x,y)=>[...text].forEach((c,i)=>put(x+i,y,palette[c]));
 const grid=(rows,x,y)=>rows.forEach((text,i)=>row(text,x,y+i));
 const base=pose==='crouch'?10:pose.startsWith('dangle')?7:8;
 if(costume){for(const [x,y,col] of costume(id,eye,pose.startsWith('walk')?'stand':pose,face,base,night))put(x,y,col);}
 else{
   if(id==='cowboy')grid(cowboy,0,base-4);if(id==='wizard')grid(wizard,0,base-7);
   grid(!face?body:body.map(s=>s.replace(/./g,(c,i)=>c==='#'&&i===(face>0?2:13)?'s':c)),0,base);
   if(legs[pose])grid(legs[pose],0,base+8);
   if(id==='shades'){if(eye==='open')for(const [x,y,s] of eyes.open)row(s,x+face,y+base);
     for(const [x,y,s] of shades)row(s,x+face,y+base+(eye==='open'?1:0));}
   else for(const [x,y,s] of eyes[eye])row(s,x+face,y+base);
   if(id==='wizard')for(const [x,y,s] of wand)row(eye==='open'?s.replaceAll('Y','w').replaceAll('y','Y'):s,x+15,y+base);
 }
 const result='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 '+(costume?'-8 22 26':'0 22 18')+'" shape-rendering="crispEdges">'+pixels.join('')+'</svg>');
 cache.set(key,result);return result;
}
