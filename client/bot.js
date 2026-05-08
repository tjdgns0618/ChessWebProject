// =====================================================
// bot.js — 클라이언트 측 봇 AI (쉬움/보통/어려움)
// chess.js 의 getLegalMoves / simulateMove / isInCheck 재사용
// =====================================================

const PIECE_VALUE = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 1000 };

// ── 색상의 모든 합법 수 열거 ──────────────────────────
function enumerateAllLegalMoves(board, color) {
  const moves = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p[0] !== color) continue;
      const ls = getLegalMoves(r, c, board, color);
      for (const m of ls) {
        moves.push({ fromRow: r, fromCol: c, toRow: m.row, toCol: m.col });
      }
    }
  }
  return moves;
}

// ── 평가 함수 (양수 = 백 유리, 음수 = 흑 유리) ────────
function evaluateMaterial(board) {
  let sum = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const v = PIECE_VALUE[p[1]];
      sum += p[0] === 'w' ? v : -v;
    }
  }
  return sum;
}

function evaluatePosition(board) {
  // 단순: 중앙 진출 N/B + 전진 폰
  let bonus = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const sign = p[0] === 'w' ? 1 : -1;
      if (p[1] === 'N' || p[1] === 'B') {
        const dist = Math.abs(3.5 - r) + Math.abs(3.5 - c);
        bonus += sign * (3 - dist) * 0.05;
      } else if (p[1] === 'P') {
        const advance = p[0] === 'w' ? (6 - r) : (r - 1);
        bonus += sign * advance * 0.05;
      }
    }
  }
  return bonus;
}

function evaluateBoard(board) {
  return evaluateMaterial(board) + evaluatePosition(board);
}

// ── 진입점 ────────────────────────────────────────────
function pickBotMove(board, color, difficulty) {
  const moves = enumerateAllLegalMoves(board, color);
  if (moves.length === 0) return null;
  switch (difficulty) {
    case 'easy':   return pickRandom(moves);
    case 'normal': return pickGreedy(board, color, moves);
    case 'hard':   return pickMinimaxRoot(board, color, moves, 2);
    default:       return pickRandom(moves);
  }
}

// ── Easy: 균등 랜덤 ─────────────────────────────────
function pickRandom(moves) {
  return moves[Math.floor(Math.random() * moves.length)];
}

// ── Normal: 1-ply 캡처 우선 + 약한 평가 + 지터 ─────
function pickGreedy(board, color, moves) {
  const opp = color === 'w' ? 'b' : 'w';
  let best = moves[0], bestScore = -Infinity;
  for (const m of moves) {
    const target = board[m.toRow][m.toCol];
    let score = target ? PIECE_VALUE[target[1]] : 0;
    const next = simulateMove(board, m.fromRow, m.fromCol, m.toRow, m.toCol);
    if (isInCheck(opp, next)) score += 0.3;
    score += (Math.random() - 0.5);  // ±0.5 jitter
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

// ── Hard: depth 2 minimax + alpha-beta ──────────────
function pickMinimaxRoot(board, color, moves, depth) {
  const maximizing = color === 'w';
  // 캡처 우선 정렬로 alpha-beta 효율↑
  moves.sort((a, b) => {
    const va = board[a.toRow][a.toCol] ? PIECE_VALUE[board[a.toRow][a.toCol][1]] : 0;
    const vb = board[b.toRow][b.toCol] ? PIECE_VALUE[board[b.toRow][b.toCol][1]] : 0;
    return vb - va;
  });
  const opp = color === 'w' ? 'b' : 'w';
  let best = moves[0];
  let bestScore = maximizing ? -Infinity : Infinity;
  let alpha = -Infinity, beta = Infinity;
  for (const m of moves) {
    const next = simulateMove(board, m.fromRow, m.fromCol, m.toRow, m.toCol);
    const score = minimax(next, depth - 1, alpha, beta, opp);
    if (maximizing) {
      if (score > bestScore) { bestScore = score; best = m; }
      alpha = Math.max(alpha, score);
    } else {
      if (score < bestScore) { bestScore = score; best = m; }
      beta = Math.min(beta, score);
    }
  }
  return best;
}

function minimax(board, depth, alpha, beta, color) {
  if (depth === 0) return evaluateBoard(board);
  const moves = enumerateAllLegalMoves(board, color);
  if (moves.length === 0) {
    if (isInCheck(color, board)) return color === 'w' ? -10000 : 10000;
    return 0; // 스테일메이트
  }
  const maximizing = color === 'w';
  const opp = color === 'w' ? 'b' : 'w';
  let best = maximizing ? -Infinity : Infinity;
  // 캡처 우선 정렬
  moves.sort((a, b) => {
    const va = board[a.toRow][a.toCol] ? PIECE_VALUE[board[a.toRow][a.toCol][1]] : 0;
    const vb = board[b.toRow][b.toCol] ? PIECE_VALUE[board[b.toRow][b.toCol][1]] : 0;
    return vb - va;
  });
  for (const m of moves) {
    const next = simulateMove(board, m.fromRow, m.fromCol, m.toRow, m.toCol);
    const score = minimax(next, depth - 1, alpha, beta, opp);
    if (maximizing) {
      if (score > best) best = score;
      if (best > alpha) alpha = best;
    } else {
      if (score < best) best = score;
      if (best < beta) beta = best;
    }
    if (beta <= alpha) break;
  }
  return best;
}
