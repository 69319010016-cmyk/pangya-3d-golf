import React from 'react';
import { GameHudState } from '../game/GameEngine';
import { Minimap } from './Minimap';

interface Props {
  state: GameHudState;
  onToggleZoom: () => void;
  onToggleMute: () => void;
  onResetHole: () => void;
}

export const TopHud: React.FC<Props> = ({ state, onToggleZoom, onToggleMute, onResetHole }) => {
  return (
    <>
      {/* Floating Pin Distance Marker (matches reference 416y beacon) */}
      {state.pinScreen.visible && state.swingPhase !== 'hole_out' && (
        <div
          className="pin-marker"
          style={{
            left: `${state.pinScreen.x}px`,
            top: `${Math.max(54, state.pinScreen.y)}px`,
          }}
        >
          <div className="pin-marker-arrow">▼</div>
          <div className="pin-marker-dist">{state.distanceToPinYards}y</div>
        </div>
      )}

      {/* Top Left: Hole & Stroke Info */}
      <div className="top-left-hud">
        <div className="hole-badge">
          <div className="hole-title">HOLE 1 • TROPICAL LAGOON</div>
          <div className="hole-stats">
            <span>PAR {state.par}</span>
            <span className="divider">|</span>
            <span>STROKE {state.stroke}</span>
            <span className="divider">|</span>
            <span>PIN {state.distanceToPinYards}y</span>
          </div>
        </div>
        {state.lastShotYards !== null && (
          <div className="last-shot-chip">Last Shot: {state.lastShotYards}y</div>
        )}
      </div>

      {/* Top Right: Wind, Quick Actions & Minimap */}
      <div className="top-right-stack">
        <div className="top-right-hud">
          <div className="wind-widget" title="Wind Speed & Direction relative to your aim">
            <div
              className="wind-arrow"
              style={{ transform: `rotate(${state.windAngleDeg}deg)` }}
            >
              ↑
            </div>
            <div className="wind-info">
              <span className="wind-label">WIND</span>
              <span className="wind-speed">{state.windSpeed}m</span>
            </div>
          </div>

          <button className={`hud-icon-btn ${state.zoomPreview ? 'active' : ''}`} onClick={onToggleZoom}>
            {state.zoomPreview ? 'Back (Z)' : 'Zoom (Z)'}
          </button>
          <button className="hud-icon-btn" onClick={onToggleMute}>
            {state.muted ? '🔇' : '🔊'}
          </button>
          <button className="hud-icon-btn" onClick={onResetHole}>
            ↺ Restart
          </button>
        </div>

        <Minimap
          ballX={state.ballX}
          ballZ={state.ballZ}
          aimYaw={state.aimYaw}
          clubMaxYards={state.club.maxYards}
        />
      </div>

      {/* Center Action Banner (PANGYA!! / NICE SHOT / HOLE IN!) */}
      {state.bannerText && (
        <div className={`center-banner ${state.impactResult}`}>
          {state.bannerText}
        </div>
      )}
    </>
  );
};
