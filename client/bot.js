// =====================================================
// bot.js — 클라이언트 측 봇 AI (쉬움/보통/어려움)
// rules.js 공유
// =====================================================

const PIECE_VALUE = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 1000, A: 7, C: 9 };

// ── 색상의 모든 합법 수 열거 ──────────────────────────
function enumerateAllLegalMoves(board, color, position = state) {
  const moves = [];
  for (let r = 0; r < board.length; r++) {
    for (let c = 0; c < board.length; c++) {
      const p = board[r][c];
      if (!p || p[0] !== color) continue;
      const ls = Rules.getLegalMoves(r, c, board, color, position.enPassantTarget, position.castling);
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
  for (let r = 0; r < board.length; r++) {
    for (let c = 0; c < board.length; c++) {
      const p = board[r][c];
      if (!p) continue;
      const v = PIECE_VALUE[p[1]];
      sum += p[0] === 'w' ? v : -v;
    }
  }
  return sum;
}

function evaluatePosition(board) {
  // 단순: 중앙 진출 N/B/A/C + 전진 폰
  let bonus = 0;
  const center = (board.length - 1) / 2;
  for (let r = 0; r < board.length; r++) {
    for (let c = 0; c < board.length; c++) {
      const p = board[r][c];
      if (!p) continue;
      const sign = p[0] === 'w' ? 1 : -1;
      if (p[1] === 'N' || p[1] === 'B' || p[1] === 'A' || p[1] === 'C') {
        const dist = Math.abs(center - r) + Math.abs(center - c);
        bonus += sign * (3 - dist) * 0.05;
      } else if (p[1] === 'P') {
        const advance = p[0] === 'w' ? (board.length - 2 - r) : (r - 1);
        bonus += sign * advance * 0.05;
      }
    }
  }
  return bonus;
}

function evaluateBoard(board) {
  return evaluateMaterial(board) + evaluatePosition(board);
}

// ── 진입점 (항상 Promise 반환) ───────────────────────
function pickBotMove(board, color, difficulty) {
  const moves = enumerateAllLegalMoves(board, color);
  if (moves.length === 0) return Promise.resolve(null);
  switch (difficulty) {
    case 'easy':       return Promise.resolve(pickRandom(moves));
    case 'normal':     return Promise.resolve(pickGreedy(board, color, moves));
    case 'hard':       return Promise.resolve(pickMinimaxRoot(board, color, moves, 2));
    case 'super-hard': return board.length === 8 ? pickStockfishMove(board, color, moves)
      : Promise.resolve(pickMinimaxRoot(board, color, moves, 2));
    default:           return Promise.resolve(pickRandom(moves));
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
    const next = Rules.nextPosition(board, m, state.enPassantTarget, state.castling);
    let score = next.captured ? PIECE_VALUE[next.captured[1]] : 0;
    if (board[m.fromRow][m.fromCol][1] === 'P' && next.board[m.toRow][m.toCol][1] === 'Q') score += 8;
    if (Rules.isInCheck(opp, next.board)) score += 0.3;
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
    const next = Rules.nextPosition(board, m, state.enPassantTarget, state.castling);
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

function minimax(position, depth, alpha, beta, color) {
  const { board } = position;
  if (depth === 0 && Rules.hasAnyLegalMove(color, board, position.enPassantTarget, position.castling)) return evaluateBoard(board);
  const moves = enumerateAllLegalMoves(board, color, position);
  if (moves.length === 0) {
    if (Rules.isInCheck(color, board)) return color === 'w' ? -10000 : 10000;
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
    const next = Rules.nextPosition(board, m, position.enPassantTarget, position.castling);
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

// =====================================================
// Stockfish.js 통합 (슈퍼어려움 난이도)
// CDN(jsdelivr)에서 importScripts 로 로드 → Worker
// =====================================================

const STOCKFISH_CDN  = 'https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js';
const STOCKFISH_TIME = 2000; // ms — 한 수당 사고 시간

let _sfWorker  = null;
let _sfReady   = false;
let _sfInitPr  = null;
let _sfPending = null;

function initStockfish() {
  if (_sfInitPr) return _sfInitPr;
  _sfInitPr = new Promise((resolve, reject) => {
    try {
      const code = `importScripts('${STOCKFISH_CDN}');`;
      const blob = new Blob([code], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      try { _sfWorker = new Worker(url); } finally { URL.revokeObjectURL(url); }

      _sfWorker.onmessage = (e) => {
        const line = typeof e.data === 'string' ? e.data : '';
        if (line === 'uciok') {
          _sfWorker.postMessage('isready');
        } else if (line === 'readyok') {
          if (!_sfReady) { _sfReady = true; resolve(); }
        } else if (line.startsWith('bestmove') && _sfPending) {
          const move = line.split(/\s+/)[1];
          const cb   = _sfPending;
          _sfPending = null;
          cb(move);
        }
      };
      _sfWorker.onerror = (err) => {
        console.error('[stockfish] worker error', err);
        if (_sfPending) { _sfPending(null); _sfPending = null; }
        reject(err);
      };
      _sfWorker.postMessage('uci');
    } catch (err) {
      reject(err);
    }
  });
  return _sfInitPr;
}

function resetWorker() {
  _sfWorker?.terminate();
  _sfWorker = _sfPending = _sfInitPr = null;
  _sfReady = false;
}

async function pickStockfishMove(board, color, moves) {
  let timer;
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Stockfish timeout')), STOCKFISH_TIME + 8000);
    });
    await Promise.race([initStockfish(), timeout]);
    if (state.board !== board || !state.botMode || state.gameOver) return null;
    const response = new Promise(resolve => {
      _sfPending = resolve;
      _sfWorker.postMessage('position fen ' + boardToFen(board, color));
      _sfWorker.postMessage('go movetime ' + STOCKFISH_TIME);
    });
    const uci = await Promise.race([response, timeout]);
    if (state.board !== board || !state.botMode || state.gameOver) return null;
    if (uci && /^[a-h][1-8][a-h][1-8]q?$/.test(uci)) {
      const move = uciMoveToMove(uci);
      if (Rules.isLegalMove(board, move, state.enPassantTarget, state.castling) &&
          board[move.fromRow][move.fromCol][0] === color) return move;
    }
    throw new Error('Invalid Stockfish move');
  } catch (error) {
    if (state.board !== board || !state.botMode || state.gameOver) return null;
    resetWorker();
    console.warn('[stockfish] 어려움으로 대체', error);
    return pickMinimaxRoot(board, color, moves, 2);
  } finally {
    clearTimeout(timer);
  }
}

function notifyBotGameStart() {
  if (_sfPending || !_sfReady) resetWorker();
  else _sfWorker.postMessage('ucinewgame');
}

function boardToFen(board, color) {
  let fen = '';
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) { empty++; continue; }
      if (empty > 0) { fen += empty; empty = 0; }
      const ch = p[1];
      fen += p[0] === 'w' ? ch : ch.toLowerCase();
    }
    if (empty > 0) fen += empty;
    if (r < 7) fen += '/';
  }
  fen += ' ' + color + ' ';

  // 캐슬링 권한 (chess.js 의 state.castling)
  let cast = '';
  if (state.castling?.w?.kingSide)  cast += 'K';
  if (state.castling?.w?.queenSide) cast += 'Q';
  if (state.castling?.b?.kingSide)  cast += 'k';
  if (state.castling?.b?.queenSide) cast += 'q';
  fen += cast || '-';

  // 앙파상 대상
  fen += ' ';
  if (state.enPassantTarget) {
    const ep = state.enPassantTarget;
    fen += 'abcdefgh'[ep.col] + (8 - ep.row);
  } else {
    fen += '-';
  }

  fen += ' 0 1';  // halfmove / fullmove (미추적 — 무방)
  return fen;
}

// ── UCI 이동 문자열 → 우리 move 객체 ─────────────────
function uciMoveToMove(uci) {
  const fromCol = uci.charCodeAt(0) - 97;
  const fromRow = 8 - parseInt(uci[1], 10);
  const toCol   = uci.charCodeAt(2) - 97;
  const toRow   = 8 - parseInt(uci[3], 10);
  // 프로모션(uci[4])은 chess.js 가 자동 퀸 처리하므로 무시
  return { fromRow, fromCol, toRow, toCol };
}
