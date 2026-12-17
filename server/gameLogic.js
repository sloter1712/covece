const COLORS = [
  { id: 'red', name: 'Crvena', hex: '#ef4444', light: '#fee2e2', dark: '#b91c1c' },
  { id: 'blue', name: 'Plava', hex: '#3b82f6', light: '#dbeafe', dark: '#1d4ed8' },
  { id: 'green', name: 'Zelena', hex: '#22c55e', light: '#dcfce7', dark: '#15803d' },
  { id: 'yellow', name: 'Žuta', hex: '#eab308', light: '#fef9c3', dark: '#a16207' },
  { id: 'purple', name: 'Ljubičasta', hex: '#a855f7', light: '#f3e8ff', dark: '#7e22ce' },
  { id: 'orange', name: 'Narandžasta', hex: '#f97316', light: '#ffedd5', dark: '#c2410c' },
];

function getBoardConfig(playerCount) {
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

  return {
    boardType: is6p ? '6p' : '4p',
    arms,
    armLength,
    trackLength,
    mainTrackMaxProgress,
    homeLength,
    goalProgress,
    startIndices,
    safeIndices: Array.from(safeIndices),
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

function executeMove(room, playerIndex, pawnIndex, diceValue) {
  const config = room.boardConfig;
  const player = room.players[playerIndex];
  const oldProgress = player.pawns[pawnIndex];
  let newProgress = oldProgress === -1 ? 0 : oldProgress + diceValue;
  player.pawns[pawnIndex] = newProgress;

  const eaten = [];
  let bonusTurn = diceValue === 6;

  // Check eating on main track
  if (newProgress >= 0 && newProgress <= config.mainTrackMaxProgress) {
    const targetTrackIdx = getTrackIndex(playerIndex, newProgress, config);
    const isSafe = config.safeIndices.includes(targetTrackIdx);

    if (!isSafe) {
      room.players.forEach((otherPlayer, otherIdx) => {
        if (otherIdx === playerIndex) return;
        otherPlayer.pawns.forEach((otherProg, otherPawnIdx) => {
          if (otherProg >= 0 && otherProg <= config.mainTrackMaxProgress) {
            const otherTrackIdx = getTrackIndex(otherIdx, otherProg, config);
            if (otherTrackIdx === targetTrackIdx) {
              otherPlayer.pawns[otherPawnIdx] = -1;
              eaten.push({
                playerId: otherPlayer.id,
                playerName: otherPlayer.name,
                pawnIndex: otherPawnIdx,
                oldProgress: otherProg,
              });
              bonusTurn = true;
            }
          }
        });
      });
    }
  }

  // Check if reached goal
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
  };
}

module.exports = {
  COLORS,
  getBoardConfig,
  getTrackIndex,
  getValidMoves,
  executeMove,
};
