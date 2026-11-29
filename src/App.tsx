import { useEffect, useRef, useState } from 'react';
import { GameEngine } from './engine/GameEngine';
import type { GameHudSnapshot } from './engine/types';
import { DiegeticOverlay } from './ui/DiegeticOverlay';
import { GameOverScreen } from './ui/GameOverScreen';
import { HUD } from './ui/HUD';
import { PauseModal } from './ui/PauseModal';
import { TitleOverlay } from './ui/TitleOverlay';

const INITIAL_HUD: GameHudSnapshot = {
  phase: 'title',
  score: 0,
  highScore: 0,
  isNewHighScore: false,
  combo: 1,
  maxCombo: 1,
  comboTimer: 0,
  comboMaxTimer: 4.2,
  wave: 0,
  wavesCleared: 0,
  shield: 100,
  maxShield: 100,
  hull: 100,
  maxHull: 100,
  overdriveCharge: 100,
  maxOverdriveCharge: 100,
  overdriveActive: false,
  overdriveTimeLeft: 0,
  overdriveDuration: 3.6,
  specialCooldown: 0,
  specialMaxCooldown: 11.5,
  weaponTier: 1,
  weaponTierTimer: 0,
  shotsFired: 0,
  shotsHit: 0,
  enemiesDestroyed: 0,
  grazes: 0,
  muted: false,
  autoFire: true,
  graphicsQuality: 'ultra',
  boss: {
    active: false,
    name: '',
    subtitle: '',
    hp: 0,
    maxHp: 1,
    phase: 1,
    hitFlash: 0,
  },
  waveBanner: {
    visible: false,
    wave: 1,
    title: '',
    subtitle: '',
    isBoss: false,
  },
  lowHull: false,
  shieldRecharging: false,
};

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [engine, setEngine] = useState<GameEngine | null>(null);
  const [hud, setHud] = useState<GameHudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const instance = new GameEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    setEngine(instance);

    return () => {
      setEngine(null);
      instance.dispose();
    };
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#03050c]">
      {/* Live 3D WebGL Space Viewport */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* 60fps Diegetic 2D Canvas Overlay (Damage numbers, telegraphs, core indicator) */}
      <DiegeticOverlay engine={engine} />

      {/* Title Screen */}
      {hud.phase === 'title' && (
        <TitleOverlay
          highScore={hud.highScore}
          muted={hud.muted}
          onStart={() => engine?.startGame()}
          onToggleMute={() => engine?.toggleMute()}
        />
      )}

      {/* Active Gameplay HUD */}
      {(hud.phase === 'playing' || hud.phase === 'paused') && (
        <HUD
          hud={hud}
          onPause={() => engine?.pauseGame()}
          onToggleMute={() => engine?.toggleMute()}
          onTriggerSpecial={() => engine?.triggerSpecial()}
        />
      )}

      {/* Pause Modal */}
      {hud.phase === 'paused' && (
        <PauseModal
          muted={hud.muted}
          autoFire={hud.autoFire}
          graphicsQuality={hud.graphicsQuality}
          onResume={() => engine?.resumeGame()}
          onRestart={() => engine?.startGame()}
          onMainMenu={() => engine?.returnToTitle()}
          onToggleMute={() => engine?.toggleMute()}
          onToggleAutoFire={() => engine?.toggleAutoFire()}
          onToggleGraphicsQuality={() => engine?.toggleGraphicsQuality()}
        />
      )}

      {/* End-of-Run Summary */}
      {hud.phase === 'gameover' && (
        <GameOverScreen
          hud={hud}
          onPlayAgain={() => engine?.startGame()}
          onMainMenu={() => engine?.returnToTitle()}
        />
      )}
    </main>
  );
}

export default App;

