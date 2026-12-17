import React from 'react';

const FACE_ROTATIONS = {
  1: 'rotateX(0deg) rotateY(0deg)',
  2: 'rotateX(-90deg) rotateY(0deg)',
  3: 'rotateX(0deg) rotateY(-90deg)',
  4: 'rotateX(0deg) rotateY(90deg)',
  5: 'rotateX(90deg) rotateY(0deg)',
  6: 'rotateX(180deg) rotateY(0deg)',
};

const PIPS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function DiceFace({ num, className }) {
  const active = PIPS[num];
  return (
    <div className={`dice-face ${className}`}>
      {Array.from({ length: 9 }).map((_, idx) => (
        <span key={idx} className={active.includes(idx) ? 'pip' : ''} />
      ))}
    </div>
  );
}

export default function Dice({ value, rolling, canRoll, onRoll }) {
  const isIdle = !value && !rolling;
  const targetTransform = isIdle
    ? 'rotateX(-24deg) rotateY(34deg)'
    : FACE_ROTATIONS[value];

  return (
    <div className="dice-holder">
      {canRoll && !rolling && <div className="dice-glow-ring" />}
      <button
        type="button"
        onClick={onRoll}
        disabled={!canRoll || rolling}
        className={`dice-3d-btn ${canRoll ? 'dice-active' : ''}`}
        title={canRoll ? 'Klikni da baciš kockicu' : 'Sačekaj svoj red'}
      >
        <div
          className={`dice-cube ${rolling ? 'dice-cube-rolling' : ''}`}
          style={!rolling ? { transform: targetTransform } : undefined}
        >
          <DiceFace num={1} className="face-1" />
          <DiceFace num={2} className="face-2" />
          <DiceFace num={3} className="face-3" />
          <DiceFace num={4} className="face-4" />
          <DiceFace num={5} className="face-5" />
          <DiceFace num={6} className="face-6" />
        </div>
      </button>
    </div>
  );
}
