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
  const dots = DOTS[value || 6];

  return (
    <button
      type="button"
      onClick={onRoll}
      disabled={!canRoll || rolling}
      className={`dice-btn ${rolling ? 'dice-rolling' : ''} ${canRoll ? 'dice-active' : ''}`}
      title={canRoll ? 'Klikni da baciš kockicu' : 'Sačekaj svoj red'}
    >
      <svg viewBox="0 0 100 100" className="dice-svg">
        <rect x="6" y="6" width="88" height="88" rx="18" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="4" />
        {dots.map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r="8" fill="#0f172a" />
        ))}
      </svg>
    </button>
  );
}
