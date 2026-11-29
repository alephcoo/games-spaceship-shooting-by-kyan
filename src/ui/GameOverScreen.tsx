import { Home, RotateCcw, Trophy } from 'lucide-react';
import type { GameHudSnapshot } from '../engine/types';

interface GameOverScreenProps {
  hud: GameHudSnapshot;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

/**
 * Clean End-of-Run summary screen featuring accuracy, max combo, waves cleared,
 * best score status, and instant PLAY AGAIN (R shortcut).
 */
export function GameOverScreen({ hud, onPlayAgain, onMainMenu }: GameOverScreenProps) {
  const accuracy =
    hud.shotsFired > 0
      ? Math.min(100, Math.round((hud.shotsHit / hud.shotsFired) * 100))
      : 0;

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-md">
      <div className="sci-panel sci-corner w-full max-w-lg p-7 md:p-9">
        <div className="text-center">
          <span className="font-hud text-xs font-bold tracking-[0.32em] text-rose-400 uppercase">
            Hull Integrity Lost
          </span>
          <h2 className="font-display mt-1 text-3xl font-black tracking-[0.16em] text-white sm:text-4xl">
            MISSION ENDED
          </h2>
        </div>

        {/* Score Showcase */}
        <div className="mt-6 flex flex-col items-center rounded-xl border border-cyan-500/25 bg-slate-950/75 py-5 px-4">
          {hud.isNewHighScore && (
            <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-0.5 border border-amber-400/40">
              <Trophy className="h-3.5 w-3.5 text-amber-300" />
              <span className="font-hud text-[11px] font-bold tracking-[0.22em] text-amber-200 uppercase">
                New High Score
              </span>
            </div>
          )}
          <span className="font-hud text-xs tracking-[0.25em] text-slate-400 uppercase">
            Final Score
          </span>
          <span className="font-display mt-0.5 text-4xl font-black tracking-wider text-cyan-300 tabular-nums sm:text-5xl">
            {hud.score.toLocaleString()}
          </span>
          <span className="font-hud mt-1.5 text-xs tracking-widest text-slate-400">
            BEST: <strong className="text-amber-300">{hud.highScore.toLocaleString()}</strong>
            <span className="mx-2 text-slate-600">•</span>
            GRAZES: <strong className="text-cyan-300">{hud.grazes}</strong>
          </span>
        </div>

        {/* Stats Grid */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-700/60 bg-slate-900/60 p-3 text-center">
            <div className="font-hud text-[10px] tracking-[0.2em] text-slate-400 uppercase">
              Waves Cleared
            </div>
            <div className="font-display mt-1 text-xl font-bold text-white tabular-nums">
              {hud.wavesCleared}
            </div>
          </div>

          <div className="rounded-lg border border-slate-700/60 bg-slate-900/60 p-3 text-center">
            <div className="font-hud text-[10px] tracking-[0.2em] text-slate-400 uppercase">
              Max Combo
            </div>
            <div className="font-display mt-1 text-xl font-bold text-amber-300 tabular-nums">
              x{hud.maxCombo}
            </div>
          </div>

          <div className="rounded-lg border border-slate-700/60 bg-slate-900/60 p-3 text-center">
            <div className="font-hud text-[10px] tracking-[0.2em] text-slate-400 uppercase">
              Accuracy
            </div>
            <div className="font-display mt-1 text-xl font-bold text-cyan-300 tabular-nums">
              {accuracy}%
            </div>
          </div>

          <div className="rounded-lg border border-slate-700/60 bg-slate-900/60 p-3 text-center">
            <div className="font-hud text-[10px] tracking-[0.2em] text-slate-400 uppercase">
              Destroyed
            </div>
            <div className="font-display mt-1 text-xl font-bold text-emerald-300 tabular-nums">
              {hud.enemiesDestroyed}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={onPlayAgain}
            className="sci-corner animate-pulse-glow flex flex-1 items-center justify-center gap-2.5 border border-cyan-300/80 bg-gradient-to-r from-cyan-500/30 to-sky-500/30 py-3.5 font-display text-sm font-extrabold tracking-[0.2em] text-white transition hover:scale-[1.02] hover:from-cyan-400/40 hover:to-sky-400/40 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-4.5 w-4.5" />
            PLAY AGAIN [R]
          </button>

          <button
            type="button"
            onClick={onMainMenu}
            className="sci-corner flex items-center justify-center gap-2 border border-slate-600/80 bg-slate-900/70 px-6 py-3.5 font-hud text-sm font-bold tracking-[0.2em] text-slate-300 transition hover:border-slate-400 hover:text-white active:scale-95 cursor-pointer"
          >
            <Home className="h-4 w-4" />
            TITLE
          </button>
        </div>
      </div>
    </div>
  );
}

