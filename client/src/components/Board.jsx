import React from 'react';
import { getBoardGeometry, getPawnCoordinates } from '../boardGeometry';

export default function Board({ room, myId, validMoves, is3D = true, onMovePawn }) {
  const { boardConfig, players, currentTurnIndex } = room;
  const geom = getBoardGeometry(boardConfig);
  const currentPlayer = players[currentTurnIndex];
  const isMyTurn = currentPlayer?.id === myId;
  const r = geom.cellRadius;

  // Prepare and depth-sort pawns by Y coordinate for true 3D overlap
  const coordGroups = new Map();
  const pawnItems = [];

  players.forEach((player, pIdx) => {
    player.pawns.forEach((progress, pawnIdx) => {
      const basePos = getPawnCoordinates(pIdx, progress, pawnIdx, boardConfig);
      const key = `${Math.round(basePos.x)},${Math.round(basePos.y)}`;
      if (!coordGroups.has(key)) coordGroups.set(key, []);
      const slotIndex = coordGroups.get(key).length;
      coordGroups.get(key).push(slotIndex);
      pawnItems.push({ player, pIdx, progress, pawnIdx, basePos, key, slotIndex });
    });
  });

  const positionedPawns = pawnItems
    .map((item) => {
      const count = coordGroups.get(item.key).length;
      let pos = item.basePos;
      if (count > 1 && item.progress !== -1 && item.progress !== boardConfig.goalProgress) {
        const angle = (item.slotIndex / count) * Math.PI * 2;
        pos = {
          x: item.basePos.x + Math.cos(angle) * 7,
          y: item.basePos.y + Math.sin(angle) * 5,
        };
      }
      return { ...item, pos, count };
    })
    .sort((a, b) => a.pos.y - b.pos.y);

  return (
    <div className={`board-wrapper ${is3D ? 'board-3d' : ''}`}>
      <svg viewBox="0 0 700 700" className="board-svg">
        <defs>
          {players.map((p) => (
            <React.Fragment key={`defs-${p.id}`}>
              <radialGradient id={`pawn-head-${p.id}`} cx="32%" cy="28%" r="68%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
                <stop offset="35%" stopColor={p.color.hex} stopOpacity="1" />
                <stop offset="100%" stopColor={p.color.dark || p.color.hex} stopOpacity="1" />
              </radialGradient>
              <linearGradient id={`pawn-body-${p.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor={p.color.light || '#ffffff'} stopOpacity="0.95" />
                <stop offset="32%" stopColor={p.color.hex} stopOpacity="1" />
                <stop offset="82%" stopColor={p.color.dark || p.color.hex} stopOpacity="1" />
                <stop offset="100%" stopColor="#0f172a" stopOpacity="0.85" />
              </linearGradient>
            </React.Fragment>
          ))}
        </defs>

        {/* Background */}
        <rect x="0" y="0" width="700" height="700" rx="28" fill="#1e293b" />

        {/* Center Goal */}
        <circle
          cx={geom.center.x}
          cy={geom.center.y}
          r={boardConfig.boardType === '6p' ? 42 : 52}
          fill="#0f172a"
          stroke="#475569"
          strokeWidth="3"
        />
        <text
          x={geom.center.x}
          y={geom.center.y + 5}
          textAnchor="middle"
          fill="#94a3b8"
          fontSize="13"
          fontWeight="bold"
        >
          CILJ
        </text>

        {/* Main Track Cells */}
        {geom.track.map((pt, idx) => {
          const startOwnerIdx = boardConfig.startIndices.indexOf(idx);
          const isSafe = boardConfig.safeIndices.includes(idx);
          const ownerColor =
            startOwnerIdx !== -1 && players[startOwnerIdx]
              ? players[startOwnerIdx].color.hex
              : null;

          return (
            <g key={`track-${idx}`}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={r}
                fill={ownerColor || (isSafe ? '#334155' : '#0f172a')}
                stroke={isSafe ? '#fbbf24' : '#475569'}
                strokeWidth={isSafe ? 2 : 1.5}
              />
              {isSafe && startOwnerIdx === -1 && (
                <text
                  x={pt.x}
                  y={pt.y + 4}
                  textAnchor="middle"
                  fill="#fbbf24"
                  fontSize="12"
                >
                  ★
                </text>
              )}
            </g>
          );
        })}

        {/* Home Columns */}
        {geom.homes.map((armCells, pIdx) => {
          const p = players[pIdx];
          const color = p ? p.color.hex : '#334155';
          return armCells.map((pt, hIdx) => (
            <circle
              key={`home-${pIdx}-${hIdx}`}
              cx={pt.x}
              cy={pt.y}
              r={r * 0.9}
              fill={color}
              fillOpacity="0.35"
              stroke={color}
              strokeWidth="2"
            />
          ));
        })}

        {/* Bases */}
        {geom.bases.map((baseSpots, pIdx) => {
          const p = players[pIdx];
          const color = p ? p.color.hex : '#334155';
          return (
            <g key={`base-${pIdx}`}>
              {baseSpots.map((pt, bIdx) => (
                <circle
                  key={`base-spot-${pIdx}-${bIdx}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={r * 0.85}
                  fill="#0f172a"
                  stroke={color}
                  strokeWidth="2.5"
                />
              ))}
            </g>
          );
        })}

        {/* 3D Figurice (Pawns) */}
        {positionedPawns.map(({ player, progress, pawnIdx, pos, count }) => {
          const canMove =
            isMyTurn &&
            player.id === myId &&
            room.hasRolled &&
            validMoves.includes(pawnIdx);

          const s = count > 1 && progress !== -1 ? 0.85 : 1;
          const pr = r * s;
          const baseRx = pr * 0.78;
          const baseRy = pr * 0.44;
          const neckY = -pr * 1.15;
          const headY = -pr * 1.52;
          const headR = pr * 0.5;

          return (
            <g
              key={`pawn-${player.id}-${pawnIdx}`}
              onClick={() => canMove && onMovePawn(pawnIdx)}
              style={{
                transform: `translate(${pos.x}px, ${pos.y}px)`,
                transition: 'transform 0.38s cubic-bezier(0.34, 1.56, 0.64, 1)',
                cursor: canMove ? 'pointer' : 'default',
              }}
            >
              {/* Clickable highlight ring on board */}
              {canMove && (
                <ellipse
                  cx={0}
                  cy={2}
                  rx={pr * 1.15}
                  ry={pr * 0.72}
                  fill="rgba(255,255,255,0.18)"
                  stroke="#ffffff"
                  strokeWidth="3"
                  className="pulse-ring"
                  style={{ pointerEvents: 'none' }}
                />
              )}

              {/* Cast 3D Shadow on the board */}
              <ellipse
                cx={4}
                cy={5}
                rx={baseRx * 1.12}
                ry={baseRy * 1.15}
                fill="rgba(0,0,0,0.52)"
                style={{ pointerEvents: 'none' }}
              />

              {/* 3D Standing Pawn Group (bobs when movable) */}
              <g className={canMove ? 'pawn-3d-bob' : ''}>
                {/* Pedestal underside rim (gives 3D thickness) */}
                <ellipse
                  cx={0}
                  cy={3}
                  rx={baseRx}
                  ry={baseRy}
                  fill={player.color.dark || player.color.hex}
                  stroke="#0f172a"
                  strokeWidth="1.2"
                />

                {/* Pedestal top surface */}
                <ellipse
                  cx={0}
                  cy={0}
                  rx={baseRx}
                  ry={baseRy}
                  fill={`url(#pawn-body-${player.id})`}
                  stroke="rgba(255,255,255,0.55)"
                  strokeWidth="1"
                />

                {/* Conical 3D Body */}
                <path
                  d={`M ${-baseRx * 0.68} 0 Q ${-pr * 0.34} ${neckY * 0.55} ${-pr * 0.28} ${neckY} L ${pr * 0.28} ${neckY} Q ${pr * 0.34} ${neckY * 0.55} ${baseRx * 0.68} 0 Z`}
                  fill={`url(#pawn-body-${player.id})`}
                  stroke="rgba(15,23,42,0.45)"
                  strokeWidth="1"
                />

                {/* Collar ring */}
                <ellipse
                  cx={0}
                  cy={neckY}
                  rx={pr * 0.36}
                  ry={pr * 0.16}
                  fill={player.color.light || '#ffffff'}
                  fillOpacity="0.55"
                />

                {/* 3D Spherical Head */}
                <circle
                  cx={0}
                  cy={headY}
                  r={headR}
                  fill={`url(#pawn-head-${player.id})`}
                  stroke="rgba(255,255,255,0.65)"
                  strokeWidth="1.2"
                />

                {/* Crisp Specular Shine */}
                <circle
                  cx={-headR * 0.32}
                  cy={headY - headR * 0.32}
                  r={headR * 0.2}
                  fill="#ffffff"
                  fillOpacity="0.8"
                  style={{ pointerEvents: 'none' }}
                />
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
