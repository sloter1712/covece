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
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]], // Red (5th = goal)
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], // Blue (5th = goal)
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]], // Green (5th = goal)
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], // Yellow (5th = goal)
];

const BASE_4P_GRID = [
  [[1.8, 1.8], [3.5, 1.8], [1.8, 3.5], [3.5, 3.5]],
  [[10.5, 1.8], [12.2, 1.8], [10.5, 3.5], [12.2, 3.5]],
  [[10.5, 10.5], [12.2, 10.5], [10.5, 12.2], [12.2, 12.2]],
  [[1.8, 10.5], [3.5, 10.5], [1.8, 12.2], [3.5, 12.2]],
];

// 6-player hexagonal star geometry: 6 arms, 14 cells per arm (including 1 inner corner bridge cell).
function generate6pGeometry() {
  const track = [];
  const homes = [];
  const bases = [];
  const baseCenters = [];

  const armOffset = 25;
  // Tighter inner radii so the 6 arms meet cleanly at the inner corner bridge cells
  const radii = [234, 202, 170, 138, 106];

  const getVectors = (armIndex) => {
    const angle = ((armIndex % 6) * 60 - 90) * (Math.PI / 180);
    return {
      angle,
      dirX: Math.cos(angle),
      dirY: Math.sin(angle),
      perpX: -Math.sin(angle),
      perpY: Math.cos(angle),
    };
  };

  for (let arm = 0; arm < 6; arm++) {
    const curr = getVectors(arm);
    const next = getVectors(arm + 1);

    // 0..4: 5 cells on curr arm (+perp = right side) going IN toward center
    for (let i = 0; i < 5; i++) {
      const r = radii[i];
      track.push({
        x: CENTER + curr.dirX * r + curr.perpX * armOffset,
        y: CENTER + curr.dirY * r + curr.perpY * armOffset,
      });
    }

    // 5: Inner corner bridge cell connecting curr arm and next arm
    const bridgeAngle = curr.angle + Math.PI / 6;
    const bridgeR = 86;
    track.push({
      x: CENTER + Math.cos(bridgeAngle) * bridgeR,
      y: CENTER + Math.sin(bridgeAngle) * bridgeR,
    });

    // 6..10: 5 cells on next arm (-perp = left side) going OUT toward tip
    for (let i = 4; i >= 0; i--) {
      const r = radii[i];
      track.push({
        x: CENTER + next.dirX * r - next.perpX * armOffset,
        y: CENTER + next.dirY * r - next.perpY * armOffset,
      });
    }

    // 11..13: 3 tip cells of next arm (left tip, middle tip, right tip)
    track.push({
      x: CENTER + next.dirX * 266 - next.perpX * armOffset,
      y: CENTER + next.dirY * 266 - next.perpY * armOffset,
    });
    track.push({
      x: CENTER + next.dirX * 284,
      y: CENTER + next.dirY * 284,
    });
    track.push({
      x: CENTER + next.dirX * 266 + next.perpX * armOffset,
      y: CENTER + next.dirY * 266 + next.perpY * armOffset,
    });

    // Home column for curr arm: 5 cells from outer tip inward toward center (5th = goal)
    const homeCells = [];
    for (let h = 0; h < 5; h++) {
      const r = 236 - h * 36;
      homeCells.push({
        x: CENTER + curr.dirX * r,
        y: CENTER + curr.dirY * r,
      });
    }
    homes.push(homeCells);

    // Base for curr arm: tucked neatly inside the wedge between curr and next arm
    const sectorAngle = curr.angle + Math.PI / 6;
    const bx = CENTER + Math.cos(sectorAngle) * 212;
    const by = CENTER + Math.sin(sectorAngle) * 212;
    baseCenters.push({ x: bx, y: by });
    bases.push([
      { x: bx - 19, y: by - 20 },
      { x: bx + 19, y: by - 20 },
      { x: bx - 19, y: by + 20 },
      { x: bx + 19, y: by + 20 },
    ]);
  }

  return { track, homes, bases, baseCenters };
}

const GEOM_6P = generate6pGeometry();

export function getBoardGeometry(boardConfig) {
  if (boardConfig.boardType === '6p') {
    return {
      track: GEOM_6P.track,
      homes: GEOM_6P.homes,
      bases: GEOM_6P.bases,
      baseCenters: GEOM_6P.baseCenters,
      cellRadius: 13,
      center: { x: CENTER, y: CENTER },
    };
  }

  const bases = BASE_4P_GRID.map((base) => base.map(([c, r]) => gridToSvg4p(c, r)));
  const baseCenters = bases.map((b) => ({
    x: (b[0].x + b[3].x) / 2,
    y: (b[0].y + b[3].y) / 2,
  }));

  return {
    track: TRACK_4P_GRID.map(([c, r]) => gridToSvg4p(c, r)),
    homes: HOME_4P_GRID.map((arm) => arm.map(([c, r]) => gridToSvg4p(c, r))),
    bases,
    baseCenters,
    cellRadius: 17,
    center: { x: CENTER, y: CENTER },
  };
}

export function getPawnCoordinates(playerIndex, progress, pawnIndex, boardConfig) {
  const geom = getBoardGeometry(boardConfig);

  if (progress === -1) {
    return geom.bases[playerIndex][pawnIndex];
  }

  if (progress > boardConfig.mainTrackMaxProgress) {
    const homeIdx = progress - boardConfig.mainTrackMaxProgress - 1;
    const cell = geom.homes[playerIndex][homeIdx];
    if (progress === boardConfig.goalProgress && cell) {
      const angle = (pawnIndex * 90 + 45) * (Math.PI / 180);
      return {
        x: cell.x + Math.cos(angle) * 6,
        y: cell.y + Math.sin(angle) * 6,
      };
    }
    return cell || geom.center;
  }

  const startIdx = boardConfig.startIndices[playerIndex];
  const trackIdx = (startIdx + progress) % boardConfig.trackLength;
  return geom.track[trackIdx];
}

export function getDiceAnchor(playerIndex, boardConfig) {
  if (boardConfig.boardType === '6p') {
    const anchors6p = [
      { left: '74%', top: '12%' }, // Player 0 (Red - outer top-right)
      { left: '92%', top: '50%' }, // Player 1 (Blue - outer middle-right)
      { left: '74%', top: '87%' }, // Player 2 (Green - outer bottom-right)
      { left: '26%', top: '87%' }, // Player 3 (Yellow - outer bottom-left)
      { left: '8%', top: '50%' },  // Player 4 (Purple - outer middle-left)
      { left: '26%', top: '12%' }, // Player 5 (Orange - outer top-left)
    ];
    return anchors6p[playerIndex] || anchors6p[0];
  }

  const anchors4p = [
    { left: '10%', top: '24%' }, // Player 0 (Red - beside top-left house)
    { left: '90%', top: '24%' }, // Player 1 (Blue - beside top-right house)
    { left: '90%', top: '75%' }, // Player 2 (Green - beside bottom-right house)
    { left: '10%', top: '75%' }, // Player 3 (Yellow - beside bottom-left house)
  ];
  return anchors4p[playerIndex] || anchors4p[0];
}
