import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { GameEngine } from '../engine/GameEngine';
import type { DiegeticOverlayFrame } from '../engine/types';

interface DiegeticOverlayProps {
  engine: GameEngine | null;
}

/**
 * 60+ FPS transparent Canvas 2D layer synced directly with Three.js renders.
 * Draws floating damage/pickup numbers, enemy telegraph warning beams,
 * and crisp screen-space diegetic micro-indicators around the ship.
 */
export function DiegeticOverlay({ engine }: DiegeticOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchVec = useRef(new THREE.Vector3());
  const scratchVec2 = useRef(new THREE.Vector3());

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!engine || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const project = (
      x: number,
      y: number,
      z: number,
      camera: THREE.Camera,
      width: number,
      height: number,
      out: THREE.Vector3
    ): boolean => {
      out.set(x, y, z).project(camera);
      if (out.z > 1) return false;
      out.x = (out.x * 0.5 + 0.5) * width;
      out.y = (-out.y * 0.5 + 0.5) * height;
      return true;
    };

    const drawFrame = (
      frame: DiegeticOverlayFrame,
      camera: THREE.Camera,
      width: number,
      height: number
    ) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.floor(width * dpr));
      const targetH = Math.max(1, Math.floor(height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      if (!frame.active) return;

      const v1 = scratchVec.current;
      const v2 = scratchVec2.current;

      // 1. Enemy / Boss Attack Telegraph Beams
      for (let i = 0; i < frame.telegraphs.length; i++) {
        const t = frame.telegraphs[i];
        const ok1 = project(t.x1, 0.1, t.z1, camera, width, height, v1);
        const ok2 = project(t.x2, 0.1, t.z2, camera, width, height, v2);
        if (!ok1 || !ok2) continue;

        ctx.save();
        ctx.strokeStyle = t.color;
        ctx.lineWidth = t.width * (0.65 + t.progress * 0.85);
        ctx.globalAlpha = 0.25 + t.progress * 0.65;
        ctx.setLineDash([10, 8]);
        ctx.lineDashOffset = -t.progress * 40;
        ctx.beginPath();
        ctx.moveTo(v1.x, v1.y);
        ctx.lineTo(v2.x, v2.y);
        ctx.stroke();

        // Charge-up origin reticle
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(v1.x, v1.y, 16 * (1.2 - t.progress * 0.7), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 2. Subtle Diegetic Status Tag beside Ship Arcs
      if (project(frame.playerX, frame.playerY, frame.playerZ, camera, width, height, v1)) {
        const px = v1.x;
        const py = v1.y;

        if (frame.overdriveActive) {
          ctx.save();
          ctx.font = '700 11px "Orbitron", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(103, 232, 249, 0.92)';
          ctx.shadowColor = 'rgba(34, 211, 238, 0.8)';
          ctx.shadowBlur = 10;
          ctx.fillText('OVERDRIVE', px, py + 44);
          ctx.restore();
        } else if (frame.specialReadyRatio >= 0.995) {
          ctx.save();
          ctx.font = '700 10px "Rajdhani", sans-serif';
          ctx.textAlign = 'left';
          ctx.fillStyle = 'rgba(253, 224, 71, 0.88)';
          ctx.fillText('EMP READY', px + 44, py + 4);
          ctx.restore();
        }

        if (frame.dangerProximity > 0.35) {
          ctx.save();
          ctx.strokeStyle = `rgba(255, 255, 255, ${frame.dangerProximity * 0.65})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(px, py, 10, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 2b. Boss Target Lock Diamond Reticle
      if (frame.bossActive && project(frame.bossX, 0.3, frame.bossZ, camera, width, height, v1)) {
        const bx = v1.x;
        const by = v1.y;
        const rot = performance.now() * 0.0012;
        const size = 46;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(rot);
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([12, 10]);
        ctx.strokeRect(-size, -size, size * 2, size * 2);
        ctx.restore();
      }

      // 3. Floating Damage & Score Popups
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < frame.floatingTexts.length; i++) {
        const ft = frame.floatingTexts[i];
        if (!ft.active) continue;
        if (!project(ft.x, ft.y, ft.z, camera, width, height, v1)) continue;

        const life = ft.age / ft.maxAge;
        const alpha = life < 0.15 ? life / 0.15 : Math.max(0, 1 - (life - 0.15) / 0.85);
        const popScale = life < 0.14 ? 0.75 + (life / 0.14) * 0.45 : 1.0 + (ft.critical ? 0.1 : 0);

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(v1.x, v1.y);
        ctx.scale(popScale, popScale);
        ctx.font = `${ft.critical ? '800' : '700'} ${ft.size}px "Rajdhani", sans-serif`;
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, 0, 0);
        ctx.restore();
      }
    };

    engine.setDiegeticCallback(drawFrame);
    return () => {
      engine.setDiegeticCallback(null);
    };
  }, [engine]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full z-10"
    />
  );
}
