// Browser and Node use the same board, move generation and state transitions.
const Rules = (() => {
  const KNIGHT_STEPS = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  const RAYS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];

  function createBoard(expandedMode = false) {
    const back = [...(expandedMode ? 'RNBAQKBCNR' : 'RNBQKBNR')];
    const size = back.length;
    return [
      back.map(t => 'b' + t),
      Array(size).fill('bP'),
      ...Array.from({ length: size - 4 }, () => Array(size).fill(null)),
      Array(size).fill('wP'),
      back.map(t => 'w' + t),
    ];
  }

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
      if (!t && ep?.row === tr && ep.col === tc && board[row][tc] === (color === 'w' ? 'bP' : 'wP')) moves.push({ row: tr, col: tc });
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
    return KNIGHT_STEPS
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
    if (row === cr && col === 4 && !isSquareAttacked(cr, 4, color, board)) {
      if (castling?.[color]?.kingSide && board[cr][7] === color + 'R' && !board[cr][5] && !board[cr][6] &&
          !isSquareAttacked(cr, 5, color, board) &&
          !isSquareAttacked(cr, 6, color, board))
        moves.push({ row: cr, col: 6 });
      if (castling?.[color]?.queenSide && board[cr][0] === color + 'R' && !board[cr][3] && !board[cr][2] && !board[cr][1] &&
          !isSquareAttacked(cr, 3, color, board) &&
          !isSquareAttacked(cr, 2, color, board))
        moves.push({ row: cr, col: 2 });
    }
    return moves;
  }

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

  function isSquareAttacked(row, col, color, board) {
    const opp = color === 'w' ? 'b' : 'w';
    const pawnRow = row + (opp === 'w' ? 1 : -1);
    if (board[pawnRow]?.[col - 1] === opp + 'P' || board[pawnRow]?.[col + 1] === opp + 'P')
      return true;
    for (const [dr, dc] of KNIGHT_STEPS) {
      const p = board[row + dr]?.[col + dc];
      if (p?.[0] === opp && 'NAC'.includes(p[1])) return true;
    }
    // Scan outwards until the first blocker. A and C also attack along rays.
    for (const [dr, dc] of RAYS) {
      for (let i = 1; i < board.length; i++) {
        const p = board[row + i * dr]?.[col + i * dc];
        if (p === undefined) break;
        if (!p) continue;
        if (p[0] === opp && ((i === 1 && p[1] === 'K') ||
            (dr && dc ? 'BQA' : 'RQC').includes(p[1]))) return true;
        break;
      }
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
    next[toRow][toCol] = type === 'P' && (toRow === 0 || toRow === board.length - 1) ? color + 'Q' : piece;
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

  function isInCheck(color, board) {
    const king = findKing(color, board);
    if (!king) return false;
    return isSquareAttacked(king.row, king.col, color, board);
  }

  function getLegalMoves(row, col, board, color, ep, castling) {
    return getRawMoves(row, col, board, color, ep, castling).filter(({ row: r, col: c }) =>
      board[r][c]?.[1] !== 'K' && !isInCheck(color, simulateMove(board, row, col, r, c, ep)));
  }

  function isLegalMove(board, move, ep, castling) {
    if (!move) return false;
    const { fromRow, fromCol, toRow, toCol } = move;
    if (![fromRow, fromCol, toRow, toCol].every(n => Number.isInteger(n) && n >= 0 && n < board.length))
      return false;
    const piece = board[fromRow][fromCol];
    return !!piece && getLegalMoves(fromRow, fromCol, board, piece[0], ep, castling)
      .some(m => m.row === toRow && m.col === toCol);
  }

  function hasAnyLegalMove(color, board, ep, castling) {
    return board.some((rank, r) => rank.some((p, c) =>
      p?.[0] === color && getLegalMoves(r, c, board, color, ep, castling).length > 0));
  }

  // Call only after validation. Search branches must never mutate the live position.
  function nextPosition(board, move, ep, castling) {
    const { fromRow, fromCol, toRow, toCol } = move;
    const [color, type] = board[fromRow][fromCol];
    const captured = type === 'P' && toRow === ep?.row && toCol === ep.col
      ? board[fromRow][toCol] : board[toRow][toCol];
    const rights = { w: { ...castling?.w }, b: { ...castling?.b } };
    if (board.length === 8) {
      if (type === 'K') rights[color] = { kingSide: false, queenSide: false };
      for (const [side, row] of [['w', 7], ['b', 0]]) {
        for (const [wing, col] of [['kingSide', 7], ['queenSide', 0]]) {
          if ((fromRow === row && fromCol === col) || (toRow === row && toCol === col))
            rights[side][wing] = false;
        }
      }
    }
    return {
      board: simulateMove(board, fromRow, fromCol, toRow, toCol, ep),
      captured,
      castling: rights,
      enPassantTarget: type === 'P' && Math.abs(toRow - fromRow) === 2
        ? { row: (fromRow + toRow) / 2, col: toCol } : null,
    };
  }

  return { createBoard, getLegalMoves, isLegalMove, nextPosition, hasAnyLegalMove, isInCheck };
})();
if (typeof module !== 'undefined') module.exports = Rules;
