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

function finish(roomId, room, result) {
  clearTimeout(room.timer);
  room.gameOver = true;
  io.to(roomId).emit('game_over', { result });
}

function timeLeft(room) {
  return room.remaining[room.currentTurn] - (performance.now() - room.turnStarted);
}

function expire(roomId, room) {
  if (timeLeft(room) > 0) return false;
  finish(roomId, room, { winner: room.currentTurn === 'w' ? 'b' : 'w', reason: 'timeout' });
  return true;
}

function schedule(roomId, room) {
  clearTimeout(room.timer);
  if (room.gameOver || expire(roomId, room)) return;
  room.timer = setTimeout(() => schedule(roomId, room), Math.ceil(timeLeft(room)));
}

function start(roomId, event) {
  const room = gm.getRoom(roomId);
  for (const color of ['w', 'b']) {
    io.to(room.players[color]).emit(event, { color, roomId, expandedMode: room.expandedMode });
  }
  schedule(roomId, room);
}

io.on('connection', socket => {
  socket.on('create_room', payload => {
    const expandedMode = payload?.expandedMode === true;
    const roomId = gm.createRoom(socket.id, expandedMode);
    if (!roomId) return socket.emit('join_error', { message: '이미 방에 참가 중입니다.' });
    socket.join(roomId);
    socket.emit('room_created', { roomId, expandedMode });
  });

  socket.on('join_room', payload => {
    const roomId = payload?.roomId;
    const result = gm.joinRoom(roomId, socket.id);
    if (!result.ok) return socket.emit('join_error', { message: result.message });
    socket.join(roomId);
    start(roomId, 'game_start');
  });

  socket.on('move_piece', payload => {
    const roomId = payload?.roomId;
    const room = gm.activeRoom(roomId, socket.id);
    if (!room || room.gameOver || expire(roomId, room)) return;
    const color = room.currentTurn;
    const remaining = timeLeft(room);
    const { fromRow, fromCol, toRow, toCol } = payload?.move ?? {};
    const move = { fromRow, fromCol, toRow, toCol };
    const updated = gm.applyMove(roomId, move, socket.id);
    if (!updated) return socket.emit('move_rejected', { roomId });
    room.remaining[color] = remaining;
    room.turnStarted = performance.now();
    io.to(roomId).emit('move_applied', { roomId, move, remaining: room.remaining });
    if (updated.gameOver) finish(roomId, room, updated.result);
    else schedule(roomId, room);
  });

  socket.on('request_rematch', payload => {
    const roomId = payload?.roomId;
    const result = gm.requestRematch(roomId, socket.id);
    if (!result) return;
    if (result.bothReady) start(roomId, 'rematch_start');
    else {
      socket.to(roomId).emit('rematch_requested');
      socket.emit('rematch_waiting');
    }
  });

  socket.on('resign', payload => {
    const roomId = payload?.roomId;
    const room = gm.activeRoom(roomId, socket.id);
    if (!room || room.gameOver || expire(roomId, room)) return;
    finish(roomId, room, { winner: room.players.w === socket.id ? 'b' : 'w', reason: 'resign' });
  });

  function leave() {
    const roomId = gm.findRoomByPlayer(socket.id);
    if (!roomId) return;
    socket.to(roomId).emit('opponent_disconnected');
    io.in(roomId).socketsLeave(roomId);
    gm.removeRoom(roomId);
  }
  socket.on('leave_room', leave);
  socket.on('disconnect', leave);
});

if (require.main === module) server.listen(PORT, () => {
  console.log(`Chess server running at http://localhost:${PORT}`);
});

module.exports = { server, io, gm };
