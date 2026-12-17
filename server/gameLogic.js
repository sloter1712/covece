const COLORS = [
  { id: 'red', name: 'Crvena', hex: '#ef4444', light: '#fee2e2', dark: '#b91c1c' },
  { id: 'blue', name: 'Plava', hex: '#3b82f6', light: '#dbeafe', dark: '#1d4ed8' },
  { id: 'green', name: 'Zelena', hex: '#22c55e', light: '#dcfce7', dark: '#15803d' },
  { id: 'yellow', name: 'Žuta', hex: '#eab308', light: '#fef9c3', dark: '#a16207' },
  { id: 'purple', name: 'Ljubičasta', hex: '#a855f7', light: '#f3e8ff', dark: '#7e22ce' },
  { id: 'orange', name: 'Narandžasta', hex: '#f97316', light: '#ffedd5', dark: '#c2410c' },
];

function getBoardConfig(playerCount, gameMode = 'classic') {
  const is6p = playerCount > 4;
  const arms = is6p ? 6 : 4;
  const armLength = is6p ? 14 : 13;
  const trackLength = arms * armLength; // 52 or 84
  const mainTrackMaxProgress = trackLength - 2; // 50 or 82
  const homeLength = 5;
  const goalProgress = mainTrackMaxProgress + homeLength; // 55 or 87 (5th home cell)

  const startIndices = [];
  const safeIndices = new Set();
  const starOffset = is6p ? 9 : 8;
  for (let i = 0; i < arms; i++) {
    const start = i * armLength;
    startIndices.push(start);
    safeIndices.add(start);
    safeIndices.add((start + starOffset) % trackLength);
  }

  const specialCells = {};
  if (gameMode === 'arcade') {
    for (let i = 0; i < arms; i++) {
      const base = i * armLength;
      if (i % 2 === 0) {
        specialCells[(base + 3) % trackLength] = 'turbo';
        specialCells[(base + (is6p ? 11 : 10)) % trackLength] = 'reroll';
      } else {
        specialCells[(base + 6) % trackLength] = 'shield';
      }
    }
  }

  return {
    boardType: is6p ? '6p' : '4p',
    gameMode,
    arms,
    armLength,
    trackLength,
    mainTrackMaxProgress,
    homeLength,
    goalProgress,
    startIndices,
    safeIndices: Array.from(safeIndices),
    specialCells,
  };
}

function getTrackIndex(playerIndex, progress, config) {
  if (progress < 0 || progress > config.mainTrackMaxProgress) return null;
  const start = config.startIndices[playerIndex];
  return (start + progress) % config.trackLength;
}

function getValidMoves(player, playerIndex, diceValue, config) {
  const valid = [];
  player.pawns.forEach((progress, pawnIndex) => {
    if (progress === config.goalProgress) return;
    if (progress === -1) {
      if (diceValue === 6) valid.push(pawnIndex);
    } else if (progress + diceValue <= config.goalProgress) {
      valid.push(pawnIndex);
    }
  });
  return valid;
}

function eatAtTrackProgress(room, playerIndex, progress, eaten) {
  const config = room.boardConfig;
  if (progress < 0 || progress > config.mainTrackMaxProgress) return false;
  const targetTrackIdx = getTrackIndex(playerIndex, progress, config);
  const isSafe = config.safeIndices.includes(targetTrackIdx);
  if (isSafe) return false;

  let ateSomeone = false;
  room.players.forEach((otherPlayer, otherIdx) => {
    if (otherIdx === playerIndex) return;
    otherPlayer.pawns.forEach((otherProg, otherPawnIdx) => {
      if (otherProg >= 0 && otherProg <= config.mainTrackMaxProgress) {
        const otherTrackIdx = getTrackIndex(otherIdx, otherProg, config);
        if (otherTrackIdx === targetTrackIdx && !otherPlayer.shields?.[otherPawnIdx]) {
          otherPlayer.pawns[otherPawnIdx] = -1;
          eaten.push({
            playerId: otherPlayer.id,
            playerName: otherPlayer.name,
            pawnIndex: otherPawnIdx,
            oldProgress: otherProg,
          });
          ateSomeone = true;
        }
      }
    });
  });
  return ateSomeone;
}

function executeMove(room, playerIndex, pawnIndex, diceValue) {
  const config = room.boardConfig;
  const player = room.players[playerIndex];
  if (!player.shields) player.shields = [false, false, false, false];

  const oldProgress = player.pawns[pawnIndex];
  let newProgress = oldProgress === -1 ? 0 : oldProgress + diceValue;
  player.pawns[pawnIndex] = newProgress;

  const eaten = [];
  let bonusTurn = diceValue === 6;
  let specialEffect = null;

  if (eatAtTrackProgress(room, playerIndex, newProgress, eaten)) {
    bonusTurn = true;
  }

  // Check Arcade Mode special cells on main track
  if (config.gameMode === 'arcade' && newProgress >= 0 && newProgress <= config.mainTrackMaxProgress) {
    const landedTrackIdx = getTrackIndex(playerIndex, newProgress, config);
    const special = config.specialCells?.[landedTrackIdx];

    if (special === 'turbo') {
      newProgress = Math.min(config.goalProgress, newProgress + 3);
      player.pawns[pawnIndex] = newProgress;
      specialEffect = { type: 'turbo', boost: 3 };
      if (eatAtTrackProgress(room, playerIndex, newProgress, eaten)) {
        bonusTurn = true;
      }
    } else if (special === 'reroll') {
      bonusTurn = true;
      specialEffect = { type: 'reroll' };
    } else if (special === 'shield') {
      player.shields[pawnIndex] = true;
      specialEffect = { type: 'shield' };
    }
  }

  if (newProgress === config.goalProgress) {
    bonusTurn = true;
  }

  const hasWon = player.pawns.every((p) => p === config.goalProgress);

  return {
    oldProgress,
    newProgress,
    eaten,
    bonusTurn,
    hasWon,
    specialEffect,
  };
}

module.exports = {
  COLORS,
  getBoardConfig,
  getTrackIndex,
  getValidMoves,
  executeMove,
};
