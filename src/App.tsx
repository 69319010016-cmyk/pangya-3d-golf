import { useEffect, useRef, useState } from 'react';
import { GameEngine, GameHudState } from './game/GameEngine';
import { TopHud } from './ui/TopHud';
import { SwingHud } from './ui/SwingHud';
import { ScorecardModal } from './ui/ScorecardModal';

export function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hudState, setHudState] = useState<GameHudState | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const engine = new GameEngine(containerRef.current, (state) => {
      setHudState(state);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <div className="game-root">
      <div ref={containerRef} className="canvas-container" />

      {hudState && (
        <>
          <TopHud
            state={hudState}
            onToggleZoom={() => engineRef.current?.toggleZoomPreview()}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onResetHole={() => engineRef.current?.resetHole()}
          />

          <SwingHud
            state={hudState}
            onSwingAction={() => engineRef.current?.handleSwingAction()}
            onSelectClub={(d) => engineRef.current?.selectClub(d)}
            onSetSpin={(sx, sy) => engineRef.current?.setSpin(sx, sy)}
            onToggleTomahawk={() => engineRef.current?.toggleTomahawk()}
          />

          {hudState.swingPhase === 'hole_out' && (
            <ScorecardModal
              stroke={hudState.stroke}
              par={hudState.par}
              onPlayAgain={() => engineRef.current?.resetHole()}
            />
          )}
        </>
      )}
    </div>
  );
}

export default App;
