// =====================================================
// chess.js — Step 3: Full Chess Game Logic
// 기물별 이동 규칙, 체크/체크메이트/스테일메이트 구현
// =====================================================

// ── 기물 유니코드 맵 ──────────────────────────────────
const PIECES = {
  wK: '♔', wQ: '♕', wR: '♖',
  wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜',
  bB: '♝', bN: '♞', bP: '♟',
};

// ── 초기 보드 배치 ────────────────────────────────────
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

// ── 게임 상태 ─────────────────────────────────────────
const state = {
  board: null,
  selected: null,
  possibleMoves: [],
  currentTurn: 'w',
  myColor: 'w',           // Step 5에서 서버가 배정
  moveHistory: [],
  // 특수 규칙 상태
  enPassantTarget: null,  // 앙파상 가능한 칸 { row, col }
  castling: {
    w: { kingSide: true, queenSide: true },
    b: { kingSide: true, queenSide: true },
  },
  gameOver: false,
};

// ── DOM 참조 ──────────────────────────────────────────
const boardEl    = document.getElementById('board');
const statusEl   = document.getElementById('status-msg');
const moveListEl = document.getElementById('move-list');
const btnNewGame = document.getElementById('btn-new-game');
const btnResign  = document.getElementById('btn-resign');

// =====================================================
// 초기화 & 렌더링
// =====================================================

function initGame() {
  state.board          = INITIAL_BOARD.map(r => [...r]);
  state.selected       = null;
  state.possibleMoves  = [];
  state.currentTurn    = 'w';
  state.moveHistory    = [];
  state.enPassantTarget = null;
  state.castling       = {
    w: { kingSide: true, queenSide: true },
    b: { kingSide: true, queenSide: true },
  };
  state.gameOver = false;
  moveListEl.innerHTML = '';
  renderBoard();
  setStatus('백(White) 차례입니다. | White\'s turn.');
}

function renderBoard() {
  boardEl.innerHTML = '';
  const inCheckColor = getCheckColor();

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      boardEl.appendChild(createSquare(row, col, inCheckColor));
    }
  }
}

function createSquare(row, col, inCheckColor) {
  const sq = document.createElement('div');
  sq.classList.add('square', (row + col) % 2 === 0 ? 'light' : 'dark');
  sq.dataset.row = row;
  sq.dataset.col = col;

  // 선택 하이라이트
  if (state.selected?.row === row && state.selected?.col === col) {
    sq.classList.add('selected');
  }

  // 이동 가능 표시
  const isTarget = state.possibleMoves.find(m => m.row === row && m.col === col);
  if (isTarget) {
    sq.classList.add(state.board[row][col] ? 'possible-capture' : 'possible-move');
  }

  // 체크 상태 — 킹 위치 강조
  const piece = state.board[row][col];
  if (inCheckColor && piece === inCheckColor + 'K') {
    sq.classList.add('in-check');
  }

  // 기물 렌더링
  if (piece) {
    const span = document.createElement('span');
    span.classList.add('piece');
    span.textContent = PIECES[piece];
    sq.appendChild(span);
  }

  sq.addEventListener('click', () => onSquareClick(row, col));
  return sq;
}

// =====================================================
// 클릭 처리 & 이동
// =====================================================

function onSquareClick(row, col) {
  if (state.gameOver) return;

  const piece = state.board[row][col];

  // 이동 가능한 칸 클릭 → 이동
  if (state.selected && state.possibleMoves.find(m => m.row === row && m.col === col)) {
    applyMove(state.selected.row, state.selected.col, row, col);
    return;
  }

  // 내 기물 클릭 → 선택 및 이동 가능 칸 표시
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

  // ── 앙파상 처리 ──
  let epCapture = null;
  if (type === 'P' && state.enPassantTarget &&
      toRow === state.enPassantTarget.row &&
      toCol === state.enPassantTarget.col) {
    const capturedRow = color === 'w' ? toRow + 1 : toRow - 1;
    epCapture = { row: capturedRow, col: toCol };
    captured  = board[capturedRow][toCol];
    board[capturedRow][toCol] = null;
  }

  // ── 캐슬링 처리 ──
  let castleType = null;
  if (type === 'K' && Math.abs(toCol - fromCol) === 2) {
    castleType = toCol > fromCol ? 'kingSide' : 'queenSide';
    const rookFromCol = toCol > fromCol ? 7 : 0;
    const rookToCol   = toCol > fromCol ? toCol - 1 : toCol + 1;
    board[fromRow][rookToCol]   = color + 'R';
    board[fromRow][rookFromCol] = null;
    notation = toCol > fromCol ? 'O-O' : 'O-O-O';
  }

  // 보드 이동
  board[toRow][toCol]     = piece;
  board[fromRow][fromCol] = null;

  // ── 앙파상 대상 갱신 ──
  state.enPassantTarget = null;
  if (type === 'P' && Math.abs(toRow - fromRow) === 2) {
    state.enPassantTarget = {
      row: (fromRow + toRow) / 2,
      col: toCol,
    };
  }

  // ── 캐슬링 권한 갱신 ──
  if (type === 'K') {
    state.castling[color].kingSide  = false;
    state.castling[color].queenSide = false;
  }
  if (type === 'R') {
    if (fromCol === 7) state.castling[color].kingSide  = false;
    if (fromCol === 0) state.castling[color].queenSide = false;
  }

  // ── 폰 프로모션 (자동으로 퀸 승격) ──
  const promoRow = color === 'w' ? 0 : 7;
  if (type === 'P' && toRow === promoRow) {
    board[toRow][toCol] = color + 'Q';
    notation = '=Q';
  }

  // ── 이동 기록 ──
  if (!notation) {
    const files = 'abcdefgh';
    const from  = files[fromCol] + (8 - fromRow);
    const to    = files[toCol]   + (8 - toRow);
    notation = PIECES[piece] + ' ' + from + (captured ? 'x' : '-') + to;
  }
  addMoveHistory(notation);

  // ── 차례 전환 & 게임 종료 체크 ──
  state.currentTurn = color === 'w' ? 'b' : 'w';
  checkGameState();
  clearSelection();
}

// =====================================================
// 게임 상태 판정 (체크 / 체크메이트 / 스테일메이트)
// =====================================================

function checkGameState() {
  const color    = state.currentTurn;
  const inCheck  = isInCheck(color, state.board);
  const hasMoves = hasAnyLegalMove(color, state.board);
  const label    = color === 'w' ? '백(White)' : '흑(Black)';
  const oppLabel = color === 'w' ? '흑(Black)' : '백(White)';

  if (!hasMoves) {
    state.gameOver = true;
    if (inCheck) {
      setStatus(`체크메이트! ${oppLabel} 승리! | Checkmate! ${oppLabel} wins!`);
    } else {
      setStatus('스테일메이트! 무승부! | Stalemate! Draw!');
    }
  } else if (inCheck) {
    setStatus(`체크! ${label} 차례입니다. | Check! ${label}'s turn.`);
  } else {
    setStatus(`${label} 차례입니다. | ${label}'s turn.`);
  }

  renderBoard();
}

// 현재 체크 상태인 색상 반환 (하이라이트용)
function getCheckColor() {
  if (isInCheck('w', state.board)) return 'w';
  if (isInCheck('b', state.board)) return 'b';
  return null;
}

// =====================================================
// 이동 규칙 — 합법적 이동 목록 계산
// =====================================================

/**
 * 특정 칸의 기물에 대한 합법적 이동 목록 반환
 * (이동 후 자신이 체크 상태가 되는 이동은 제외)
 */
function getLegalMoves(row, col, board, color) {
  const raw = getRawMoves(row, col, board, color);
  return raw.filter(({ row: tr, col: tc }) => {
    const next = simulateMove(board, row, col, tr, tc);
    return !isInCheck(color, next);
  });
}

/** 체크 고려 없이 규칙상 이동 가능한 칸 목록 */
function getRawMoves(row, col, board, color) {
  const piece = board[row][col];
  if (!piece || piece[0] !== color) return [];
  const type = piece[1];

  switch (type) {
    case 'P': return pawnMoves(row, col, board, color);
    case 'R': return slidingMoves(row, col, board, color, [[1,0],[-1,0],[0,1],[0,-1]]);
    case 'B': return slidingMoves(row, col, board, color, [[1,1],[1,-1],[-1,1],[-1,-1]]);
    case 'Q': return slidingMoves(row, col, board, color, [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]);
    case 'N': return knightMoves(row, col, board, color);
    case 'K': return kingMoves(row, col, board, color);
    default:  return [];
  }
}

// ── 폰 이동 ───────────────────────────────────────────
function pawnMoves(row, col, board, color) {
  const moves   = [];
  const dir     = color === 'w' ? -1 : 1;   // 흰색은 위(row 감소), 검은색은 아래
  const startRow = color === 'w' ? 6 : 1;

  // 1칸 전진
  if (inBounds(row + dir, col) && !board[row + dir][col]) {
    moves.push({ row: row + dir, col });
    // 2칸 전진 (첫 이동)
    if (row === startRow && !board[row + 2 * dir][col]) {
      moves.push({ row: row + 2 * dir, col });
    }
  }

  // 대각선 공격
  for (const dc of [-1, 1]) {
    const tr = row + dir, tc = col + dc;
    if (!inBounds(tr, tc)) continue;
    const target = board[tr][tc];
    if (target && target[0] !== color) {
      moves.push({ row: tr, col: tc });
    }
    // 앙파상
    if (state.enPassantTarget?.row === tr && state.enPassantTarget?.col === tc) {
      moves.push({ row: tr, col: tc });
    }
  }

  return moves;
}

// ── 슬라이딩 기물 (룩/비숍/퀸) ───────────────────────
function slidingMoves(row, col, board, color, directions) {
  const moves = [];
  for (const [dr, dc] of directions) {
    let r = row + dr, c = col + dc;
    while (inBounds(r, c)) {
      const target = board[r][c];
      if (target) {
        if (target[0] !== color) moves.push({ row: r, col: c }); // 적 기물 캡처
        break;
      }
      moves.push({ row: r, col: c });
      r += dr; c += dc;
    }
  }
  return moves;
}

// ── 나이트 ────────────────────────────────────────────
function knightMoves(row, col, board, color) {
  const offsets = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  return offsets
    .map(([dr, dc]) => ({ row: row + dr, col: col + dc }))
    .filter(({ row: r, col: c }) => inBounds(r, c) && board[r][c]?.[0] !== color);
}

// ── 킹 (일반 이동 + 캐슬링) ──────────────────────────
function kingMoves(row, col, board, color) {
  const moves = [];

  // 일반 1칸 이동
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr, c = col + dc;
      if (inBounds(r, c) && board[r][c]?.[0] !== color) {
        moves.push({ row: r, col: c });
      }
    }
  }

  // 캐슬링
  const castleRow = color === 'w' ? 7 : 0;
  if (row === castleRow && col === 4 && !isInCheck(color, board)) {
    // 킹사이드 (단거리)
    if (state.castling[color].kingSide &&
        !board[castleRow][5] && !board[castleRow][6] &&
        !isSquareAttacked(castleRow, 5, color, board) &&
        !isSquareAttacked(castleRow, 6, color, board)) {
      moves.push({ row: castleRow, col: 6 });
    }
    // 퀸사이드 (장거리)
    if (state.castling[color].queenSide &&
        !board[castleRow][3] && !board[castleRow][2] && !board[castleRow][1] &&
        !isSquareAttacked(castleRow, 3, color, board) &&
        !isSquareAttacked(castleRow, 2, color, board)) {
      moves.push({ row: castleRow, col: 2 });
    }
  }

  return moves;
}

// =====================================================
// 체크 관련 유틸리티
// =====================================================

/** 해당 색상이 체크 상태인지 확인 */
function isInCheck(color, board) {
  const kingPos = findKing(color, board);
  if (!kingPos) return false;
  return isSquareAttacked(kingPos.row, kingPos.col, color, board);
}

/** 특정 칸이 상대방에게 공격받고 있는지 확인 */
function isSquareAttacked(row, col, color, board) {
  const opponent = color === 'w' ? 'b' : 'w';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p[0] !== opponent) continue;
      const rawMoves = getRawMoves(r, c, board, opponent);
      if (rawMoves.find(m => m.row === row && m.col === col)) return true;
    }
  }
  return false;
}

/** 킹의 위치 탐색 */
function findKing(color, board) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === color + 'K') return { row: r, col: c };
    }
  }
  return null;
}

/** 합법적인 이동이 하나라도 있는지 확인 */
function hasAnyLegalMove(color, board) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p[0] !== color) continue;
      if (getLegalMoves(r, c, board, color).length > 0) return true;
    }
  }
  return false;
}

/** 이동을 시뮬레이션하여 새 보드 상태 반환 (불변) */
function simulateMove(board, fromRow, fromCol, toRow, toCol) {
  const next = board.map(r => [...r]);
  const piece = next[fromRow][fromCol];
  const color = piece[0];
  const type  = piece[1];

  next[toRow][toCol]     = piece;
  next[fromRow][fromCol] = null;

  // 앙파상 캡처 시뮬레이션
  if (type === 'P' && state.enPassantTarget &&
      toRow === state.enPassantTarget.row &&
      toCol === state.enPassantTarget.col) {
    const capturedRow = color === 'w' ? toRow + 1 : toRow - 1;
    next[capturedRow][toCol] = null;
  }

  // 캐슬링 시뮬레이션
  if (type === 'K' && Math.abs(toCol - fromCol) === 2) {
    const rookFromCol = toCol > fromCol ? 7 : 0;
    const rookToCol   = toCol > fromCol ? toCol - 1 : toCol + 1;
    next[fromRow][rookToCol]   = color + 'R';
    next[fromRow][rookFromCol] = null;
  }

  return next;
}

// =====================================================
// 유틸리티
// =====================================================

function inBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function clearSelection() {
  state.selected      = null;
  state.possibleMoves = [];
  renderBoard();
}

function setStatus(msg) { statusEl.textContent = msg; }

// ── 이동 기록 ─────────────────────────────────────────
function addMoveHistory(notation) {
  state.moveHistory.push(notation);
  const li = document.createElement('li');
  li.textContent = notation;
  moveListEl.appendChild(li);
  moveListEl.scrollTop = moveListEl.scrollHeight;
}

// ── 버튼 이벤트 ───────────────────────────────────────
btnNewGame.addEventListener('click', initGame);
btnResign.addEventListener('click', () => {
  if (state.gameOver) return;
  const loser   = state.myColor === 'w' ? '백(White)' : '흑(Black)';
  const winner  = state.myColor === 'w' ? '흑(Black)' : '백(White)';
  state.gameOver = true;
  setStatus(`${loser} 기권. ${winner} 승리! | ${loser} resigned. ${winner} wins!`);
});

// ── 시작 ─────────────────────────────────────────────
initGame();
