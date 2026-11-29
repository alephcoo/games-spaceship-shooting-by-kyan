export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GraphicsQuality = 'ultra' | 'balanced';

export type EnemyKind = 'scout' | 'striker' | 'orbiter' | 'charger';

export type PickupKind = 'energy' | 'shield' | 'weapon' | 'overdrive';

export interface ArenaBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface BossHudState {
  active: boolean;
  name: string;
  subtitle: string;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  hitFlash: number;
}

export interface WaveBannerState {
  visible: boolean;
  wave: number;
  title: string;
  subtitle: string;
  isBoss: boolean;
}

export interface GameHudSnapshot {
  phase: GamePhase;
  score: number;
  highScore: number;
  isNewHighScore: boolean;
  combo: number;
  maxCombo: number;
  comboTimer: number;
  comboMaxTimer: number;
  wave: number;
  wavesCleared: number;
  shield: number;
  maxShield: number;
  hull: number;
  maxHull: number;
  overdriveCharge: number;
  maxOverdriveCharge: number;
  overdriveActive: boolean;
  overdriveTimeLeft: number;
  overdriveDuration: number;
  specialCooldown: number;
  specialMaxCooldown: number;
  weaponTier: number;
  weaponTierTimer: number;
  shotsFired: number;
  shotsHit: number;
  enemiesDestroyed: number;
  grazes: number;
  muted: boolean;
  autoFire: boolean;
  graphicsQuality: GraphicsQuality;
  boss: BossHudState;
  waveBanner: WaveBannerState;
  lowHull: boolean;
  shieldRecharging: boolean;
}

export interface FloatingTextItem {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  vx: number;
  text: string;
  color: string;
  size: number;
  age: number;
  maxAge: number;
  critical: boolean;
}

export interface TelegraphLineItem {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  color: string;
  progress: number;
  width: number;
}

export interface DiegeticOverlayFrame {
  active: boolean;
  playerX: number;
  playerY: number;
  playerZ: number;
  shieldRatio: number;
  hullRatio: number;
  specialReadyRatio: number;
  overdriveActive: boolean;
  overdriveRatio: number;
  dangerProximity: number;
  bossActive: boolean;
  bossX: number;
  bossZ: number;
  floatingTexts: FloatingTextItem[];
  telegraphs: TelegraphLineItem[];
}

export interface RunStats {
  score: number;
  highScore: number;
  isNewHighScore: boolean;
  wavesCleared: number;
  maxCombo: number;
  accuracy: number;
  enemiesDestroyed: number;
}

