// 三只小 Clawd 的圣诞画法：驯鹿、圣诞树、雪人。坐标以身体左上角为准。
const PAL={R:'#c23b3e',g:'#3f7d5c',d:'#2f6249',y:'#e8b64a',n:'#8b5e3c',w:'#fffaf0',e:'#c9beae',k:'#33292a',O:'#dd8a3c',o:'#2b1d17','#':'#d97757'};
const BODY=['..############..','..############..','..############..','################','################','..############..','..############..','..############..'];
const ANTLERS=['.n..n......n..n.','.nn.n......n.nn.','..nnn......nnn..','....n......n....','nn..n......n..nn'];
const TREE=['.......yy.......','......yyyy......','.......yy.......','......gggg......','.....ggggRd.....','....ggggggdd....','.....yggggd.....','....gggggRgd....','...ggRgggggdd...','..ggggggyggggd..'];
const SKIRT=['..ggggggggggdd..','.gyggggRggggygd.','ggggRgggggyggRgd'];
const SNOW=['..ewwwwwwwwwwe..','..ewwwwwwwwwwe..','..ewwwwwwwwwwe..','..ewwwwwwwwwwe..','..RRRRRRRRRRRR..','.ewwwwwwwwRRwwe.','ewwwwwwkwwRRwwwe','.eewwwwkwwwwwee.'];
const TOPHAT=['....kkkkkkkk....','....kkkkkkkk....','....RRRRRRRR....','..kkkkkkkkkkkk..'];
export function christmasPileCells(name,eyes,pose,face,by,night=false){
  const c=[];const grid=(rows,x,y)=>rows.forEach((row,j)=>[...row].forEach((ch,i)=>{if(ch!=='.')c.push([i+x,j+y,night&&ch==='k'?'#5a4c4e':PAL[ch]]);}));
  grid(name==='shades'?SNOW:BODY,0,by);
  if(name==='cowboy'){grid(ANTLERS,0,by-5);grid(['..gggggggggggg..','..........gg....','..........gg....'],0,by+5);}
  if(name==='wizard'){grid(TREE,0,by-10);grid(SKIRT,0,by+5);}
  if(name==='shades')grid(TOPHAT,0,by-4);
  if(eyes==='shut')grid(['..oo......oo....'],face+1,by+2);
  else if(eyes==='half')grid(['....o......o....'],face,by+2);
  else grid(['....o......o....','....o......o....'],face,by+1);
  if(name==='cowboy')grid(['.......RR.......','.......RR.......'],face,by+3);
  if(name==='shades')grid(['.......OOO......'],face,by+3);
  if(pose==='stand')grid(['...#.#....#.#...','...#.#....#.#...'],0,by+8);
  if(pose==='dangleA')grid(['...#.#....#.#...','...#.#..........','...#.#..........'],0,by+8);
  if(pose==='dangleB')grid(['...#.#....#.#...','..........#.#...','..........#.#...'],0,by+8);
  return c;
}
