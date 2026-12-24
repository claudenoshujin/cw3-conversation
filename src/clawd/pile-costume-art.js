// Body-relative costume cells; physics, hit boxes and stored positions stay native.
const PAL={'#':'#d97757',s:'#bf684c',o:'#2b1d17',w:'#fbf8f1',e:'#ece7de',k:'#cdc6ba',K:'#1a1820',D:'#ee7d31',P:'#7a5aa6',L:'#c9b3f7',g:'#ffcd73',C:'#2b2239',R:'#a33a4a',A:'#ff8a09',W:'#fff9ef'};
const BODY=['..############..','..############..','..############..','################','################','..############..','..############..','..############..'];
const CAPE=['C..............C','CR............RC','CR.KKKKKKKKKK.RC','CC.KWKKKKKKWK.CC','CCC.KKK..KKK.CCC','CCCCC......CCCCC','CCCCCCCAACCCCCCC','CCCCCC.AA.CCCCCC','CCCC........CCCC','CCC..........CCC','CC............CC'];
const HAT=['....PPPP........','...PP..PP.......','...P....PP......','.......KK.......','......KKKK......','......KKDK......','.....KKKKKK.....','.....KDKKKK.....','....KKKKKDKK....','....KKDKKKKK....','...KKKKKKKKKK...','.KKKKKKKKKKKKKK.'];
function halloweenPileCells(name,eyes,pose,face,by,night=false){
  let c=[];const grid=(rows,x,y)=>rows.forEach((row,j)=>[...row].forEach((ch,i)=>{if(ch!=='.')c.push([i+x,j+y,night&&ch==='K'&&name==='wizard'?'#36303f':night&&ch==='C'?'#40334f':PAL[ch]||ch]);}));
  // The sheet glides at a fixed height; native pose changes must not reveal a body or feet.
  if(name==='cowboy')by=8;else grid(BODY,0,by);
  if(name==='cowboy'){
    grid(['......kkkkkk......','....kkwwwwwwkk....','...kwwwwwwwwwwk...','..kwwwwwwwwwwwek..','.kwwwwwwwwwwwwwek.',eyes==='open'?'.kwwwowwwwwwowwek.':'.kwwwwwwwwwwwwwek.',eyes==='open'?'.kwwwowwwwwwowwek.':'.kwwoowwwwwwoowek.','kwwwwwwwwwwwwwwwek','kwwwwwwwwwwwwwwwek','.kwwwwwwwwwwwwwek.','.kwwwkwwwwwkwwwek.','.kkkk.kkkkk.kkkkk.'], -1,by-4);
  }else{
    if(name==='wizard')grid(HAT,0,by-12);
    if(name==='shades')grid(CAPE,0,by-1);
    else if(eyes==='shut')grid(['..oo......oo....'],face+1,by+2);
    else if(eyes==='half')grid(['....o......o....'],face,by+2);
    else grid(['....o......o....','....o......o....'],face,by+1);
  }
  c=c.filter(([,y])=>y<=by+7);
  if(name!=='cowboy'){
    if(pose==='stand')grid(['...#.#....#.#...','...#.#....#.#...'],0,by+8);
    if(pose==='dangleA')grid(['...#.#....#.#...','...#.#..........','...#.#..........'],0,by+8);
  }
  return c;
}
const XMAS={R:'#c23b3e',g:'#3f7d5c',d:'#2f6249',y:'#e8b64a',n:'#8b5e3c',w:'#fffaf0',e:'#c9beae',k:'#33292a',O:'#dd8a3c',o:PAL.o,'#':PAL['#']};
const ANTLERS=['.n..n......n..n.','.nn.n......n.nn.','..nnn......nnn..','....n......n....','nn..n......n..nn'];
const TREE=['.......yy.......','......yyyy......','.......yy.......','......gggg......','.....ggggRd.....','....ggggggdd....','.....yggggd.....','....gggggRgd....','...ggRgggggdd...','..ggggggyggggd..'];
const SKIRT=['..ggggggggggdd..','.gyggggRggggygd.','ggggRgggggyggRgd'];
const SNOW=['..ewwwwwwwwwwe..','..ewwwwwwwwwwe..','..ewwwwwwwwwwe..','..ewwwwwwwwwwe..','..RRRRRRRRRRRR..','.ewwwwwwwwRRwwe.','ewwwwwwkwwRRwwwe','.eewwwwkwwwwwee.'];
const TOPHAT=['....kkkkkkkk....','....kkkkkkkk....','....RRRRRRRR....','..kkkkkkkkkkkk..'];
function christmasPileCells(name,eyes,pose,face,by,night=false){
  const c=[];const grid=(rows,x,y)=>rows.forEach((row,j)=>[...row].forEach((ch,i)=>{if(ch!=='.')c.push([i+x,j+y,night&&ch==='k'?'#5a4c4e':XMAS[ch]]);}));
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
  return c;
}
export const pileCostumes={halloween:halloweenPileCells,christmas:christmasPileCells};
