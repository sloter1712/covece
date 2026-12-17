// Computes SVG coordinates (in a 700x700 viewBox) for both 4-player (52-cell cross)
// and 6-player (78-cell hexagonal) dynamic boards.

const CENTER = 350;

// 4-player classic 15x15 grid (cell size ~ 42px, offset 35px)
const CELL_4P = 42;
const OFF_4P = 35 + CELL_4P / 2;

function gridToSvg4p(col, row) {
  return {
    x: OFF_4P + col * CELL_4P,
    y: OFF_4P + row * CELL_4P,
  };
}

// 52-cell clockwise track on 15x15 grid
// Player 0 (Red) starts at (1, 6), Player 1 (Blue) at (8, 1), Player 2 (Green) at (13, 8), Player 3 (Yellow) at (6, 13)
const TRACK_4P_GRID = [
  // Arm 0 (Red -> up)
  [1, 6], [2, 6], [3, 6], [4, 6], [5, 6],
  [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0],
  [7, 0], [8, 0],
  // Arm 1 (Blue -> right)
  [8, 1], [8, 2], [8, 3], [8, 4], [8, 5],
  [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6],
  [14, 7], [14, 8],
  // Arm 2 (Green -> down)
  [13, 8], [12, 8], [11, 8], [10, 8], [9, 8],
  [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14],
  [7, 14], [6, 14],
  // Arm 3 (Yellow -> left)
  [6, 13], [6, 12], [6, 11], [6, 10], [6, 9],
  [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  [0, 7], [0, 6],
];

const HOME_4P_GRID = [
  [[1, 7], [2, 7], [3, 7], [4, 7]], // Red
  [[7, 1], [7, 2], [7, 3], [7, 4]], // Blue
  [[13, 7], [12, 7], [11, 7], [10, 7]], // Green
  [[7, 13], [7, 12], [7, 11], [7, 10]], // Yellow
];

const BASE_4P_GRID = [
  [[1.8, 1.8], [3.5, 1.8], [1.8, 3.5], [3.5, 3.5]],
  [[10.5, 1.8], [12.2, 1.8], [10.5, 3.5], [12.2, 3.5]],
  [[10.5, 10.5], [12.2, 10.5], [10.5, 12.2], [12.2, 12.2]],
  [[1.8, 10.5], [3.5, 10.5], [1.8, 12.2], [3.5, 12.2]],
];

// 6-player hexagonal geometry: 6 arms, each 13 cells around a hex-star
function generate6pGeometry() {
  const track = [];
  const homes = [];
  const bases = [];

  for (let arm = 0; arm < 6; arm++) {
    const baseAngle = (arm * 60 - 90) * (Math.PI / 180);
    const nextAngle = ((arm + 1) * 60 - 90) * (Math.PI / 180);
    const midAngle = baseAngle;

    // 13 points per arm: 5 going out on left side, 3 across tip, 5 coming back on right side
    const perpX = -Math.sin(midAngle);
    const perpY = Math.cos(midAngle);
    const dirX = Math.cos(midAngle);
    const dirY = Math.sin(midAngle);

    const armOffset = 28;
    const innerR = 120;
    const stepR = 36;

    // 5 cells going out (left lane)
    for (let i = 0; i < 5; i++) {
      const r = innerR + i * stepR;
      track.push({
        x: CENTER + dirX * r - perpX * armOffset,
        y: CENTER + dirY * r - perpY * armOffset,
      });
    }
    // 3 tip cells
    const tipR = innerR + 5 * stepR;
    track.push({
      x: CENTER + dirX * tipR - perpX * armOffset,
      y: CENTER + dirY * tipR - perpY * armOffset,
    });
    track.push({
      x: CENTER + dirX * (tipR + 22),
      y: CENTER + dirY * (tipR + 22),
    });
    track.push({
      x: CENTER + dirX * tipR + perpX * armOffset,
      y: CENTER + dirY * tipR + perpY * armOffset,
    });
    // 5 cells coming back (right lane)
    for (let i = 4; i >= 0; i--) {
      const r = innerR + i * stepR;
      track.push({
        x: CENTER + dirX * r + perpX * armOffset,
        y: CENTER + dirY * r + perpY * armOffset,
      });
    }

    // Home column: 4 cells along the center of the arm toward CENTER
    const homeCells = [];
    for (let h = 0; h < 4; h++) {
      const r = innerR + (4 - h) * 26 - 20;
      homeCells.push({
        x: CENTER + dirX * r,
        y: CENTER + dirY * r,
      });
    }
    homes.push(homeCells);

    // Base: 4 spots in the sector between arm and arm+1
    const sectorAngle = (baseAngle + nextAngle) / 2;
    const bx = CENTER + Math.cos(sectorAngle) * 255;
    const by = CENTER + Math.sin(sectorAngle) * 255;
    bases.push([
      { x: bx - 16, y: by - 16 },
      { x: bx + 16, y: by - 16 },
      { x: bx - 16, y: by + 16 },
      { x: bx + 16, y: by + 16 },
    ]);
  }

  return { track, homes, bases };
}

const GEOM_6P = generate6pGeometry();

export function getBoardGeometry(boardConfig) {
  if (boardConfig.boardType === '6p') {
    return {
      track: GEOM_6P.track,
      homes: GEOM_6P.homes,
      bases: GEOM_6P.bases,
      cellRadius: 13,
      center: { x: CENTER, y: CENTER },
    };
  }

  return {
    track: TRACK_4P_GRID.map(([c, r]) => gridToSvg4p(c, r)),
    homes: HOME_4P_GRID.map((arm) => arm.map(([c, r]) => gridToSvg4p(c, r))),
    bases: BASE_4P_GRID.map((base) => base.map(([c, r]) => gridToSvg4p(c, r))),
    cellRadius: 17,
    center: { x: CENTER, y: CENTER },
  };
}

export function getPawnCoordinates(playerIndex, progress, pawnIndex, boardConfig) {
  const geom = getBoardGeometry(boardConfig);

  if (progress === -1) {
    return geom.bases[playerIndex][pawnIndex];
  }

  if (progress === boardConfig.goalProgress) {
    const angle = (playerIndex * (360 / boardConfig.arms) - 90) * (Math.PI / 180);
    const offset = (pawnIndex - 1.5) * 9;
    return {
      x: geom.center.x + Math.cos(angle) * 22 - Math.sin(angle) * offset,
      y: geom.center.y + Math.sin(angle) * 22 + Math.cos(angle) * offset,
    };
  }

  if (progress > boardConfig.mainTrackMaxProgress) {
    const homeIdx = progress - boardConfig.mainTrackMaxProgress - 1;
    return geom.homes[playerIndex][homeIdx] || geom.center;
  }

  const startIdx = boardConfig.startIndices[playerIndex];
  const trackIdx = (startIdx + progress) % boardConfig.trackLength;
  return geom.track[trackIdx];
}
