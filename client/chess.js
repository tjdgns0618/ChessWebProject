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

const TIMER_SECONDS = 1800; // 30분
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
  timers:        { w: TIMER_SECONDS, b: TIMER_SECONDS },
  botMode:       false,
  botDifficulty: null,
  lastMove:      null,  // { fromRow, fromCol, toRow, toCol }
  expandedMode:  false, // 10x10 확장 모드 (대주교/사령관)
};

// 보드 한 변의 칸 수 — 일반 8x8 / 확장 모드 10x10
let BOARD_SIZE = 8;

// ── 타이머 ────────────────────────────────────────────
let timerInterval = null;  // socket.js 에서도 stopTimer() 호출 가능

function initTimers() {
  state.timers = { w: TIMER_SECONDS, b: TIMER_SECONDS };
  renderAllTimers();
}

function startTimer() {
  stopTimer();
  if (state.gameOver) return;
  if (state.botMode) return;  // 봇 모드는 타이머 미사용
  let lastTick = performance.now();
  timerInterval = setInterval(() => {
    if (state.gameOver) { stopTimer(); return; }
    const color = state.currentTurn;
    const elapsed = Math.floor((performance.now() - lastTick) / 1000);
    lastTick += elapsed * 1000;
    state.timers[color] = Math.max(0, state.timers[color] - elapsed);
    renderTimer(color);
    if (state.timers[color] === 0) stopTimer(); // The server decides timeouts.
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
  state.board           = Rules.createBoard(state.expandedMode);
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
  const position = state.board;
  setTimeout(() => { if (state.board === position) triggerBotMove(); }, 400);
}

async function triggerBotMove() {
  if (!state.botMode || state.gameOver) return;
  if (state.currentTurn === state.myColor) return;
  const position = state.board;
  const move = await pickBotMove(state.board, state.currentTurn, state.botDifficulty);
  // await 동안 상태가 바뀌었을 수 있음 (로비 복귀, 다른 게임 시작 등)
  if (!state.botMode || state.gameOver) return;
  if (state.board !== position || state.currentTurn === state.myColor) return;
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
  sq.classList.add('square', (row + col) % 2 === 0 ? 'light' : 'dark');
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
  if (isTarget) {
    const from = state.selected;
    const pawnCapture = state.board[from.row][from.col][1] === 'P' && from.col !== col;
    sq.classList.add(state.board[row][col] || pawnCapture ? 'possible-capture' : 'possible-move');
  }

  const piece = state.board[row][col];
  if (inCheckColor && piece === inCheckColor + 'K')
    sq.classList.add('in-check');

  if (piece) {
    const span = document.createElement('span');
    span.classList.add('piece', piece[0] === 'w' ? 'piece-white' : 'piece-black');
    if (piece[1] === 'A' || piece[1] === 'C') span.classList.add('piece-letter');
    if (piece[1] === 'A') span.title = '대주교 (A) · 비숍 + 나이트';
    if (piece[1] === 'C') span.title = '사령관 (C) · 룩 + 나이트';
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
  const next = Rules.nextPosition(board, { fromRow, fromCol, toRow, toCol },
    state.enPassantTarget, state.castling);
  state.board = next.board;
  state.castling = next.castling;
  state.enPassantTarget = next.enPassantTarget;
  if (next.captured) {
    (color === 'w' ? state.capturedByW : state.capturedByB).push(next.captured);
    updateCapturedPieces();
  }

  const files = 'abcdefghij';
  const notation = type === 'K' && Math.abs(toCol - fromCol) === 2
    ? (toCol > fromCol ? 'O-O' : 'O-O-O')
    : PIECES[piece] + files[fromCol] + (BOARD_SIZE - fromRow)
      + (next.captured ? 'x' : '-') + files[toCol] + (BOARD_SIZE - toRow)
      + (type === 'P' && next.board[toRow][toCol][1] === 'Q' ? '=Q' : '');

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
  const inCheck  = Rules.isInCheck(color, state.board);
  const hasMoves = Rules.hasAnyLegalMove(color, state.board, state.enPassantTarget, state.castling);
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
  maybeTriggerBot();
}

function getCheckColor() {
  if (state.board && Rules.isInCheck('w', state.board)) return 'w';
  if (state.board && Rules.isInCheck('b', state.board)) return 'b';
  return null;
}

// =====================================================
// 이동 규칙
// =====================================================

function getLegalMoves(row, col, board, color) {
  return Rules.getLegalMoves(row, col, board, color, state.enPassantTarget, state.castling);
}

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
