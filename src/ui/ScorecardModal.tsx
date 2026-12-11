import React from 'react';

interface Props {
  stroke: number;
  par: number;
  onPlayAgain: () => void;
}

function getGolfTerm(stroke: number, par: number): string {
  if (stroke === 1) return 'HOLE IN ONE!!';
  const diff = stroke - par;
  if (diff <= -3) return 'ALBATROSS!';
  if (diff === -2) return 'EAGLE!';
  if (diff === -1) return 'BIRDIE!';
  if (diff === 0) return 'PAR';
  if (diff === 1) return 'BOGEY';
  if (diff === 2) return 'DOUBLE BOGEY';
  return `+${diff}`;
}

export const ScorecardModal: React.FC<Props> = ({ stroke, par, onPlayAgain }) => {
  const term = getGolfTerm(stroke, par);
  const diff = stroke - par;
  const diffStr = diff === 0 ? 'E' : diff > 0 ? `+${diff}` : `${diff}`;
  const pangEarned = Math.max(50, 300 - diff * 60);

  return (
    <div className="modal-backdrop">
      <div className="scorecard-modal">
        <div className="scorecard-badge">HOLE 1 CLEAR!</div>
        <h2 className="scorecard-term">{term}</h2>
        <div className="scorecard-grid">
          <div className="sc-cell">
            <span className="sc-label">PAR</span>
            <span className="sc-val">{par}</span>
          </div>
          <div className="sc-cell">
            <span className="sc-label">STROKES</span>
            <span className="sc-val">{stroke}</span>
          </div>
          <div className="sc-cell">
            <span className="sc-label">SCORE</span>
            <span className="sc-val">{diffStr}</span>
          </div>
        </div>
        <div className="pang-reward">+{pangEarned} Pang</div>
        <button className="play-again-btn" onClick={onPlayAgain}>
          Play Again
        </button>
      </div>
    </div>
  );
};
