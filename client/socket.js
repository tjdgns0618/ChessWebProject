// =====================================================
// socket.js — Step 4/5: 소켓 통신 + 로비 UI 연동
// =====================================================

// ── Socket.IO 연결 (서버와 같은 origin) ──────────────
const socket = io();

// ── 화면 요소 ─────────────────────────────────────────
const lobbyEl       = document.getElementById('lobby');
const waitingEl     = document.getElementById('waiting');
const gameEl        = document.getElementById('game');
const btnCreate     = document.getElementById('btn-create');
const btnJoin       = document.getElementById('btn-join');
const inputRoomId   = document.getElementById('input-room-id');
const lobbyStatus   = document.getElementById('lobby-status');
const displayRoomId = document.getElementById('display-room-id');
const btnCopy       = document.getElementById('btn-copy');
const sideRoomId    = document.getElementById('side-room-id');
const btnResign     = document.getElementById('btn-resign');
const btnLobby      = document.getElementById('btn-lobby');

// ── 화면 전환 ─────────────────────────────────────────
function showScreen(name) {
  lobbyEl.classList.add('hidden');
  waitingEl.classList.add('hidden');
  gameEl.classList.add('hidden');
  if (name === 'lobby')   lobbyEl.classList.remove('hidden');
  if (name === 'waiting') waitingEl.classList.remove('hidden');
  if (name === 'game')    gameEl.classList.remove('hidden');
}

function setLobbyStatus(msg, isError) {
  lobbyStatus.textContent = msg;
  lobbyStatus.style.color = isError ? '#e53935' : '#aaa';
}

// ── 방 만들기 ─────────────────────────────────────────
btnCreate.addEventListener('click', () => {
  setLobbyStatus('방을 만드는 중... | Creating room...', false);
  socket.emit('create_room');
});

// ── 방 참가 ───────────────────────────────────────────
btnJoin.addEventListener('click', () => {
  const roomId = inputRoomId.value.trim().toUpperCase();
  if (!roomId) {
    setLobbyStatus('방 코드를 입력해주세요. | Enter a room code.', true);
    return;
  }
  setLobbyStatus('참가 중... | Joining...', false);
  socket.emit('join_room', { roomId });
});

inputRoomId.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') btnJoin.click();
});

// ── 방 코드 복사 ──────────────────────────────────────
btnCopy.addEventListener('click', () => {
  navigator.clipboard.writeText(displayRoomId.textContent).then(() => {
    btnCopy.textContent = '복사됨! ✓';
    setTimeout(() => { btnCopy.textContent = '복사 (Copy)'; }, 2000);
  });
});

// ── 기권 ─────────────────────────────────────────────
btnResign.addEventListener('click', () => {
  if (!state.roomId || state.gameOver) return;
  if (!confirm('정말 기권하시겠습니까? | Resign?')) return;
  socket.emit('resign', { roomId: state.roomId });
});

// ── 로비로 돌아가기 ───────────────────────────────────
btnLobby.addEventListener('click', () => {
  state.roomId   = null;
  state.gameOver = false;
  inputRoomId.value = '';
  setLobbyStatus('', false);
  showScreen('lobby');
});

// =====================================================
// 서버 이벤트 수신
// =====================================================

// 방 생성 완료 → 대기 화면
socket.on('room_created', ({ roomId }) => {
  state.roomId = roomId;
  displayRoomId.textContent = roomId;
  sideRoomId.textContent    = roomId;
  showScreen('waiting');
});

// 참가 오류
socket.on('join_error', ({ message }) => {
  setLobbyStatus(message, true);
});

// 게임 시작 → 색상 배정 + 게임 화면 전환
socket.on('game_start', ({ color, roomId }) => {
  state.myColor = color;
  state.roomId  = roomId;
  sideRoomId.textContent = roomId;

  document.getElementById('my-name').textContent =
    color === 'w' ? '나 (White ♔)' : '나 (Black ♚)';
  document.getElementById('opponent-name').textContent =
    color === 'w' ? '상대방 (Black ♚)' : '상대방 (White ♔)';

  showScreen('game');
  initGame();
});

// 상대방 이동 수신 → 서버 재전송 없이 보드에만 적용
socket.on('opponent_move', ({ move }) => {
  _origApplyMove(move.fromRow, move.fromCol, move.toRow, move.toCol);
});

// 게임 종료
socket.on('game_over', ({ result }) => {
  state.gameOver = true;
  let msg = '';
  if (result.reason === 'checkmate') {
    const w = result.winner === 'w' ? '백(White)' : '흑(Black)';
    msg = '체크메이트! ' + w + ' 승리! | Checkmate! ' + w + ' wins!';
  } else if (result.reason === 'stalemate') {
    msg = '스테일메이트! 무승부! | Stalemate! Draw!';
  } else if (result.reason === 'resign') {
    const w = result.winner === 'w' ? '백(White)' : '흑(Black)';
    msg = '기권! ' + w + ' 승리! | ' + w + ' wins by resignation!';
  }
  setStatus(msg);
});

// 상대방 연결 해제
socket.on('opponent_disconnected', () => {
  state.gameOver = true;
  setStatus('상대방이 연결을 끊었습니다. | Opponent disconnected.');
});

socket.on('disconnect', () => {
  setStatus('서버 연결이 끊어졌습니다. | Disconnected from server.');
});

// =====================================================
// chess.js applyMove 래핑 — 서버로 이동 전송
// =====================================================

const _origApplyMove = applyMove;

window.applyMove = function(fromRow, fromCol, toRow, toCol) {
  if (state.roomId) {
    // 멀티플레이어: 내 차례만 허용
    if (state.currentTurn !== state.myColor) return;
    _origApplyMove(fromRow, fromCol, toRow, toCol);
    socket.emit('move_piece', {
      roomId: state.roomId,
      move:   { fromRow, fromCol, toRow, toCol },
    });
  } else {
    // 로컬 1인 모드 (서버 없이 직접 열기)
    _origApplyMove(fromRow, fromCol, toRow, toCol);
  }
};

// ── state 확장 + 로비 화면으로 시작 ─────────────────
state.roomId = null;
showScreen('lobby');
