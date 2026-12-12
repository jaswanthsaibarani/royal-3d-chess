const boardEl = document.getElementById('board');
const symbols = { w:{k:'♔',q:'♕',r:'♖',b:'♗',n:'♘',p:'♙'}, b:{k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'} };
let board, turn, selected, validMoves, history, captured, lastMove, flipped=false, timers, timerId, undoSnapshots=[];

function initialBoard(){
  const back=['r','n','b','q','k','b','n','r'];
  undoSnapshots=[];
  board=Array.from({length:8},()=>Array(8).fill(null));
  for(let c=0;c<8;c++){ board[0][c]={type:back[c],color:'b'}; board[1][c]={type:'p',color:'b'}; board[6][c]={type:'p',color:'w'}; board[7][c]={type:back[c],color:'w'}; }
  turn='w'; selected=null; validMoves=[]; history=[]; captured={w:[],b:[]}; lastMove=null;
  timers={w:600,b:600};
  render(); updateClocks();
}

function isInside(r,c){return r>=0&&r<8&&c>=0&&c<8}
function enemy(piece,color){return piece && piece.color!==color}
function pathClear(from,to){
  const dr=Math.sign(to.r-from.r), dc=Math.sign(to.c-from.c);
  let r=from.r+dr,c=from.c+dc;
  while(r!==to.r||c!==to.c){ if(board[r][c]) return false; r+=dr;c+=dc; }
  return true;
}
function pawnMoves(r,c,p){
  const out=[]; const dir=p.color==='w'?-1:1; const start=p.color==='w'?6:1;
  if(isInside(r+dir,c)&&!board[r+dir][c]){ out.push({r:r+dir,c}); if(r===start&&!board[r+2*dir][c])out.push({r:r+2*dir,c}); }
  for(const dc of [-1,1]){const rr=r+dir,cc=c+dc;if(isInside(rr,cc)&&enemy(board[rr][cc],p.color))out.push({r:rr,c:cc,capture:true});}
  return out;
}
function knightMoves(r,c,p){
  const out=[];
  for(const [dr,dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]){const rr=r+dr,cc=c+dc;if(isInside(rr,cc)&&(!board[rr][cc]||enemy(board[rr][cc],p.color)))out.push({r:rr,c:cc,capture:!!board[rr][cc]});}
  return out;
}
function slidingMoves(r,c,p,directions){
  const out=[];
  for(const [dr,dc] of directions){let rr=r+dr,cc=c+dc;while(isInside(rr,cc)){if(!board[rr][cc])out.push({r:rr,c:cc});else{if(enemy(board[rr][cc],p.color))out.push({r:rr,c:cc,capture:true});break}rr+=dr;cc+=dc;}}
  return out;
}
function kingMoves(r,c,p){
  const out=[];
  for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if(dr||dc){const rr=r+dr,cc=c+dc;if(isInside(rr,cc)&&(!board[rr][cc]||enemy(board[rr][cc],p.color)))out.push({r:rr,c:cc,capture:!!board[rr][cc]});}
  return out;
}
function getMoves(r,c){
  const p=board[r][c]; if(!p)return[];
  if(p.type==='p')return pawnMoves(r,c,p);
  if(p.type==='n')return knightMoves(r,c,p);
  if(p.type==='b')return slidingMoves(r,c,p,[[-1,-1],[-1,1],[1,-1],[1,1]]);
  if(p.type==='r')return slidingMoves(r,c,p,[[-1,0],[1,0],[0,-1],[0,1]]);
  if(p.type==='q')return slidingMoves(r,c,p,[[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]]);
  if(p.type==='k')return kingMoves(r,c,p);
  return [];
}

function render(){
  boardEl.innerHTML='';
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){
    const sq=document.createElement('div');
    sq.className=`square ${(r+c)%2?'dark':'light'}`;
    sq.dataset.r=r;sq.dataset.c=c;
    if(selected&&selected.r===r&&selected.c===c)sq.classList.add('selected');
    if(lastMove&&(lastMove.from.r===r&&lastMove.from.c===c||lastMove.to.r===r&&lastMove.to.c===c))sq.classList.add('last');
    const vm=validMoves.find(m=>m.r===r&&m.c===c); if(vm){sq.classList.add('valid');if(vm.capture)sq.classList.add('capture')}
    const p=board[r][c];
    if(p){const pe=document.createElement('span');pe.className=`piece ${p.color==='w'?'white':'black'}`;pe.textContent=symbols[p.color][p.type];sq.appendChild(pe)}
    if(c===0){const rank=document.createElement('span');rank.className='coord rank';rank.textContent=8-r;sq.appendChild(rank)}
    if(r===7){const file=document.createElement('span');file.className='coord file';file.textContent=String.fromCharCode(97+c);sq.appendChild(file)}
    sq.addEventListener('click',onSquare);
    boardEl.appendChild(sq);
  }
  updateStatus();
}
function onSquare(e){
  const sq=e.currentTarget,r=+sq.dataset.r,c=+sq.dataset.c,p=board[r][c];
  if(selected){
    const move=validMoves.find(m=>m.r===r&&m.c===c);
    if(move){makeMove(selected.r,selected.c,r,c);return}
  }
  if(p&&p.color===turn){selected={r,c};validMoves=getMoves(r,c)}else{selected=null;validMoves=[]}
  render();
}
function algebra(r,c,promotion=''){
  const files='abcdefgh'; return files[c]+(8-r)+(promotion?`=${promotion.toUpperCase()}`:'');
}
function makeMove(fr,fc,tr,tc){
  undoSnapshots.push({
    board: JSON.stringify(board),
    turn,
    history: JSON.stringify(history),
    captured: JSON.stringify(captured),
    lastMove: JSON.stringify(lastMove)
  });
  const p=board[fr][fc], target=board[tr][tc];
  board[tr][tc]=p;board[fr][fc]=null;
  if(p.type==='p'&&(tr===0||tr===7)){p.type='q';}
  if(target){captured[p.color].push(target);}
  const notation=(p.type==='p'?'':p.type.toUpperCase())+(target?'x':'')+algebra(tr,tc);
  history.push({color:p.color,notation,from:{r:fr,c:fc},to:{r:tr,c:tc}});
  lastMove={from:{r:fr,c:fc},to:{r:tr,c:tc}};selected=null;validMoves=[];turn=turn==='w'?'b':'w';
  renderHistory();renderCaptured();render();
}
function renderHistory(){
  const el=document.getElementById('moveHistory'); el.innerHTML='';
  for(let i=0;i<history.length;i+=2){const row=document.createElement('div');row.className='move-row';row.innerHTML=`<span class="num">${i/2+1}</span><span>${history[i]?.notation||''}</span><span>${history[i+1]?.notation||''}</span>`;el.appendChild(row)}
  el.scrollTop=el.scrollHeight;
}
function renderCaptured(){
  document.getElementById('capturedWhite').innerHTML=captured.w.map(p=>`<span>${symbols[p.color][p.type]}</span>`).join('');
  document.getElementById('capturedBlack').innerHTML=captured.b.map(p=>`<span>${symbols[p.color][p.type]}</span>`).join('');
}
function updateStatus(){
  document.getElementById('turnName').textContent=turn==='w'?'White':'Black';
  document.getElementById('turnDot').className='turn-dot'+(turn==='b'?' black':'');
  document.getElementById('whiteStatus').textContent=turn==='w'?'Your move':'Waiting';
  document.getElementById('blackStatus').textContent=turn==='b'?'Your move':'Waiting';
  document.getElementById('whiteCard').classList.toggle('active',turn==='w');
}
function updateClocks(){
  clearInterval(timerId);timerId=setInterval(()=>{if(timers[turn]>0){timers[turn]--;for(const color of ['w','b']){const m=Math.floor(timers[color]/60),s=String(timers[color]%60).padStart(2,'0');document.getElementById(color==='w'?'whiteClock':'blackClock').textContent=`${m}:${s}`}}},1000);
}
function toast(text){const el=document.getElementById('toast');el.textContent=text;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),1800)}

document.getElementById('resetBtn').addEventListener('click',()=>{initialBoard();renderHistory();renderCaptured();toast('New game started')});
document.getElementById('undoBtn').addEventListener('click',()=>{
  if(!undoSnapshots.length){toast('No move to undo');return}
  const snapshot=undoSnapshots.pop();
  board=JSON.parse(snapshot.board);
  turn=snapshot.turn;
  history=JSON.parse(snapshot.history);
  captured=JSON.parse(snapshot.captured);
  lastMove=JSON.parse(snapshot.lastMove);
  selected=null;validMoves=[];
  renderHistory();renderCaptured();render();toast('Move undone');
});
document.getElementById('resignBtn').addEventListener('click',()=>toast(turn==='w'?'White resigned':'Black resigned'));
document.getElementById('flipBtn').addEventListener('click',()=>{flipped=!flipped;document.getElementById('boardWrap').classList.toggle('rotated',flipped)});
let viewAngle=-28;
document.getElementById('rotateLeft').addEventListener('click',()=>{
  viewAngle-=10;
  document.getElementById('boardWrap').style.transform=`rotateX(58deg) rotateZ(${viewAngle}deg)`;
});
document.getElementById('rotateRight').addEventListener('click',()=>{
  viewAngle+=10;
  document.getElementById('boardWrap').style.transform=`rotateX(58deg) rotateZ(${viewAngle}deg)`;
});
initialBoard();
