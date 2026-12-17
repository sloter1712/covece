import React from 'react';

const DOTS = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

export default function Dice({ value, rolling, canRoll, onRoll }) {
  const dots = DOTS[value || 1];

  return (
    <div className="dice-holder">
      {canRoll && !rolling && <div className="dice-glow-ring" />}
      <button
        type="button"
        onClick={onRoll}
        disabled={!canRoll || rolling}
        className={`dice-2d-btn ${rolling ? 'dice-2d-rolling' : ''} ${canRoll ? 'dice-active' : ''}`}
        title={canRoll ? 'Klikni da baciš kockicu' : 'Sačekaj svoj red'}
      >
        <svg viewBox="0 0 100 100" className="dice-2d-svg">
          <rect
            x="4"
            y="4"
            width="92"
            height="92"
            rx="20"
            fill="#f8fafc"
            stroke="#cbd5e1"
            strokeWidth="5"
          />
          {dots.map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="9" fill="#0f172a" />
          ))}
        </svg>
      </button>
    </div>
  );
}
