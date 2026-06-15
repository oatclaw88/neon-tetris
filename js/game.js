/* ===== Neon Tetris — game engine ===== */
(() => {
'use strict';

// ---- Config ----
const COLS = 10, ROWS = 20;
const HIDDEN = 2; // hidden rows above visible
const TOTAL_ROWS = ROWS + HIDDEN;

// tetromino definitions (4x4 matrices for clean rotation)
const SHAPES = {
  I: [
    [0,0,0,0],
    [1,1,1,1],
    [0,0,0,0],
    [0,0,0,0],
  ],
  O: [
    [1,1],
    [1,1],
  ],
  T: [
    [0,1,0],
    [1,1,1],
    [0,0,0],
  ],
  S: [
    [0,1,1],
    [1,1,0],
    [0,0,0],
  ],
  Z: [
    [1,1,0],
    [0,1,1],
    [0,0,0],
  ],
  J: [
    [1,0,0],
    [1,1,1],
    [0,0,0],
  ],
  L: [
    [0,0,1],
    [1,1,1],
    [0,0,0],
  ],
};

const COLORS = {
  I:'#5ad1ff', O:'#ffd95a', T:'#b388ff',
  S:'#5aff9e', Z:'#ff5a7a', J:'#5a8aff', L:'#ffae5a',
  G:'#3a3f66', // ghost
};

const TYPES = ['I','O','T','S','Z','J','L'];

// ---- Themes ----
const THEMES = {
  neon:     { label:'🌙', grid:'rgba(120,140,255,0.06)', glow:6 },
  day:      { label:'☀️', grid:'rgba(40,60,120,0.10)',   glow:3 },
  midnight: { label:'🌑', grid:'rgba(80,80,110,0.08)',   glow:10 },
  sunset:   { label:'🌅', grid:'rgba(255,170,100,0.07)', glow:5 },
};
const THEME_KEYS = Object.keys(THEMES);
let themeIdx = Math.max(0, THEME_KEYS.indexOf(localStorage.getItem('neonTetrisTheme')||'neon'));
let GRID_COLOR = THEMES[THEME_KEYS[themeIdx]].grid;
let GLOW = THEMES[THEME_KEYS[themeIdx]].glow;
function cycleTheme(){
  themeIdx = (themeIdx+1) % THEME_KEYS.length;
  const k = THEME_KEYS[themeIdx];
  document.documentElement.setAttribute('data-theme', k);
  GRID_COLOR = THEMES[k].grid;
  GLOW = THEMES[k].glow;
  themeBtn.textContent = THEMES[k].label;
  localStorage.setItem('neonTetrisTheme', k);
}

// scoring per lines cleared at level multiplier
const LINE_SCORE = [0, 100, 300, 500, 800];
const CLEAR_NAMES = ['','SINGLE','DOUBLE','TRIPLE','TETRIS'];

// gravity (ms per cell drop) by level
function gravityMs(level){ return Math.max(40, 800 - (level-1)*65); }

// ---- State ----
let board, cur, next, hold, canHold, bag, score, lines, level, best;
let dropAcc, lastTime, running, paused, gameOver, lockDelay, lockTimer, softDropping;
let clearAnim = null; // {rows:[], t:0}

// ---- DOM / Canvas ----
const boardCanvas = document.getElementById('board');
const bctx = boardCanvas.getContext('2d');
const nextCanvas = document.getElementById('nextCanvas');
const nctx = nextCanvas.getContext('2d');
const holdCanvas = document.getElementById('holdCanvas');
const hctx = holdCanvas.getContext('2d');

const elScore = document.getElementById('score');
const elLines = document.getElementById('lines');
const elLevel = document.getElementById('level');
const elBest = document.getElementById('best');
const elScoreM = document.getElementById('scoreM');
const elLinesM = document.getElementById('linesM');
const elLevelM = document.getElementById('levelM');

const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlayTitle');
const overlaySub = document.getElementById('overlaySub');
const overlayBtn = document.getElementById('overlayBtn');

const themeBtn = document.getElementById('themeBtn');
const muteBtn = document.getElementById('muteBtn');
const pauseBtn = document.getElementById('pauseBtn');
const restartBtn = document.getElementById('restartBtn');

// ---- Sizing (responsive) ----
let CELL = 30;
function resize(){
  // fit to viewport on mobile
  const maxBoardH = Math.min(window.innerHeight*0.6, 600);
  const maxBoardW = Math.min(window.innerWidth - 40, 340);
  let cell = Math.floor(Math.min(maxBoardW/COLS, maxBoardH/ROWS));
  cell = Math.max(18, Math.min(cell, 34));
  CELL = cell;
  const dpr = Math.min(window.devicePixelRatio||1, 2);
  // board
  boardCanvas.style.width = (CELL*COLS)+'px';
  boardCanvas.style.height = (CELL*ROWS)+'px';
  boardCanvas.width = CELL*COLS*dpr;
  boardCanvas.height = CELL*ROWS*dpr;
  bctx.setTransform(dpr,0,0,dpr,0,0);
  // hold/next
  [[holdCanvas,hctx],[nextCanvas,nctx]].forEach(([c,x])=>{
    const w = c===holdCanvas?4:4;
    const h = c===holdCanvas?4:12;
    c.style.width=(CELL*w)+'px';
    c.style.height=(CELL*h)+'px';
    c.width=CELL*w*dpr; c.height=CELL*h*dpr;
    x.setTransform(dpr,0,0,dpr,0,0);
  });
}
window.addEventListener('resize', resize);

// ---- Helpers ----
function emptyBoard(){
  const b = [];
  for (let r=0;r<TOTAL_ROWS;r++){ b.push(new Array(COLS).fill(0)); }
  return b;
}

function refillBag(){
  const b = TYPES.slice();
  for (let i=b.length-1;i>0;i--){
    const j = Math.floor(Math.random()*(i+1));
    [b[i],b[j]] = [b[j],b[i]];
  }
  bag = bag.concat(b);
}

function makePiece(type){
  const mat = SHAPES[type].map(row=>row.slice());
  const n = mat.length;
  return {
    type,
    mat,
    x: Math.floor((COLS - n)/2),
    y: type==='I' ? HIDDEN-1 : HIDDEN-2,
  };
}

function nextPiece(){
  if (!bag || bag.length < 7) refillBag();
  return makePiece(bag.shift());
}

function rotateMat(mat, dir){
  const n = mat.length;
  const r = [];
  for (let i=0;i<n;i++) r.push(new Array(n).fill(0));
  if (dir > 0){ // CW
    for (let y=0;y<n;y++) for (let x=0;x<n;x++) r[x][n-1-y]=mat[y][x];
  } else { // CCW
    for (let y=0;y<n;y++) for (let x=0;x<n;x++) r[n-1-x][y]=mat[y][x];
  }
  return r;
}

function collides(piece, mat, ox, oy){
  mat = mat || piece.mat;
  const n = mat.length;
  for (let y=0;y<n;y++){
    for (let x=0;x<n;x++){
      if (!mat[y][x]) continue;
      const bx = piece.x + x + ox;
      const by = piece.y + y + oy;
      if (bx<0 || bx>=COLS || by>=ROWS+HIDDEN) return true;
      if (by>=0 && board[by] && board[by][bx]) return true;
    }
  }
  return false;
}

function tryMove(dx, dy){
  if (!cur) return false;
  if (!collides(cur, cur.mat, dx, dy)){
    cur.x += dx; cur.y += dy;
    return true;
  }
  return false;
}

function tryRotate(dir){
  if (!cur) return false;
  if (cur.type==='O') return false;
  const rotated = rotateMat(cur.mat, dir);
  // wall kicks: try offsets
  const kicks = [0, -1, 1, -2, 2];
  for (const k of kicks){
    if (!collides(cur, rotated, k, 0)){
      cur.mat = rotated; cur.x += k;
      return true;
    }
  }
  return false;
}

function ghostY(){
  if (!cur) return 0;
  let dy = 0;
  while (!collides(cur, cur.mat, 0, dy+1)) dy++;
  return cur.y + dy;
}

function lockPiece(){
  if (!cur) return;
  const n = cur.mat.length;
  for (let y=0;y<n;y++){
    for (let x=0;x<n;x++){
      if (cur.mat[y][x]){
        const bx = cur.x+x, by = cur.y+y;
        if (by>=0 && by<TOTAL_ROWS) board[by][bx] = cur.type;
      }
    }
  }
  SFX.lock();
  checkClears();
}

function checkClears(){
  const cleared = [];
  for (let y=0;y<TOTAL_ROWS;y++){
    if (board[y].every(c=>c)) cleared.push(y);
  }
  if (cleared.length){
    clearAnim = {rows:cleared, t:0};
    // remove after animation handled in update; do scoring here
    const n = cleared.length;
    const gained = LINE_SCORE[n] * level;
    score += gained;
    lines += n;
    const newLevel = Math.floor(lines/10)+1;
    if (newLevel > level){
      level = newLevel;
      SFX.levelup();
    }
    // sound
    if (n===4) SFX.tetris(); else SFX['clear'+n]();
    updateHUD();
  } else {
    spawnNext();
  }
}

function finalizeClear(){
  if (!clearAnim) return;
  // remove cleared rows from bottom up
  const rows = clearAnim.rows.slice().sort((a,b)=>a-b);
  for (const r of rows){
    board.splice(r,1);
    board.unshift(new Array(COLS).fill(0));
  }
  clearAnim = null;
  spawnNext();
}

function spawnNext(){
  cur = next.shift();
  while (next.length < 5){ if (bag.length<7) refillBag(); next.push(makePiece(bag.shift())); }
  canHold = true;
  lockTimer = 0;
  // game over check
  if (collides(cur, cur.mat, 0, 0)){
    endGame();
  }
}

function doHold(){
  if (!canHold || !cur) return;
  const t = cur.type;
  if (hold){
    const h = hold.type;
    hold = makePiece(t);
    cur = makePiece(h);
  } else {
    hold = makePiece(t);
    cur = next.shift();
    while (next.length < 5){ if (bag.length<7) refillBag(); next.push(makePiece(bag.shift())); }
  }
  canHold = false;
  lockTimer = 0;
  SFX.hold();
  if (collides(cur, cur.mat, 0, 0)) endGame();
}

function hardDrop(){
  if (!cur) return;
  const gy = ghostY();
  const dist = gy - cur.y;
  cur.y = gy;
  score += dist*2;
  SFX.drop();
  lockPiece();
  updateHUD();
}

// ---- Rendering ----
function drawCell(ctx, x, y, type, alpha=1, ghost=false){
  const size = CELL;
  const px = x*size, py = y*size;
  if (ghost){
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = COLORS.G;
    ctx.fillRect(px+1, py+1, size-2, size-2);
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = COLORS[type] || COLORS.G;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px+1.5, py+1.5, size-3, size-3);
    ctx.globalAlpha = 1;
    return;
  }
  ctx.globalAlpha = alpha;
  const base = COLORS[type] || '#888';
  // gradient fill
  const grd = ctx.createLinearGradient(px, py, px, py+size);
  grd.addColorStop(0, shade(base, 1.25));
  grd.addColorStop(1, shade(base, 0.78));
  ctx.fillStyle = grd;
  ctx.fillRect(px, py, size, size);
  // top highlight
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(px, py, size, size*0.18);
  // border
  ctx.strokeStyle = shade(base, 0.5);
  ctx.lineWidth = 1;
  ctx.strokeRect(px+0.5, py+0.5, size-1, size-1);
  // glow
  ctx.shadowColor = base;
  ctx.shadowBlur = GLOW;
  ctx.strokeStyle = shade(base,1.1);
  ctx.strokeRect(px+1, py+1, size-2, size-2);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

function shade(hex, f){
  const c = hex.replace('#','');
  const r = Math.min(255, Math.round(parseInt(c.substr(0,2),16)*f));
  const g = Math.min(255, Math.round(parseInt(c.substr(2,2),16)*f));
  const b = Math.min(255, Math.round(parseInt(c.substr(4,2),16)*f));
  return `rgb(${r},${g},${b})`;
}

function drawBoard(){
  const w = COLS*CELL, h = ROWS*CELL;
  bctx.clearRect(0,0,w,h);
  // grid
  bctx.strokeStyle = GRID_COLOR;
  bctx.lineWidth = 1;
  for (let x=0;x<=COLS;x++){ bctx.beginPath(); bctx.moveTo(x*CELL,0); bctx.lineTo(x*CELL,h); bctx.stroke(); }
  for (let y=0;y<=ROWS;y++){ bctx.beginPath(); bctx.moveTo(0,y*CELL); bctx.lineTo(w,y*CELL); bctx.stroke(); }

  // locked cells (skip hidden rows)
  for (let y=HIDDEN;y<TOTAL_ROWS;y++){
    for (let x=0;x<COLS;x++){
      if (board[y][x]){
        let alpha = 1;
        if (clearAnim && clearAnim.rows.includes(y)){
          // flash + shrink
          const p = Math.min(1, clearAnim.t/0.32);
          alpha = 1 - p;
        }
        drawCell(bctx, x, y-HIDDEN, board[y][x], alpha);
      }
    }
  }

  // ghost + current piece
  if (cur && !clearAnim){
    const gy = ghostY();
    const n = cur.mat.length;
    for (let y=0;y<n;y++){
      for (let x=0;x<n;x++){
        if (cur.mat[y][x]){
          const by = cur.y+y - HIDDEN;
          if (by>=0) drawCell(bctx, cur.x+x, gy+y-HIDDEN, cur.type, 1, true);
        }
      }
    }
    for (let y=0;y<n;y++){
      for (let x=0;x<n;x++){
        if (cur.mat[y][x]){
          const by = cur.y+y - HIDDEN;
          if (by>=0) drawCell(bctx, cur.x+x, by, cur.type);
        }
      }
    }
  }
}

function drawMini(ctx, type){
  const w = ctx.canvas.clientWidth, h = ctx.canvas.clientHeight;
  ctx.clearRect(0,0,w,h);
  if (!type) return;
  const mat = SHAPES[type];
  // trim empty rows/cols for centering
  const n = mat.length;
  let minR=n,maxR=-1,minC=n,maxC=-1;
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) if (mat[y][x]){
    minR=Math.min(minR,y);maxR=Math.max(maxR,y);
    minC=Math.min(minC,x);maxC=Math.max(maxC,x);
  }
  const pw = maxC-minC+1, ph = maxR-minR+1;
  const cs = Math.min(Math.floor(w/4), Math.floor(h/ (ctx===nctx?12:4))) - 1;
  const offX = (w - pw*cs)/2;
  const offY = (h - ph*cs)/2;
  const tmp = CELL; CELL = cs;
  for (let y=minR;y<=maxR;y++){
    for (let x=minC;x<=maxC;x++){
      if (mat[y][x]){
        drawCell(ctx, (offX/cs)+(x-minC), (offY/cs)+(y-minR), type);
      }
    }
  }
  CELL = tmp;
}

function drawNext(){
  const w = nextCanvas.clientWidth, h = nextCanvas.clientHeight;
  nctx.clearRect(0,0,w,h);
  const count = Math.min(4, next.length);
  const slotH = h/4;
  const tmp = CELL;
  for (let i=0;i<count;i++){
    const type = next[i].type;
    const mat = SHAPES[type];
    const n = mat.length;
    let minR=n,maxR=-1,minC=n,maxC=-1;
    for (let y=0;y<n;y++) for (let x=0;x<n;x++) if (mat[y][x]){
      minR=Math.min(minR,y);maxR=Math.max(maxR,y);
      minC=Math.min(minC,x);maxC=Math.max(maxC,x);
    }
    const pw=maxC-minC+1, ph=maxR-minR+1;
    const cs = Math.min(Math.floor(w/4)-2, 18);
    const offX = (w - pw*cs)/2;
    const offY = i*slotH + (slotH-ph*cs)/2 + 4;
    CELL = cs;
    for (let y=minR;y<=maxR;y++) for (let x=minC;x<=maxC;x++){
      if (mat[y][x]) drawCell(nctx, (offX/cs)+(x-minC), (offY/cs)+(y-minR), type);
    }
  }
  CELL = tmp;
}

function drawHold(){
  drawMini(hctx, hold?hold.type:null);
}

function render(){
  drawBoard();
  drawNext();
  drawHold();
}

// ---- HUD ----
function updateHUD(){
  elScore.textContent = score;
  elLines.textContent = lines;
  elLevel.textContent = level;
  elScoreM.textContent = score;
  elLinesM.textContent = lines;
  elLevelM.textContent = level;
}

// ---- Loop ----
function update(dt){
  if (paused || gameOver || !running) return;
  if (clearAnim){
    clearAnim.t += dt;
    if (clearAnim.t >= 0.32){
      finalizeClear();
    }
    return;
  }
  if (!cur) return;

  const speed = softDropping ? Math.min(50, gravityMs(level)) : gravityMs(level);
  dropAcc += dt;
  // lock delay handling
  const grounded = collides(cur, cur.mat, 0, 1);
  if (grounded){
    lockTimer += dt;
    if (lockTimer >= 500){
      lockPiece();
      lockTimer = 0;
      return;
    }
  } else {
    lockTimer = 0;
  }
  if (dropAcc >= speed){
    dropAcc = 0;
    if (tryMove(0,1)){
      if (softDropping) score += 1;
    }
    updateHUD();
  }
}

let rafId;
function loop(time){
  if (!lastTime) lastTime = time;
  const dt = time - lastTime;
  lastTime = time;
  update(dt);
  render();
  rafId = requestAnimationFrame(loop);
}

// ---- Game flow ----
function newGame(){
  board = emptyBoard();
  bag = []; refillBag();
  next = [];
  for (let i=0;i<5;i++){ if(bag.length<7) refillBag(); next.push(makePiece(bag.shift())); }
  cur = null;
  hold = null;
  canHold = true;
  score = 0; lines = 0; level = 1;
  dropAcc = 0; lockTimer = 0; lastTime = 0;
  paused = false; gameOver = false; clearAnim = null; softDropping = false;
  best = parseInt(localStorage.getItem('neonTetrisBest')||'0',10);
  elBest.textContent = best;
  spawnNext();
  updateHUD();
  hideOverlay();
  running = true;
  SFX.start();
  Sound.startMusic();
  if (!rafId) rafId = requestAnimationFrame(loop);
}

function pause(){
  if (gameOver) return;
  paused = !paused;
  if (paused){
    showOverlay('PAUSED','press P or tap to resume','RESUME');
    Sound.stopMusic();
  } else {
    hideOverlay();
    Sound.startMusic();
  }
}

function endGame(){
  gameOver = true;
  running = false;
  if (score > best){
    best = score;
    localStorage.setItem('neonTetrisBest', String(best));
    elBest.textContent = best;
  }
  SFX.over();
  Sound.stopMusic();
  showOverlay('GAME OVER', `score ${score} · lines ${lines}`, 'PLAY AGAIN');
}

// ---- Overlay ----
function showOverlay(title, sub, btn){
  overlayTitle.textContent = title;
  overlaySub.textContent = sub;
  overlayBtn.textContent = btn;
  overlay.classList.remove('hidden');
}
function hideOverlay(){ overlay.classList.add('hidden'); }

overlayBtn.addEventListener('click', ()=>{
  if (gameOver) newGame();
  else if (paused) pause();
});

// ---- Input: keyboard ----
const heldKeys = {};
let keyRepeat = {};

document.addEventListener('keydown', (e)=>{
  if (['ArrowLeft','ArrowRight','ArrowDown','ArrowUp',' '].includes(e.key)) e.preventDefault();
  Sound.unlock();
  if (e.repeat) return;
  switch(e.key){
    case 'ArrowLeft': act('left'); break;
    case 'ArrowRight': act('right'); break;
    case 'ArrowDown': softDropping = true; break;
    case 'ArrowUp':
    case 'x':
    case 'X': act('rotate'); break;
    case 'z':
    case 'Z': act('rotateCCW'); break;
    case ' ': act('drop'); break;
    case 'c':
    case 'C':
    case 'Shift': act('hold'); break;
    case 'p':
    case 'P': pause(); break;
  }
});
document.addEventListener('keyup',(e)=>{
  if (e.key==='ArrowDown') softDropping=false;
});

// ---- Input: actions ----
function act(name){
  if (gameOver && name!=='drop') return;
  if (paused) { if (name==='drop'){} else return; }
  if (clearAnim) return;
  switch(name){
    case 'left': if (tryMove(-1,0)){ resetLock(); SFX.move(); } break;
    case 'right': if (tryMove(1,0)){ resetLock(); SFX.move(); } break;
    case 'rotate': if (tryRotate(1)){ resetLock(); SFX.rotate(); } break;
    case 'rotateCCW': if (tryRotate(-1)){ resetLock(); SFX.rotate(); } break;
    case 'drop': if (gameOver){ newGame(); } else hardDrop(); break;
    case 'hold': doHold(); break;
  }
}
function resetLock(){
  if (cur && collides(cur,cur.mat,0,1)) lockTimer = 0;
}

// ---- Input: touch buttons ----
document.querySelectorAll('#touch .tbtn').forEach(btn=>{
  const action = btn.dataset.act;
  let interval = null;
  const start = (e)=>{
    e.preventDefault();
    Sound.unlock();
    if (action==='left'||action==='right'||action==='down'){
      act(action);
      interval = setInterval(()=>act(action), action==='down'?40:110);
    } else {
      act(action);
    }
  };
  const end = ()=>{ if(interval){clearInterval(interval);interval=null;} };
  btn.addEventListener('touchstart', start, {passive:false});
  btn.addEventListener('touchend', end);
  btn.addEventListener('touchcancel', end);
  btn.addEventListener('mousedown', start);
  btn.addEventListener('mouseup', end);
  btn.addEventListener('mouseleave', end);
});

// swipe on board (optional gesture layer)
let touchStart=null;
boardCanvas.addEventListener('touchstart',(e)=>{
  if (e.touches.length===1){ touchStart={x:e.touches[0].clientX,y:e.touches[0].clientY,t:Date.now()}; }
  Sound.unlock();
},{passive:true});
boardCanvas.addEventListener('touchend',(e)=>{
  if (!touchStart) return;
  const t = e.changedTouches[0];
  const dx = t.clientX-touchStart.x, dy=t.clientY-touchStart.y;
  const adx=Math.abs(dx),ady=Math.abs(dy);
  const dt = Date.now()-touchStart.t;
  if (adx<18 && ady<18 && dt<220){ act('rotate'); } // tap = rotate
  else if (adx>ady){ act(dx>0?'right':'left'); }
  else { if (dy>50) act('drop'); }
  touchStart=null;
});

// ---- Toolbar ----
themeBtn.addEventListener('click', cycleTheme);
pauseBtn.addEventListener('click',()=>{Sound.unlock();pause();});
restartBtn.addEventListener('click',()=>{Sound.unlock();newGame();});
muteBtn.addEventListener('click',()=>{
  const m = !Sound.isMuted();
  Sound.setMuted(m);
  muteBtn.textContent = m?'🔇':'🔊';
  if (!m) Sound.startMusic();
});

// click overlay to resume
overlay.addEventListener('click',(e)=>{ if(e.target===overlay && paused) pause(); });

// ---- Boot ----
{ const k = THEME_KEYS[themeIdx];
  document.documentElement.setAttribute('data-theme', k);
  themeBtn.textContent = THEMES[k].label;
}
resize();
newGame();

})();
