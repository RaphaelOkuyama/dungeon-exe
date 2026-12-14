const active = 'get_challenge_state() === ChallengeState.Active';

export const JAVASCRIPT_CHALLENGE_REFERENCES: Readonly<Record<string, string>> = {
  snake: `const [w,h]=get_board_size();
while (${active}) {
  const [x,y]=get_snake_head();
  let dir=South;
  if (y===0) dir=x<w-1?East:South;
  else if (x===0) dir=North;
  else if (y===h-1) dir=West;
  else if (y%2===0) dir=x<w-1?East:South;
  else if (x>1) dir=West;
  move(dir);
}`,
  mirrors: `const mirrors=get_mirrors();
for (let mask=1; ${active} && mask<2**mirrors.length; mask++) {
  let bit=0; while ((mask & (1<<bit))===0) bit++;
  rotate_mirror(mirrors[bit]);
}`,
  life: `for (const [x,y] of [[4,4],[5,4],[4,5],[5,5]]) set_cell(x,y,true);
while (${active}) advance_generation();`,
  chess: `for (const [from,to] of get_legal_moves()) {
  play_chess_move(from,to);
  if (get_challenge_state()===ChallengeState.Victory) break;
  restart_challenge();
}`,
  sudoku: `const n=get_puzzle_size(), side=Math.sqrt(n);
const grid=[], holes=[], masks=[[],[],[]];
for (let i=0;i<n;i++) for (const m of masks) m.push(0);
function box(x,y) { return Math.floor(y/side)*side+Math.floor(x/side); }
for (let y=0;y<n;y++) {
  grid[y]=[];
  for (let x=0;x<n;x++) {
    const v=get_puzzle_cell(x,y); grid[y][x]=v;
    if (!v) holes.push([x,y]);
    else { const bit=1<<v; masks[0][y]|=bit; masks[1][x]|=bit; masks[2][box(x,y)]|=bit; }
  }
}
function fill(i) {
  if (i===holes.length) return true;
  const [x,y]=holes[i], k=box(x,y), occupied=masks[0][y]|masks[1][x]|masks[2][k];
  for (let v=1;v<=n;v++) {
    const bit=1<<v;
    if (occupied&bit) continue;
    grid[y][x]=v; masks[0][y]|=bit; masks[1][x]|=bit; masks[2][k]|=bit;
    if (fill(i+1)) return true;
    masks[0][y]^=bit; masks[1][x]^=bit; masks[2][k]^=bit;
  }
  return false;
}
if (fill(0)) for (const [x,y] of holes) set_puzzle_cell(x,y,grid[y][x]);`,
  towers: `const route=get_path(), [w,h]=get_board_size();
const cells=new Set(route.map(p=>p.join(","))), plans=[];
for (let y=h-1;y>=0;y--) for (let x=w-1;x>=0;x--) {
  if (cells.has(x+","+y)) continue;
  let hits=0;
  for (const [a,b] of route) if (Math.abs(a-x)<=2 && Math.abs(b-y)<=2) hits++;
  if (hits) plans.push([hits,x,y]);
}
plans.sort((a,b)=>b[0]-a[0]);
const price=get_tower_cost(Tower.Physical);
let pos=0;
function spend() {
  while (pos<plans.length && get_siege_gold()>=price) {
    const plan=plans[pos++]; build_tower(Tower.Physical,plan[1],plan[2]);
  }
}
spend(); start_siege(); while (${active}) { spend(); wait(12); }`,
  runes: `const [w,h]=get_board_size();
reveal_tile(Math.floor(w/2),Math.floor(h/2));
const flags=new Set(), cell=(x,y)=>y*w+x;
let more=true;
while (more && ${active}) {
  more=false;
  const facts=[];
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    if (!(${active}) || get_cell_state(x,y)!==CellState.Revealed) continue;
    let n=get_adjacent_count(x,y);
    const hidden=[];
    for (let j=Math.max(0,y-1);j<=Math.min(h-1,y+1);j++) for (let i=Math.max(0,x-1);i<=Math.min(w-1,x+1);i++) {
      if (flags.has(cell(i,j))) n--;
      else if (get_cell_state(i,j)===CellState.Hidden) hidden.push(cell(i,j));
    }
    if (hidden.length) facts.push([new Set(hidden),n]);
  }
  function apply(cells,n) {
    if (n!==0 && n!==cells.size) return;
    for (const p of cells) {
      const x=p%w,y=Math.floor(p/w);
      if (!(${active}) || get_cell_state(x,y)!==CellState.Hidden) continue;
      if (!n) reveal_tile(x,y); else { flags.add(p); flag_tile(x,y); }
      more=true;
    }
  }
  for (const [a,m] of facts) apply(a,m);
  if (!more) for (const [a,m] of facts) for (const [b,n] of facts) {
    if (a.size<b.size && Array.from(a).every(p=>b.has(p))) apply(new Set(Array.from(b).filter(p=>!a.has(p))),n-m);
  }
}`,
  sokoban: `const [w,h]=get_board_size();
const point=p=>p[0]+p[1]*w, dirs=[[North,-w],[South,w],[West,-1],[East,1]];
const walls=new Set();
for (let y=0;y<h;y++) for(let x=0;x<w;x++) if(get_board_cell(x,y)===BoardCell.Wall) walls.add(x+y*w);
const goals=new Set(get_goals().map(point)), queue=[[point(get_keeper_position()),get_blocks().map(point).sort((a,b)=>a-b),[]]], seen=new Set();
let answer=null;
for (let i=0;i<queue.length && answer===null;i++) {
  const [pos,blocks,path]=queue[i];
  if (blocks.every(b=>goals.has(b))) { answer=path; break; }
  for (const [dir,delta] of dirs) {
    const next=pos+delta;
    if (walls.has(next)) continue;
    const k=blocks.indexOf(next);
    let nextBlocks=blocks;
    if (k>=0) {
      const dest=next+delta;
      if (walls.has(dest)||blocks.includes(dest)) continue;
      if (!goals.has(dest)&&(walls.has(dest-1)||walls.has(dest+1))&&(walls.has(dest-w)||walls.has(dest+w))) continue;
      nextBlocks=blocks.slice(); nextBlocks[k]=dest; nextBlocks.sort((a,b)=>a-b);
    }
    const key=next+":"+nextBlocks.join(",");
    if (!seen.has(key)) { seen.add(key); queue.push([next,nextBlocks,path.concat(dir)]); }
  }
}
if (answer!==null) for (const dir of answer) move(dir);`,
  tetromino: `const [w,h]=get_board_size();
const shapes=new Map();
while (${active}) {
  const grid=get_board(), piece=get_current_piece(), heights=[], count=[];
  for (let y=0;y<h;y++) count[y]=grid[y].reduce((a,b)=>a+b,0);
  for(let x=0;x<w;x++) { let y=0; while(y<h && grid[y][x]===0) y++; heights[x]=y; }
  let best=Infinity, rotation=0, column=0;
  for(let r=0;r<4;r++) {
    const k=piece+":"+r;
    if (!shapes.has(k)) shapes.set(k,get_piece_shape(piece,r));
    const shape=shapes.get(k);
    let left=w,right=0;
    for (const [a] of shape) { if(a<left) left=a; if(a>right) right=a; }
    for (let x=-left;x<w-right;x++) {
      let y=h, cost=0;
      for(const [a,b] of shape) y=Math.min(y,heights[x+a]-1-b);
      if(y<0) continue;
      const rows={};
      for(const [a,b] of shape) { rows[y+b]=(rows[y+b]??0)+1; cost+=heights[x+a]-1-y-b; }
      for(const row of Object.keys(rows)) if(count[row]+rows[row]===w) cost-=22;
      if(cost<best) { best=cost; rotation=r; column=x; }
    }
  }
  for(let r=0;r<rotation && get_current_piece()===piece;r++) rotate_piece();
  if (!(${active}) || get_current_piece()!==piece) continue;
  let x=get_piece_position()[0];
  while(x<column && move_piece(East)) x++;
  while(x>column && move_piece(West)) x--;
  if(${active} && get_current_piece()===piece) drop_piece();
}`,
};
