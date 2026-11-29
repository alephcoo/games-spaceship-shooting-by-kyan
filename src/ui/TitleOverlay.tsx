import { Play, Trophy, Volume2, VolumeX } from 'lucide-react';

interface TitleOverlayProps {
  highScore: number;
  muted: boolean;
  onStart: () => void;
  onToggleMute: () => void;
}

/**
 * Clean, zero-clutter Title Screen floating over the live-rendered 3D orbiting starfighter.
 */
export function TitleOverlay({
  highScore,
  muted,
  onStart,
  onToggleMute,
}: TitleOverlayProps) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-6 md:p-10">
      {/* Top Bar: Best Score + Audio Toggle */}
      <div className="flex items-start justify-between">
        <div>
          {highScore > 0 && (
            <div className="sci-panel sci-corner pointer-events-auto inline-flex items-center gap-2.5 px-4 py-2">
              <Trophy className="h-4 w-4 text-amber-400" />
              <div className="flex flex-col">
                <span className="font-hud text-[10px] tracking-[0.22em] text-slate-400 uppercase">
                  Best Score
                </span>
                <span className="font-display text-sm font-bold tracking-wider text-amber-300">
                  {highScore.toLocaleString()}
                </span>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
          className="sci-panel pointer-events-auto flex h-11 w-11 items-center justify-center rounded-lg text-cyan-200 transition hover:border-cyan-400/60 hover:bg-cyan-500/15 hover:text-white active:scale-95 cursor-pointer"
        >
          {muted ? <VolumeX className="h-5 w-5 text-rose-400" /> : <Volume2 className="h-5 w-5" />}
        </button>
      </div>

      {/* Center Hero Title + PLAY CTA */}
      <div className="flex flex-col items-center text-center my-auto">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-950/40 px-3.5 py-1 backdrop-blur-md">
          <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
          <span className="font-hud text-xs font-semibold tracking-[0.28em] text-cyan-300 uppercase">
            Orbital Defense Protocol
          </span>
        </div>

        <h1 className="font-display text-4xl font-black tracking-[0.14em] text-white drop-shadow-[0_0_32px_rgba(34,211,238,0.45)] sm:text-6xl md:text-7xl">
          AEGIS <span className="text-cyan-400">//</span> VANGUARD
        </h1>

        <p className="font-hud mt-3 max-w-md text-base tracking-wider text-slate-300/85 sm:text-lg">
          3D Arcade Starfighter Combat • Procedural Orbital Frontier
        </p>

        <button
          type="button"
          onClick={onStart}
          className="sci-corner animate-pulse-glow pointer-events-auto group relative mt-9 inline-flex items-center gap-3.5 border border-cyan-300/70 bg-gradient-to-r from-cyan-500/25 via-sky-500/25 to-cyan-500/25 px-12 py-4 backdrop-blur-md transition-all duration-200 hover:scale-105 hover:border-cyan-200 hover:from-cyan-400/40 hover:to-sky-400/40 active:scale-95 cursor-pointer"
        >
          <Play className="h-6 w-6 fill-cyan-300 text-cyan-200 transition-transform duration-200 group-hover:translate-x-0.5" />
          <span className="font-display text-xl font-extrabold tracking-[0.25em] text-white">
            PLAY
          </span>
        </button>
      </div>

      {/* Minimalist Bottom Control Strip */}
      <div className="flex justify-center">
        <div className="sci-panel flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 rounded-full px-5 py-2 text-xs text-slate-300/90">
          <span>
            <strong className="font-hud text-cyan-300 tracking-wider">MOUSE / TOUCH / WASD</strong>{' '}
            Pilot
          </span>
          <span className="text-slate-600">•</span>
          <span>
            <strong className="font-hud text-cyan-300 tracking-wider">AUTO-FIRE</strong> Active
          </span>
          <span className="text-slate-600">•</span>
          <span>
            <strong className="font-hud text-amber-300 tracking-wider">RIGHT-CLICK / SPACE</strong>{' '}
            EMP Overdrive
          </span>
        </div>
      </div>
    </div>
  );
}

