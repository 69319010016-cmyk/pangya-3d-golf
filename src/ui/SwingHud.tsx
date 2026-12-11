import React, { useRef } from 'react';
import { GameHudState, PANGYA_CENTER, PANGYA_TOLERANCE } from '../game/GameEngine';

interface Props {
  state: GameHudState;
  onSwingAction: () => void;
  onSelectClub: (delta: number) => void;
  onSetSpin: (sx: number, sy: number) => void;
  onToggleTomahawk: () => void;
}

export const SwingHud: React.FC<Props> = ({
  state,
  onSwingAction,
  onSelectClub,
  onSetSpin,
  onToggleTomahawk,
}) => {
  const ballRef = useRef<HTMLDivElement>(null);

  const handleBallClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!ballRef.current || state.swingPhase !== 'aiming') return;
    const rect = ballRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    const mag = Math.hypot(nx, ny);
    const sx = mag > 1 ? nx / mag : nx;
    const sy = mag > 1 ? ny / mag : ny;
    onSetSpin(sx, sy);
  };

  const fillPct = (state.lockedPower ?? state.gaugeValue) * 100;
  const cursorPct = state.gaugeValue * 100;
  const pangyaLeftPct = (PANGYA_CENTER - PANGYA_TOLERANCE) * 100;
  const pangyaWidthPct = PANGYA_TOLERANCE * 2 * 100;
  const midYards = Math.round(state.club.maxYards * 0.5);

  const buttonLabel =
    state.swingPhase === 'aiming'
      ? 'SWING (Space)'
      : state.swingPhase === 'power_up'
      ? 'SET POWER!'
      : state.swingPhase === 'impact_back'
      ? 'PANGYA!'
      : 'FLYING...';

  return (
    <div className="swing-hud">
      {/* Left Circular Ball + Club Selector */}
      <div className="ball-spin-wrapper">
        <div className="club-pill">
          <button
            className="club-arrow"
            onClick={() => onSelectClub(-1)}
            disabled={state.swingPhase !== 'aiming' || state.lieSurface === 'green'}
            title="Previous Club (W / Up)"
          >
            ◀
          </button>
          <span className="club-id">{state.club.id}</span>
          <button
            className="club-arrow"
            onClick={() => onSelectClub(1)}
            disabled={state.swingPhase !== 'aiming' || state.lieSurface === 'green'}
            title="Next Club (S / Down)"
          >
            ▶
          </button>
        </div>

        <div
          ref={ballRef}
          className="spin-ball"
          onClick={handleBallClick}
          title="Click to adjust Spin (Top / Back / Side)"
        >
          <div className="spin-crosshair-h" />
          <div className="spin-crosshair-v" />
          <div
            className="spin-dot"
            style={{
              left: `${50 + state.spinX * 38}%`,
              top: `${50 + state.spinY * 38}%`,
            }}
          />
        </div>
        <button
          className="reset-spin-btn"
          onClick={() => onSetSpin(0, 0)}
          disabled={state.swingPhase !== 'aiming'}
        >
          Reset Spin
        </button>
      </div>

      {/* Horizontal 3-Click Power Bar */}
      <div className="powerbar-section">
        <div className="powerbar-top-info">
          <span className="club-name-tag">
            {state.club.name} • Max {state.club.maxYards}y
          </span>
          <span className={`lie-badge lie-${state.lieSurface}`}>
            Lie: {state.lieSurface.toUpperCase()}
          </span>
        </div>

        <div className="powerbar-track">
          {/* Active Power Fill */}
          <div className="powerbar-fill" style={{ width: `${fillPct}%` }} />

          {/* PangYa Perfect Impact Zone */}
          <div
            className="pangya-zone"
            style={{ left: `${pangyaLeftPct}%`, width: `${pangyaWidthPct}%` }}
          />
          <div
            className="pangya-center-line"
            style={{ left: `${PANGYA_CENTER * 100}%` }}
          />

          {/* Locked Power Marker */}
          {state.lockedPower !== null && (
            <div
              className="locked-power-marker"
              style={{ left: `${state.lockedPower * 100}%` }}
            />
          )}

          {/* Moving Sweep Cursor */}
          <div className="gauge-cursor" style={{ left: `${cursorPct}%` }} />

          {/* Yardage Scale Labels */}
          <span className="yard-mark" style={{ left: '50%' }}>
            {midYards}y
          </span>
          <span className="yard-mark" style={{ right: '8px' }}>
            {state.club.maxYards}y
          </span>
        </div>

        <div className="powerbar-controls">
          <button
            className={`swing-btn ${state.swingPhase}`}
            onClick={onSwingAction}
            disabled={state.swingPhase === 'ball_flight' || state.swingPhase === 'hole_out'}
          >
            {buttonLabel}
          </button>
          <button
            className={`tomahawk-btn ${state.tomahawkActive ? 'active' : ''}`}
            onClick={onToggleTomahawk}
            disabled={state.swingPhase !== 'aiming' || state.lieSurface === 'green'}
            title="Tomahawk Special Shot (T) - Hit PANGYA! for high drop & minimal roll"
          >
            🔥 Tomahawk (T)
          </button>
          <span className="controls-hint">
            <b>Drag / A,D</b> Aim &nbsp;|&nbsp; <b>W/S</b> Club &nbsp;|&nbsp; <b>Z</b> Zoom
          </span>
        </div>
      </div>
    </div>
  );
};
