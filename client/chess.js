// =====================================================
// chess.js — Step 3: Full Chess Game Logic (Fixed)
// Fix: 무한 재귀 제거, 칸 색상 수정
// =====================================================

// ── 기물 유니코드 맵 ──────────────────────────────────
const PIECES = {
  wK: '♔', wQ: '♕', wR: '♖',
  wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜',
  bB: '♝', bN: '♞', bP: '♟',
};

// ── 초기 보드 배치 (row 0 = rank 8, row 7 = rank 1) ──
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
  myColor: 'w',
  moveHistory: [],
  enPassantTarget: null,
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
  state.board           = INITIAL_BOARD.map(r => [...r]);
  state.selected        = null;
  state.possibleMoves   = [];
  state.currentTurn     = 'w';
  state.moveHistory     = [];
  state.enPassantTarget = null;
  state.castling        = {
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

  // 수정: a1(row7,col0) = 밝은 칸 → (row+col)%2===1 이 light
  sq.classList.add('square', (row + col) % 2 === 1 ? 'light' : 'dark');
  sq.dataset.row = row;
  sq.dataset.col = col;

  if (state.selected && state.selected.row === row && state.selected.col === col) {
    sq.classList.add('selected');
  }

  const isTarget = state.possibleMoves.find(m => m.row === row && m.col === col);
  if (isTarget) {
    sq.classList.add(state.board[row][col] ? 'possible-capture' : 'possible-move');
  }

  const piece = state.board[row][col];
  if (inCheckColor && piece === inCheckColor + 'K') {
    sq.classList.add('in-check');
  }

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
  const board   = state.board;
  const piece   = board[fromRow][fromCol];
  const color   = piece[0];
  const type    = piece[1];
  let captured  = board[toRow][toCol];
  let notation  = '';

  // 앙파상
  if (type === 'P' && state.enPassantTarget &&
      toRow === state.enPassantTarget.row && toCol === state.enPassantTarget.col) {
    const capRow = color === 'w' ? toRow + 1 : toRow - 1;
    captured = board[capRow][toCol];
    board[capRow][toCol] = null;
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
  if (type === 'P' && Math.abs(toRow - fromRow) === 2) {
    state.enPassantTarget = { row: (fromRow + toRow) / 2, col: toCol };
  }

  // 캐슬링 권한 갱신
  if (type === 'K') {
    state.castling[color].kingSide  = false;
    state.castling[color].queenSide = false;
  }
  if (type === 'R') {
    if (fromCol === 7) state.castling[color].kingSide  = false;
    if (fromCol === 0) state.castling[color].queenSide = false;
  }

  // 폰 프로모션 (자동 퀸 승격)
  const promoRow = color === 'w' ? 0 : 7;
  if (type === 'P' && toRow === promoRow) {
    board[toRow][toCol] = color + 'Q';
    notation = '=Q';
  }

  if (!notation) {
    const files = 'abcdefgh';
    const from  = files[fromCol] + (8 - fromRow);
    const to    = files[toCol]   + (8 - toRow);
    notation = PIECES[piece] + ' ' + from + (captured ? 'x' : '-') + to;
  }
  addMoveHistory(notation);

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
  const label    = color === 'w' ? '백(White)' : '흑(Black)';
  const opp      = color === 'w' ? '흑(Black)' : '백(White)';

  if (!hasMoves) {
    state.gameOver = true;
    setStatus(inCheck
      ? '체크메이트! ' + opp + ' 승리! | Checkmate! ' + opp + ' wins!'
      : '스테일메이트! 무승부! | Stalemate! Draw!');
  } else if (inCheck) {
    setStatus('체크! ' + label + ' 차례입니다. | Check! ' + label + '\'s turn.');
  } else {
    setStatus(label + ' 차례입니다. | ' + label + '\'s turn.');
  }
  renderBoard();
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
  return getRawMoves(row, col, board, color).filter(({ row: tr, col: tc }) => {
    return !isInCheck(color, simulateMove(board, row, col, tr, tc));
  });
}

function getRawMoves(row, col, board, color) {
  const piece = board[row][col];
  if (!piece || piece[0] !== color) return [];
  switch (piece[1]) {
    case 'P': return pawnMoves(row, col, board, color);
    case 'R': return slidingMoves(row, col, board, color, [[1,0],[-1,0],[0,1],[0,-1]]);
    case 'B': return slidingMoves(row, col, board, color, [[1,1],[1,-1],[-1,1],[-1,-1]]);
    case 'Q': return slidingMoves(row, col, board, color,
                [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]);
    case 'N': return knightMoves(row, col, board, color);
    case 'K': return kingMoves(row, col, board, color);
    default:  return [];
  }
}

// ── 폰 ───────────────────────────────────────────────
function pawnMoves(row, col, board, color) {
  const moves    = [];
  const dir      = color === 'w' ? -1 : 1;
  const startRow = color === 'w' ? 6 : 1;

  if (inBounds(row + dir, col) && !board[row + dir][col]) {
    moves.push({ row: row + dir, col });
    if (row === startRow && !board[row + 2 * dir][col]) {
      moves.push({ row: row + 2 * dir, col });
    }
  }
  for (const dc of [-1, 1]) {
    const tr = row + dir, tc = col + dc;
    if (!inBounds(tr, tc)) continue;
    const t = board[tr][tc];
    if (t && t[0] !== color) moves.push({ row: tr, col: tc });
    if (state.enPassantTarget &&
        state.enPassantTarget.row === tr && state.enPassantTarget.col === tc) {
      moves.push({ row: tr, col: tc });
    }
  }
  return moves;
}

// ── 슬라이딩 (룩/비숍/퀸) ────────────────────────────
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

// ── 나이트 ────────────────────────────────────────────
function knightMoves(row, col, board, color) {
  return [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]
    .map(([dr, dc]) => ({ row: row + dr, col: col + dc }))
    .filter(({ row: r, col: c }) => {
      if (!inBounds(r, c)) return false;
      const t = board[r][c];
      return !t || t[0] !== color;
    });
}

// ── 킹 (캐슬링 포함) ─────────────────────────────────
// [핵심 수정] 캐슬링 체크 시 isSquareAttacked 사용 (isInCheck 아님)
// → 무한 재귀 방지
function kingMoves(row, col, board, color) {
  const moves = [];

  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr, c = col + dc;
      if (inBounds(r, c) && (!board[r][c] || board[r][c][0] !== color)) {
        moves.push({ row: r, col: c });
      }
    }
  }

  // 캐슬링: isInCheck 대신 isSquareAttacked 직접 호출하여 재귀 방지
  const castleRow = color === 'w' ? 7 : 0;
  if (row === castleRow && col === 4 &&
      !isSquareAttacked(castleRow, 4, color, board)) {
    if (state.castling[color].kingSide &&
        !board[castleRow][5] && !board[castleRow][6] &&
        !isSquareAttacked(castleRow, 5, color, board) &&
        !isSquareAttacked(castleRow, 6, color, board)) {
      moves.push({ row: castleRow, col: 6 });
    }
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
// 체크 유틸리티
// =====================================================

function isInCheck(color, board) {
  const king = findKing(color, board);
  if (!king) return false;
  return isSquareAttacked(king.row, king.col, color, board);
}

// [핵심 수정] 공격 판정에는 getAttackMoves 사용 (캐슬링 제외)
// → kingMoves → isSquareAttacked 재귀 완전 차단
function isSquareAttacked(row, col, color, board) {
  const opp = color === 'w' ? 'b' : 'w';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p[0] !== opp) continue;
      if (getAttackMoves(r, c, board, opp).find(m => m.row === row && m.col === col)) {
        return true;
      }
    }
  }
  return false;
}

// 공격 가능한 칸 목록 (킹은 캐슬링 제외 — 재귀 방지)
function getAttackMoves(row, col, board, color) {
  const piece = board[row][col];
  if (!piece || piece[0] !== color) return [];
  switch (piece[1]) {
    case 'P': return pawnMoves(row, col, board, color);
    case 'R': return slidingMoves(row, col, board, color, [[1,0],[-1,0],[0,1],[0,-1]]);
    case 'B': return slidingMoves(row, col, board, color, [[1,1],[1,-1],[-1,1],[-1,-1]]);
    case 'Q': return slidingMoves(row, col, board, color,
                [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]);
    case 'N': return knightMoves(row, col, board, color);
    case 'K': return kingAdjacentMoves(row, col, board, color); // 캐슬링 없음
    default:  return [];
  }
}

// 킹 인접 1칸만 (캐슬링 제외)
function kingAdjacentMoves(row, col, board, color) {
  const moves = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr, c = col + dc;
      if (inBounds(r, c) && (!board[r][c] || board[r][c][0] !== color)) {
        moves.push({ row: r, col: c });
      }
    }
  }
  return moves;
}

function findKing(color, board) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === color + 'K') return { row: r, col: c };
    }
  }
  return null;
}

function hasAnyLegalMove(color, board) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p[0] === color && getLegalMoves(r, c, board, color).length > 0) {
        return true;
      }
    }
  }
  return false;
}

function simulateMove(board, fromRow, fromCol, toRow, toCol) {
  const next  = board.map(r => [...r]);
  const piece = next[fromRow][fromCol];
  const color = piece[0];
  const type  = piece[1];

  next[toRow][toCol]     = piece;
  next[fromRow][fromCol] = null;

  if (type === 'P' && state.enPassantTarget &&
      toRow === state.enPassantTarget.row && toCol === state.enPassantTarget.col) {
    const capRow = color === 'w' ? toRow + 1 : toRow - 1;
    next[capRow][toCol] = null;
  }
  if (type === 'K' && Math.abs(toCol - fromCol) === 2) {
    const rookFrom = toCol > fromCol ? 7 : 0;
    const rookTo   = toCol > fromCol ? toCol - 1 : toCol + 1;
    next[fromRow][rookTo]   = color + 'R';
    next[fromRow][rookFrom] = null;
  }
  return next;
}

// =====================================================
// 유틸리티
// =====================================================

function inBounds(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }

function clearSelection() {
  state.selected      = null;
  state.possibleMoves = [];
  renderBoard();
}

function setStatus(msg) { statusEl.textContent = msg; }

function addMoveHistory(notation) {
  state.moveHistory.push(notation);
  const li = document.createElement('li');
  li.textContent = notation;
  moveListEl.appendChild(li);
  moveListEl.scrollTop = moveListEl.scrollHeight;
}

// btn-new-game은 로비 UI에서 제거됨 — null 안전 처리
if (btnNewGame) {
  btnNewGame.addEventListener('click', initGame);
}

// btn-resign은 socket.js에서 처리 (서버 연동)
// chess.js 단독 실행 시(로컬 테스트)에만 동작하도록 fallback
if (btnResign) {
  btnResign.addEventListener('click', () => {
    if (state.gameOver) return;
    const loser  = state.myColor === 'w' ? '백(White)' : '흑(Black)';
    const winner = state.myColor === 'w' ? '흑(Black)' : '백(White)';
    state.gameOver = true;
    setStatus(loser + ' 기권. ' + winner + ' 승리! | ' + loser + ' resigned. ' + winner + ' wins!');
  });
}

// 초기 보드 상태 세팅 (socket.js가 로비를 보여주기 전 state 초기화)
initGame();
