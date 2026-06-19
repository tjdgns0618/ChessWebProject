// =====================================================
// gameManager.js — Step 4: 게임 방 및 상태 관리
// =====================================================

const ChessEngine = require('./chessEngine');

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

// 확장판 (10x10) — 대주교(A)·사령관(C) 추가
const INITIAL_BOARD_EXT = [
  ['bR','bN','bB','bA','bQ','bK','bB','bC','bN','bR'],
  ['bP','bP','bP','bP','bP','bP','bP','bP','bP','bP'],
  [null,null,null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null,null,null],
  [null,null,null,null,null,null,null,null,null,null],
  ['wP','wP','wP','wP','wP','wP','wP','wP','wP','wP'],
  ['wR','wN','wB','wA','wQ','wK','wB','wC','wN','wR'],
];

function generateRoomId() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

class GameManager {
  constructor() {
    this.rooms = new Map();
  }

  // ── 방 만들기 ──────────────────────────────────────
  createRoom(socketId, expandedMode) {
    let roomId;
    do { roomId = generateRoomId(); } while (this.rooms.has(roomId));

    const creatorColor = Math.random() < 0.5 ? 'w' : 'b';
    const expanded = !!expandedMode;

    this.rooms.set(roomId, {
      players: {
        w: creatorColor === 'w' ? socketId : null,
        b: creatorColor === 'b' ? socketId : null,
      },
      expandedMode:    expanded,
      board:           (expanded ? INITIAL_BOARD_EXT : INITIAL_BOARD).map(r => [...r]),
      currentTurn:     'w',
      enPassantTarget: null,
      castling: {
        w: { kingSide: true, queenSide: true },
        b: { kingSide: true, queenSide: true },
      },
      gameOver:        false,
      rematchRequests: new Set(),
    });

    return roomId;
  }

  // ── 방 참가 ────────────────────────────────────────
  joinRoom(roomId, socketId) {
    const room = this.rooms.get(roomId);
    if (!room) {
      return { ok: false, message: '존재하지 않는 방입니다. (Room not found)' };
    }
    const emptySlot = room.players.w === null ? 'w'
                    : room.players.b === null ? 'b'
                    : null;
    if (!emptySlot) {
      return { ok: false, message: '방이 가득 찼습니다. (Room is full)' };
    }
    room.players[emptySlot] = socketId;
    return { ok: true };
  }

  // ── 방 조회 ────────────────────────────────────────
  getRoom(roomId) {
    return this.rooms.get(roomId) || null;
  }

  // ── 이동 적용 ──────────────────────────────────────
  applyMove(roomId, move) {
    const room = this.rooms.get(roomId);
    if (!room || room.gameOver) return null;

    const { fromRow, fromCol, toRow, toCol } = move;
    const board = room.board;
    const piece = board[fromRow][fromCol];
    if (!piece) return null;

    const color = piece[0];
    const type  = piece[1];

    // 앙파상 캡처
    if (type === 'P' && room.enPassantTarget &&
        toRow === room.enPassantTarget.row &&
        toCol === room.enPassantTarget.col) {
      const capRow = color === 'w' ? toRow + 1 : toRow - 1;
      board[capRow][toCol] = null;
    }

    // 캐슬링 — 룩 이동 (표준판 8x8 전용)
    if (type === 'K' && board.length === 8 && Math.abs(toCol - fromCol) === 2) {
      const rookFrom = toCol > fromCol ? 7 : 0;
      const rookTo   = toCol > fromCol ? toCol - 1 : toCol + 1;
      board[fromRow][rookTo]   = color + 'R';
      board[fromRow][rookFrom] = null;
    }

    // 기물 이동
    board[toRow][toCol]     = piece;
    board[fromRow][fromCol] = null;

    // 폰 프로모션 (자동 퀸)
    if (type === 'P' && (toRow === 0 || toRow === board.length - 1)) {
      board[toRow][toCol] = color + 'Q';
    }

    // 앙파상 대상 갱신
    room.enPassantTarget = null;
    if (type === 'P' && Math.abs(toRow - fromRow) === 2) {
      room.enPassantTarget = { row: (fromRow + toRow) / 2, col: toCol };
    }

    // 캐슬링 권한 갱신
    if (type === 'K') {
      room.castling[color].kingSide  = false;
      room.castling[color].queenSide = false;
    }
    if (type === 'R') {
      if (fromCol === 7) room.castling[color].kingSide  = false;
      if (fromCol === 0) room.castling[color].queenSide = false;
    }

    // 차례 전환
    room.currentTurn = color === 'w' ? 'b' : 'w';

    // 게임 종료 판정
    const next     = room.currentTurn;
    const inCheck  = ChessEngine.isInCheck(next, board, room.enPassantTarget, room.castling);
    const hasMoves = ChessEngine.hasAnyLegalMove(next, board, room.enPassantTarget, room.castling);

    if (!hasMoves) {
      room.gameOver = true;
      return {
        gameOver: true,
        result: inCheck
          ? { winner: color, reason: 'checkmate' }
          : { winner: null,  reason: 'stalemate' },
      };
    }

    return { gameOver: false };
  }

  // ── 다시하기 요청 ──────────────────────────────────
  requestRematch(roomId, socketId) {
    const room = this.rooms.get(roomId);
    if (!room) return null;

    room.rematchRequests.add(socketId);

    if (room.rematchRequests.size >= 2) {
      // 양쪽 모두 동의 → 게임 상태 리셋
      room.board           = (room.expandedMode ? INITIAL_BOARD_EXT : INITIAL_BOARD).map(r => [...r]);
      room.currentTurn     = 'w';
      room.enPassantTarget = null;
      room.castling        = {
        w: { kingSide: true, queenSide: true },
        b: { kingSide: true, queenSide: true },
      };
      room.gameOver        = false;
      room.rematchRequests = new Set();
      return { bothReady: true };
    }

    return { bothReady: false };
  }

  // ── 방 삭제 ────────────────────────────────────────
  removeRoom(roomId) {
    this.rooms.delete(roomId);
  }

  // ── 플레이어 → 방 ID 탐색 ─────────────────────────
  findRoomByPlayer(socketId) {
    for (const [roomId, room] of this.rooms) {
      if (room.players.w === socketId || room.players.b === socketId) {
        return roomId;
      }
    }
    return null;
  }
}

module.exports = GameManager;
