import * as THREE from 'three';
import { ProceduralAudioEngine } from '../audio/ProceduralAudioEngine';
import { BossEntity } from '../entities/Boss';
import { EnemyManager } from '../entities/EnemyTypes';
import { PickupSystem } from '../entities/Pickups';
import { PlayerShip } from '../entities/PlayerShip';
import { ProjectileSystem } from '../entities/Projectiles';
import { PostProcessing } from '../graphics/PostProcessing';
import { SceneSetup } from '../graphics/SceneSetup';
import { CollisionSystem } from './CollisionSystem';
import { ParticleSystem } from './ParticleSystem';
import type {
  ArenaBounds,
  DiegeticOverlayFrame,
  FloatingTextItem,
  GameHudSnapshot,
  GamePhase,
  GraphicsQuality,
  PickupKind,
  TelegraphLineItem,
} from './types';
import { WaveDirector } from './WaveDirector';

const HIGH_SCORE_KEY = 'aegis_vanguard_highscore_v1';

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly sceneSetup: SceneSetup;
  private readonly postProcessing: PostProcessing;
  readonly audio: ProceduralAudioEngine;

  private readonly particles: ParticleSystem;
  private readonly projectiles: ProjectileSystem;
  private readonly pickups: PickupSystem;
  private readonly player: PlayerShip;
  private readonly enemies: EnemyManager;
  private readonly boss: BossEntity;
  private readonly collisions: CollisionSystem;
  private readonly waveDirector: WaveDirector;

  private phase: GamePhase = 'title';
  private bounds: ArenaBounds = { minX: -17, maxX: 17, minZ: -13.5, maxZ: 10.2 };

  // Timing & Juice
  private rafId = 0;
  private lastTimestamp = 0;
  private elapsed = 0;
  private hitStopTimer = 0;
  private timeScale = 1.0;
  private gameoverDelayTimer = 0;
  private trauma = 0;
  private shakeDirX = 0;
  private shakeDirZ = 0;
  private chromaticImpulse = 0;
  private damageFlash = 0;

  // Score & Stats
  private score = 0;
  private highScore = 0;
  private isNewHighScore = false;
  private combo = 1;
  private maxCombo = 1;
  private comboTimer = 0;
  private readonly comboMaxTimer = 4.2;
  private shotsFired = 0;
  private enemiesDestroyed = 0;
  private grazes = 0;
  private grazeCooldown = 0;
  private autoFire = true;
  private graphicsQuality: GraphicsQuality = 'ultra';

  // Input state
  private readonly keysDown = new Set<string>();
  private manualFireHeld = false;
  private lastTapTime = 0;
  private titlePointerX = 0;
  private titlePointerY = 0;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly arenaPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly rayHit = new THREE.Vector3();

  // Camera smoothing
  private readonly camPos = new THREE.Vector3(0, 6.5, 11);
  private readonly camLook = new THREE.Vector3(0, 0.3, 0);
  private currentFov = 42;

  // Floating texts & telegraphs (zero-GC pre-allocated pool)
  private readonly floatingTextPool: FloatingTextItem[] = [];
  private readonly telegraphs: TelegraphLineItem[] = [];

  // UI Sync callbacks
  private onHudUpdate: (snapshot: GameHudSnapshot) => void;
  private onDiegeticFrame: ((frame: DiegeticOverlayFrame, camera: THREE.Camera, width: number, height: number) => void) | null = null;
  private hudSyncAccum = 0;
  private disposed = false;

  private readonly diegeticFrame: DiegeticOverlayFrame = {
    active: false,
    playerX: 0,
    playerY: 0,
    playerZ: 0,
    shieldRatio: 1,
    hullRatio: 1,
    specialReadyRatio: 1,
    overdriveActive: false,
    overdriveRatio: 0,
    dangerProximity: 0,
    bossActive: false,
    bossX: 0,
    bossZ: 0,
    floatingTexts: [],
    telegraphs: [],
  };

  constructor(container: HTMLElement, onHudUpdate: (snapshot: GameHudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    this.highScore = this.loadHighScore();

    this.sceneSetup = new SceneSetup(container);
    this.postProcessing = new PostProcessing(
      this.sceneSetup.renderer,
      this.sceneSetup.scene,
      this.sceneSetup.camera,
      container.clientWidth,
      container.clientHeight
    );
    this.audio = new ProceduralAudioEngine();

    this.particles = new ParticleSystem(this.sceneSetup.scene);
    this.projectiles = new ProjectileSystem(this.sceneSetup.scene);
    this.pickups = new PickupSystem(this.sceneSetup.scene);
    this.player = new PlayerShip(this.sceneSetup.scene);
    this.enemies = new EnemyManager(this.sceneSetup.scene);
    this.boss = new BossEntity(this.sceneSetup.scene);
    this.collisions = new CollisionSystem();
    this.waveDirector = new WaveDirector();

    for (let i = 0; i < 120; i++) {
      this.floatingTextPool.push({
        active: false,
        x: 0,
        y: 0.6,
        z: 0,
        vy: 1.8,
        vx: 0,
        text: '',
        color: '#ffffff',
        size: 16,
        age: 0,
        maxAge: 0.75,
        critical: false,
      });
    }
    this.diegeticFrame.floatingTexts = this.floatingTextPool;
    this.diegeticFrame.telegraphs = this.telegraphs;

    this.updateBounds();
    this.bindEvents();
    this.pushHudSnapshot();

    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  setDiegeticCallback(
    cb: ((frame: DiegeticOverlayFrame, camera: THREE.Camera, width: number, height: number) => void) | null
  ): void {
    this.onDiegeticFrame = cb;
  }

  private loadHighScore(): number {
    try {
      const raw = localStorage.getItem(HIGH_SCORE_KEY);
      return raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
    } catch {
      return 0;
    }
  }

  private saveHighScore(val: number): void {
    try {
      localStorage.setItem(HIGH_SCORE_KEY, String(val));
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }

  private updateBounds(): void {
    const aspect = this.sceneSetup.camera.aspect || 1.77;
    const maxX = Math.max(8.5, Math.min(18.0, 10.8 * aspect));
    this.bounds = {
      minX: -maxX,
      maxX,
      minZ: -13.0,
      maxZ: 10.2,
    };
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    const canvas = this.sceneSetup.renderer.domElement;
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('contextmenu', this.handleContextMenu);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);

    const canvas = this.sceneSetup.renderer.domElement;
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('contextmenu', this.handleContextMenu);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.sceneSetup.resize(w, h);
    this.postProcessing.resize(w, h);
    this.updateBounds();
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.container.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    const ny = -((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;

    if (this.phase === 'title') {
      this.titlePointerX = nx;
      this.titlePointerY = ny;
      return;
    }

    if (this.phase !== 'playing') return;

    this.pointerNdc.set(nx, ny);
    this.raycaster.setFromCamera(this.pointerNdc, this.sceneSetup.camera);
    if (this.raycaster.ray.intersectPlane(this.arenaPlane, this.rayHit)) {
      const touchOffsetZ = e.pointerType === 'touch' ? -1.8 : 0;
      this.player.setPointerTarget(this.rayHit.x, this.rayHit.z + touchOffsetZ, this.bounds);
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.audio.unlock();

    if (this.phase !== 'playing') return;

    if (e.button === 2) {
      e.preventDefault();
      this.triggerSpecial();
      return;
    }

    if (e.button === 0) {
      this.manualFireHeld = true;
      this.handlePointerMove(e);

      // Double-tap / rapid double-click special for touch & one-handed play
      const now = performance.now();
      if (e.pointerType === 'touch' && now - this.lastTapTime < 280) {
        this.triggerSpecial();
      }
      this.lastTapTime = now;
    }
  };

  private handlePointerUp = (): void => {
    this.manualFireHeld = false;
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    this.keysDown.add(code);

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') {
        this.pauseGame();
      } else if (this.phase === 'paused') {
        this.resumeGame();
      }
      return;
    }

    if (code === 'KeyR' && (this.phase === 'gameover' || this.phase === 'paused')) {
      this.startGame();
      return;
    }

    if (this.phase === 'playing') {
      if (code === 'Space' || code === 'KeyE' || code === 'KeyQ') {
        e.preventDefault();
        this.audio.unlock();
        this.triggerSpecial();
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  startGame(): void {
    this.audio.unlock();
    this.audio.playUiClick();

    this.phase = 'playing';
    this.score = 0;
    this.isNewHighScore = false;
    this.combo = 1;
    this.maxCombo = 1;
    this.comboTimer = 0;
    this.shotsFired = 0;
    this.enemiesDestroyed = 0;
    this.grazes = 0;
    this.grazeCooldown = 0;
    this.hitStopTimer = 0;
    this.timeScale = 1.0;
    this.gameoverDelayTimer = 0;
    this.trauma = 0;
    this.chromaticImpulse = 0;
    this.damageFlash = 0;

    this.particles.clear();
    this.projectiles.clear();
    this.pickups.clear();
    this.enemies.clear();
    this.boss.clear();
    this.collisions.resetStats();
    this.player.reset();
    this.waveDirector.reset();

    for (const ft of this.floatingTextPool) ft.active = false;
    this.telegraphs.length = 0;

    this.pushHudSnapshot();
  }

  returnToTitle(): void {
    this.audio.playUiClick();
    this.phase = 'title';
    this.particles.clear();
    this.projectiles.clear();
    this.pickups.clear();
    this.enemies.clear();
    this.boss.clear();
    this.player.reset();
    this.telegraphs.length = 0;
    this.pushHudSnapshot();
  }

  pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.audio.playUiClick();
    this.phase = 'paused';
    this.manualFireHeld = false;
    this.keysDown.clear();
    this.pushHudSnapshot();
  }

  resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.audio.unlock();
    this.audio.playUiClick();
    this.phase = 'playing';
    this.lastTimestamp = performance.now();
    this.pushHudSnapshot();
  }

  toggleMute(): void {
    this.audio.unlock();
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    this.pushHudSnapshot();
  }

  toggleAutoFire(): void {
    this.autoFire = !this.autoFire;
    this.audio.playUiClick();
    this.pushHudSnapshot();
  }

  toggleGraphicsQuality(): void {
    this.graphicsQuality = this.graphicsQuality === 'ultra' ? 'balanced' : 'ultra';
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.sceneSetup.setMaxDpr(this.graphicsQuality === 'ultra' ? 2 : 1.25, w, h);
    this.postProcessing.setQuality(this.graphicsQuality, w, h);
    this.audio.playUiClick();
    this.pushHudSnapshot();
  }

  triggerSpecial(): void {
    if (this.phase !== 'playing' || this.gameoverDelayTimer > 0) return;
    if (!this.player.activateSpecial()) return;

    this.audio.playEmpOverdrive();
    this.hitStopTimer = 0.04;
    this.timeScale = 0.34;
    this.trauma = Math.min(1, this.trauma + 0.65);
    this.chromaticImpulse = 1.0;

    // Massive expanding EMP shockwave rings
    this.particles.emitShockwave(this.player.x, 0.1, this.player.z, 1.0, 26, 0.35, 2.4, 3.2, 0.65);
    this.particles.emitShockwave(this.player.x, 0.2, this.player.z, 0.6, 19, 2.8, 2.2, 0.6, 0.52);

    this.spawnFloatingText(this.player.x, this.player.z - 1.2, 'EMP OVERDRIVE!', '#67e8f9', 22, true);

    const empRadiusSq = 25 * 25;
    let clearedBullets = 0;

    // Clear enemy bullets within EMP wave
    const eBolts = this.projectiles.enemyPool.active;
    for (let i = eBolts.length - 1; i >= 0; i--) {
      const b = eBolts[i];
      const dx = b.x - this.player.x;
      const dz = b.z - this.player.z;
      if (dx * dx + dz * dz <= empRadiusSq) {
        this.particles.emitHitSparks(b.x, 0, b.z, 0.4, 2.2, 3.0, 3);
        this.projectiles.enemyPool.releaseAt(i);
        clearedBullets++;
      }
    }

    if (clearedBullets > 0) {
      const bonus = clearedBullets * 25 * this.combo;
      this.addScore(bonus);
      this.spawnFloatingText(
        this.player.x,
        this.player.z - 2.3,
        `+${bonus} BULLET CLEAR`,
        '#fde047',
        16,
        true
      );
    }

    // Stun & damage enemies in EMP blast
    this.enemies.forEachActive((enemy, kind, idx) => {
      const dx = enemy.x - this.player.x;
      const dz = enemy.z - this.player.z;
      if (dx * dx + dz * dz <= empRadiusSq) {
        enemy.hp -= 95;
        enemy.stunTimer = 1.45;
        enemy.hitFlashTimer = 0.15;
        this.particles.emitHitSparks(enemy.x, 0, enemy.z, 0.45, 2.2, 3.2, 10);
        if (enemy.hp <= 0) {
          this.handleEnemyKilled(enemy.x, enemy.z, enemy.scoreValue, enemy.kind);
          this.enemies.release(kind, idx);
        } else {
          this.spawnFloatingText(enemy.x, enemy.z, '95', '#67e8f9', 15, true);
        }
      }
    });

    if (this.boss.active) {
      const res = this.boss.applyDamage(180, this.player.x, this.player.z);
      this.boss.applyStun(1.2);
      this.spawnFloatingText(this.boss.x, this.boss.z, '180 EMP!', '#67e8f9', 20, true);
      if (res.defeated) {
        this.handleBossDefeated();
      }
    }

    this.pushHudSnapshot();
  }

  private addScore(points: number): void {
    this.score += Math.round(points);
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.isNewHighScore = true;
      this.saveHighScore(this.highScore);
    }
  }

  private bumpCombo(amount = 1): void {
    this.combo = Math.min(12, this.combo + amount);
    if (this.combo > this.maxCombo) {
      this.maxCombo = this.combo;
    }
    this.comboTimer = this.comboMaxTimer;
  }

  private spawnFloatingText(
    x: number,
    z: number,
    text: string,
    color: string,
    size = 15,
    critical = false
  ): void {
    for (let i = 0; i < this.floatingTextPool.length; i++) {
      const ft = this.floatingTextPool[i];
      if (!ft.active) {
        ft.active = true;
        ft.x = x + (Math.random() - 0.5) * 0.6;
        ft.y = 0.7;
        ft.z = z;
        ft.vx = (Math.random() - 0.5) * 1.4;
        ft.vy = critical ? 2.4 : 1.7;
        ft.text = text;
        ft.color = color;
        ft.size = size;
        ft.age = 0;
        ft.maxAge = critical ? 0.92 : 0.65;
        ft.critical = critical;
        return;
      }
    }
  }

  private firePlayerWeapons(): void {
    if (this.player.fireCooldown > 0) return;

    const overdrive = this.player.overdriveActive;
    const tier = this.player.weaponTier;
    const speed = -46;
    const px = this.player.x;
    const pz = this.player.z - 0.85;

    if (overdrive) {
      this.player.fireCooldown = 0.078;
      this.projectiles.spawnPlayerBolt(px - 0.42, pz, 0, speed * 1.18, 22, true, 2);
      this.projectiles.spawnPlayerBolt(px + 0.42, pz, 0, speed * 1.18, 22, true, 2);
      this.projectiles.spawnPlayerBolt(px - 0.85, pz + 0.25, -5.5, speed * 1.1, 16, true, 1);
      this.projectiles.spawnPlayerBolt(px + 0.85, pz + 0.25, 5.5, speed * 1.1, 16, true, 1);
      this.shotsFired += 4;
    } else if (tier === 1) {
      this.player.fireCooldown = 0.135;
      this.projectiles.spawnPlayerBolt(px - 0.52, pz, 0, speed, 15, false, 0);
      this.projectiles.spawnPlayerBolt(px + 0.52, pz, 0, speed, 15, false, 0);
      this.shotsFired += 2;
    } else if (tier === 2) {
      this.player.fireCooldown = 0.125;
      this.projectiles.spawnPlayerBolt(px, pz - 0.3, 0, speed, 16, false, 0);
      this.projectiles.spawnPlayerBolt(px - 0.56, pz, -4.8, speed * 0.97, 13, false, 0);
      this.projectiles.spawnPlayerBolt(px + 0.56, pz, 4.8, speed * 0.97, 13, false, 0);
      this.shotsFired += 3;
    } else {
      // Tier 3 Quad Hyper-Salvo
      this.player.fireCooldown = 0.115;
      this.projectiles.spawnPlayerBolt(px - 0.44, pz - 0.2, 0, speed * 1.05, 15, false, 0);
      this.projectiles.spawnPlayerBolt(px + 0.44, pz - 0.2, 0, speed * 1.05, 15, false, 0);
      this.projectiles.spawnPlayerBolt(px - 0.78, pz + 0.15, -6.5, speed * 0.96, 13, false, 0);
      this.projectiles.spawnPlayerBolt(px + 0.78, pz + 0.15, 6.5, speed * 0.96, 13, false, 0);
      this.shotsFired += 4;
    }

    const panX = px / Math.max(10, this.bounds.maxX);
    this.audio.playLaser(overdrive, panX);

    // Subtle crisp muzzle flash sparks
    const mr = overdrive ? 2.4 : 0.4;
    const mg = overdrive ? 2.2 : 2.0;
    const mb = overdrive ? 0.8 : 2.9;
    this.particles.emitSpark(px - 0.54, -0.04, pz + 0.12, -0.8, 0, -14, mr, mg, mb, 0.08, 0.14, 0.35, 0.9);
    this.particles.emitSpark(px + 0.54, -0.04, pz + 0.12, 0.8, 0, -14, mr, mg, mb, 0.08, 0.14, 0.35, 0.9);
  }

  private handleEnemyKilled(x: number, z: number, baseScore: number, kind: string): void {
    this.enemiesDestroyed++;
    this.bumpCombo(1);
    const points = baseScore * this.combo;
    this.addScore(points);

    const isHeavy = kind === 'orbiter' || kind === 'striker';
    this.particles.emitExplosion(x, 0, z, isHeavy ? 'medium' : 'small');
    this.trauma = Math.min(1, this.trauma + (isHeavy ? 0.28 : 0.14));
    this.audio.playExplosion(isHeavy ? 'medium' : 'small', x / Math.max(10, this.bounds.maxX));

    this.spawnFloatingText(x, z - 0.4, `+${points}`, '#fde047', isHeavy ? 17 : 14, isHeavy);

    // Drop magnetic energy & occasional utility modules
    this.pickups.spawn('energy', x, z);
    const roll = Math.random();
    if (roll < 0.12) {
      this.pickups.spawn('shield', x + 0.5, z);
    } else if (roll < 0.2) {
      this.pickups.spawn('weapon', x - 0.5, z);
    } else if (roll < 0.25) {
      this.pickups.spawn('overdrive', x, z - 0.4);
    }
  }

  private handleBossDefeated(): void {
    const bx = this.boss.x;
    const bz = this.boss.z;
    const tier = this.boss.tier;
    this.boss.clear();

    // Dramatic hit-stop + mega explosion + bullet clear!
    this.hitStopTimer = 0.095;
    this.trauma = 1.0;
    this.chromaticImpulse = 1.0;
    this.shakeDirX = (Math.random() - 0.5) * 2;
    this.shakeDirZ = 1.2;

    this.particles.emitExplosion(bx, 0, bz, 'boss', 2.9, 1.4, 0.6);
    this.audio.playExplosion('boss', 0);

    // Clear all enemy projectiles into bonus sparks
    const eBolts = this.projectiles.enemyPool.active;
    for (let i = eBolts.length - 1; i >= 0; i--) {
      const b = eBolts[i];
      this.particles.emitHitSparks(b.x, 0, b.z, 2.4, 2.0, 0.7, 3);
      this.projectiles.enemyPool.releaseAt(i);
    }

    this.enemiesDestroyed++;
    this.bumpCombo(3);
    const bonus = 5000 * tier;
    this.addScore(bonus);
    this.spawnFloatingText(bx, bz, `BOSS DESTROYED +${bonus}`, '#fde047', 24, true);

    // Loot shower!
    for (let i = 0; i < 12; i++) {
      this.pickups.spawn('energy', bx + (Math.random() - 0.5) * 4, bz + (Math.random() - 0.5) * 3);
    }
    this.pickups.spawn('shield', bx - 1.8, bz);
    this.pickups.spawn('shield', bx + 1.8, bz);
    this.pickups.spawn('weapon', bx, bz + 1.2);
    this.pickups.spawn('overdrive', bx, bz - 1.2);
  }

  private loop = (timestamp: number): void => {
    if (this.disposed) return;

    const rawDt = Math.min(0.05, Math.max(0.0001, (timestamp - this.lastTimestamp) / 1000));
    this.lastTimestamp = timestamp;

    if (this.phase === 'title') {
      this.updateTitleScene(rawDt);
    } else if (this.phase === 'playing') {
      this.updatePlaying(rawDt);
    } else if (this.phase === 'paused') {
      // Gently shimmer post-process / background when paused? Keep frozen cleanly!
      this.postProcessing.updateUniforms(this.elapsed, 0, 0, 0, 0);
    } else if (this.phase === 'gameover') {
      this.updateGameOverBackdrop(rawDt);
    }

    this.postProcessing.render();

    if (this.onDiegeticFrame) {
      this.onDiegeticFrame(
        this.diegeticFrame,
        this.sceneSetup.camera,
        this.container.clientWidth,
        this.container.clientHeight
      );
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private updateTitleScene(dt: number): void {
    this.elapsed += dt;
    this.player.setVisible(true);
    this.player.updateTitleIdle(this.elapsed);
    this.sceneSetup.updateBackground(dt * 0.45, this.elapsed, 0, 0);
    this.audio.setMusicState(0.18, false, false);

    // Cinematic orbiting hangar/space camera responding subtly to cursor
    const orbitAngle = this.elapsed * 0.22 + this.titlePointerX * 0.35;
    const targetCamX = Math.sin(orbitAngle) * 7.5;
    const targetCamY = 3.8 + this.titlePointerY * 1.4;
    const targetCamZ = Math.cos(orbitAngle) * 7.5;
    const blend = 1 - Math.exp(-3.5 * dt);

    this.camPos.x += (targetCamX - this.camPos.x) * blend;
    this.camPos.y += (targetCamY - this.camPos.y) * blend;
    this.camPos.z += (targetCamZ - this.camPos.z) * blend;
    this.camLook.set(0, 0.2, -0.3);

    this.currentFov += (42 - this.currentFov) * blend;
    this.sceneSetup.camera.fov = this.currentFov;
    this.sceneSetup.camera.updateProjectionMatrix();
    this.sceneSetup.camera.position.copy(this.camPos);
    this.sceneSetup.camera.lookAt(this.camLook);

    this.diegeticFrame.active = false;
    this.postProcessing.updateUniforms(this.elapsed, 0, 0, 0, 0);
  }

  private updateGameOverBackdrop(dt: number): void {
    this.elapsed += dt;
    this.sceneSetup.updateBackground(dt * 0.3, this.elapsed, 0, 0);
    this.particles.update(dt);
    this.audio.setMusicState(0.12, false, false);
    this.diegeticFrame.active = false;
    this.postProcessing.updateUniforms(this.elapsed, 0, 0, 0, 0);
  }

  private updatePlaying(rawDt: number): void {
    // Hit-stop micro-freeze frame (still decays shake & renders crisp bloom!)
    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= rawDt;
      this.trauma = Math.max(0, this.trauma - rawDt * 1.5);
      this.chromaticImpulse = Math.max(0, this.chromaticImpulse - rawDt * 2.5);
      this.updateGameplayCamera(rawDt);
      this.postProcessing.updateUniforms(
        this.elapsed,
        this.chromaticImpulse,
        this.damageFlash,
        this.player.overdriveActive ? 1 : 0,
        this.player.hull < 35 ? 1 : 0
      );
      return;
    }

    // Smooth recovery from EMP bullet-time dilation
    this.timeScale += (1.0 - this.timeScale) * Math.min(1, rawDt * 2.6);
    const playerDt = this.gameoverDelayTimer > 0 ? rawDt * 0.3 : rawDt;
    const worldDt = rawDt * (this.gameoverDelayTimer > 0 ? 0.3 : this.timeScale);

    this.elapsed += playerDt;

    // Post-death slow-motion beat before Game Over overlay
    if (this.gameoverDelayTimer > 0) {
      this.gameoverDelayTimer -= rawDt;
      this.particles.update(worldDt);
      this.projectiles.update(playerDt, worldDt, this.elapsed);
      this.sceneSetup.updateBackground(worldDt, this.elapsed, 0, 0);
      this.updateFloatingTexts(rawDt);
      this.updateGameplayCamera(rawDt);
      if (this.gameoverDelayTimer <= 0) {
        this.phase = 'gameover';
        this.diegeticFrame.active = false;
        this.pushHudSnapshot();
      }
      return;
    }

    // Read keyboard movement axes
    let keyX = 0;
    let keyZ = 0;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) keyX -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) keyX += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) keyZ -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) keyZ += 1;

    this.telegraphs.length = 0;

    // Update Combo decay
    if (this.combo > 1) {
      this.comboTimer -= playerDt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.comboTimer = 0;
      }
    }

    // Wave Director & Boss / Enemies
    this.waveDirector.update(worldDt, this.bounds, this.enemies, this.boss, (isBoss) => {
      this.audio.playWaveBanner(isBoss);
    });

    this.enemies.update(
      worldDt,
      this.player.x,
      this.player.z,
      this.bounds,
      this.projectiles,
      this.particles,
      this.telegraphs,
      (panX) => this.audio.playTelegraph(panX)
    );

    this.boss.update(
      worldDt,
      this.elapsed,
      this.player.x,
      this.player.z,
      this.bounds,
      this.projectiles,
      this.particles,
      this.telegraphs,
      () => this.audio.playTelegraph(0)
    );

    // Projectiles & Magnetic Pickups
    const magnetRadius = this.player.overdriveActive ? 12.5 : 6.8;
    this.pickups.update(playerDt, this.elapsed, this.player.x, this.player.z, magnetRadius);
    this.projectiles.update(playerDt, worldDt, this.elapsed);

    // Collisions & Graze detection
    const { dangerProximity, grazed } = this.collisions.resolve(
      this.player,
      this.enemies,
      this.boss,
      this.projectiles,
      this.pickups,
      this.bounds.maxX,
      {
        onEnemyHit: (x, z, damage, critical, killed, scoreGain, panX) => {
          this.particles.emitHitSparks(
            x,
            0,
            z,
            critical ? 2.8 : 0.4,
            critical ? 2.2 : 1.9,
            critical ? 0.6 : 2.9,
            critical ? 9 : 5
          );
          this.audio.playEnemyHit(panX, critical);
          this.spawnFloatingText(
            x,
            z,
            `${damage}`,
            critical ? '#fde047' : '#e2e8f0',
            critical ? 16 : 13,
            critical
          );
          if (killed) {
            this.handleEnemyKilled(x, z, scoreGain, 'scout');
          }
        },
        onBossHit: (x, z, damage, critical, phaseChanged, defeated, panX) => {
          this.particles.emitHitSparks(x, 0, z, 2.6, 1.4, 2.8, critical ? 8 : 4);
          this.audio.playEnemyHit(panX, critical);
          if (Math.random() < 0.45 || critical) {
            this.spawnFloatingText(
              x,
              z,
              `${damage}`,
              critical ? '#fde047' : '#f8fafc',
              critical ? 16 : 13,
              critical
            );
          }
          if (phaseChanged) {
            this.hitStopTimer = 0.045;
            this.trauma = Math.min(1, this.trauma + 0.55);
            this.chromaticImpulse = 0.75;
            this.particles.emitShockwave(this.boss.x, 0.2, this.boss.z, 1.2, 16, 2.8, 0.5, 2.4, 0.5);
            this.spawnFloatingText(
              this.boss.x,
              this.boss.z - 1.5,
              `PHASE ${this.boss.phase}!`,
              '#f43f5e',
              21,
              true
            );
            // Clear nearby bullets & reward energy orbs on phase transition
            const eBolts = this.projectiles.enemyPool.active;
            for (let bi = eBolts.length - 1; bi >= 0; bi--) {
              const b = eBolts[bi];
              const dSq = (b.x - this.boss.x) ** 2 + (b.z - this.boss.z) ** 2;
              if (dSq < 15 * 15) {
                this.particles.emitHitSparks(b.x, 0, b.z, 2.4, 1.5, 2.8, 2);
                this.projectiles.enemyPool.releaseAt(bi);
              }
            }
            this.pickups.spawn('energy', this.boss.x - 1.4, this.boss.z + 1.2);
            this.pickups.spawn('energy', this.boss.x + 1.4, this.boss.z + 1.2);
          }
          if (defeated) {
            this.handleBossDefeated();
          }
        },
        onPlayerDamaged: (absorbedByShield, hullDamaged, destroyed, amount) => {
          this.chromaticImpulse = Math.max(this.chromaticImpulse, hullDamaged ? 0.9 : 0.45);
          this.trauma = Math.min(1, this.trauma + (hullDamaged ? 0.65 : 0.32));

          if (hullDamaged) {
            this.damageFlash = 1.0;
            this.combo = 1;
            this.comboTimer = 0;
            this.audio.playHullImpact();
            this.particles.emitHitSparks(this.player.x, 0, this.player.z, 2.9, 0.5, 0.3, 18);
            this.spawnFloatingText(this.player.x, this.player.z, `-${amount} HULL`, '#fb7185', 16, true);
          } else if (absorbedByShield) {
            this.audio.playShieldDeflect(this.player.x / Math.max(10, this.bounds.maxX));
            this.particles.emitHitSparks(this.player.x, 0, this.player.z, 0.3, 2.2, 3.0, 12);
            this.spawnFloatingText(this.player.x, this.player.z, `-${amount}`, '#38bdf8', 14, false);
          }

          if (destroyed) {
            this.player.setVisible(false);
            this.gameoverDelayTimer = 0.9;
            this.trauma = 1.0;
            this.chromaticImpulse = 1.0;
            this.particles.emitExplosion(this.player.x, 0, this.player.z, 'boss', 0.4, 2.2, 3.0);
            this.audio.playExplosion('boss', 0);
            this.pushHudSnapshot();
          }
        },
        onPickupCollected: (kind: PickupKind, px, pz) => {
          this.audio.playPickup(this.combo);
          this.particles.emitShockwave(px, 0, pz, 0.25, 2.1, 0.4, 2.4, 3.0, 0.26);

          if (kind === 'energy') {
            const pts = 150 * this.combo;
            this.addScore(pts);
            this.player.shaveSpecialCooldown(0.65);
            this.spawnFloatingText(px, pz, `+${pts}`, '#67e8f9', 14, false);
          } else if (kind === 'shield') {
            this.player.addShieldAndHull(30, this.player.shield > 75 ? 14 : 6);
            this.spawnFloatingText(px, pz, '+SHIELD', '#4ade80', 15, true);
          } else if (kind === 'weapon') {
            const upgraded = this.player.upgradeWeapon();
            if (!upgraded) this.addScore(450 * this.combo);
            this.spawnFloatingText(
              px,
              pz,
              upgraded ? `WEAPON TIER ${this.player.weaponTier}!` : 'MAX WEAPON +450',
              '#c084fc',
              16,
              true
            );
          } else {
            this.player.shaveSpecialCooldown(4.5);
            this.addScore(350 * this.combo);
            this.spawnFloatingText(px, pz, 'OVERDRIVE +40%', '#fde047', 16, true);
          }
        },
      }
    );

    if (this.grazeCooldown > 0) {
      this.grazeCooldown = Math.max(0, this.grazeCooldown - playerDt);
    }
    if (grazed && this.grazeCooldown <= 0 && this.player.invulnTimer <= 0) {
      this.grazeCooldown = 0.38;
      this.grazes++;
      const grazePts = 75 * this.combo;
      this.addScore(grazePts);
      this.player.shaveSpecialCooldown(0.4);
      this.audio.playGraze();
      this.particles.emitHitSparks(this.player.x, 0.1, this.player.z, 0.5, 2.5, 3.0, 4);
      this.spawnFloatingText(this.player.x, this.player.z - 0.9, `GRAZE +${grazePts}`, '#67e8f9', 13, false);
    }

    // Update player ship movement & diegetic shaders
    this.player.update(
      playerDt,
      this.elapsed,
      this.bounds,
      keyX,
      keyZ,
      this.particles,
      dangerProximity,
      () => this.audio.playShieldRecharge()
    );

    // Auto-fire or manual fire
    const hasTargets = this.enemies.getActiveCount() > 0 || this.boss.active;
    if ((this.autoFire && hasTargets) || this.manualFireHeld || this.player.overdriveActive) {
      this.firePlayerWeapons();
    }

    // Particles, Background, Floating Texts
    this.particles.update(worldDt);
    this.updateFloatingTexts(rawDt);

    const overdriveFactor = this.player.overdriveActive ? 1.0 : 0.0;
    const bossFactor = this.boss.active ? 1.0 : 0.0;
    this.sceneSetup.updateBackground(worldDt, this.elapsed, overdriveFactor, bossFactor);

    // Dynamic music intensity
    const intensity = Math.min(1, 0.32 + this.waveDirector.wave * 0.06 + (this.boss.active ? 0.35 : 0));
    this.audio.setMusicState(intensity, this.boss.active, this.player.overdriveActive);

    // Decay post-processing impulses
    this.trauma = Math.max(0, this.trauma - rawDt * 1.45);
    this.chromaticImpulse = Math.max(0, this.chromaticImpulse - rawDt * 2.2);
    this.damageFlash = Math.max(0, this.damageFlash - rawDt * 2.6);

    this.updateGameplayCamera(rawDt);

    this.postProcessing.updateUniforms(
      this.elapsed,
      this.chromaticImpulse,
      this.damageFlash,
      overdriveFactor,
      this.player.hull < 35 ? 1 : 0
    );

    // Populate 60fps Diegetic 2D Canvas frame
    this.diegeticFrame.active = true;
    this.diegeticFrame.playerX = this.player.x;
    this.diegeticFrame.playerY = this.player.y;
    this.diegeticFrame.playerZ = this.player.z;
    this.diegeticFrame.shieldRatio = this.player.shield / this.player.maxShield;
    this.diegeticFrame.hullRatio = this.player.hull / this.player.maxHull;
    this.diegeticFrame.overdriveActive = this.player.overdriveActive;
    this.diegeticFrame.overdriveRatio = this.player.overdriveActive
      ? this.player.overdriveTimeLeft / this.player.overdriveDuration
      : 0;
    this.diegeticFrame.specialReadyRatio = this.player.overdriveActive
      ? 1
      : 1 - this.player.specialCooldown / this.player.specialMaxCooldown;
    this.diegeticFrame.dangerProximity = dangerProximity;
    this.diegeticFrame.bossActive = this.boss.active;
    this.diegeticFrame.bossX = this.boss.x;
    this.diegeticFrame.bossZ = this.boss.z;

    // Throttled React HUD state sync (~18Hz)
    this.hudSyncAccum += rawDt;
    if (this.hudSyncAccum >= 0.055) {
      this.hudSyncAccum = 0;
      this.pushHudSnapshot();
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = 0; i < this.floatingTextPool.length; i++) {
      const ft = this.floatingTextPool[i];
      if (!ft.active) continue;
      ft.age += dt;
      if (ft.age >= ft.maxAge) {
        ft.active = false;
        continue;
      }
      ft.x += ft.vx * dt;
      ft.y += ft.vy * dt;
    }
  }

  private updateGameplayCamera(dt: number): void {
    const targetCamX = this.player.x * 0.14;
    const targetCamY = 31.0;
    const targetCamZ = 14.5 + this.player.z * 0.08;

    const blend = 1 - Math.exp(-7.5 * dt);
    this.camPos.x += (targetCamX - this.camPos.x) * blend;
    this.camPos.y += (targetCamY - this.camPos.y) * blend;
    this.camPos.z += (targetCamZ - this.camPos.z) * blend;

    const targetLookX = this.player.x * 0.1;
    const targetLookZ = -2.4 + this.player.z * 0.05;
    this.camLook.x += (targetLookX - this.camLook.x) * blend;
    this.camLook.y += (0 - this.camLook.y) * blend;
    this.camLook.z += (targetLookZ - this.camLook.z) * blend;

    const targetFov = this.player.overdriveActive ? 53.5 : 48.0;
    this.currentFov += (targetFov - this.currentFov) * (1 - Math.exp(-6.5 * dt));

    // Trauma-squared directional shake
    const shake = this.trauma * this.trauma;
    const sx =
      shake *
      (Math.sin(this.elapsed * 63) * 0.75 + this.shakeDirX * 0.35);
    const sy = shake * Math.cos(this.elapsed * 51) * 0.45;
    const sz =
      shake *
      (Math.cos(this.elapsed * 58) * 0.75 + this.shakeDirZ * 0.35);

    this.sceneSetup.camera.fov = this.currentFov;
    this.sceneSetup.camera.updateProjectionMatrix();
    this.sceneSetup.camera.position.set(
      this.camPos.x + sx,
      this.camPos.y + sy,
      this.camPos.z + sz
    );
    this.sceneSetup.camera.lookAt(this.camLook);
    this.sceneSetup.camera.rotation.z += shake * Math.sin(this.elapsed * 44) * 0.024;
  }

  private pushHudSnapshot(): void {
    this.onHudUpdate({
      phase: this.phase,
      score: this.score,
      highScore: this.highScore,
      isNewHighScore: this.isNewHighScore,
      combo: this.combo,
      maxCombo: this.maxCombo,
      comboTimer: this.comboTimer,
      comboMaxTimer: this.comboMaxTimer,
      wave: this.waveDirector.wave,
      wavesCleared: this.waveDirector.wavesCleared,
      shield: Math.round(this.player.shield),
      maxShield: this.player.maxShield,
      hull: Math.round(this.player.hull),
      maxHull: this.player.maxHull,
      overdriveCharge: this.player.overdriveActive
        ? 100
        : Math.round((1 - this.player.specialCooldown / this.player.specialMaxCooldown) * 100),
      maxOverdriveCharge: 100,
      overdriveActive: this.player.overdriveActive,
      overdriveTimeLeft: this.player.overdriveTimeLeft,
      overdriveDuration: this.player.overdriveDuration,
      specialCooldown: this.player.specialCooldown,
      specialMaxCooldown: this.player.specialMaxCooldown,
      weaponTier: this.player.weaponTier,
      weaponTierTimer: this.player.weaponTierTimer,
      shotsFired: this.shotsFired,
      shotsHit: this.collisions.getHitsRecorded(),
      enemiesDestroyed: this.enemiesDestroyed,
      grazes: this.grazes,
      muted: this.audio.isMuted(),
      autoFire: this.autoFire,
      graphicsQuality: this.graphicsQuality,
      boss: this.boss.getHudState(),
      waveBanner: { ...this.waveDirector.banner },
      lowHull: this.player.hull > 0 && this.player.hull < 35,
      shieldRecharging: this.player.shieldRecharging,
    });
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.unbindEvents();
    this.particles.dispose();
    this.projectiles.dispose();
    this.pickups.dispose();
    this.enemies.dispose();
    this.boss.dispose();
    this.postProcessing.dispose();
    this.sceneSetup.dispose();
    this.audio.dispose();
  }
}

