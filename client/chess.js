// =====================================================
// chess.js — Step 6: UI/UX 개선
// 추가: 턴 타이머, 쌍 기보, 현재 차례 강조, 체크 펄스
// =====================================================

const PIECES = {
  wK: '♚', wQ: '♛', wR: '♜',
  wB: '♝', wN: '♞', wP: '♟',
  bK: '♚', bQ: '♛', bR: '♜',
  bB: '♝', bN: '♞', bP: '♟',
  // 확장 모드(10x10) 전용 기물 — 대주교(A, 비숍+나이트) / 사령관(C, 룩+나이트)
  wA: 'A', wC: 'C', bA: 'A', bC: 'C',
};

const INITIAL_BOARD = [
  ['bR','bN','bB','bQ','bK','bB','bN','bR'],
  ['bP','bP','bP','bP','bP','bP','bP','bP'],
  [null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null],
  ['wP','wP','wP','wP','wP','wP','wP','wP'],
  ['wR','wN','wB','wQ','wK','wB','wN','wR'],
];

// 확장 모드(10x10): R N B A Q K B C N R — 대주교/사령관 추가
const BACK_RANK_EXT = ['R','N','B','A','Q','K','B','C','N','R'];
const INITIAL_BOARD_EXT = [
  BACK_RANK_EXT.map(t => 'b' + t),
  Array(10).fill('bP'),
  ...Array.from({ length: 6 }, () => Array(10).fill(null)),
  Array(10).fill('wP'),
  BACK_RANK_EXT.map(t => 'w' + t),
];

function getInitialBoard() {
  return state.expandedMode ? INITIAL_BOARD_EXT : INITIAL_BOARD;
}

// ── 게임 상태 ─────────────────────────────────────────
const state = {
  board:           null,
  selected:        null,
  possibleMoves:   [],
  currentTurn:     'w',
  myColor:         'w',
  moveHistory:     [],    // [{ notation, color }, ...]
  enPassantTarget: null,
  castling: {
    w: { kingSide: true, queenSide: true },
    b: { kingSide: true, queenSide: true },
  },
  gameOver:      false,
  capturedByW:   [],
  capturedByB:   [],
  timers:        { w: 600, b: 600 },  // 초 단위
  botMode:       false,
  botDifficulty: null,
  lastMove:      null,  // { fromRow, fromCol, toRow, toCol }
  expandedMode:  false, // 10x10 확장 모드 (대주교/사령관)
};

// 보드 한 변의 칸 수 — 일반 8x8 / 확장 모드 10x10
let BOARD_SIZE = 8;

// ── 타이머 ────────────────────────────────────────────
let timerInterval = null;  // socket.js 에서도 stopTimer() 호출 가능

const TIMER_SECONDS = 1800; // 30분

function initTimers() {
  state.timers = { w: TIMER_SECONDS, b: TIMER_SECONDS };
  renderAllTimers();
}

function startTimer() {
  stopTimer();
  if (state.gameOver) return;
  if (state.botMode) return;  // 봇 모드는 타이머 미사용
  timerInterval = setInterval(() => {
    if (state.gameOver) { stopTimer(); return; }
    const color = state.currentTurn;
    state.timers[color] = Math.max(0, state.timers[color] - 1);
    renderTimer(color);
    if (state.timers[color] === 0) {
      stopTimer();
      state.gameOver = true;
      setStatus('⏰ 시간 초과! | Time\'s up!');
      // 내 시간이 다 됐으면 서버에 알림
      if (typeof socket !== 'undefined' && state.roomId && color === state.myColor) {
        socket.emit('timeout', { roomId: state.roomId });
      }
    }
  }, 1000);
}

function stopTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
}

function formatTime(secs) {
  const m = String(Math.floor(secs / 60)).padStart(2, '0');
  const s = String(secs % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function renderTimer(color) {
  const isMe = color === state.myColor;
  const el   = document.getElementById(isMe ? 'my-timer' : 'opponent-timer');
  if (!el) return;
  const secs = state.timers[color];
  el.textContent = formatTime(secs);
  el.classList.toggle('timer-low',      secs < 60 && secs > 0);
  el.classList.toggle('timer-critical', secs <= 30 && secs > 0);
  el.classList.toggle('timer-out',      secs === 0);
}

function renderAllTimers() {
  renderTimer('w');
  renderTimer('b');
}

// ── DOM 참조 ──────────────────────────────────────────
const boardEl    = document.getElementById('board');
const statusEl   = document.getElementById('status-msg');
const moveListEl = document.getElementById('move-list');
const btnNewGame = document.getElementById('btn-new-game');
// btnResign은 socket.js에서 선언 및 처리

// =====================================================
// 초기화 & 렌더링
// =====================================================

function initGame() {
  BOARD_SIZE = state.expandedMode ? 10 : 8;
  boardEl.style.setProperty('--board-cols', BOARD_SIZE);
  state.board           = getInitialBoard().map(r => [...r]);
  state.selected        = null;
  state.possibleMoves   = [];
  state.currentTurn     = 'w';
  state.moveHistory     = [];
  state.enPassantTarget = null;
  state.castling        = {
    w: { kingSide: true, queenSide: true },
    b: { kingSide: true, queenSide: true },
  };
  state.gameOver    = false;
  state.capturedByW = [];
  state.capturedByB = [];
  state.lastMove    = null;
  moveListEl.innerHTML = '';
  initTimers();
  updateLabels();
  updateCapturedPieces();
  setActivePlayer();
  renderBoard();
  document.getElementById('game').classList.toggle('bot-mode', state.botMode);
  startTimer();
  setStatus(state.myColor === 'w'
    ? '내 차례입니다. | Your turn.'
    : (state.botMode
        ? '🤖 컴퓨터가 생각 중... | Computer thinking...'
        : '상대방 차례입니다. | Opponent\'s turn.'));
  maybeTriggerBot();
}

// ── 봇 차례면 약간의 지연 후 자동 수 두기 ────────────
function maybeTriggerBot() {
  if (!state.botMode || state.gameOver) return;
  if (state.currentTurn === state.myColor) return;
  const msg = state.botDifficulty === 'super-hard'
    ? '🤖 Stockfish 분석 중... | Stockfish analyzing...'
    : '🤖 컴퓨터가 생각 중... | Computer thinking...';
  setStatus(msg);
  setTimeout(triggerBotMove, 400);
}

async function triggerBotMove() {
  if (!state.botMode || state.gameOver) return;
  if (state.currentTurn === state.myColor) return;
  const turnAtStart = state.currentTurn;
  const move = await pickBotMove(state.board, state.currentTurn, state.botDifficulty);
  // await 동안 상태가 바뀌었을 수 있음 (로비 복귀, 다른 게임 시작 등)
  if (!state.botMode || state.gameOver) return;
  if (state.currentTurn !== turnAtStart) return;
  if (!move) return;
  applyMove(move.fromRow, move.fromCol, move.toRow, move.toCol);
}

// ── 보드 렌더링 (흑이면 뒤집기) ──────────────────────
function renderBoard() {
  boardEl.innerHTML = '';
  const inCheckColor = getCheckColor();
  const flip = state.myColor === 'b';

  for (let i = 0; i < BOARD_SIZE; i++) {
    for (let j = 0; j < BOARD_SIZE; j++) {
      const row = flip ? BOARD_SIZE - 1 - i : i;
      const col = flip ? BOARD_SIZE - 1 - j : j;
      boardEl.appendChild(createSquare(row, col, inCheckColor));
    }
  }
}

function createSquare(row, col, inCheckColor) {
  const sq = document.createElement('div');
  sq.classList.add('square', (row + col) % 2 === 1 ? 'light' : 'dark');
  sq.dataset.row = row;
  sq.dataset.col = col;

  // 마지막 이동 경로 강조 (출발지/도착지)
  if (state.lastMove) {
    const lm = state.lastMove;
    if (lm.fromRow === row && lm.fromCol === col) sq.classList.add('last-move-from');
    if (lm.toRow   === row && lm.toCol   === col) sq.classList.add('last-move-to');
  }

  if (state.selected && state.selected.row === row && state.selected.col === col)
    sq.classList.add('selected');

  const isTarget = state.possibleMoves.find(m => m.row === row && m.col === col);
  if (isTarget)
    sq.classList.add(state.board[row][col] ? 'possible-capture' : 'possible-move');

  const piece = state.board[row][col];
  if (inCheckColor && piece === inCheckColor + 'K')
    sq.classList.add('in-check');

  if (piece) {
    const span = document.createElement('span');
    span.classList.add('piece', piece[0] === 'w' ? 'piece-white' : 'piece-black');
    if (piece[1] === 'A' || piece[1] === 'C') span.classList.add('piece-letter');
    span.textContent = PIECES[piece];
    sq.appendChild(span);
  }

  sq.addEventListener('click', () => onSquareClick(row, col));
  return sq;
}

// ── 랭크/파일 레이블 갱신 ─────────────────────────────
function updateLabels() {
  const flip  = state.myColor === 'b';
  const rankNums    = Array.from({ length: BOARD_SIZE }, (_, i) => BOARD_SIZE - i);
  const fileLetters = Array.from({ length: BOARD_SIZE }, (_, i) => String.fromCharCode(97 + i));
  const ranks = flip ? [...rankNums].reverse()    : rankNums;
  const files = flip ? [...fileLetters].reverse() : fileLetters;
  const rankLabelsEl = document.querySelector('.rank-labels');
  const fileLabelsEl = document.querySelector('.file-labels');
  rankLabelsEl.innerHTML = ranks.map(r => `<span>${r}</span>`).join('');
  fileLabelsEl.innerHTML = files.map(f => `<span>${f}</span>`).join('');
}

// ── 잡은 기물 표시 ────────────────────────────────────
function updateCapturedPieces() {
  const myEl  = document.getElementById('my-captured');
  const oppEl = document.getElementById('opponent-captured');
  if (!myEl || !oppEl) return;
  const myCap  = state.myColor === 'w' ? state.capturedByW : state.capturedByB;
  const oppCap = state.myColor === 'w' ? state.capturedByB : state.capturedByW;
  myEl.textContent  = myCap.map(p => PIECES[p]).join('');
  oppEl.textContent = oppCap.map(p => PIECES[p]).join('');
}

// ── 현재 차례 플레이어 강조 ───────────────────────────
function setActivePlayer() {
  const meEl  = document.querySelector('.player-info.me');
  const oppEl = document.querySelector('.player-info.opponent');
  if (!meEl || !oppEl) return;
  const myTurn = state.currentTurn === state.myColor;
  meEl.classList.toggle('active-player',  myTurn);
  oppEl.classList.toggle('active-player', !myTurn);
}

// =====================================================
// 클릭 처리 & 이동
// =====================================================

function onSquareClick(row, col) {
  if (state.gameOver) return;
  const piece = state.board[row][col];

  if (state.selected && state.possibleMoves.find(m => m.row === row && m.col === col)) {
    applyMove(state.selected.row, state.selected.col, row, col);
    return;
  }
  if (piece && piece[0] === state.myColor && state.currentTurn === state.myColor) {
    state.selected      = { row, col };
    state.possibleMoves = getLegalMoves(row, col, state.board, state.currentTurn);
    renderBoard();
    return;
  }
  clearSelection();
}

function applyMove(fromRow, fromCol, toRow, toCol) {
  const board  = state.board;
  const piece  = board[fromRow][fromCol];
  const color  = piece[0];
  const type   = piece[1];
  let captured = board[toRow][toCol];
  let notation = '';

  // 앙파상
  if (type === 'P' && state.enPassantTarget &&
      toRow === state.enPassantTarget.row && toCol === state.enPassantTarget.col) {
    const capRow = color === 'w' ? toRow + 1 : toRow - 1;
    captured = board[capRow][toCol];
    board[capRow][toCol] = null;
  }

  // 포획 기물 기록
  if (captured) {
    if (color === 'w') state.capturedByW.push(captured);
    else               state.capturedByB.push(captured);
    updateCapturedPieces();
  }

  // 캐슬링
  if (type === 'K' && Math.abs(toCol - fromCol) === 2) {
    const rookFrom = toCol > fromCol ? 7 : 0;
    const rookTo   = toCol > fromCol ? toCol - 1 : toCol + 1;
    board[fromRow][rookTo]   = color + 'R';
    board[fromRow][rookFrom] = null;
    notation = toCol > fromCol ? 'O-O' : 'O-O-O';
  }

  board[toRow][toCol]     = piece;
  board[fromRow][fromCol] = null;

  // 앙파상 대상 갱신
  state.enPassantTarget = null;
  if (type === 'P' && Math.abs(toRow - fromRow) === 2)
    state.enPassantTarget = { row: (fromRow + toRow) / 2, col: toCol };

  // 캐슬링 권한 갱신
  if (type === 'K') {
    state.castling[color].kingSide  = false;
    state.castling[color].queenSide = false;
  }
  if (type === 'R') {
    if (fromCol === 7) state.castling[color].kingSide  = false;
    if (fromCol === 0) state.castling[color].queenSide = false;
  }

  // 폰 프로모션 (자동 퀸)
  if (type === 'P' && (toRow === 0 || toRow === BOARD_SIZE - 1)) {
    board[toRow][toCol] = color + 'Q';
    notation = notation || '=Q';
  }

  if (!notation) {
    const files = 'abcdefghijklmnopqrstuvwxyz'.slice(0, BOARD_SIZE);
    notation = PIECES[piece]
      + files[fromCol] + (BOARD_SIZE - fromRow)
      + (captured ? 'x' : '-')
      + files[toCol]  + (BOARD_SIZE - toRow);
  }

  addMoveHistory(notation, color);
  state.lastMove    = { fromRow, fromCol, toRow, toCol };
  state.currentTurn = color === 'w' ? 'b' : 'w';
  checkGameState();
  clearSelection();
}

// =====================================================
// 게임 상태 판정
// =====================================================

function checkGameState() {
  const color    = state.currentTurn;
  const inCheck  = isInCheck(color, state.board);
  const hasMoves = hasAnyLegalMove(color, state.board);
  const isMine   = color === state.myColor;
  const opp      = color === 'w' ? '흑(Black)' : '백(White)';

  if (!hasMoves) {
    state.gameOver = true;
    stopTimer();
    setStatus(inCheck
      ? '체크메이트! ' + opp + ' 승리! | Checkmate! ' + opp + ' wins!'
      : '스테일메이트! 무승부! | Stalemate! Draw!');
    if (state.botMode && typeof onGameOver === 'function') onGameOver();
  } else {
    startTimer();
    if (inCheck) {
      setStatus(isMine
        ? '⚠️ 체크! 내 차례입니다. | Check! Your turn.'
        : '⚠️ 체크! 상대 차례입니다. | Check! Opponent\'s turn.');
    } else {
      setStatus(isMine
        ? '내 차례입니다. | Your turn.'
        : '상대방 차례입니다. | Opponent\'s turn.');
    }
  }
  setActivePlayer();
  renderBoard();
  maybeTriggerBot();
}

function getCheckColor() {
  if (state.board && isInCheck('w', state.board)) return 'w';
  if (state.board && isInCheck('b', state.board)) return 'b';
  return null;
}

// =====================================================
// 이동 규칙
// =====================================================

function getLegalMoves(row, col, board, color) {
  return getRawMoves(row, col, board, color).filter(({ row: tr, col: tc }) =>
    !isInCheck(color, simulateMove(board, row, col, tr, tc))
  );
}

function getRawMoves(row, col, board, color) {
  const piece = board[row][col];
  if (!piece || piece[0] !== color) return [];
  switch (piece[1]) {
    case 'P': return pawnMoves(row, col, board, color);
    case 'R': return slidingMoves(row, col, board, color, [[1,0],[-1,0],[0,1],[0,-1]]);
    case 'B': return slidingMoves(row, col, board, color, [[1,1],[1,-1],[-1,1],[-1,-1]]);
    case 'Q': return slidingMoves(row, col, board, color, [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]);
    case 'N': return knightMoves(row, col, board, color);
    case 'K': return kingMoves(row, col, board, color);
    case 'A': return archbishopMoves(row, col, board, color);
    case 'C': return chancellorMoves(row, col, board, color);
    default:  return [];
  }
}

// 대주교(Archbishop): 비숍 + 나이트
function archbishopMoves(row, col, board, color) {
  return [
    ...slidingMoves(row, col, board, color, [[1,1],[1,-1],[-1,1],[-1,-1]]),
    ...knightMoves(row, col, board, color),
  ];
}

// 사령관(Chancellor): 룩 + 나이트
function chancellorMoves(row, col, board, color) {
  return [
    ...slidingMoves(row, col, board, color, [[1,0],[-1,0],[0,1],[0,-1]]),
    ...knightMoves(row, col, board, color),
  ];
}

function pawnMoves(row, col, board, color) {
  const moves = [], dir = color === 'w' ? -1 : 1, startRow = color === 'w' ? BOARD_SIZE - 2 : 1;
  if (inBounds(row + dir, col) && !board[row + dir][col]) {
    moves.push({ row: row + dir, col });
    if (row === startRow && !board[row + 2 * dir][col])
      moves.push({ row: row + 2 * dir, col });
  }
  for (const dc of [-1, 1]) {
    const tr = row + dir, tc = col + dc;
    if (!inBounds(tr, tc)) continue;
    const t = board[tr][tc];
    if (t && t[0] !== color) moves.push({ row: tr, col: tc });
    if (state.enPassantTarget?.row === tr && state.enPassantTarget?.col === tc)
      moves.push({ row: tr, col: tc });
  }
  return moves;
}

function slidingMoves(row, col, board, color, dirs) {
  const moves = [];
  for (const [dr, dc] of dirs) {
    let r = row + dr, c = col + dc;
    while (inBounds(r, c)) {
      const t = board[r][c];
      if (t) { if (t[0] !== color) moves.push({ row: r, col: c }); break; }
      moves.push({ row: r, col: c });
      r += dr; c += dc;
    }
  }
  return moves;
}

function knightMoves(row, col, board, color) {
  return [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]
    .map(([dr, dc]) => ({ row: row + dr, col: col + dc }))
    .filter(({ row: r, col: c }) => inBounds(r, c) && (!board[r][c] || board[r][c][0] !== color));
}

function kingMoves(row, col, board, color) {
  const moves = [];
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr, c = col + dc;
      if (inBounds(r, c) && (!board[r][c] || board[r][c][0] !== color))
        moves.push({ row: r, col: c });
    }
  // 캐슬링은 표준 8x8 모드에서만 지원 (확장 모드는 킹 위치가 달라 비활성화)
  if (BOARD_SIZE === 8) {
    const cr = color === 'w' ? 7 : 0;
    if (row === cr && col === 4 && !isSquareAttacked(cr, 4, color, board)) {
      if (state.castling[color].kingSide && !board[cr][5] && !board[cr][6] &&
          !isSquareAttacked(cr, 5, color, board) && !isSquareAttacked(cr, 6, color, board))
        moves.push({ row: cr, col: 6 });
      if (state.castling[color].queenSide && !board[cr][3] && !board[cr][2] && !board[cr][1] &&
          !isSquareAttacked(cr, 3, color, board) && !isSquareAttacked(cr, 2, color, board))
        moves.push({ row: cr, col: 2 });
    }
  }
  return moves;
}

function isInCheck(color, board) {
  const king = findKing(color, board);
  return king ? isSquareAttacked(king.row, king.col, color, board) : false;
}

function isSquareAttacked(row, col, color, board) {
  const opp = color === 'w' ? 'b' : 'w';
  for (let r = 0; r < BOARD_SIZE; r++)
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = board[r][c];
      if (p && p[0] === opp &&
          getAttackMoves(r, c, board, opp).find(m => m.row === row && m.col === col))
        return true;
    }
  return false;
}

function getAttackMoves(row, col, board, color) {
  const piece = board[row][col];
  if (!piece || piece[0] !== color) return [];
  switch (piece[1]) {
    case 'P': return pawnMoves(row, col, board, color);
    case 'R': return slidingMoves(row, col, board, color, [[1,0],[-1,0],[0,1],[0,-1]]);
    case 'B': return slidingMoves(row, col, board, color, [[1,1],[1,-1],[-1,1],[-1,-1]]);
    case 'Q': return slidingMoves(row, col, board, color, [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]);
    case 'N': return knightMoves(row, col, board, color);
    case 'K': return kingAdjacentMoves(row, col, board, color);
    case 'A': return archbishopMoves(row, col, board, color);
    case 'C': return chancellorMoves(row, col, board, color);
    default:  return [];
  }
}

function kingAdjacentMoves(row, col, board, color) {
  const moves = [];
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr, c = col + dc;
      if (inBounds(r, c) && (!board[r][c] || board[r][c][0] !== color))
        moves.push({ row: r, col: c });
    }
  return moves;
}

function findKing(color, board) {
  for (let r = 0; r < BOARD_SIZE; r++)
    for (let c = 0; c < BOARD_SIZE; c++)
      if (board[r][c] === color + 'K') return { row: r, col: c };
  return null;
}

function hasAnyLegalMove(color, board) {
  for (let r = 0; r < BOARD_SIZE; r++)
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = board[r][c];
      if (p && p[0] === color && getLegalMoves(r, c, board, color).length > 0) return true;
    }
  return false;
}

function simulateMove(board, fromRow, fromCol, toRow, toCol) {
  const next  = board.map(r => [...r]);
  const piece = next[fromRow][fromCol];
  const color = piece[0], type = piece[1];
  next[toRow][toCol] = piece;
  next[fromRow][fromCol] = null;
  if (type === 'P' && state.enPassantTarget?.row === toRow && state.enPassantTarget?.col === toCol)
    next[color === 'w' ? toRow + 1 : toRow - 1][toCol] = null;
  if (type === 'K' && Math.abs(toCol - fromCol) === 2) {
    const rf = toCol > fromCol ? 7 : 0;
    const rt = toCol > fromCol ? toCol - 1 : toCol + 1;
    next[fromRow][rt] = color + 'R';
    next[fromRow][rf] = null;
  }
  return next;
}

// =====================================================
// 유틸리티
// =====================================================

function inBounds(r, c) { return r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE; }

function clearSelection() {
  state.selected      = null;
  state.possibleMoves = [];
  renderBoard();
}

function setStatus(msg) { if (statusEl) statusEl.textContent = msg; }

// ── 이동 기록 (쌍 형식: 1. e4  e5) ───────────────────
function addMoveHistory(notation, color) {
  state.moveHistory.push({ notation, color });

  if (color === 'w') {
    // 백 이동 → 새 행 추가
    const moveNum = state.moveHistory.filter(m => m.color === 'w').length;
    const li = document.createElement('li');
    li.dataset.pair = moveNum;
    li.innerHTML =
      `<span class="mv-num">${moveNum}.</span>` +
      `<span class="mv-w">${notation}</span>` +
      `<span class="mv-b"></span>`;
    moveListEl.appendChild(li);
  } else {
    // 흑 이동 → 마지막 행의 흑 칸에 추가
    const lastLi = moveListEl.lastElementChild;
    if (lastLi) {
      const bSpan = lastLi.querySelector('.mv-b');
      if (bSpan) bSpan.textContent = notation;
    }
  }
  moveListEl.scrollTop = moveListEl.scrollHeight;
}

if (btnNewGame) btnNewGame.addEventListener('click', initGame);
// btnResign은 socket.js에서 처리
