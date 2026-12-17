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

// 6-player hexagonal geometry: 6 arms, 13 cells per arm.
// Ordered so that player k starts at arm k*13 (top/left lane going IN toward center),
// travels clockwise around all 6 arms, and at progress=76 lands on arm k's outer TIP,
// right before entering homes[k].
function generate6pGeometry() {
  const track = [];
  const homes = [];
  const bases = [];

  const armOffset = 26;
  const radii = [255, 224, 193, 162, 131];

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

    // 5 cells going IN along arm's left/clockwise-entry lane (-perp)
    for (let i = 0; i < 5; i++) {
      const r = radii[i];
      track.push({
        x: CENTER + curr.dirX * r - curr.perpX * armOffset,
        y: CENTER + curr.dirY * r - curr.perpY * armOffset,
      });
    }

    // 5 cells going OUT along next arm's right lane (+perp... wait: clockwise around arm)
    // Going clockwise: from arm (left lane -perp) -> center -> next arm (left lane? No: -perp is counter-clockwise side!)
    // Let's check: angle = -90 deg (UP): dir = (0, -1), perp = (1, 0) (RIGHT!).
    // So -perp is LEFT (-1, 0), +perp is RIGHT (+1, 0)!
    // Clockwise order around UP arm: LEFT (-perp) going OUT, TIP, RIGHT (+perp) going IN, then transitions to TOP-RIGHT arm's LEFT (-perp) going OUT!
    // Wait: so going IN on UP arm is +perp (RIGHT), and going OUT on TOP-RIGHT arm is -perp (LEFT)!
    // Let's fix the sign: curr +perp going IN (Wait: we pushed -perp above, so let's push +perp going IN, then next -perp going OUT!)
  }

  // Rebuild cleanly with verified clockwise vectors:
  track.length = 0;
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

    // 5..9: 5 cells on next arm (-perp = left side) going OUT toward tip
    for (let i = 4; i >= 0; i--) {
      const r = radii[i];
      track.push({
        x: CENTER + next.dirX * r - next.perpX * armOffset,
        y: CENTER + next.dirY * r - next.perpY * armOffset,
      });
    }

    // 10..12: 3 tip cells of next arm (left tip, middle tip, right tip)
    track.push({
      x: CENTER + next.dirX * 284 - next.perpX * armOffset,
      y: CENTER + next.dirY * 284 - next.perpY * armOffset,
    });
    track.push({
      x: CENTER + next.dirX * 302,
      y: CENTER + next.dirY * 302,
    });
    track.push({
      x: CENTER + next.dirX * 284 + next.perpX * armOffset,
      y: CENTER + next.dirY * 284 + next.perpY * armOffset,
    });

    // Home column for curr arm: 4 cells from outer tip inward toward center
    const homeCells = [];
    for (let h = 0; h < 4; h++) {
      const r = 255 - h * 34;
      homeCells.push({
        x: CENTER + curr.dirX * r,
        y: CENTER + curr.dirY * r,
      });
    }
    homes.push(homeCells);

    // Base for curr arm: in the sector between curr arm and next arm
    const sectorAngle = curr.angle + Math.PI / 6;
    const bx = CENTER + Math.cos(sectorAngle) * 260;
    const by = CENTER + Math.sin(sectorAngle) * 260;
    bases.push([
      { x: bx - 15, y: by - 15 },
      { x: bx + 15, y: by - 15 },
      { x: bx - 15, y: by + 15 },
      { x: bx + 15, y: by + 15 },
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
      cellRadius: 12.5,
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

export function getDiceAnchor(playerIndex, boardConfig) {
  if (boardConfig.boardType === '6p') {
    const angle = (playerIndex * 60 - 60) * (Math.PI / 180);
    const left = Math.min(89, Math.max(11, 50 + Math.cos(angle) * 42));
    const top = Math.min(86, Math.max(14, 50 + Math.sin(angle) * 40));
    return { left: `${left.toFixed(1)}%`, top: `${top.toFixed(1)}%` };
  }

  const anchors4p = [
    { left: '10%', top: '24%' }, // Player 0 (Red - beside top-left house)
    { left: '90%', top: '24%' }, // Player 1 (Blue - beside top-right house)
    { left: '90%', top: '75%' }, // Player 2 (Green - beside bottom-right house)
    { left: '10%', top: '75%' }, // Player 3 (Yellow - beside bottom-left house)
  ];
  return anchors4p[playerIndex] || anchors4p[0];
}
