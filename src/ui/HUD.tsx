import { useEffect, useState } from 'react';
import { Pause, Shield, Volume2, VolumeX, Zap } from 'lucide-react';
import type { GameHudSnapshot } from '../engine/types';

interface HUDProps {
  hud: GameHudSnapshot;
  onPause: () => void;
  onToggleMute: () => void;
  onTriggerSpecial: () => void;
}

/**
 * Minimalist glassmorphic sci-fi HUD displaying Score/Combo/Wave (top-left),
 * Boss Armor Bar with phase markers (top-center), Pause/Audio (top-right),
 * and compact Hull/Shield/EMP Overdrive status at bottom.
 */
export function HUD({ hud, onPause, onToggleMute, onTriggerSpecial }: HUDProps) {
  const [displayScore, setDisplayScore] = useState(hud.score);

  // Smooth rolling score counter
  useEffect(() => {
    if (displayScore === hud.score) return;
    const diff = hud.score - displayScore;
    const step = Math.abs(diff) < 8 ? diff : Math.ceil(diff * 0.28);
    const id = window.requestAnimationFrame(() => {
      setDisplayScore((prev) => (prev === hud.score ? prev : prev + step));
    });
    return () => window.cancelAnimationFrame(id);
  }, [hud.score, displayScore]);

  const comboProgress =
    hud.combo > 1 && hud.comboMaxTimer > 0
      ? Math.max(0, Math.min(100, (hud.comboTimer / hud.comboMaxTimer) * 100))
      : 0;

  const shieldPct = Math.max(0, Math.min(100, (hud.shield / hud.maxShield) * 100));
  const hullPct = Math.max(0, Math.min(100, (hud.hull / hud.maxHull) * 100));
  const specialReady = !hud.overdriveActive && hud.specialCooldown <= 0;

  const bossPct = hud.boss.active
    ? Math.max(0, Math.min(100, (hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100))
    : 0;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-4 md:p-6">
      {/* Critical Hull Red Vignette Overlay */}
      {hud.lowHull && (
        <div className="animate-danger-pulse pointer-events-none fixed inset-0 border-4 border-rose-500/40 shadow-[inset_0_0_90px_rgba(244,63,94,0.32)]" />
      )}

      {/* TOP ROW */}
      <div className="relative flex items-start justify-between gap-4">
        {/* Top-Left: Score, Combo Multiplier, Wave */}
        <div className="sci-panel sci-corner flex flex-col gap-1.5 px-4 py-2.5 min-w-[180px]">
          <div className="flex items-baseline justify-between gap-4">
            <span className="font-hud text-[11px] font-semibold tracking-[0.24em] text-cyan-300/80 uppercase">
              Wave {String(Math.max(1, hud.wave)).padStart(2, '0')}
            </span>
            {hud.combo > 1 && (
              <span className="font-display text-sm font-black tracking-wider text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.65)]">
                x{hud.combo}
              </span>
            )}
          </div>

          <div className="font-display text-2xl font-extrabold tracking-wider text-white tabular-nums leading-none">
            {displayScore.toLocaleString()}
          </div>

          {/* Combo Decay Timer Bar */}
          <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800/90 mt-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-200 transition-all duration-75"
              style={{ width: `${comboProgress}%` }}
            />
          </div>
        </div>

        {/* Top-Center: Boss Armor Bar with Phase Markers */}
        {hud.boss.active && (
          <div className="sci-panel sci-corner mx-auto hidden w-full max-w-xl flex-col gap-1.5 px-5 py-2.5 sm:flex border-rose-400/35">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping" />
                <span className="font-display text-sm font-bold tracking-[0.18em] text-white">
                  {hud.boss.name}
                </span>
                <span className="font-hud hidden md:inline text-xs tracking-widest text-rose-300/80 uppercase">
                  {hud.boss.subtitle}
                </span>
              </div>
              <span className="font-hud rounded bg-rose-500/20 px-2 py-0.5 text-[11px] font-bold tracking-widest text-rose-200 border border-rose-400/30">
                PHASE {hud.boss.phase}
              </span>
            </div>

            <div className="relative h-2.5 w-full overflow-hidden rounded-sm bg-slate-900/95 border border-rose-500/30">
              <div
                className={`h-full transition-all duration-100 ${
                  hud.boss.hitFlash > 0
                    ? 'bg-white'
                    : 'bg-gradient-to-r from-rose-600 via-fuchsia-500 to-amber-400'
                }`}
                style={{ width: `${bossPct}%` }}
              />
              {/* Phase Markers at 25% and 60% */}
              <div className="absolute inset-y-0 left-[25%] w-0.5 bg-slate-950/90" />
              <div className="absolute inset-y-0 left-[60%] w-0.5 bg-slate-950/90" />
            </div>
          </div>
        )}

        {/* Top-Right: Mute + Pause Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Unmute Audio' : 'Mute Audio'}
            className="sci-panel flex h-10 w-10 items-center justify-center rounded-lg text-cyan-200 transition hover:border-cyan-400/60 hover:bg-cyan-500/15 hover:text-white active:scale-95 cursor-pointer"
          >
            {hud.muted ? (
              <VolumeX className="h-4.5 w-4.5 text-rose-400" />
            ) : (
              <Volume2 className="h-4.5 w-4.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause Game"
            className="sci-panel flex h-10 w-10 items-center justify-center rounded-lg text-cyan-200 transition hover:border-cyan-400/60 hover:bg-cyan-500/15 hover:text-white active:scale-95 cursor-pointer"
          >
            <Pause className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>

      {/* Mobile Boss Bar */}
      {hud.boss.active && (
        <div className="sci-panel mx-auto mt-2 flex w-full max-w-md flex-col gap-1 px-3.5 py-2 sm:hidden border-rose-400/35">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-bold tracking-wider text-white">
              {hud.boss.name}
            </span>
            <span className="font-hud text-rose-300">PHASE {hud.boss.phase}</span>
          </div>
          <div className="relative h-2 w-full overflow-hidden rounded-sm bg-slate-900">
            <div
              className="h-full bg-gradient-to-r from-rose-600 to-amber-400 transition-all duration-100"
              style={{ width: `${bossPct}%` }}
            />
            <div className="absolute inset-y-0 left-[25%] w-0.5 bg-slate-950" />
            <div className="absolute inset-y-0 left-[60%] w-0.5 bg-slate-950" />
          </div>
        </div>
      )}

      {/* Transient Wave Announcement Banner */}
      <div
        className={`pointer-events-none mx-auto my-auto flex flex-col items-center text-center transition-all duration-500 ${
          hud.waveBanner.visible
            ? 'translate-y-0 opacity-100 scale-100'
            : '-translate-y-6 opacity-0 scale-95'
        }`}
      >
        <div
          className={`sci-panel sci-corner px-8 py-3 ${
            hud.waveBanner.isBoss
              ? 'border-rose-400/60 shadow-[0_0_35px_rgba(244,63,94,0.3)]'
              : 'border-cyan-400/40'
          }`}
        >
          <div
            className={`font-hud text-xs font-bold tracking-[0.32em] uppercase ${
              hud.waveBanner.isBoss ? 'text-rose-400' : 'text-cyan-300'
            }`}
          >
            {hud.waveBanner.subtitle}
          </div>
          <div className="font-display mt-0.5 text-2xl font-black tracking-[0.18em] text-white sm:text-3xl">
            {hud.waveBanner.title}
          </div>
        </div>
      </div>

      {/* BOTTOM ROW: Ship Integrity & EMP Overdrive Trigger */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Shield & Hull + Weapon Tier */}
        <div className="sci-panel sci-corner flex flex-col gap-2 px-4 py-2.5 min-w-[200px]">
          <div className="flex items-center justify-between gap-3">
            <span className="font-hud flex items-center gap-1.5 text-xs font-semibold tracking-widest text-cyan-300 uppercase">
              <Shield className="h-3.5 w-3.5" />
              Shield {hud.shieldRecharging ? '• REGEN' : ''}
            </span>
            <span className="font-display text-xs font-bold text-cyan-200 tabular-nums">
              {hud.shield}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-sky-300 transition-all duration-100"
              style={{ width: `${shieldPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-0.5">
            <span className="font-hud text-xs font-semibold tracking-widest text-slate-300 uppercase">
              Hull Integrity
            </span>
            <span
              className={`font-display text-xs font-bold tabular-nums ${
                hud.lowHull ? 'text-rose-400' : 'text-emerald-300'
              }`}
            >
              {hud.hull}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
            <div
              className={`h-full rounded-full transition-all duration-100 ${
                hud.lowHull
                  ? 'bg-gradient-to-r from-rose-600 to-amber-400'
                  : 'bg-gradient-to-r from-emerald-500 to-teal-300'
              }`}
              style={{ width: `${hullPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between border-t border-slate-700/60 pt-1.5 text-[11px]">
            <span className="font-hud tracking-widest text-slate-400 uppercase">
              Weapon Array
            </span>
            <span className="font-display font-bold tracking-wider text-violet-300">
              MK-{hud.weaponTier}
              {hud.weaponTier > 1 ? ` (${Math.ceil(hud.weaponTierTimer)}s)` : ''}
            </span>
          </div>
        </div>

        {/* Bottom-Right: Interactive EMP Overdrive Trigger */}
        <button
          type="button"
          onClick={onTriggerSpecial}
          disabled={!specialReady}
          className={`sci-corner pointer-events-auto flex items-center gap-3 px-4 py-2.5 backdrop-blur-md transition-all ${
            hud.overdriveActive
              ? 'border border-cyan-300 bg-cyan-500/25 shadow-[0_0_28px_rgba(34,211,238,0.45)]'
              : specialReady
                ? 'border border-amber-300/80 bg-amber-500/20 shadow-[0_0_24px_rgba(251,191,36,0.35)] hover:scale-105 cursor-pointer'
                : 'border border-slate-700/70 bg-slate-900/70 opacity-80'
          }`}
        >
          <Zap
            className={`h-5 w-5 ${
              hud.overdriveActive
                ? 'text-cyan-300 animate-pulse'
                : specialReady
                  ? 'text-amber-300 animate-bounce'
                  : 'text-slate-400'
            }`}
          />
          <div className="flex flex-col text-left">
            <span className="font-hud text-[11px] font-bold tracking-[0.2em] text-slate-300 uppercase">
              {hud.overdriveActive
                ? 'OVERDRIVE ACTIVE'
                : specialReady
                  ? 'EMP READY [SPACE]'
                  : 'EMP RECHARGING'}
            </span>
            <span className="font-display text-sm font-extrabold tracking-wider text-white tabular-nums">
              {hud.overdriveActive
                ? `${hud.overdriveTimeLeft.toFixed(1)}s`
                : specialReady
                  ? 'R-CLICK / SPACE'
                  : `${hud.overdriveCharge}%`}
            </span>
          </div>
        </button>
      </div>
    </div>
  );
}

