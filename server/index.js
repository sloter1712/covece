const express = require('express');
const http = require('http');
const crypto = require('crypto');
const { Server } = require('socket.io');
const cors = require('cors');
const { COLORS, getBoardConfig, getValidMoves, executeMove } = require('./gameLogic');

function rollFairDice() {
  return crypto.randomInt(1, 7);
}

const app = express();
app.use(cors());

const SERVER_VERSION = 'v3';

app.get('/', (req, res) => {
  res.json({ status: 'ok', version: SERVER_VERSION });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

const rooms = new Map();

function generateRoomCode() {
  let code;
  do {
    code = Math.floor(1000 + Math.random() * 9000).toString();
  } while (rooms.has(code));
  return code;
}

function sanitizeRoom(room) {
  return {
    serverVersion: SERVER_VERSION,
    code: room.code,
    hostId: room.hostId,
    status: room.status,
    settings: room.settings,
    boardConfig: room.boardConfig,
    currentTurnIndex: room.currentTurnIndex,
    diceValue: room.diceValue,
    hasRolled: room.hasRolled,
    consecutiveSixes: room.consecutiveSixes,
    turnEndsAt: room.turnEndsAt,
    winner: room.winner,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      ready: p.ready,
      pawns: p.pawns,
      shields: p.shields || [false, false, false, false],
      connected: p.connected,
    })),
  };
}

function clearRoomTimers(room) {
  if (room.timerHandle) {
    clearTimeout(room.timerHandle);
    room.timerHandle = null;
  }
  if (room.advanceHandle) {
    clearTimeout(room.advanceHandle);
    room.advanceHandle = null;
  }
}

function startTurnTimer(room) {
  clearRoomTimers(room);
  if (room.status !== 'playing') return;

  const durationMs = room.settings.turnTimeSeconds * 1000;
  room.turnEndsAt = Date.now() + durationMs;

  room.timerHandle = setTimeout(() => {
    handleTurnTimeout(room);
  }, durationMs);
}

function advanceTurn(room) {
  room.currentTurnIndex = (room.currentTurnIndex + 1) % room.players.length;
  const nextPlayer = room.players[room.currentTurnIndex];
  if (nextPlayer) {
    nextPlayer.shields = [false, false, false, false];
  }
  room.diceValue = null;
  room.hasRolled = false;
  room.consecutiveSixes = 0;
  startTurnTimer(room);
}

function handleTurnTimeout(room) {
  if (room.status !== 'playing') return;
  const player = room.players[room.currentTurnIndex];

  if (!room.hasRolled) {
    const dice = rollFairDice();
    room.diceValue = dice;
    room.hasRolled = true;
    io.to(room.code).emit('dice_rolled', {
      playerId: player.id,
      diceValue: dice,
      auto: true,
    });
  }

  const validMoves = getValidMoves(player, room.currentTurnIndex, room.diceValue, room.boardConfig);
  if (validMoves.length > 0) {
    const pawnIndex = validMoves[0];
    const result = executeMove(room, room.currentTurnIndex, pawnIndex, room.diceValue);
    io.to(room.code).emit('pawn_moved', {
      playerId: player.id,
      pawnIndex,
      ...result,
      auto: true,
    });

    if (result.hasWon) {
      room.status = 'finished';
      room.winner = { id: player.id, name: player.name, color: player.color };
      clearRoomTimers(room);
      io.to(room.code).emit('room_update', sanitizeRoom(room));
      return;
    }
  }

  advanceTurn(room);
  io.to(room.code).emit('room_update', sanitizeRoom(room));
}

io.on('connection', (socket) => {
  socket.on('create_room', ({ playerName, playerToken, gameMode }, callback) => {
    const name = (playerName || 'Igrač').trim().slice(0, 16);
    const token = playerToken || socket.id;
    const mode = gameMode === 'arcade' ? 'arcade' : 'classic';
    const code = generateRoomCode();
    const room = {
      code,
      hostId: socket.id,
      hostToken: token,
      status: 'lobby',
      settings: {
        turnTimeSeconds: 20,
        fastMode: false,
        gameMode: mode,
      },
      boardConfig: getBoardConfig(2, mode),
      players: [
        {
          id: socket.id,
          token,
          name,
          color: COLORS[0],
          ready: true,
          pawns: [-1, -1, -1, -1],
          shields: [false, false, false, false],
          connected: true,
        },
      ],
      currentTurnIndex: 0,
      diceValue: null,
      hasRolled: false,
      consecutiveSixes: 0,
      turnEndsAt: null,
      timerHandle: null,
      advanceHandle: null,
      winner: null,
    };

    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;
    if (callback) callback({ ok: true, room: sanitizeRoom(room) });
  });

  socket.on('join_room', ({ roomCode, playerName, playerToken }, callback) => {
    const code = (roomCode || '').trim();
    const room = rooms.get(code);
    if (!room) {
      return callback && callback({ ok: false, error: 'Soba sa tim kodom ne postoji.' });
    }

    // Allow reconnect by token even if game already started
    if (playerToken) {
      const existing = room.players.find((p) => p.token === playerToken);
      if (existing) {
        existing.id = socket.id;
        existing.connected = true;
        if (room.hostToken === playerToken) {
          room.hostId = socket.id;
        }
        socket.join(code);
        socket.data.roomCode = code;
        io.to(code).emit('room_update', sanitizeRoom(room));
        return callback && callback({ ok: true, room: sanitizeRoom(room) });
      }
    }

    if (room.status !== 'lobby') {
      return callback && callback({ ok: false, error: 'Igra je već počela.' });
    }
    if (room.players.length >= 6) {
      return callback && callback({ ok: false, error: 'Soba je puna (maksimalno 6 igrača).' });
    }

    const name = (playerName || `Igrač ${room.players.length + 1}`).trim().slice(0, 16);
    const color = COLORS[room.players.length];
    room.players.push({
      id: socket.id,
      token: playerToken || socket.id,
      name,
      color,
      ready: false,
      pawns: [-1, -1, -1, -1],
      shields: [false, false, false, false],
      connected: true,
    });

    room.boardConfig = getBoardConfig(room.players.length, room.settings.gameMode);
    socket.join(code);
    socket.data.roomCode = code;

    io.to(code).emit('room_update', sanitizeRoom(room));
    if (callback) callback({ ok: true, room: sanitizeRoom(room) });
  });

  socket.on('reconnect_room', ({ roomCode, playerToken }, callback) => {
    const room = rooms.get((roomCode || '').trim());
    if (!room || !playerToken) {
      return callback && callback({ ok: false });
    }
    const existing = room.players.find((p) => p.token === playerToken);
    if (!existing) {
      return callback && callback({ ok: false });
    }
    existing.id = socket.id;
    existing.connected = true;
    if (room.hostToken === playerToken) {
      room.hostId = socket.id;
    }
    socket.join(room.code);
    socket.data.roomCode = room.code;
    io.to(room.code).emit('room_update', sanitizeRoom(room));
    if (callback) callback({ ok: true, room: sanitizeRoom(room) });
  });

  socket.on('toggle_ready', () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.status !== 'lobby') return;
    const player = room.players.find((p) => p.id === socket.id);
    if (player) {
      player.ready = !player.ready;
      io.to(room.code).emit('room_update', sanitizeRoom(room));
    }
  });

  socket.on('update_settings', (settings) => {
    const code = socket.data.roomCode || (settings.roomCode || '').trim();
    const room = rooms.get(code);
    if (!room || room.status !== 'lobby') return;
    const isHost =
      room.hostId === socket.id ||
      (settings.playerToken && room.hostToken === settings.playerToken);
    if (!isHost) return;

    if (settings.playerToken && room.hostToken === settings.playerToken && room.hostId !== socket.id) {
      room.hostId = socket.id;
      const p = room.players.find((pl) => pl.token === settings.playerToken);
      if (p) p.id = socket.id;
      socket.join(room.code);
      socket.data.roomCode = room.code;
    }

    if (settings.turnTimeSeconds) {
      room.settings.turnTimeSeconds = Math.min(60, Math.max(10, Number(settings.turnTimeSeconds)));
    }
    if (typeof settings.fastMode === 'boolean') {
      room.settings.fastMode = settings.fastMode;
    }
    if (settings.gameMode === 'classic' || settings.gameMode === 'arcade') {
      room.settings.gameMode = settings.gameMode;
      room.boardConfig = getBoardConfig(room.players.length, room.settings.gameMode);
    }
    io.to(room.code).emit('room_update', sanitizeRoom(room));
  });

  socket.on('start_game', () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.status !== 'lobby' || room.hostId !== socket.id) return;
    if (room.players.length < 2) return;

    room.boardConfig = getBoardConfig(room.players.length, room.settings.gameMode);
    room.status = 'playing';
    room.currentTurnIndex = 0;
    room.diceValue = null;
    room.hasRolled = false;
    room.consecutiveSixes = 0;
    room.winner = null;

    room.players.forEach((p) => {
      p.pawns = room.settings.fastMode ? [0, -1, -1, -1] : [-1, -1, -1, -1];
      p.shields = [false, false, false, false];
    });

    startTurnTimer(room);
    io.to(room.code).emit('room_update', sanitizeRoom(room));
  });

  socket.on('roll_dice', () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.status !== 'playing' || room.hasRolled) return;
    const player = room.players[room.currentTurnIndex];
    if (!player || player.id !== socket.id) return;

    clearRoomTimers(room);

    const diceValue = rollFairDice();
    room.diceValue = diceValue;
    room.hasRolled = true;

    if (diceValue === 6) {
      room.consecutiveSixes += 1;
    } else {
      room.consecutiveSixes = 0;
    }

    io.to(room.code).emit('dice_rolled', {
      playerId: player.id,
      diceValue,
    });

    // Three sixes in a row forfeits turn
    if (room.consecutiveSixes >= 3) {
      io.to(room.code).emit('room_update', sanitizeRoom(room));
      room.advanceHandle = setTimeout(() => {
        if (room.status === 'playing' && room.players[room.currentTurnIndex]?.id === player.id) {
          advanceTurn(room);
          io.to(room.code).emit('room_update', sanitizeRoom(room));
        }
      }, 1500);
      return;
    }

    const validMoves = getValidMoves(player, room.currentTurnIndex, diceValue, room.boardConfig);
    if (validMoves.length === 0) {
      io.to(room.code).emit('room_update', sanitizeRoom(room));
      room.advanceHandle = setTimeout(() => {
        if (room.status === 'playing' && room.players[room.currentTurnIndex]?.id === player.id) {
          advanceTurn(room);
          io.to(room.code).emit('room_update', sanitizeRoom(room));
        }
      }, 1500);
    } else {
      // Give the player fresh time to choose which pawn to move
      startTurnTimer(room);
      io.to(room.code).emit('room_update', sanitizeRoom(room));
    }
  });

  socket.on('move_pawn', ({ pawnIndex }) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.status !== 'playing' || !room.hasRolled) return;
    const player = room.players[room.currentTurnIndex];
    if (!player || player.id !== socket.id) return;

    const validMoves = getValidMoves(player, room.currentTurnIndex, room.diceValue, room.boardConfig);
    if (!validMoves.includes(pawnIndex)) return;

    clearRoomTimers(room);

    const result = executeMove(room, room.currentTurnIndex, pawnIndex, room.diceValue);
    io.to(room.code).emit('pawn_moved', {
      playerId: player.id,
      pawnIndex,
      ...result,
    });

    if (result.hasWon) {
      room.status = 'finished';
      room.winner = { id: player.id, name: player.name, color: player.color };
      io.to(room.code).emit('room_update', sanitizeRoom(room));
      return;
    }

    if (result.bonusTurn) {
      room.diceValue = null;
      room.hasRolled = false;
      startTurnTimer(room);
    } else {
      advanceTurn(room);
    }

    io.to(room.code).emit('room_update', sanitizeRoom(room));
  });

  socket.on('send_reaction', ({ emoji }) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === socket.id);
    if (!player) return;

    io.to(room.code).emit('reaction_received', {
      id: `${Date.now()}-${Math.random()}`,
      playerId: player.id,
      playerName: player.name,
      color: player.color,
      emoji,
    });
  });

  socket.on('send_chat', ({ roomCode, playerToken, text }, callback) => {
    const code = socket.data.roomCode || (roomCode || '').trim();
    const room = rooms.get(code);
    if (!room) {
      return callback && callback({ ok: false, error: 'Soba nije pronađena.' });
    }
    let player = room.players.find((p) => p.id === socket.id);
    if (!player && playerToken) {
      player = room.players.find((p) => p.token === playerToken);
      if (player) {
        player.id = socket.id;
        player.connected = true;
        socket.join(room.code);
        socket.data.roomCode = room.code;
      }
    }
    if (!player) {
      return callback && callback({ ok: false, error: 'Igrač nije u sobi.' });
    }
    const clean = (text || '').trim().slice(0, 200);
    if (!clean) return;

    const msg = {
      id: `${Date.now()}-${Math.random()}`,
      playerId: player.id,
      playerName: player.name,
      color: player.color,
      text: clean,
      timestamp: Date.now(),
    };
    io.to(room.code).emit('chat_message', msg);
    if (callback) callback({ ok: true, msg });
  });

  socket.on('restart_game', () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.hostId !== socket.id) return;
    clearRoomTimers(room);
    room.status = 'lobby';
    room.winner = null;
    room.diceValue = null;
    room.hasRolled = false;
    room.consecutiveSixes = 0;
    room.players.forEach((p) => {
      p.pawns = [-1, -1, -1, -1];
      p.shields = [false, false, false, false];
      p.ready = p.id === room.hostId;
    });
    io.to(room.code).emit('room_update', sanitizeRoom(room));
  });

  socket.on('leave_room', () => {
    const code = socket.data.roomCode;
    if (!code) return;
    const room = rooms.get(code);
    socket.leave(code);
    socket.data.roomCode = null;
    if (!room) return;

    room.players = room.players.filter((p) => p.id !== socket.id);
    if (room.players.length === 0) {
      clearRoomTimers(room);
      rooms.delete(code);
      return;
    }
    if (room.hostId === socket.id) {
      room.hostId = room.players[0].id;
      room.hostToken = room.players[0].token;
      room.players[0].ready = true;
    }
    if (room.currentTurnIndex >= room.players.length) {
      room.currentTurnIndex = 0;
    }
    room.boardConfig = getBoardConfig(room.players.length, room.settings.gameMode);
    io.to(code).emit('room_update', sanitizeRoom(room));
  });

  socket.on('disconnect', () => {
    const code = socket.data.roomCode;
    if (!code) return;
    const room = rooms.get(code);
    if (!room) return;

    if (room.status === 'lobby') {
      room.players = room.players.filter((p) => p.id !== socket.id);
      if (room.players.length === 0) {
        clearRoomTimers(room);
        rooms.delete(code);
        return;
      }
      if (room.hostId === socket.id) {
        room.hostId = room.players[0].id;
        room.hostToken = room.players[0].token;
        room.players[0].ready = true;
      }
      room.boardConfig = getBoardConfig(room.players.length, room.settings.gameMode);
      io.to(code).emit('room_update', sanitizeRoom(room));
    } else {
      const player = room.players.find((p) => p.id === socket.id);
      if (player) {
        player.connected = false;
        io.to(code).emit('room_update', sanitizeRoom(room));
      }
    }
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Ne ljuti se čoveče server listening on port ${PORT}`);
});
