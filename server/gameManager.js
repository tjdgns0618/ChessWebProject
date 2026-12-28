// =====================================================
// gameManager.js — Step 4: 게임 방 및 상태 관리
// =====================================================

const ChessEngine = require('./chessEngine');

function generateRoomId() {
  return Math.random().toString(36).slice(2, 8).padEnd(6, '0').toUpperCase();
}

class GameManager {
  constructor() {
    this.rooms = new Map();
  }

  // ── 방 만들기 ──────────────────────────────────────
  createRoom(socketId, expandedMode) {
    if (this.findRoomByPlayer(socketId)) return null;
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
      board:           ChessEngine.createBoard(expanded),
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
    if (this.findRoomByPlayer(socketId)) return { ok: false, message: '이미 방에 참가 중입니다.' };
    const emptySlot = room.players.w === null ? 'w'
                    : room.players.b === null ? 'b'
                    : null;
    if (!emptySlot) {
      return { ok: false, message: '방이 가득 찼습니다. (Room is full)' };
    }
    room.players[emptySlot] = socketId;
    this.resetClock(room);
    return { ok: true };
  }

  resetClock(room) {
    room.remaining = { w: 1800000, b: 1800000 };
    room.turnStarted = performance.now();
  }

  activeRoom(roomId, socketId) {
    const room = this.getRoom(roomId);
    return room && room.players.w && room.players.b &&
      Object.values(room.players).includes(socketId) ? room : null;
  }

  // ── 방 조회 ────────────────────────────────────────
  getRoom(roomId) {
    return this.rooms.get(roomId) || null;
  }

  // ── 이동 적용 ──────────────────────────────────────
  applyMove(roomId, move, socketId) {
    const room = this.activeRoom(roomId, socketId);
    if (!room || room.gameOver || room.players[room.currentTurn] !== socketId || !move) return null;
    const { fromRow, fromCol, toRow, toCol } = move;
    const { board, currentTurn: color, enPassantTarget: ep, castling } = room;
    if (![fromRow, fromCol, toRow, toCol].every(n => Number.isInteger(n) && n >= 0 && n < board.length)
        || board[fromRow][fromCol]?.[0] !== color
        || !ChessEngine.isLegalMove(board, move, ep, castling)) return null;

    const position = ChessEngine.nextPosition(board, move, ep, castling);
    room.board = position.board;
    room.enPassantTarget = position.enPassantTarget;
    room.castling = position.castling;

    // 차례 전환
    room.currentTurn = color === 'w' ? 'b' : 'w';

    // 게임 종료 판정
    const next     = room.currentTurn;
    const inCheck  = ChessEngine.isInCheck(next, room.board, room.enPassantTarget, room.castling);
    const hasMoves = ChessEngine.hasAnyLegalMove(next, room.board, room.enPassantTarget, room.castling);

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
    const room = this.activeRoom(roomId, socketId);
    if (!room?.gameOver) return null;

    room.rematchRequests.add(socketId);

    if (room.rematchRequests.size >= 2) {
      // 양쪽 모두 동의 → 게임 상태 리셋
      room.board           = ChessEngine.createBoard(room.expandedMode);
      room.currentTurn     = 'w';
      room.enPassantTarget = null;
      room.castling        = {
        w: { kingSide: true, queenSide: true },
        b: { kingSide: true, queenSide: true },
      };
      this.resetClock(room);
      room.gameOver        = false;
      room.rematchRequests = new Set();
      return { bothReady: true };
    }

    return { bothReady: false };
  }

  // ── 방 삭제 ────────────────────────────────────────
  removeRoom(roomId) {
    clearTimeout(this.getRoom(roomId)?.timer);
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
