import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Check, Users, Clock, Zap, Trophy, Play, Sparkles, MessageCircle, Send, X } from 'lucide-react';
import { socket } from './socket';
import Board from './components/Board';
import Dice from './components/Dice';
import { getDiceAnchor, getPawnCoordinates } from './boardGeometry';

const EMOJIS = ['😂', '😡', '😭', '👏', '🔥', '🎲'];

function getPlayerToken() {
  let token = sessionStorage.getItem('nlsc_player_token');
  if (!token) {
    token = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem('nlsc_player_token', token);
  }
  return token;
}

function getClientValidMoves(player, diceValue, boardConfig) {
  if (!player || !diceValue) return [];
  const valid = [];
  player.pawns.forEach((progress, idx) => {
    if (progress === boardConfig.goalProgress) return;
    if (progress === -1) {
      if (diceValue === 6) valid.push(idx);
    } else if (progress + diceValue <= boardConfig.goalProgress) {
      valid.push(idx);
    }
  });
  return valid;
}

export default function App() {
  const [playerName, setPlayerName] = useState('');
  const [selectedMode, setSelectedMode] = useState('classic');
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState('');
  const [room, setRoom] = useState(null);
  const [myId, setMyId] = useState(socket.id || '');
  const [copied, setCopied] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [reactions, setReactions] = useState([]);
  const [eventLog, setEventLog] = useState('');
  const [is3D, setIs3D] = useState(true);
  const [pawnAnims, setPawnAnims] = useState({});
  const [lastDice, setLastDice] = useState(1);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const chatOpenRef = useRef(false);
  const chatEndRef = useRef(null);
  const roomRef = useRef(null);
  const roomCodeRef = useRef(sessionStorage.getItem('nlsc_room_code') || '');
  const rollTimeoutRef = useRef(null);
  const animRafRef = useRef(null);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    chatOpenRef.current = chatOpen;
    if (chatOpen) {
      setUnreadCount(0);
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    }
  }, [chatOpen]);

  useEffect(() => {
    if (chatOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, chatOpen]);

  useEffect(() => {
    const token = getPlayerToken();

    const tryReconnect = () => {
      setMyId(socket.id);
      if (roomCodeRef.current) {
        socket.emit(
          'reconnect_room',
          { roomCode: roomCodeRef.current, playerToken: token },
          (res) => {
            if (res?.ok && res.room) {
              setRoom(res.room);
            } else {
              roomCodeRef.current = '';
              sessionStorage.removeItem('nlsc_room_code');
            }
          }
        );
      }
    };

    if (socket.connected && socket.id) {
      tryReconnect();
    }

    const onConnect = () => tryReconnect();
    const onRoomUpdate = (updatedRoom) => {
      setRoom(updatedRoom);
      if (updatedRoom.diceValue) {
        setLastDice(updatedRoom.diceValue);
      }
    };
    const onDiceRolled = ({ diceValue, auto }) => {
      setLastDice(diceValue);
      setRolling(true);
      if (rollTimeoutRef.current) clearTimeout(rollTimeoutRef.current);
      rollTimeoutRef.current = setTimeout(() => setRolling(false), 380);
      setEventLog(auto ? `Vreme isteklo — bačeno: ${diceValue}` : `Bačena je kockica: ${diceValue}`);
    };
    const cancelPawnAnim = () => {
      if (animRafRef.current) {
        cancelAnimationFrame(animRafRef.current);
        animRafRef.current = null;
      }
    };

    const onPawnMoved = ({ playerId, pawnIndex, oldProgress, newProgress, eaten, auto, specialEffect }) => {
      if (eaten && eaten.length > 0) {
        setEventLog(`Pojeden pješak: ${eaten.map((e) => e.playerName).join(', ')}!`);
      } else if (specialEffect?.type === 'turbo') {
        setEventLog('⚡ Turbo polje! +3 polja napred!');
      } else if (specialEffect?.type === 'reroll') {
        setEventLog('🎲 Bonus polje — novo bacanje!');
      } else if (specialEffect?.type === 'shield') {
        setEventLog('🛡️ Štit aktiviran na 1 krug!');
      } else if (auto) {
        setEventLog('Automatski potez (isteklo vreme)');
      }

      const activeRoom = roomRef.current;
      if (!activeRoom) return;
      const playerIndex = activeRoom.players.findIndex((p) => p.id === playerId);
      if (playerIndex === -1) return;

      cancelPawnAnim();
      const attackerKey = `${playerId}-${pawnIndex}`;
      const seq = [];
      if (oldProgress === -1) {
        seq.push(-1, newProgress);
      } else {
        for (let p = oldProgress; p <= newProgress; p++) {
          seq.push(p);
        }
      }
      if (seq.length < 2) return;

      const points = seq.map((prog) =>
        getPawnCoordinates(playerIndex, prog, pawnIndex, activeRoom.boardConfig)
      );
      const stepDuration = oldProgress === -1 ? 340 : 190;
      const totalSegments = points.length - 1;
      const attackerDuration = totalSegments * stepDuration;

      // Build backward path for any eaten pawns so they wait until hit, then zip back to base
      const eatenTracks = (eaten || [])
        .map((e) => {
          const ePlayerIdx = activeRoom.players.findIndex((p) => p.id === e.playerId);
          if (ePlayerIdx === -1 || typeof e.oldProgress !== 'number') return null;
          const rSeq = [];
          for (let p = e.oldProgress; p >= 0; p--) rSeq.push(p);
          rSeq.push(-1);
          const rPoints = rSeq.map((prog) =>
            getPawnCoordinates(ePlayerIdx, prog, e.pawnIndex, activeRoom.boardConfig)
          );
          const rSegs = rPoints.length - 1;
          const rDuration = Math.min(950, Math.max(360, rSegs * 28));
          return {
            key: `${e.playerId}-${e.pawnIndex}`,
            points: rPoints,
            segments: rSegs,
            stepDuration: rDuration / rSegs,
            duration: rDuration,
          };
        })
        .filter(Boolean);

      const maxRetreatDuration = eatenTracks.reduce((m, t) => Math.max(m, t.duration), 0);
      const totalDuration = attackerDuration + maxRetreatDuration;
      const startTime = performance.now();

      const tick = (now) => {
        const elapsed = now - startTime;
        if (elapsed >= totalDuration) {
          setPawnAnims({});
          animRafRef.current = null;
          return;
        }

        const nextAnims = {};

        // 1. Attacker forward hop animation
        if (elapsed < attackerDuration) {
          const segIdx = Math.min(totalSegments - 1, Math.floor(elapsed / stepDuration));
          const localT = (elapsed - segIdx * stepDuration) / stepDuration;
          const smoothT = localT < 0.5 ? 2 * localT * localT : 1 - Math.pow(-2 * localT + 2, 2) / 2;
          const from = points[segIdx];
          const to = points[segIdx + 1];
          const arc = Math.sin(localT * Math.PI);

          nextAnims[attackerKey] = {
            x: from.x + (to.x - from.x) * smoothT,
            y: from.y + (to.y - from.y) * smoothT,
            hopY: -arc * (oldProgress === -1 ? 32 : 20),
            shadowScale: 1 - arc * 0.25,
          };
        }

        // 2. Eaten pawns: hold on track until attacker lands, then fly backward path to base
        eatenTracks.forEach((et) => {
          if (elapsed < attackerDuration) {
            nextAnims[et.key] = {
              x: et.points[0].x,
              y: et.points[0].y,
              hopY: 0,
              shadowScale: 1,
            };
          } else {
            const retElapsed = elapsed - attackerDuration;
            if (retElapsed < et.duration) {
              const segIdx = Math.min(et.segments - 1, Math.floor(retElapsed / et.stepDuration));
              const localT = (retElapsed - segIdx * et.stepDuration) / et.stepDuration;
              const from = et.points[segIdx];
              const to = et.points[segIdx + 1];
              const flightArc = Math.sin((retElapsed / et.duration) * Math.PI);
              nextAnims[et.key] = {
                x: from.x + (to.x - from.x) * localT,
                y: from.y + (to.y - from.y) * localT,
                hopY: -flightArc * 30,
                shadowScale: 1 - flightArc * 0.35,
              };
            }
          }
        });

        setPawnAnims(nextAnims);
        animRafRef.current = requestAnimationFrame(tick);
      };

      const initAnims = {
        [attackerKey]: { x: points[0].x, y: points[0].y, hopY: 0, shadowScale: 1 },
      };
      eatenTracks.forEach((et) => {
        initAnims[et.key] = { x: et.points[0].x, y: et.points[0].y, hopY: 0, shadowScale: 1 };
      });
      setPawnAnims(initAnims);
      animRafRef.current = requestAnimationFrame(tick);
    };
    const onReaction = (reaction) => {
      setReactions((prev) => [...prev.slice(-6), reaction]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== reaction.id));
      }, 2800);
    };
    const onChatMessage = (msg) => {
      setChatMessages((prev) => [...prev.slice(-60), msg]);
      if (!chatOpenRef.current && msg.playerId !== socket.id) {
        setUnreadCount((c) => c + 1);
      }
    };

    socket.on('connect', onConnect);
    socket.on('room_update', onRoomUpdate);
    socket.on('dice_rolled', onDiceRolled);
    socket.on('pawn_moved', onPawnMoved);
    socket.on('reaction_received', onReaction);
    socket.on('chat_message', onChatMessage);

    return () => {
      socket.off('connect', onConnect);
      socket.off('room_update', onRoomUpdate);
      socket.off('dice_rolled', onDiceRolled);
      socket.off('pawn_moved', onPawnMoved);
      socket.off('reaction_received', onReaction);
      socket.off('chat_message', onChatMessage);
      if (rollTimeoutRef.current) clearTimeout(rollTimeoutRef.current);
      cancelPawnAnim();
    };
  }, []);

  useEffect(() => {
    if (!room || room.status !== 'playing' || !room.turnEndsAt) {
      setTimeLeft(0);
      return;
    }
    const updateTimer = () => {
      const diff = Math.max(0, Math.ceil((room.turnEndsAt - Date.now()) / 1000));
      setTimeLeft(diff);
    };
    updateTimer();
    const interval = setInterval(updateTimer, 250);
    return () => clearInterval(interval);
  }, [room?.turnEndsAt, room?.status]);

  const handleCreateRoom = (e) => {
    e.preventDefault();
    setError('');
    socket.emit(
      'create_room',
      {
        playerName: playerName || 'Domaćin',
        playerToken: getPlayerToken(),
        gameMode: selectedMode,
      },
      (res) => {
        if (res.ok) {
          setMyId(socket.id);
          roomCodeRef.current = res.room.code;
          sessionStorage.setItem('nlsc_room_code', res.room.code);
          setRoom(res.room);
        } else setError(res.error || 'Greška pri kreiranju sobe.');
      }
    );
  };

  const handleJoinRoom = (e) => {
    e.preventDefault();
    setError('');
    if (joinCode.trim().length !== 4) {
      setError('Unesi četvorocifreni kod sobe.');
      return;
    }
    socket.emit(
      'join_room',
      { roomCode: joinCode.trim(), playerName, playerToken: getPlayerToken() },
      (res) => {
        if (res.ok) {
          setMyId(socket.id);
          roomCodeRef.current = res.room.code;
          sessionStorage.setItem('nlsc_room_code', res.room.code);
          setRoom(res.room);
        } else setError(res.error || 'Neuspešno pridruživanje.');
      }
    );
  };

  const copyCode = () => {
    if (!room) return;
    navigator.clipboard.writeText(room.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleLeaveRoom = () => {
    socket.emit('leave_room');
    roomCodeRef.current = '';
    sessionStorage.removeItem('nlsc_room_code');
    setRoom(null);
    setChatMessages([]);
    setEventLog('');
  };

  const handleSendChat = (e) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || !room) return;
    setChatInput('');
    socket.emit(
      'send_chat',
      { roomCode: room.code, playerToken: getPlayerToken(), text },
      (res) => {
        if (res && !res.ok) {
          setEventLog(res.error || 'Poruka nije poslata.');
        }
      }
    );
  };

  const chatWidget = (
    <div className="chat-floating-root">
      {chatOpen && (
        <div className="chat-popup">
          <div className="chat-header">
            <span>💬 Čet sobe ({room?.code})</span>
            <button
              type="button"
              className="chat-close-btn"
              onClick={() => setChatOpen(false)}
            >
              <X size={16} />
            </button>
          </div>
          <div className="chat-messages">
            {chatMessages.length === 0 ? (
              <div className="chat-empty">Nema poruka još. Javi se ekipi!</div>
            ) : (
              chatMessages.map((m) => (
                <div
                  key={m.id}
                  className={`chat-msg ${m.playerId === myId ? 'mine' : ''}`}
                >
                  <span className="chat-author" style={{ color: m.color?.hex || '#60a5fa' }}>
                    {m.playerName}:
                  </span>{' '}
                  <span className="chat-text">{m.text}</span>
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>
          <form className="chat-input-row" onSubmit={handleSendChat}>
            <input
              type="text"
              placeholder="Napiši poruku..."
              maxLength={200}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
            />
            <button type="submit" className="chat-send-btn" title="Pošalji">
              <Send size={16} />
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        className="chat-fab"
        onClick={() => setChatOpen((o) => !o)}
        title="Otvori čet"
      >
        <MessageCircle size={20} />
        <span>Čet</span>
        {unreadCount > 0 && <span className="chat-badge">{unreadCount}</span>}
      </button>
    </div>
  );

  const currentPlayer = room?.players?.[room.currentTurnIndex];
  const isHost = room?.hostId === myId;
  const isMyTurn = room?.status === 'playing' && currentPlayer?.id === myId;

  const validMoves = useMemo(() => {
    if (!isMyTurn || !room?.hasRolled) return [];
    return getClientValidMoves(currentPlayer, room.diceValue, room.boardConfig);
  }, [isMyTurn, room?.hasRolled, room?.diceValue, currentPlayer, room?.boardConfig]);

  // 1. HOME SCREEN
  if (!room) {
    return (
      <div className="app-container home-bg">
        <div className="card home-card">
          <div className="brand">
            <span className="brand-badge">2–6 IGRAČA • WEB</span>
            <h1>Ne ljuti se čoveče</h1>
            <p>Dinamička tabla, sigurna polja, brze reakcije i tajmer za poteze.</p>
          </div>

          <div className="form-group">
            <label>Tvoje ime</label>
            <input
              type="text"
              placeholder="Unesi nadimak..."
              maxLength={16}
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label>Izaberi mod igre</label>
            <div className="mode-selector">
              <button
                type="button"
                className={`mode-option ${selectedMode === 'classic' ? 'active' : ''}`}
                onClick={() => setSelectedMode('classic')}
              >
                <strong>🎲 Običan mod</strong>
                <span>Klasična pravila + sigurna polja</span>
              </button>
              <button
                type="button"
                className={`mode-option ${selectedMode === 'arcade' ? 'active' : ''}`}
                onClick={() => setSelectedMode('arcade')}
              >
                <strong>⚡ Arkadni mod</strong>
                <span>+3 Turbo, 🛡️ Štit, 🎲 Bonus bacanje</span>
              </button>
            </div>
          </div>

          {error && <div className="error-box">{error}</div>}

          <button className="btn btn-primary btn-full" onClick={handleCreateRoom}>
            <Sparkles size={18} /> Napravi novu sobu
          </button>

          <div className="divider">
            <span>ili uđi preko koda</span>
          </div>

          <form onSubmit={handleJoinRoom} className="join-row">
            <input
              type="text"
              placeholder="4-cifreni kod"
              maxLength={4}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, ''))}
              className="code-input"
            />
            <button type="submit" className="btn btn-secondary">
              Pridruži se
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 2. LOBBY SCREEN
  if (room.status === 'lobby') {
    return (
      <div className="app-container home-bg">
        <div className="card lobby-card">
          <div className="lobby-header">
            <div>
              <span className="muted-label">KOD SOBE</span>
              <div className="room-code-display" onClick={copyCode}>
                <span>{room.code}</span>
                {copied ? <Check size={20} color="#22c55e" /> : <Copy size={20} />}
              </div>
            </div>
            <div className="board-type-pill">
              <Users size={16} />
              <span>
                {room.players.length <= 4
                  ? 'Klasična tabla (do 4)'
                  : 'Heksagonalna tabla (5–6)'}
              </span>
            </div>
          </div>

          {room.serverVersion !== 'v3' && (
            <div className="error-box">
              ⚠️ Backend server na Render.com je još na staroj verziji! Otvori Render dashboard i klikni <strong>Manual Deploy → Deploy latest commit</strong> da bi radili Arkadni mod i Čet.
            </div>
          )}

          <div className="players-list">
            {room.players.map((p) => (
              <div key={p.id} className="player-row">
                <div className="player-info">
                  <span className="color-dot" style={{ backgroundColor: p.color.hex }} />
                  <span className="player-name">
                    {p.name} {p.id === room.hostId && '👑'} {p.id === myId && '(Ti)'}
                  </span>
                </div>
                <span className={`status-pill ${p.ready ? 'ready' : ''}`}>
                  {p.ready ? 'Spreman' : 'Čeka se'}
                </span>
              </div>
            ))}
          </div>

          {isHost ? (
            <div className="settings-box">
              <div className="setting-item">
                <span>
                  <Sparkles size={16} /> Mod igre
                </span>
                <select
                  value={room.settings.gameMode || 'classic'}
                  onChange={(e) => {
                    const gameMode = e.target.value;
                    setRoom((prev) =>
                      prev
                        ? { ...prev, settings: { ...prev.settings, gameMode } }
                        : prev
                    );
                    socket.emit('update_settings', {
                      roomCode: room.code,
                      playerToken: getPlayerToken(),
                      gameMode,
                    });
                  }}
                >
                  <option value="classic">🎲 Običan mod</option>
                  <option value="arcade">⚡ Arkadni mod</option>
                </select>
              </div>
              <div className="setting-item">
                <span>
                  <Clock size={16} /> Tajmer za potez
                </span>
                <select
                  value={room.settings.turnTimeSeconds}
                  onChange={(e) =>
                    socket.emit('update_settings', {
                      roomCode: room.code,
                      playerToken: getPlayerToken(),
                      turnTimeSeconds: Number(e.target.value),
                    })
                  }
                >
                  <option value={15}>15 sekundi</option>
                  <option value={20}>20 sekundi</option>
                  <option value={30}>30 sekundi</option>
                  <option value={45}>45 sekundi</option>
                </select>
              </div>
              <label className="setting-item checkbox-label">
                <span>
                  <Zap size={16} /> Brzi mod (1 pješak odmah napolju)
                </span>
                <input
                  type="checkbox"
                  checked={room.settings.fastMode}
                  onChange={(e) =>
                    socket.emit('update_settings', {
                      roomCode: room.code,
                      playerToken: getPlayerToken(),
                      fastMode: e.target.checked,
                    })
                  }
                />
              </label>
            </div>
          ) : (
            <div className="settings-box">
              <div className="setting-item">
                <span>Mod igre</span>
                <strong>
                  {room.settings.gameMode === 'arcade' ? '⚡ Arkadni mod' : '🎲 Običan mod'}
                </strong>
              </div>
            </div>
          )}

          <div className="lobby-actions">
            {!isHost && (
              <button
                className="btn btn-secondary btn-full"
                onClick={() => socket.emit('toggle_ready')}
              >
                {room.players.find((p) => p.id === myId)?.ready ? 'Otkaži spremnost' : 'Spreman sam!'}
              </button>
            )}
            {isHost && (
              <button
                className="btn btn-primary btn-full"
                disabled={room.players.length < 2}
                onClick={() => socket.emit('start_game')}
              >
                <Play size={18} /> Započni igru ({room.players.length}/6)
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-full"
              style={{ marginTop: '0.5rem' }}
              onClick={handleLeaveRoom}
            >
              ← Napusti sobu
            </button>
          </div>
        </div>
        {chatWidget}
      </div>
    );
  }

  // 3. GAME SCREEN (Full-focus centered board, no side menu)
  const diceAnchor = getDiceAnchor(room.currentTurnIndex, room.boardConfig);

  return (
    <div className="game-stage">
      {/* Compact Top HUD */}
      <header className="top-hud">
        <div className="hud-left">
          <span className="room-pill">Soba {room.code}</span>
          <div className="turn-pill">
            <span
              className="color-dot"
              style={{ backgroundColor: currentPlayer?.color.hex }}
            />
            <strong>{currentPlayer?.name}</strong>
            {isMyTurn && <span className="you-tag">TVOJ RED</span>}
          </div>
          <span className="timer-badge">
            <Clock size={14} /> {timeLeft}s
          </span>
        </div>

        <div className="hud-players">
          {room.players.map((p, idx) => (
            <div
              key={p.id}
              className={`hud-player-chip ${idx === room.currentTurnIndex ? 'active' : ''}`}
            >
              <span className="color-dot" style={{ backgroundColor: p.color.hex }} />
              <span>{p.name}</span>
              <span className="chip-score">
                {p.pawns.filter((prog) => prog === room.boardConfig.goalProgress).length}/4
              </span>
            </div>
          ))}
        </div>

        <button
          type="button"
          className="view-toggle-inline"
          onClick={() => setIs3D((v) => !v)}
        >
          {is3D ? '🎲 3D' : '🗺️ 2D'}
        </button>
      </header>

      {/* Main Board + Floating 3D Dice next to active player's house */}
      <div className="board-section">
        <Board
          room={room}
          myId={myId}
          validMoves={validMoves}
          is3D={is3D}
          pawnAnims={pawnAnims}
          onMovePawn={(pawnIndex) => socket.emit('move_pawn', { pawnIndex })}
        />

        <div
          className={`floating-dice-slot ${isMyTurn && !room.hasRolled ? 'my-turn-tray' : ''}`}
          style={{
            left: diceAnchor.left,
            top: diceAnchor.top,
            borderColor: currentPlayer?.color.hex || '#475569',
          }}
        >
          <Dice
            value={room.diceValue || lastDice}
            rolling={rolling}
            canRoll={isMyTurn && !room.hasRolled}
            onRoll={() => socket.emit('roll_dice')}
          />
          <span
            className="dice-status-pill"
            style={{ backgroundColor: currentPlayer?.color.hex || '#334155' }}
          >
            {isMyTurn
              ? !room.hasRolled
                ? 'BACI!'
                : validMoves.length > 0
                ? `(${room.diceValue}) Potez`
                : `${room.diceValue}`
              : room.hasRolled && room.diceValue
              ? `${currentPlayer?.name}: ${room.diceValue}`
              : currentPlayer?.name}
          </span>
        </div>

        {/* Floating Reactions */}
        <div className="reactions-overlay">
          {reactions.map((r) => (
            <div key={r.id} className="reaction-toast">
              <span className="reaction-emoji">{r.emoji}</span>
              <span className="reaction-name" style={{ color: r.color.hex }}>
                {r.playerName}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Compact Bottom Reactions & Log */}
      <footer className="bottom-hud">
        <div className="emoji-bar-inline">
          {EMOJIS.map((emoji) => (
            <button
              key={emoji}
              className="emoji-btn"
              onClick={() => socket.emit('send_reaction', { emoji })}
            >
              {emoji}
            </button>
          ))}
        </div>
        {eventLog && <div className="event-log-inline">{eventLog}</div>}
      </footer>

      {room.status === 'finished' && room.winner && (
        <div className="modal-backdrop">
          <div className="card winner-card">
            <Trophy size={48} color="#fbbf24" />
            <h2>Pobednik je {room.winner.name}!</h2>
            <p>Čestitamo na pobedi u partiji.</p>
            {isHost ? (
              <button
                className="btn btn-primary btn-full"
                onClick={() => socket.emit('restart_game')}
              >
                Nazad u lobi
              </button>
            ) : (
              <p className="muted-label">Čeka se domaćin za novu partiju...</p>
            )}
          </div>
        </div>
      )}
      {chatWidget}
    </div>
  );
}
