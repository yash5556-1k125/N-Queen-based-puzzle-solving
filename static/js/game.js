// ── State ─────────────────────────────────────────────────────
let N       = 6;
let queens  = [];   // queens[col] = row  (-1 = empty)
let lives   = 3;
let gameOver= false;
let placed  = 0;
let scores  = [];
let gameNum = 0;

const FILES = 'abcdefgh';

// ── SVG helpers ───────────────────────────────────────────────
function queenSVG(color) {
  return `<svg class="queen-svg" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="20" cy="8"  r="4"   fill="${color}"/>
    <circle cx="6"  cy="14" r="3.2" fill="${color}"/>
    <circle cx="34" cy="14" r="3.2" fill="${color}"/>
    <polygon points="6,17 10,32 20,26 30,32 34,17 20,20" fill="${color}"/>
    <rect x="8" y="32" width="24" height="4" rx="2" fill="${color}"/>
  </svg>`;
}

function heartSVG(filled) {
  const col = filled ? '#e24b4a' : '#555';
  return `<svg viewBox="0 0 24 24" fill="${filled ? col : 'none'}"
    stroke="${col}" stroke-width="2" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 21C12 21 3 14 3 8.5A5.5 5.5 0 0 1 12 5.5 5.5 5.5 0 0 1 21 8.5C21 14 12 21 12 21Z"/>
  </svg>`;
}

function checkSVG(c) {
  return `<svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <path d="M3 8l3.5 3.5L13 5" stroke="${c}" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

function xSVG(c) {
  return `<svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <path d="M4 4l8 8M12 4l-8 8" stroke="${c}" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

function warnSVG(c) {
  return `<svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <path d="M8 2l6.5 12H1.5L8 2z" stroke="${c}" stroke-width="1.5"/>
    <line x1="8" y1="7" x2="8" y2="10" stroke="${c}" stroke-width="1.5" stroke-linecap="round"/>
    <circle cx="8" cy="12" r="0.6" fill="${c}"/>
  </svg>`;
}

// ── Game init ─────────────────────────────────────────────────
function newGame() {
  N        = parseInt(document.getElementById('slider').value);
  queens   = Array(N).fill(-1);
  lives    = 3;
  gameOver = false;
  placed   = 0;

  document.getElementById('size-label').textContent = N + '×' + N;
  hideOverlay();
  setStatus('', 'Place all ' + N + ' queens so none attack each other.');
  renderLives();
  buildBoard();
}

// ── Board construction ────────────────────────────────────────
function buildBoard() {
  const board = document.getElementById('chess-board');
  const sz    = Math.min(54, Math.floor(440 / N));

  board.style.gridTemplateColumns = `repeat(${N}, ${sz}px)`;
  board.innerHTML = '';

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const cell      = document.createElement('div');
      cell.className  = 'cell ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
      cell.id         = `cl-${r}-${c}`;
      cell.style.width = cell.style.height = sz + 'px';
      cell.onclick    = () => handleClick(r, c);
      board.appendChild(cell);
    }
  }

  // Row numbers (left axis)
  const colAxis = document.getElementById('col-axis');
  colAxis.innerHTML = '';
  for (let r = 0; r < N; r++) {
    const s = document.createElement('div');
    s.className   = 'axis-lbl';
    s.style.height     = sz + 'px';
    s.style.lineHeight = sz + 'px';
    s.textContent = N - r;
    colAxis.appendChild(s);
  }

  // File letters (bottom axis)
  const rowAxis = document.getElementById('row-axis');
  rowAxis.style.width = (sz * N) + 'px';
  rowAxis.innerHTML   = '';
  for (let c = 0; c < N; c++) {
    const s = document.createElement('div');
    s.className   = 'axis-lbl';
    s.style.width = sz + 'px';
    s.textContent = FILES[c];
    rowAxis.appendChild(s);
  }

  renderBoard();
}

// ── Click handler ─────────────────────────────────────────────
async function handleClick(r, c) {
  if (gameOver) return;

  // Toggle off
  if (queens[c] === r) {
    queens[c] = -1;
    placed    = Math.max(0, placed - 1);
    renderBoard();
    setStatus('', 'Place all ' + N + ' queens so none attack each other.');
    return;
  }

  // Replace existing queen in col
  if (queens[c] >= 0) {
    queens[c] = -1;
    placed    = Math.max(0, placed - 1);
  }

  // Ask Python backend whether placement is safe
  const safe = await checkWithServer(c, r);

  if (!safe) {
    loseLife(c, r);
  } else {
    queens[c] = r;
    placed++;
    renderBoard();
    if (placed === N) win();
    else setStatus('ok', placed + ' of ' + N + ' queens placed.');
  }
}

// ── API call: check placement ─────────────────────────────────
async function checkWithServer(col, row) {
  try {
    const res  = await fetch('/api/check', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ n: N, queens, col, row })
    });
    const data = await res.json();
    return data.safe;
  } catch {
    // Fallback to client-side check if server unreachable
    return isSafeClient(col, row);
  }
}

// ── API call: get correct solution ───────────────────────────
async function fetchSolution() {
  try {
    const res  = await fetch(`/api/solution?n=${N}`);
    const data = await res.json();
    return data.solution;
  } catch {
    return solveClient();
  }
}

// ── Client-side fallbacks ─────────────────────────────────────
function isSafeClient(col, row) {
  for (let c = 0; c < N; c++) {
    if (queens[c] < 0 || c === col) continue;
    if (queens[c] === row)                          return false;
    if (Math.abs(queens[c] - row) === Math.abs(c - col)) return false;
  }
  return true;
}

function solveClient() {
  const sol = Array(N).fill(-1);
  function safe(col, row) {
    for (let c = 0; c < col; c++)
      if (sol[c] === row || Math.abs(sol[c] - row) === Math.abs(c - col)) return false;
    return true;
  }
  function solve(col) {
    if (col === N) return true;
    for (let r = 0; r < N; r++) if (safe(col, r)) { sol[col] = r; if (solve(col + 1)) return true; sol[col] = -1; }
    return false;
  }
  solve(0);
  return sol;
}

// ── Life lost ─────────────────────────────────────────────────
function loseLife(c, r) {
  lives--;
  renderLives();

  const cell = document.getElementById(`cl-${r}-${c}`);
  cell.classList.add('conflict-flash');
  cell.innerHTML = queenSVG('#e24b4a');

  setTimeout(() => {
    cell.classList.remove('conflict-flash');
    cell.innerHTML = '';
    if (lives === 0) fail();
    else setStatus('warn', 'Wrong! That square is under attack. ' + lives + ' life' + (lives > 1 ? 's' : '') + ' left.');
  }, 600);
}

// ── Win / Fail ────────────────────────────────────────────────
function win() {
  gameOver = true;
  recordScore('Win', 3 - lives);
  renderBoard();
  showOverlay('success', 'You solved it!', 'All ' + N + ' queens placed with no conflicts!');
  setStatus('ok', 'Solved! Well done.');
}

function fail() {
  gameOver       = true;
  queens         = Array(N).fill(-1);
  placed         = 0;
  renderBoard();
  recordScore('Fail', 3);
  showOverlay('fail', 'Out of lives!', 'You used all 3 lives. Try again or see the answer.');
  setStatus('fail', 'Game over. No lives remaining.');
}

// ── Render helpers ────────────────────────────────────────────
function renderBoard() {
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const cell = document.getElementById(`cl-${r}-${c}`);
      if (!cell) continue;
      cell.className = 'cell ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
      if (gameOver) cell.classList.add('no-click');
      cell.innerHTML = queens[c] === r ? queenSVG('#3C3489') : '';
    }
  }
}

function renderLives() {
  const row = document.getElementById('lives-row');
  row.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const s = document.createElement('div');
    s.innerHTML = heartSVG(i < lives);
    row.appendChild(s);
  }
}

// ── Status bar ────────────────────────────────────────────────
function setStatus(type, txt) {
  const bar  = document.getElementById('status-bar');
  const icon = document.getElementById('status-icon');
  const text = document.getElementById('status-text');

  bar.className  = 'status-bar ' + type;   // CSS handles colors
  text.textContent = txt;
  icon.innerHTML = '';

  if (type === 'ok')   icon.innerHTML = checkSVG('#c0dd97');
  if (type === 'fail') icon.innerHTML = xSVG('#f7c1c1');
  if (type === 'warn') icon.innerHTML = warnSVG('#fac775');
}

// ── Show correct answer ───────────────────────────────────────
async function showAnswer() {
  if (!gameOver) {
    setStatus('warn', 'Finish or lose the game first to see the answer.');
    return;
  }

  const sol = await fetchSolution();

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const cell = document.getElementById(`cl-${r}-${c}`);
      if (!cell) continue;
      cell.className = 'cell no-click ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
      cell.innerHTML = '';
      if (sol[c] === r) {
        cell.classList.add('solution-show');
        cell.innerHTML = queenSVG('#27500a');
      }
    }
  }

  setStatus('ok', 'Correct solution shown in green.');
  hideOverlay();
}

// ── Overlay ───────────────────────────────────────────────────
function showOverlay(type, title, msg) {
  const ov     = document.getElementById('overlay');
  const col    = type === 'success' ? '#c0dd97' : '#f7c1c1';
  const bg     = type === 'success' ? '#1a2e1a' : '#2e1a1a';
  const border = type === 'success' ? '#3b6d11' : '#a32d2d';

  ov.style.display  = 'block';
  ov.style.background = bg;
  ov.style.border   = `1px solid ${border}`;
  ov.innerHTML = `
    <h2 style="color:${col}">${title}</h2>
    <p style="color:${col};opacity:0.75">${msg}</p>
    <div class="btn-group">
      <button onclick="newGame()">Play again</button>
      ${type === 'fail' ? '<button onclick="showAnswer()">Show correct answer</button>' : ''}
    </div>`;
}

function hideOverlay() {
  document.getElementById('overlay').style.display = 'none';
}

// ── Scoreboard ────────────────────────────────────────────────
function recordScore(result, livesLost) {
  gameNum++;
  scores.unshift({ num: gameNum, n: N, result, livesLost });

  const list = document.getElementById('score-list');
  list.innerHTML = '';

  scores.slice(0, 8).forEach(s => {
    const d = document.createElement('div');
    d.className = 'score-row';
    d.innerHTML = `
      <span class="score-num">#${s.num}</span>
      <span class="score-size">${s.n}×${s.n}</span>
      <span class="score-badge ${s.result === 'Win' ? 'badge-win' : 'badge-fail'}">${s.result}</span>
      <span class="score-detail">${s.livesLost === 0 ? 'No lives lost' : s.livesLost + ' life' + (s.livesLost > 1 ? 's' : '') + ' lost'}</span>`;
    list.appendChild(d);
  });
}

// ── Slider label ──────────────────────────────────────────────
document.getElementById('slider').addEventListener('input', function () {
  document.getElementById('size-label').textContent = this.value + '×' + this.value;
});

// ── Boot ──────────────────────────────────────────────────────
newGame();
