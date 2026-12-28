const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const rules = require('../server/chessEngine');

const rights = {
  w: { kingSide: true, queenSide: true },
  b: { kingSide: true, queenSide: true },
};
const empty = (size = 10) => Array.from({ length: size }, () => Array(size).fill(null));
const move = (fromRow, fromCol, toRow, toCol) => ({ fromRow, fromCol, toRow, toCol });

function perft({ board, enPassantTarget: ep, castling }, color, depth) {
  let count = 0;
  board.forEach((rank, r) => rank.forEach((piece, c) => {
    if (piece?.[0] !== color) return;
    const moves = rules.getLegalMoves(r, c, board, color, ep, castling);
    if (depth === 1) count += moves.length;
    else for (const dest of moves) {
      const next = rules.nextPosition(board, move(r, c, dest.row, dest.col), ep, castling);
      count += perft(next, color === 'w' ? 'b' : 'w', depth - 1);
    }
  }));
  return count;
}

test('8×8 opening perft through depth 3', () => {
  const start = { board: rules.createBoard(), castling: rights };
  assert.deepEqual([1, 2, 3].map(d => perft(start, 'w', d)), [20, 400, 8902]);
});

test('10×10 starts with 40 pieces and 28 legal first moves per side', () => {
  const board = rules.createBoard(true);
  assert.equal(board.flat().filter(Boolean).length, 40);
  assert.equal(board[9].map(p => p[1]).join(''), 'RNBAQKBCNR');
  assert.equal(perft({ board }, 'w', 1), 28);
  assert.equal(perft({ board }, 'w', 2), 784);
  assert.equal(rules.isLegalMove(board, move(8, 9, 6, 9)), true);
  assert.equal(rules.isLegalMove(board, move(9, 7, 7, 8)), true);
  assert.equal(rules.isLegalMove(board, move(9, 3, 7, 1)), false);
  assert.equal(rules.isLegalMove(board, move(9, 9, 10, 9)), false);
});

for (const type of ['A', 'C']) {
  test(type + ' slides, jumps, attacks and respects blockers and pins', () => {
    const board = empty();
    board[9][9] = 'wK';
    board[4][4] = 'w' + type;
    const line = type === 'A' ? 0 : 4;
    assert.equal(rules.isLegalMove(board, move(4, 4, 0, line)), true);
    assert.equal(rules.isLegalMove(board, move(4, 4, 0, 4 - line)), false);
    board[0][line] = 'bK';
    assert.equal(rules.isInCheck('b', board), true);
    assert.equal(rules.isLegalMove(board, move(4, 4, 0, line)), false);
    board[3][type === 'A' ? 3 : 4] = 'wP';
    assert.equal(rules.isInCheck('b', board), false);
    assert.equal(rules.isLegalMove(board, move(4, 4, 2, 3)), true);
    board[0][line] = null;
    board[2][3] = 'bK';
    assert.equal(rules.isInCheck('b', board), true);
    board[5][5] = 'bB';
    board[7][7] = 'w' + type;
    assert.equal(rules.isLegalMove(board, move(7, 7, 5, 6)), false);
  });
}

test('10×10 en passant expires, removes the pawn and cannot expose own king', () => {
  const start = empty();
  start[0][0] = 'bK';
  start[3][9] = 'wK';
  start[3][8] = 'wP';
  start[1][7] = 'bP';
  const { board, enPassantTarget: ep } = rules.nextPosition(start, move(1, 7, 3, 7));
  const capture = move(3, 8, 2, 7);
  assert.equal(rules.isLegalMove(board, capture), false);
  assert.equal(rules.isLegalMove(board, capture, ep), true);
  const next = rules.nextPosition(board, capture, ep);
  assert.equal(next.enPassantTarget, null);
  assert.equal(next.captured, 'bP');
  assert.equal(next.board[3][7], null);
  assert.equal(board[3][7], 'bP');
  board[3][0] = 'bC';
  assert.equal(rules.isLegalMove(board, capture, ep), false);
});

test('auto-queen works for both colors on the outer files', () => {
  for (const n of [8, 10]) {
    const board = empty(n);
    board[1][0] = 'wP';
    board[n - 2][n - 1] = 'bP';
    assert.equal(rules.nextPosition(board, move(1, 0, 0, 0)).board[0][0], 'wQ');
    const next = rules.nextPosition(board, move(n - 2, n - 1, n - 1, n - 1));
    assert.equal(next.board[n - 1][n - 1], 'bQ');
  }
});

test('castling needs a rook, clear safe transit and original rights, only on 8×8', () => {
  const board = empty(8);
  board[7][4] = 'wK';
  board[0][4] = 'bK';
  const castle = move(7, 4, 7, 6);
  assert.equal(rules.isLegalMove(board, castle, null, rights), false);
  board[7][7] = 'wR';
  assert.equal(rules.isLegalMove(board, castle, null, rights), true);
  board[6][7] = 'bP';
  assert.equal(rules.isLegalMove(board, castle, null, rights), false);
  board[6][7] = null;
  board[0][7] = 'bR';
  const next = rules.nextPosition(board, move(0, 7, 7, 7), null, rights);
  assert.equal(next.castling.w.kingSide, false);
  assert.equal(next.castling.b.kingSide, false);
  assert.equal(rights.w.kingSide, true);
  const expanded = empty();
  expanded[9][5] = 'wK';
  expanded[9][9] = 'wR';
  assert.equal(rules.isLegalMove(expanded, move(9, 5, 9, 7), null, rights), false);
});

test('10×10 distinguishes mate from stalemate in the j-file corner', () => {
  const board = empty();
  board[0][9] = 'bK';
  board[2][7] = 'wK';
  board[1][8] = 'wQ';
  assert.equal(rules.isInCheck('b', board), true);
  assert.equal(rules.hasAnyLegalMove('b', board), false);
  board[1][8] = null;
  board[1][7] = 'wQ';
  assert.equal(rules.isInCheck('b', board), false);
  assert.equal(rules.hasAnyLegalMove('b', board), false);
});

test('all expanded bot levels return legal moves without mutating the position', async () => {
  const state = { board: rules.createBoard(true), castling: rights, enPassantTarget: null };
  const snapshot = structuredClone(state);
  const context = vm.createContext({ Rules: rules, state });
  vm.runInContext(fs.readFileSync(require.resolve('../client/bot.js'), 'utf8'), context);
  for (const level of ['easy', 'normal', 'hard', 'super-hard']) {
    const choice = await context.pickBotMove(state.board, 'w', level);
    assert.equal(rules.isLegalMove(state.board, choice, null, rights), true);
    assert.deepEqual(state, snapshot);
  }
});

test('8×8 Stockfish accepts legal moves and falls back on unusable responses', async () => {
  const state = { board: rules.createBoard(), castling: rights, botMode: true };
  let response = 'bestmove e2e4';
  class Worker {
    postMessage(command) {
      if (command === 'uci') this.onmessage({ data: 'uciok' });
      if (command === 'isready') this.onmessage({ data: 'readyok' });
      if (command.startsWith('go ')) this.onmessage({ data: response });
    }
    terminate() {}
  }
  const context = vm.createContext({ Rules: rules, state, Worker, URL, Blob, setTimeout, clearTimeout });
  vm.runInContext(fs.readFileSync(require.resolve('../client/bot.js'), 'utf8'), context);
  const pick = () => context.pickBotMove(state.board, 'w', 'super-hard');
  assert.deepEqual({ ...await pick() }, move(6, 4, 4, 4));
  for (response of ['bestmove e7e5', 'bestmove e2e8', 'bestmove (none)']) {
    const choice = await pick();
    assert.equal(rules.isLegalMove(state.board, choice, null, rights), true);
    assert.equal(state.board[choice.fromRow][choice.fromCol][0], 'w');
  }
});
