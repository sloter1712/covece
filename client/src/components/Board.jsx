import React from 'react';
import { getBoardGeometry, getPawnCoordinates } from '../boardGeometry';

export default function Board({
  room,
  myId,
  validMoves,
  is3D = true,
  pawnAnims = {},
  onMovePawn,
}) {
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
      const animKey = `${player.id}-${pawnIdx}`;
      const anim = pawnAnims[animKey] || null;
      const isAnimating = Boolean(anim);
      const basePos = isAnimating
        ? { x: anim.x, y: anim.y }
        : getPawnCoordinates(pIdx, progress, pawnIdx, boardConfig);
      const key = `${Math.round(basePos.x)},${Math.round(basePos.y)}`;
      if (!coordGroups.has(key)) coordGroups.set(key, []);
      const slotIndex = coordGroups.get(key).length;
      coordGroups.get(key).push(slotIndex);
      pawnItems.push({
        player,
        pIdx,
        progress,
        pawnIdx,
        basePos,
        key,
        slotIndex,
        animKey,
        anim,
        isAnimating,
      });
    });
  });

  const positionedPawns = pawnItems
    .map((item) => {
      const count = coordGroups.get(item.key).length;
      let pos = item.basePos;
      if (
        !item.isAnimating &&
        count > 1 &&
        item.progress !== -1 &&
        item.progress !== boardConfig.goalProgress
      ) {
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

        {/* Hexagonal Decorative Frame & Connected Track Lines for 6p / Track Line for 4p */}
        {boardConfig.boardType === '6p' && (
          <polygon
            points={Array.from({ length: 6 })
              .map((_, i) => {
                const a = (i * 60 - 90) * (Math.PI / 180);
                return `${geom.center.x + Math.cos(a) * 320},${geom.center.y + Math.sin(a) * 320}`;
              })
              .join(' ')}
            fill="#162032"
            stroke="#334155"
            strokeWidth="3"
          />
        )}

        {/* Connected Main Track Path */}
        <polygon
          points={geom.track.map((pt) => `${pt.x},${pt.y}`).join(' ')}
          fill="none"
          stroke="#334155"
          strokeWidth={boardConfig.boardType === '6p' ? '6' : '4'}
          strokeLinejoin="round"
        />

        {/* Home Column Connecting Lines (ending at the 5th goal cell) */}
        {geom.homes.map((armCells, pIdx) => {
          const p = players[pIdx];
          const color = p ? p.color.hex : '#334155';
          const first = armCells[0];
          const last = armCells[armCells.length - 1];
          return (
            <line
              key={`home-line-${pIdx}`}
              x1={first.x}
              y1={first.y}
              x2={last.x}
              y2={last.y}
              stroke={color}
              strokeOpacity="0.4"
              strokeWidth="6"
              strokeLinecap="round"
            />
          );
        })}

        {/* Subtle decorative center emblem (no CILJ field) */}
        <circle
          cx={geom.center.x}
          cy={geom.center.y}
          r={boardConfig.boardType === '6p' ? 24 : 26}
          fill="#0f172a"
          stroke="#334155"
          strokeWidth="2"
        />

        {/* Main Track Cells */}
        {geom.track.map((pt, idx) => {
          const startOwnerIdx = boardConfig.startIndices.indexOf(idx);
          const isSafe = boardConfig.safeIndices.includes(idx);
          const special = boardConfig.specialCells?.[idx];
          const ownerColor =
            startOwnerIdx !== -1 && players[startOwnerIdx]
              ? players[startOwnerIdx].color.hex
              : null;

          let fill = ownerColor || (isSafe ? '#334155' : '#0f172a');
          let stroke = isSafe ? '#fbbf24' : '#475569';
          let icon = null;

          if (!ownerColor && special === 'turbo') {
            fill = '#422006';
            stroke = '#f59e0b';
            icon = '⚡';
          } else if (!ownerColor && special === 'shield') {
            fill = '#082f49';
            stroke = '#38bdf8';
            icon = '🛡️';
          } else if (!ownerColor && special === 'reroll') {
            fill = '#2e1065';
            stroke = '#c084fc';
            icon = '🎲';
          } else if (isSafe && startOwnerIdx === -1) {
            icon = '★';
          }

          return (
            <g key={`track-${idx}`}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={r}
                fill={fill}
                stroke={stroke}
                strokeWidth={isSafe || special ? 2.2 : 1.5}
              />
              {icon && (
                <text
                  x={pt.x}
                  y={pt.y + 4.5}
                  textAnchor="middle"
                  fill="#fbbf24"
                  fontSize={special ? '12' : '12'}
                  style={{ pointerEvents: 'none' }}
                >
                  {icon}
                </text>
              )}
            </g>
          );
        })}

        {/* Home Columns (5 cells; 5th cell is the finish/goal for that color) */}
        {geom.homes.map((armCells, pIdx) => {
          const p = players[pIdx];
          const color = p ? p.color.hex : '#334155';
          return armCells.map((pt, hIdx) => {
            const isFifthGoal = hIdx === armCells.length - 1;
            return (
              <g key={`home-${pIdx}-${hIdx}`}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isFifthGoal ? r * 1.05 : r * 0.9}
                  fill={color}
                  fillOpacity={isFifthGoal ? '0.62' : '0.32'}
                  stroke={isFifthGoal ? '#ffffff' : color}
                  strokeWidth={isFifthGoal ? '2.5' : '2'}
                />
                {isFifthGoal && (
                  <text
                    x={pt.x}
                    y={pt.y + 4}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="11"
                    fontWeight="bold"
                    style={{ pointerEvents: 'none' }}
                  >
                    5
                  </text>
                )}
              </g>
            );
          });
        })}

        {/* Bases (with colored house pods) */}
        {geom.bases.map((baseSpots, pIdx) => {
          const p = players[pIdx];
          const color = p ? p.color.hex : '#334155';
          const bc = geom.baseCenters[pIdx];
          return (
            <g key={`base-${pIdx}`}>
              <rect
                x={bc.x - (boardConfig.boardType === '6p' ? 42 : 56)}
                y={bc.y - (boardConfig.boardType === '6p' ? 42 : 56)}
                width={boardConfig.boardType === '6p' ? 84 : 112}
                height={boardConfig.boardType === '6p' ? 84 : 112}
                rx="22"
                fill={color}
                fillOpacity="0.1"
                stroke={color}
                strokeOpacity="0.45"
                strokeWidth="2"
              />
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
        {positionedPawns.map(({ player, progress, pawnIdx, pos, count, anim, isAnimating }) => {
          const hasActiveAnims = Object.keys(pawnAnims).length > 0;
          const canMove =
            !hasActiveAnims &&
            isMyTurn &&
            player.id === myId &&
            room.hasRolled &&
            validMoves.includes(pawnIdx);

          const s = count > 1 && progress !== -1 && !isAnimating ? 0.92 : 1.12;
          const pr = r * s;
          const baseRx = pr * 0.82;
          const baseRy = pr * 0.48;
          const neckY = -pr * 1.32;
          const headY = -pr * 1.72;
          const headR = pr * 0.54;
          const hopY = isAnimating ? anim.hopY : 0;
          const shadowScale = isAnimating ? anim.shadowScale : 1;
          const isShielded = Boolean(player.shields?.[pawnIdx]);

          return (
            <g
              key={`pawn-${player.id}-${pawnIdx}`}
              onClick={() => canMove && onMovePawn(pawnIdx)}
              style={{
                transform: `translate(${pos.x}px, ${pos.y}px)`,
                cursor: canMove ? 'pointer' : 'default',
              }}
            >
              {/* Protective Shield Aura */}
              {isShielded && (
                <ellipse
                  cx={0}
                  cy={2}
                  rx={pr * 1.1}
                  ry={pr * 0.68}
                  fill="rgba(56, 189, 248, 0.22)"
                  stroke="#38bdf8"
                  strokeWidth="2.5"
                  strokeDasharray="4 2"
                  style={{ pointerEvents: 'none' }}
                />
              )}

              {/* Clickable highlight ring on board */}
              {canMove && (
                <ellipse
                  cx={0}
                  cy={3}
                  rx={pr * 1.2}
                  ry={pr * 0.76}
                  fill="rgba(255,255,255,0.22)"
                  stroke="#ffffff"
                  strokeWidth="3"
                  className="pulse-ring"
                  style={{ pointerEvents: 'none' }}
                />
              )}

              {/* Cast 3D Shadow on the board (shrinks slightly as pawn jumps) */}
              <ellipse
                cx={6}
                cy={7}
                rx={baseRx * 1.18 * shadowScale}
                ry={baseRy * 1.2 * shadowScale}
                fill="rgba(0,0,0,0.58)"
                style={{ pointerEvents: 'none' }}
              />

              {/* 3D Standing Pawn Group (lifts along hopY arc per field) */}
              <g
                className={canMove ? 'pawn-3d-bob' : ''}
                style={isAnimating ? { transform: `translateY(${hopY}px)` } : undefined}
              >
                {/* Pedestal underside rim (gives thick 3D base) */}
                <ellipse
                  cx={0}
                  cy={5}
                  rx={baseRx}
                  ry={baseRy}
                  fill={player.color.dark || player.color.hex}
                  stroke="#020617"
                  strokeWidth="1.5"
                />

                {/* Pedestal top surface */}
                <ellipse
                  cx={0}
                  cy={0}
                  rx={baseRx}
                  ry={baseRy}
                  fill={`url(#pawn-body-${player.id})`}
                  stroke="rgba(255,255,255,0.75)"
                  strokeWidth="1.2"
                />

                {/* Conical 3D Body */}
                <path
                  d={`M ${-baseRx * 0.72} 0 Q ${-pr * 0.32} ${neckY * 0.52} ${-pr * 0.28} ${neckY} L ${pr * 0.28} ${neckY} Q ${pr * 0.32} ${neckY * 0.52} ${baseRx * 0.72} 0 Z`}
                  fill={`url(#pawn-body-${player.id})`}
                  stroke="#020617"
                  strokeWidth="1.2"
                />

                {/* Collar ring */}
                <ellipse
                  cx={0}
                  cy={neckY}
                  rx={pr * 0.4}
                  ry={pr * 0.18}
                  fill={player.color.light || '#ffffff'}
                  fillOpacity="0.65"
                  stroke="rgba(15,23,42,0.4)"
                  strokeWidth="0.8"
                />

                {/* 3D Spherical Head */}
                <circle
                  cx={0}
                  cy={headY}
                  r={headR}
                  fill={`url(#pawn-head-${player.id})`}
                  stroke="#020617"
                  strokeWidth="1.3"
                />

                {/* Crisp Specular Shine */}
                <circle
                  cx={-headR * 0.32}
                  cy={headY - headR * 0.32}
                  r={headR * 0.24}
                  fill="#ffffff"
                  fillOpacity="0.88"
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
