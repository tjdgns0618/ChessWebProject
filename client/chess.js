// =====================================================
// chess.js — Step 2: Board UI + Piece Rendering
// Step 3에서 게임 로직(이동 규칙, 체크 등)이 추가됩니다.
// =====================================================

// ── 기물 유니코드 맵 ──────────────────────────────────
const PIECES = {
  wK: '♔', wQ: '♕', wR: '♖',
  wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜',
  bB: '♝', bN: '♞', bP: '♟',
};

// ── 초기 보드 배치 (rank 8 → rank 1, file a → h) ─────
const INITIAL_BOARD = [
  ['bR','bN','bB','bQ','bK','bB','bN','bR'], // rank 8
  ['bP','bP','bP','bP','bP','bP','bP','bP'], // rank 7
  [null,null,null,null,null,null,null,null],   // rank 6
  [null,null,null,null,null,null,null,null],   // rank 5
  [null,null,null,null,null,null,null,null],   // rank 4
  [null,null,null,null,null,null,null,null],   // rank 3
  ['wP','wP','wP','wP','wP','wP','wP','wP'], // rank 2
  ['wR','wN','wB','wQ','wK','wB','wN','wR'], // rank 1
];

// ── 게임 상태 ─────────────────────────────────────────
const state = {
  board: null,
  selected: null,       // { row, col }
  possibleMoves: [],    // [{ row, col }, ...]
  currentTurn: 'w',     // 'w' | 'b'
  myColor: 'w',         // Step 5에서 서버가 배정
  moveHistory: [],
};

// ── DOM 참조 ──────────────────────────────────────────
const boardEl    = document.getElementById('board');
const statusEl   = document.getElementById('status-msg');
const moveListEl = document.getElementById('move-list');
const btnNewGame = document.getElementById('btn-new-game');
const btnResign  = document.getElementById('btn-resign');

// ── 초기화 ────────────────────────────────────────────
function initGame() {
  state.board         = INITIAL_BOARD.map(row => [...row]);
  state.selected      = null;
  state.possibleMoves = [];
  state.currentTurn   = 'w';
  state.moveHistory   = [];
  moveListEl.innerHTML = '';
  renderBoard();
  setStatus('백(White) 차례입니다.');
}

// ── 보드 전체 렌더링 ──────────────────────────────────
function renderBoard() {
  boardEl.innerHTML = '';
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      boardEl.appendChild(createSquare(row, col));
    }
  }
}

// ── 칸(Square) 생성 ───────────────────────────────────
function createSquare(row, col) {
  const sq = document.createElement('div');
  sq.classList.add('square', (row + col) % 2 === 0 ? 'light' : 'dark');
  sq.dataset.row = row;
  sq.dataset.col = col;

  // 선택 하이라이트
  if (state.selected &&
      state.selected.row === row &&
      state.selected.col === col) {
    sq.classList.add('selected');
  }

  // 이동 가능 표시
  const isTarget = state.possibleMoves.find(m => m.row === row && m.col === col);
  if (isTarget) {
    sq.classList.add(state.board[row][col] ? 'possible-capture' : 'possible-move');
  }

  // 기물 렌더링
  const piece = state.board[row][col];
  if (piece) {
    const span = document.createElement('span');
    span.classList.add('piece');
    span.textContent = PIECES[piece];
    sq.appendChild(span);
  }

  sq.addEventListener('click', () => onSquareClick(row, col));
  return sq;
}

// ── 칸 클릭 처리 ──────────────────────────────────────
function onSquareClick(row, col) {
  const piece = state.board[row][col];

  // 이동 가능한 칸 클릭 → 이동 실행
  if (state.selected &&
      state.possibleMoves.find(m => m.row === row && m.col === col)) {
    movePiece(state.selected.row, state.selected.col, row, col);
    return;
  }

  // 내 기물 클릭 → 선택
  if (piece && piece[0] === state.myColor && state.currentTurn === state.myColor) {
    state.selected      = { row, col };
    state.possibleMoves = getPlaceholderMoves(row, col);
    renderBoard();
    return;
  }

  // 그 외 → 선택 해제
  clearSelection();
}

// ── 기물 이동 ─────────────────────────────────────────
function movePiece(fromRow, fromCol, toRow, toCol) {
  const piece    = state.board[fromRow][fromCol];
  const captured = state.board[toRow][toCol];

  state.board[toRow][toCol]     = piece;
  state.board[fromRow][fromCol] = null;

  addMoveHistory(toNotation(fromRow, fromCol, toRow, toCol, piece, captured));

  state.currentTurn = state.currentTurn === 'w' ? 'b' : 'w';
  const label = state.currentTurn === 'w' ? '백(White)' : '흑(Black)';
  setStatus(label + ' 차례입니다.');

  clearSelection();
}

// ── 선택 초기화 ───────────────────────────────────────
function clearSelection() {
  state.selected      = null;
  state.possibleMoves = [];
  renderBoard();
}

// ── 임시 이동 범위 (Step 3에서 실제 규칙으로 교체 예정) ─
function getPlaceholderMoves(row, col) {
  const moves = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr, c = col + dc;
      if (r < 0 || r > 7 || c < 0 || c > 7) continue;
      const t = state.board[r][c];
      if (t && t[0] === state.myColor) continue;
      moves.push({ row: r, col: c });
    }
  }
  return moves;
}

// ── 대수 표기법 (Algebraic Notation) ─────────────────
function toNotation(fromRow, fromCol, toRow, toCol, piece, captured) {
  const files = 'abcdefgh';
  const from  = files[fromCol] + (8 - fromRow);
  const to    = files[toCol]   + (8 - toRow);
  return PIECES[piece] + ' ' + from + (captured ? 'x' : '-') + to;
}

function addMoveHistory(notation) {
  state.moveHistory.push(notation);
  const li = document.createElement('li');
  li.textContent = notation;
  moveListEl.appendChild(li);
  moveListEl.scrollTop = moveListEl.scrollHeight;
}

// ── 상태 메시지 ───────────────────────────────────────
function setStatus(msg) { statusEl.textContent = msg; }

// ── 버튼 이벤트 ───────────────────────────────────────
btnNewGame.addEventListener('click', initGame);
btnResign.addEventListener('click', () => {
  const loser = state.myColor === 'w' ? '백(White)' : '흑(Black)';
  setStatus(loser + ' 기권. 게임 종료.');
});

// ── 시작 ─────────────────────────────────────────────
initGame();
