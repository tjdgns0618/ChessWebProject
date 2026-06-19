// =====================================================
// server.js — Step 4: Express + Socket.IO 서버
// =====================================================

require('dotenv').config();

const express    = require('express');
const http       = require('http');
const { Server } = require('socket.io');
const path       = require('path');
const GameManager = require('./gameManager');

const app    = express();
app.set('trust proxy', 1);  // Render/Railway 등 리버스 프록시 뒤에서 정확한 IP 처리
const server = http.createServer(app);
const io     = new Server(server, {
  cors: { origin: '*' },
});

const PORT = process.env.PORT || 3000;

// ── 정적 파일 서빙 (client/ 폴더) ────────────────────
app.use(express.static(path.join(__dirname, '..', 'client')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'client', 'index.html'));
});

// ── 게임 매니저 ───────────────────────────────────────
const gm = new GameManager();

// =====================================================
// Socket.IO 이벤트
// =====================================================

io.on('connection', (socket) => {
  console.log(`[connect]    ${socket.id}`);

  // ── 방 만들기 ──────────────────────────────────────
  socket.on('create_room', (payload) => {
    const expandedMode = !!(payload && payload.expandedMode);
    const roomId = gm.createRoom(socket.id, expandedMode);
    socket.join(roomId);
    socket.emit('room_created', { roomId, expandedMode });
    console.log(`[room]       created ${roomId} by ${socket.id}${expandedMode ? ' (확장판)' : ''}`);
  });

  // ── 방 참가 ────────────────────────────────────────
  socket.on('join_room', ({ roomId }) => {
    const result = gm.joinRoom(roomId, socket.id);

    if (!result.ok) {
      socket.emit('join_error', { message: result.message });
      return;
    }

    socket.join(roomId);
    const room = gm.getRoom(roomId);

    // 두 플레이어에게 색상 배정 및 게임 시작 알림
    io.to(room.players.w).emit('game_start', { color: 'w', roomId, expandedMode: room.expandedMode });
    io.to(room.players.b).emit('game_start', { color: 'b', roomId, expandedMode: room.expandedMode });

    console.log(`[game]       start ${roomId} | W:${room.players.w} B:${room.players.b}`);
  });

  // ── 기물 이동 ──────────────────────────────────────
  socket.on('move_piece', ({ roomId, move }) => {
    const room = gm.getRoom(roomId);
    if (!room) return;

    const myColor = room.players.w === socket.id ? 'w' : 'b';
    if (room.currentTurn !== myColor) return;

    const updated = gm.applyMove(roomId, move);
    if (!updated) return;

    // 상대방에게 이동 전파
    socket.to(roomId).emit('opponent_move', { move });

    if (updated.gameOver) {
      io.to(roomId).emit('game_over', { result: updated.result });
      console.log(`[game]       over ${roomId} — ${JSON.stringify(updated.result)}`);
    }
  });

  // ── 다시하기 요청 ──────────────────────────────────
  socket.on('request_rematch', ({ roomId }) => {
    const result = gm.requestRematch(roomId, socket.id);
    if (!result) return;

    if (result.bothReady) {
      const room = gm.getRoom(roomId);
      // 색상 유지하여 게임 재시작
      io.to(room.players.w).emit('rematch_start', { color: 'w', roomId, expandedMode: room.expandedMode });
      io.to(room.players.b).emit('rematch_start', { color: 'b', roomId, expandedMode: room.expandedMode });
      console.log(`[rematch]    ${roomId}`);
    } else {
      // 한 명만 요청 → 상대방에게 알림
      socket.to(roomId).emit('rematch_requested');
      socket.emit('rematch_waiting');
    }
  });

  // ── 시간 초과 ──────────────────────────────────────
  socket.on('timeout', ({ roomId }) => {
    const room = gm.getRoom(roomId);
    if (!room || room.gameOver) return;
    const loser  = room.players.w === socket.id ? 'w' : 'b';
    const winner = loser === 'w' ? 'b' : 'w';
    room.gameOver = true;
    io.to(roomId).emit('game_over', { result: { winner, reason: 'timeout' } });
    console.log(`[timeout]    ${roomId} — ${loser} timed out`);
  });

  // ── 기권 ───────────────────────────────────────────
  socket.on('resign', ({ roomId }) => {
    const room = gm.getRoom(roomId);
    if (!room || room.gameOver) return;
    const loser  = room.players.w === socket.id ? 'w' : 'b';
    const winner = loser === 'w' ? 'b' : 'w';
    room.gameOver = true;
    io.to(roomId).emit('game_over', { result: { winner, reason: 'resign' } });
    console.log(`[resign]     ${roomId} — ${loser} resigned`);
  });

  // ── 연결 해제 ──────────────────────────────────────
  socket.on('disconnect', () => {
    console.log(`[disconnect] ${socket.id}`);
    const roomId = gm.findRoomByPlayer(socket.id);
    if (roomId) {
      socket.to(roomId).emit('opponent_disconnected');
      gm.removeRoom(roomId);
    }
  });
});

// ── 서버 시작 ─────────────────────────────────────────
server.listen(PORT, () => {
  console.log(`Chess server running at http://localhost:${PORT}`);
});
