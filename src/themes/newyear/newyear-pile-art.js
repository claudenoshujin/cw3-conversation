// 三只小 Clawd 的元旦画法：灯笼、烟花筒、小日历。坐标以身体左上角为准。
const PAL={R:'#b5483a',r:'#8f372d',y:'#d9a441',Y:'#ecc46a',g:'#f0b860',w:'#f6ecd8',e:'#cdbb9a',k:'#6b574a',o:'#2b1d17','#':'#d97757'};
// 暗部和铁环在夜间提亮，免得融进深色背景。
const NIGHT={...PAL,r:'#a8503f',k:'#a08a76'};
// 每套从 top 行（相对身体顶部）开始画，脸部留到左右各两格，眼睛偏移一格也不出框。
const ART={
  cowboy:{top:-4,rows:['.......yy.......','....yyyyyyyy....','...RRrRRRRrRR...','..RRrRRRRRRrRR..','.RggggggggggggR.','.R############R.','.R############R.','#Rg##########gR#','#RRggggggggggRR#','..RRrRRRRRRrRR..','...#yyyyyyyy#...']},
  wizard:{top:-10,rows:['.......y........','...y.......y....','......y..Y...y..','..y..Y.yy.Y.....','......yYYy......','..RRRRRRRRRRRr..','..ewRRwwwRRwwe..','..eRRwwwRRwwwe..','..RRwwwRRwwwRr..','..############..','..############..','..############..','################','################','..ewRRwwwRRwwe..','..eRRwwwRRwwwe..','..RRRRRRRRRRRr..']},
  shades:{top:-5,rows:['...kk......kk...','.RRkkRRRRRRkkRR.','.RRkkRRRRRRkkRR.','.rrrrrrrrrrrrrr.','.ewwwwwwwwwwwwe.','.ewwwwwwwwwwwwe.','.ewwwwwwwwwwwwe.','.ewwwwwwwwwwwwe.','#ewwwwwRRwwwwwe#','#ewwwwRRRwwwwwe#','.ewwwwwRRwwwwwe.','.ewwwwRRRRwwwwe.','.eeeeeeeeeeeeee.']},
};
const EYES={shut:['..oo......oo....',1,2],half:['....o......o....',0,2],open:['....o......o....',0,1]};
const LEGS={stand:['...#.#....#.#...','...#.#....#.#...'],dangleA:['...#.#....#.#...','...#.#..........','...#.#..........'],dangleB:['...#.#....#.#...','..........#.#...','..........#.#...']};
export function newYearPileCells(name,eyes,pose,face,by,night=false){
  const c=[],pal=night?NIGHT:PAL,{top,rows}=ART[name],[look,dx,dy]=EYES[eyes];
  const grid=(lines,x,y)=>lines.forEach((line,j)=>[...line].forEach((ch,i)=>{if(ch!=='.')c.push([i+x,j+y,pal[ch]]);}));
  grid(rows,0,by+top);
  grid(eyes==='open'?[look,look]:[look],face+dx,by+dy);
  if(LEGS[pose])grid(LEGS[pose],0,by+8);
  // 灯笼底比身体窄，坐着时脚收在流苏两边，站着和垂脚时腿要接到灯笼底。
  if(name==='cowboy')grid(LEGS[pose]?['...#.#.RR.#.#...','.......yy.......']:['..##.R.RR.R.##..'],0,by+7);
  return c;
}
