// =====================================================
// chessEngine.js — Step 4: 서버 측 체스 규칙 검증
// =====================================================

function inBounds(r, c, size) { return r >= 0 && r < size && c >= 0 && c < size; }

function pawnMoves(row, col, board, color, ep) {
  const size = board.length;
  const moves = [], dir = color === 'w' ? -1 : 1, startRow = color === 'w' ? size - 2 : 1;
  if (inBounds(row + dir, col, size) && !board[row + dir][col]) {
    moves.push({ row: row + dir, col });
    if (row === startRow && !board[row + 2 * dir][col])
      moves.push({ row: row + 2 * dir, col });
  }
  for (const dc of [-1, 1]) {
    const tr = row + dir, tc = col + dc;
    if (!inBounds(tr, tc, size)) continue;
    const t = board[tr][tc];
    if (t && t[0] !== color) moves.push({ row: tr, col: tc });
    if (ep && ep.row === tr && ep.col === tc) moves.push({ row: tr, col: tc });
  }
  return moves;
}

function slidingMoves(row, col, board, color, dirs) {
  const size = board.length;
  const moves = [];
  for (const [dr, dc] of dirs) {
    let r = row + dr, c = col + dc;
    while (inBounds(r, c, size)) {
      const t = board[r][c];
      if (t) { if (t[0] !== color) moves.push({ row: r, col: c }); break; }
      moves.push({ row: r, col: c });
      r += dr; c += dc;
    }
  }
  return moves;
}

function knightMoves(row, col, board, color) {
  const size = board.length;
  return [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]
    .map(([dr, dc]) => ({ row: row + dr, col: col + dc }))
    .filter(({ row: r, col: c }) => inBounds(r, c, size) && (!board[r][c] || board[r][c][0] !== color));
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

// 킹 인접 1칸 (공격 판정용 — 캐슬링 없음, 재귀 방지)
function kingAdjacent(row, col, board, color) {
  const size = board.length;
  const moves = [];
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr, c = col + dc;
      if (inBounds(r, c, size) && (!board[r][c] || board[r][c][0] !== color))
        moves.push({ row: r, col: c });
    }
  return moves;
}

// 킹 이동 (캐슬링 포함 — 이동 목록용, 확장 모드(10x10)는 캐슬링 미지원)
function kingMoves(row, col, board, color, castling) {
  const moves = kingAdjacent(row, col, board, color);
  if (board.length !== 8) return moves;
  const cr = color === 'w' ? 7 : 0;
  if (row === cr && col === 4 && !isSquareAttacked(cr, 4, color, board, null)) {
    if (castling[color].kingSide && !board[cr][5] && !board[cr][6] &&
        !isSquareAttacked(cr, 5, color, board, null) &&
        !isSquareAttacked(cr, 6, color, board, null))
      moves.push({ row: cr, col: 6 });
    if (castling[color].queenSide && !board[cr][3] && !board[cr][2] && !board[cr][1] &&
        !isSquareAttacked(cr, 3, color, board, null) &&
        !isSquareAttacked(cr, 2, color, board, null))
      moves.push({ row: cr, col: 2 });
  }
  return moves;
}

// 공격 가능 칸 (캐슬링 없이 — isSquareAttacked 재귀 방지)
function getAttackMoves(row, col, board, color, ep) {
  const piece = board[row][col];
  if (!piece || piece[0] !== color) return [];
  switch (piece[1]) {
    case 'P': return pawnMoves(row, col, board, color, ep);
    case 'R': return slidingMoves(row, col, board, color, [[1,0],[-1,0],[0,1],[0,-1]]);
    case 'B': return slidingMoves(row, col, board, color, [[1,1],[1,-1],[-1,1],[-1,-1]]);
    case 'Q': return slidingMoves(row, col, board, color, [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]);
    case 'N': return knightMoves(row, col, board, color);
    case 'K': return kingAdjacent(row, col, board, color);
    case 'A': return archbishopMoves(row, col, board, color);
    case 'C': return chancellorMoves(row, col, board, color);
    default:  return [];
  }
}

// 이동 목록 (캐슬링 포함)
function getRawMoves(row, col, board, color, ep, castling) {
  const piece = board[row][col];
  if (!piece || piece[0] !== color) return [];
  switch (piece[1]) {
    case 'P': return pawnMoves(row, col, board, color, ep);
    case 'R': return slidingMoves(row, col, board, color, [[1,0],[-1,0],[0,1],[0,-1]]);
    case 'B': return slidingMoves(row, col, board, color, [[1,1],[1,-1],[-1,1],[-1,-1]]);
    case 'Q': return slidingMoves(row, col, board, color, [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]);
    case 'N': return knightMoves(row, col, board, color);
    case 'K': return kingMoves(row, col, board, color, castling);
    case 'A': return archbishopMoves(row, col, board, color);
    case 'C': return chancellorMoves(row, col, board, color);
    default:  return [];
  }
}

function isSquareAttacked(row, col, color, board, ep) {
  const opp = color === 'w' ? 'b' : 'w';
  const size = board.length;
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++) {
      const p = board[r][c];
      if (!p || p[0] !== opp) continue;
      if (getAttackMoves(r, c, board, opp, ep).find(m => m.row === row && m.col === col))
        return true;
    }
  return false;
}

function findKing(color, board) {
  const size = board.length;
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++)
      if (board[r][c] === color + 'K') return { row: r, col: c };
  return null;
}

function simulateMove(board, fromRow, fromCol, toRow, toCol, ep) {
  const next = board.map(r => [...r]);
  const piece = next[fromRow][fromCol];
  const color = piece[0], type = piece[1];
  next[toRow][toCol] = piece;
  next[fromRow][fromCol] = null;
  if (type === 'P' && ep && toRow === ep.row && toCol === ep.col)
    next[color === 'w' ? toRow + 1 : toRow - 1][toCol] = null;
  if (type === 'K' && Math.abs(toCol - fromCol) === 2) {
    const rf = toCol > fromCol ? 7 : 0;
    const rt = toCol > fromCol ? toCol - 1 : toCol + 1;
    next[fromRow][rt] = color + 'R';
    next[fromRow][rf] = null;
  }
  return next;
}

function isInCheck(color, board, ep) {
  const king = findKing(color, board);
  if (!king) return false;
  return isSquareAttacked(king.row, king.col, color, board, ep);
}

function hasAnyLegalMove(color, board, ep, castling) {
  const size = board.length;
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++) {
      const p = board[r][c];
      if (!p || p[0] !== color) continue;
      for (const { row: tr, col: tc } of getRawMoves(r, c, board, color, ep, castling))
        if (!isInCheck(color, simulateMove(board, r, c, tr, tc, ep), null))
          return true;
    }
  return false;
}

module.exports = { isInCheck, hasAnyLegalMove };
