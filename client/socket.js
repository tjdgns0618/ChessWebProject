// =====================================================
// socket.js — Step 5: 멀티플레이어 완성
// =====================================================

const socket = io();
let movePending = false;

function lockLobby(locked) {
  for (const button of [btnCreate, btnJoin, btnVsBot, btnVsExt]) button.disabled = locked;
}

function beginRequest() {
  if (!socket.connected) {
    setLobbyStatus('서버 연결 후 다시 시도해 주세요.', true);
    return false;
  }
  lockLobby(true);
  return true;
}

// ── 화면 요소 ─────────────────────────────────────────
const lobbyEl       = document.getElementById('lobby');
const waitingEl     = document.getElementById('waiting');
const gameEl        = document.getElementById('game');
const botSelectEl   = document.getElementById('bot-select');
const btnCreate     = document.getElementById('btn-create');
const btnJoin       = document.getElementById('btn-join');
const btnVsBot      = document.getElementById('btn-vs-bot');
const btnBotBack    = document.getElementById('btn-bot-back');
const extSelectEl   = document.getElementById('ext-select');
const btnVsExt      = document.getElementById('btn-vs-ext');
const btnExtBack    = document.getElementById('btn-ext-back');
const chkExtRoom    = document.getElementById('chk-ext-room');
const inputRoomId   = document.getElementById('input-room-id');
const lobbyStatus   = document.getElementById('lobby-status');
const displayRoomId = document.getElementById('display-room-id');
const btnCopy       = document.getElementById('btn-copy');
const sideRoomId    = document.getElementById('side-room-id');
const btnResign     = document.getElementById('btn-resign');
const btnLobby      = document.getElementById('btn-lobby');
const btnRematch    = document.getElementById('btn-rematch');

// ── 화면 전환 ─────────────────────────────────────────
function showScreen(name) {
  lobbyEl.classList.add('hidden');
  waitingEl.classList.add('hidden');
  gameEl.classList.add('hidden');
  botSelectEl.classList.add('hidden');
  extSelectEl.classList.add('hidden');
  if (name === 'lobby')      lobbyEl.classList.remove('hidden');
  if (name === 'waiting')    waitingEl.classList.remove('hidden');
  if (name === 'game')       gameEl.classList.remove('hidden');
  if (name === 'bot-select') botSelectEl.classList.remove('hidden');
  if (name === 'ext-select') extSelectEl.classList.remove('hidden');
}

function setLobbyStatus(msg, isError) {
  lobbyStatus.textContent = msg;
  lobbyStatus.style.color = isError ? '#e53935' : '#aaa';
}

// ── 방 만들기 ─────────────────────────────────────────
btnCreate.addEventListener('click', () => {
  if (!beginRequest()) return;
  setLobbyStatus('방을 만드는 중... | Creating room...', false);
  socket.emit('create_room', { expandedMode: !!chkExtRoom?.checked });
});

// ── 방 참가 ───────────────────────────────────────────
btnJoin.addEventListener('click', () => {
  const roomId = inputRoomId.value.trim().toUpperCase();
  if (!roomId) {
    setLobbyStatus('방 코드를 입력해주세요. | Enter a room code.', true);
    return;
  }
  if (!beginRequest()) return;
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

// ── 컴퓨터와 플레이 (봇전) ────────────────────────────
btnVsBot.addEventListener('click', () => showScreen('bot-select'));
btnBotBack.addEventListener('click', () => showScreen('lobby'));
document.querySelectorAll('#bot-select [data-diff]').forEach(btn => {
  btn.addEventListener('click', () => startBotGame(btn.dataset.diff, false));
});

// ── 확장 모드(10x10)와 플레이 (봇전 전용) ─────────────
btnVsExt.addEventListener('click', () => showScreen('ext-select'));
btnExtBack.addEventListener('click', () => showScreen('lobby'));
document.querySelectorAll('#ext-select [data-diff]').forEach(btn => {
  btn.addEventListener('click', () => startBotGame(btn.dataset.diff, true));
});

function startBotGame(difficulty, expanded) {
  state.roomId        = null;
  state.botMode       = true;
  state.botDifficulty = difficulty;
  state.expandedMode  = !!expanded;
  state.myColor       = Math.random() < 0.5 ? 'w' : 'b';
  state.gameOver      = false;
  sideRoomId.textContent = '';

  document.getElementById('my-name').textContent =
    state.myColor === 'w' ? '나 (White ♔)' : '나 (Black ♚)';
  const diffLabel = {
    easy: '쉬움', normal: '보통', hard: '어려움', 'super-hard': '슈퍼어려움 🔥',
  }[difficulty];
  const modeLabel = state.expandedMode ? ' / 확장판 10x10' : '';
  document.getElementById('opponent-name').textContent = `🤖 컴퓨터 (${diffLabel}${modeLabel})`;

  btnResign.disabled = false;
  resetRematchBtn();
  showScreen('game');
  if (typeof notifyBotGameStart === 'function') notifyBotGameStart();
  initGame();
}

// ── 기권 ─────────────────────────────────────────────
btnResign.addEventListener('click', () => {
  if (state.gameOver) return;
  if (!confirm('정말 기권하시겠습니까? | Resign?')) return;
  if (state.botMode) {
    state.gameOver = true;
    stopTimer();
    setStatus('🏳️ 기권했습니다. | You resigned.');
    onGameOver();
    return;
  }
  if (!state.roomId) return;
  socket.emit('resign', { roomId: state.roomId });
});

// ── 로비로 돌아가기 ───────────────────────────────────
document.getElementById('btn-cancel').addEventListener('click', returnToLobby);
btnLobby.addEventListener('click', returnToLobby);
function returnToLobby() {
  if (state.roomId && socket.connected) socket.emit('leave_room');
  stopTimer();
  lockLobby(false);
  movePending = false;
  state.roomId        = null;
  state.gameOver      = false;
  state.botMode       = false;
  state.botDifficulty = null;
  state.expandedMode  = false;
  inputRoomId.value = '';
  setLobbyStatus('', false);
  showScreen('lobby');
}

// ── 다시하기 (게임 종료 후) ────────────────────────────
if (btnRematch) {
  btnRematch.addEventListener('click', () => {
    if (state.botMode) {
      startBotGame(state.botDifficulty, state.expandedMode);
      return;
    }
    if (!state.roomId) return;
    socket.emit('request_rematch', { roomId: state.roomId });
    btnRematch.textContent = '✓ 대기 중... | Waiting...';
    btnRematch.disabled    = true;
  });
}

// ── 게임 종료 시 버튼 상태 ───────────────────────────
function onGameOver() {
  btnResign.disabled = true;
  if (btnRematch) {
    btnRematch.textContent = '다시하기 (Rematch)';
    btnRematch.disabled    = false;
    btnRematch.classList.remove('hidden');
  }
}

// ── 다시하기 버튼 초기화 ─────────────────────────────
function resetRematchBtn() {
  if (btnRematch) {
    btnRematch.textContent = '다시하기 (Rematch)';
    btnRematch.disabled    = false;
    btnRematch.classList.add('hidden');
  }
}

// =====================================================
// 서버 이벤트 수신
// =====================================================

// 방 생성 완료 → 대기 화면
socket.on('room_created', ({ roomId, expandedMode }) => {
  state.roomId = roomId;
  state.expandedMode = !!expandedMode;
  displayRoomId.textContent = roomId;
  sideRoomId.textContent    = roomId;
  showScreen('waiting');
});

// 참가 오류
socket.on('join_error', ({ message }) => {
  lockLobby(false);
  setLobbyStatus(message, true);
});

// ── 게임 시작 공통 처리 ───────────────────────────────
function startGame(color, roomId, expandedMode) {
  movePending = false;
  state.myColor      = color;
  state.roomId       = roomId;
  state.botMode      = false;
  state.expandedMode = !!expandedMode;
  sideRoomId.textContent = roomId;

  const modeLabel = state.expandedMode ? ' / 확장판 10x10' : '';
  document.getElementById('my-name').textContent =
    (color === 'w' ? '나 (White ♔)' : '나 (Black ♚)') + modeLabel;
  document.getElementById('opponent-name').textContent =
    color === 'w' ? '상대방 (Black ♚)' : '상대방 (White ♔)';

  btnResign.disabled = false;
  resetRematchBtn();
  showScreen('game');
  initGame();  // updateLabels() 포함
}

// 게임 시작 → 색상 배정 + 게임 화면 전환
socket.on('game_start', ({ color, roomId, expandedMode }) => {
  startGame(color, roomId, expandedMode);
});

// 양쪽 모두 서버가 승인한 수만 반영한다.
socket.on('move_applied', ({ roomId, move, remaining }) => {
  if (state.roomId !== roomId) return;
  movePending = false;
  _origApplyMove(move.fromRow, move.fromCol, move.toRow, move.toCol);
  for (const color of ['w', 'b']) state.timers[color] = Math.ceil(remaining[color] / 1000);
  renderAllTimers();
});

socket.on('move_rejected', ({ roomId }) => {
  if (state.roomId !== roomId) return;
  movePending = false;
  setStatus('이동할 수 없습니다. 다시 선택해 주세요.');
});

// 게임 종료
socket.on('game_over', ({ result }) => {
  if (!state.roomId) return;
  state.gameOver = true;
  stopTimer();
  let msg = '';
  if (result.reason === 'checkmate') {
    msg = result.winner === state.myColor
      ? '🏆 체크메이트! 내가 이겼습니다! | You win by checkmate!'
      : '💀 체크메이트! 상대방이 이겼습니다. | Opponent wins by checkmate!';
  } else if (result.reason === 'stalemate') {
    msg = '🤝 스테일메이트! 무승부! | Stalemate! Draw!';
  } else if (result.reason === 'resign') {
    msg = result.winner === state.myColor
      ? '🏆 상대방이 기권했습니다! | Opponent resigned. You win!'
      : '🏳️ 기권했습니다. | You resigned.';
  } else if (result.reason === 'timeout') {
    msg = result.winner === state.myColor
      ? '🏆 상대방 시간 초과! 승리! | Opponent timed out. You win!'
      : '⏰ 시간 초과! 패배. | Time\'s up! You lose.';
  }
  setStatus(msg);
  onGameOver();
});

// 내가 다시하기 요청 → 상대 응답 대기 중 (서버 확인)
socket.on('rematch_waiting', () => {
  setStatus('✓ 다시하기 요청 완료. 상대방의 확인을 기다리는 중... | Waiting for opponent...');
});

// 상대방이 다시하기 요청 → 내 버튼 강조
socket.on('rematch_requested', () => {
  setStatus('🔔 상대방이 다시하기를 요청했습니다! 수락하려면 다시하기를 누르세요. | Opponent wants a rematch!');
  if (btnRematch) {
    btnRematch.textContent = '✓ 다시하기 수락 (Accept Rematch)';
    btnRematch.disabled    = false;
    btnRematch.classList.remove('hidden');
  }
});

// 양쪽 모두 동의 → 게임 재시작 (같은 방, 색상 유지)
socket.on('rematch_start', ({ color, roomId, expandedMode }) => {
  startGame(color, roomId, expandedMode);
});

function endSession(message) {
  if (!state.roomId) return;
  state.roomId = null;
  stopTimer();
  state.gameOver = true;
  resetRematchBtn();
  btnResign.disabled = true;
  setStatus(message);
}

socket.on('opponent_disconnected', () => endSession('상대방이 방을 나갔습니다.'));
socket.on('disconnect', () => {
  lockLobby(false);
  if (state.botMode) return;
  if (!waitingEl.classList.contains('hidden')) returnToLobby();
  setLobbyStatus('서버 연결이 끊어졌습니다.', true);
  endSession('서버 연결이 끊어졌습니다. 로비로 돌아가 주세요.');
});
socket.on('connect', () => setLobbyStatus('', false));

const _origApplyMove = applyMove;

window.applyMove = function(fromRow, fromCol, toRow, toCol) {
  if (state.roomId) {
    if (movePending || state.gameOver || !socket.connected || state.currentTurn !== state.myColor) return;
    movePending = true;
    socket.emit('move_piece', {
      roomId: state.roomId,
      move:   { fromRow, fromCol, toRow, toCol },
    });
  } else if (state.botMode) {
    _origApplyMove(fromRow, fromCol, toRow, toCol);
  }
};

// ── 초기화 ───────────────────────────────────────────
state.roomId = null;
showScreen('lobby');
