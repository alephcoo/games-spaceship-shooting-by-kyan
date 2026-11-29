import { Home, Play, RotateCcw, Sparkles, Volume2, VolumeX, Crosshair } from 'lucide-react';
import type { GraphicsQuality } from '../engine/types';

interface PauseModalProps {
  muted: boolean;
  autoFire: boolean;
  graphicsQuality: GraphicsQuality;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onToggleMute: () => void;
  onToggleAutoFire: () => void;
  onToggleGraphicsQuality: () => void;
}

/**
 * Clean frosted glassmorphic Pause Modal with quick controls and toggles.
 */
export function PauseModal({
  muted,
  autoFire,
  graphicsQuality,
  onResume,
  onRestart,
  onMainMenu,
  onToggleMute,
  onToggleAutoFire,
  onToggleGraphicsQuality,
}: PauseModalProps) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-md">
      <div className="sci-panel sci-corner w-full max-w-md p-6 md:p-8">
        <div className="text-center">
          <span className="font-hud text-xs font-bold tracking-[0.3em] text-cyan-300 uppercase">
            Simulation Suspended
          </span>
          <h2 className="font-display mt-1 text-3xl font-black tracking-[0.2em] text-white">
            PAUSED
          </h2>
        </div>

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={onResume}
            className="sci-corner flex items-center justify-center gap-2.5 border border-cyan-400/70 bg-cyan-500/20 py-3 font-display text-sm font-bold tracking-[0.2em] text-white transition hover:bg-cyan-400/35 active:scale-95 cursor-pointer"
          >
            <Play className="h-4 w-4 fill-cyan-300 text-cyan-300" />
            RESUME [ESC]
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="sci-corner flex items-center justify-center gap-2.5 border border-slate-600/80 bg-slate-800/50 py-3 font-display text-sm font-bold tracking-[0.2em] text-slate-200 transition hover:border-cyan-400/50 hover:text-white active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            RESTART [R]
          </button>

          <button
            type="button"
            onClick={onMainMenu}
            className="sci-corner flex items-center justify-center gap-2.5 border border-slate-700/80 bg-slate-900/60 py-2.5 font-hud text-sm font-semibold tracking-[0.2em] text-slate-400 transition hover:border-slate-500 hover:text-slate-200 active:scale-95 cursor-pointer"
          >
            <Home className="h-4 w-4" />
            TITLE SCREEN
          </button>
        </div>

        {/* Settings Toggles */}
        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-700/60 pt-5">
          <button
            type="button"
            onClick={onToggleMute}
            className="flex items-center justify-between rounded-lg border border-slate-700/70 bg-slate-900/70 px-3.5 py-2.5 text-xs transition hover:border-cyan-400/50 cursor-pointer"
          >
            <span className="font-hud tracking-wider text-slate-300 uppercase">Audio</span>
            {muted ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-cyan-300" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleAutoFire}
            className="flex items-center justify-between rounded-lg border border-slate-700/70 bg-slate-900/70 px-3.5 py-2.5 text-xs transition hover:border-cyan-400/50 cursor-pointer"
          >
            <span className="font-hud tracking-wider text-slate-300 uppercase">Auto-Fire</span>
            <span
              className={`font-display flex items-center gap-1 text-[11px] font-bold ${
                autoFire ? 'text-emerald-400' : 'text-slate-500'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              {autoFire ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleGraphicsQuality}
            className="col-span-2 flex items-center justify-between rounded-lg border border-slate-700/70 bg-slate-900/70 px-3.5 py-2.5 text-xs transition hover:border-cyan-400/50 cursor-pointer"
          >
            <span className="font-hud tracking-wider text-slate-300 uppercase">Visual FX Quality</span>
            <span
              className={`font-display flex items-center gap-1.5 text-[11px] font-bold ${
                graphicsQuality === 'ultra' ? 'text-cyan-300' : 'text-amber-300'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {graphicsQuality.toUpperCase()}
            </span>
          </button>
        </div>

        <div className="mt-5 rounded-lg bg-slate-950/60 px-4 py-3 text-xs text-slate-400 space-y-1">
          <div className="flex justify-between">
            <span>Move Ship</span>
            <span className="font-hud text-slate-200">Mouse / Touch / WASD</span>
          </div>
          <div className="flex justify-between">
            <span>EMP Shockwave + Overdrive</span>
            <span className="font-hud text-amber-300">Right-Click / Space / Double-Tap</span>
          </div>
          <div className="flex justify-between">
            <span>Mute Audio</span>
            <span className="font-hud text-slate-200">M</span>
          </div>
        </div>
      </div>
    </div>
  );
}

