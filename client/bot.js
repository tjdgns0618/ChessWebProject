// =====================================================
// bot.js — 클라이언트 측 봇 AI (쉬움/보통/어려움)
// chess.js 의 getLegalMoves / simulateMove / isInCheck 재사용
// =====================================================

const PIECE_VALUE = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 1000, A: 7, C: 9 };

// ── 색상의 모든 합법 수 열거 ──────────────────────────
function enumerateAllLegalMoves(board, color) {
  const moves = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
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
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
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
  const center = (BOARD_SIZE - 1) / 2;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = board[r][c];
      if (!p) continue;
      const sign = p[0] === 'w' ? 1 : -1;
      if (p[1] === 'N' || p[1] === 'B' || p[1] === 'A' || p[1] === 'C') {
        const dist = Math.abs(center - r) + Math.abs(center - c);
        bonus += sign * (3 - dist) * 0.05;
      } else if (p[1] === 'P') {
        const advance = p[0] === 'w' ? (BOARD_SIZE - 2 - r) : (r - 1);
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
    case 'super-hard': return pickStockfishMove(board, color);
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
      _sfWorker  = new Worker(URL.createObjectURL(blob));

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

async function pickStockfishMove(board, color) {
  try {
    await initStockfish();
  } catch (e) {
    console.warn('[stockfish] 로드 실패, hard 폴백', e);
    return pickMinimaxRoot(board, color, enumerateAllLegalMoves(board, color), 2);
  }
  const fen = boardToFen(board, color);
  return new Promise((resolve) => {
    _sfPending = (uci) => {
      if (!uci || uci === '(none)') { resolve(null); return; }
      resolve(uciMoveToMove(uci));
    };
    _sfWorker.postMessage('position fen ' + fen);
    _sfWorker.postMessage('go movetime ' + STOCKFISH_TIME);
  });
}

// 새 게임 시작 시 Stockfish 내부 상태 초기화
function notifyBotGameStart() {
  if (_sfWorker && _sfReady) _sfWorker.postMessage('ucinewgame');
}

// ── 보드 → FEN ────────────────────────────────────────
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
