const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { server, io, gm } = require('../server/server');
const path = require('node:path');
// Exercise the same client bundle served by Socket.IO.
global.WebSocket ??= require('ws');
const connect = require(path.join(path.dirname(require.resolve('socket.io')), '../client-dist/socket.io.js'));

before(() => new Promise(resolve => server.listen(0, '127.0.0.1', resolve)));
after(() => io.close());

function receive(client, event) {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(Error('Missing ' + event)), 2500);
    client.once(event, data => { clearTimeout(id); resolve(data); });
  });
}

for (const expandedMode of [true, false]) {
  test('Room lifecycle, legality and clocks, expanded=' + expandedMode, async t => {
    const clients = Array.from({length: 3}, () => connect('http://127.0.0.1:' + server.address().port,
      { transports: ['websocket'], forceNew: true, reconnection: false }));
    t.after(() => clients.forEach(c => c.close()));
    const [a, b, outsider] = clients;
    await Promise.all(clients.map(c => receive(c, 'connect')));
    a.emit('create_room', { expandedMode });
    const { roomId } = await receive(a, 'room_created');
    const room = gm.getRoom(roomId);
    const n = expandedMode ? 10 : 8;
    assert.equal(room.board.length, n);
    a.emit('join_room', { roomId });
    await receive(a, 'join_error');
    b.emit('join_room', { roomId });
    const starts = await Promise.all([a,b].map(c => receive(c, 'game_start')));
    assert.ok(starts.every(s => s.expandedMode === expandedMode));
    const [white, black] = starts[0].color === 'w' ? [a,b] : [b,a];
    const move = { fromRow: n-2, fromCol: n-1, toRow: n-4, toCol: n-1 };
    assert.equal(gm.applyMove(roomId, move, outsider.id), null);
    assert.equal(gm.requestRematch(roomId, white.id), null);
    black.emit('move_piece', { roomId, move });
    await receive(black, 'move_rejected');
    for (const bad of [null, {...move, fromRow: -1}, {...move, toRow: 2}, {...move, fromRow: 1}]) {
      white.emit('move_piece', { roomId, move: bad });
      await receive(white, 'move_rejected');
    }
    white.emit('move_piece', { roomId, move });
    const updates = await Promise.all([a,b].map(c => receive(c, 'move_applied')));
    assert.deepEqual(updates[0], updates[1]);
    assert.equal(room.board[n-4][n-1], 'wP');
    assert.equal(room.currentTurn, 'b');
    black.emit('resign', { roomId });
    assert.equal((await receive(white, 'game_over')).result.winner, 'w');
    white.emit('request_rematch', { roomId });
    await receive(black, 'rematch_requested');
    black.emit('request_rematch', { roomId });
    assert.equal((await receive(white, 'rematch_start')).expandedMode, expandedMode);
    assert.equal(room.board[n-2][n-1], 'wP');
    assert.equal(room.remaining.w, 1800000);
    room.turnStarted -= 1800001;
    white.emit('move_piece', { roomId, move });
    assert.deepEqual((await receive(black, 'game_over')).result, {winner:'b', reason:'timeout'});
    white.emit('leave_room');
    await receive(black, 'opponent_disconnected');
    assert.equal(gm.getRoom(roomId), null);
  });
}
