import React from 'react';
import { getBoardGeometry, getPawnCoordinates } from '../boardGeometry';

export default function Board({ room, myId, validMoves, is3D = true, onMovePawn }) {
  const { boardConfig, players, currentTurnIndex } = room;
  const geom = getBoardGeometry(boardConfig);
  const currentPlayer = players[currentTurnIndex];
  const isMyTurn = currentPlayer?.id === myId;

  return (
    <div className={`board-wrapper ${is3D ? 'board-3d' : ''}`}>
      <svg viewBox="0 0 700 700" className="board-svg">
        <defs>
          {players.map((p) => (
            <radialGradient key={`grad-${p.id}`} id={`pawn-grad-${p.id}`} cx="35%" cy="30%" r="65%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.6" />
              <stop offset="40%" stopColor={p.color.hex} stopOpacity="1" />
              <stop offset="100%" stopColor={p.color.dark || p.color.hex} stopOpacity="1" />
            </radialGradient>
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
                r={geom.cellRadius}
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
              r={geom.cellRadius * 0.9}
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
                  r={geom.cellRadius * 0.85}
                  fill="#0f172a"
                  stroke={color}
                  strokeWidth="2.5"
                />
              ))}
            </g>
          );
        })}

        {/* Pawns */}
        {(() => {
          // Group pawns that share the exact same coordinate so we can offset them slightly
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

          return pawnItems.map(({ player, progress, pawnIdx, basePos, key, slotIndex }) => {
            const count = coordGroups.get(key).length;
            let pos = basePos;
            if (count > 1 && progress !== -1 && progress !== boardConfig.goalProgress) {
              const angle = (slotIndex / count) * Math.PI * 2;
              pos = {
                x: basePos.x + Math.cos(angle) * 6,
                y: basePos.y + Math.sin(angle) * 6,
              };
            }

            const canMove =
              isMyTurn &&
              player.id === myId &&
              room.hasRolled &&
              validMoves.includes(pawnIdx);

            return (
              <g
                key={`pawn-${player.id}-${pawnIdx}`}
                onClick={() => canMove && onMovePawn(pawnIdx)}
                style={{
                  transform: `translate(${pos.x}px, ${pos.y}px)`,
                  transition: 'transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)',
                  cursor: canMove ? 'pointer' : 'default',
                }}
              >
                {canMove && (
                  <circle
                    cx={0}
                    cy={0}
                    r={geom.cellRadius * 1.15}
                    fill="rgba(255,255,255,0.15)"
                    stroke="#ffffff"
                    strokeWidth="3.5"
                    className="pulse-ring"
                    style={{ pointerEvents: 'none' }}
                  />
                )}
                {/* 3D Pawn Shadow */}
                <ellipse
                  cx={3}
                  cy={6}
                  rx={geom.cellRadius * 0.72}
                  ry={geom.cellRadius * 0.55}
                  fill="rgba(0,0,0,0.45)"
                />
                {/* 3D Pawn Body */}
                <circle
                  cx={0}
                  cy={0}
                  r={geom.cellRadius * (count > 1 && progress !== -1 ? 0.62 : 0.75)}
                  fill={`url(#pawn-grad-${player.id})`}
                  stroke="#ffffff"
                  strokeWidth="2.5"
                />
              </g>
            );
          });
        })()}
      </svg>
    </div>
  );
}
