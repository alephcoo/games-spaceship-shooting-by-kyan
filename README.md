# AEGIS // VANGUARD

A browser-based **3D Orbital Arcade Space Shooter** built with **Three.js**, **React**, **TypeScript**, **Tailwind CSS**, and a **100% procedural WebGL shader & Web Audio synthesizer pipeline** — zero external 3D models, textures, or audio files required.

---

## Key Features

- **Procedural 3D PBR Fleet & Shaders**
  - Multi-part compound `THREE.Group` metallic starfighters (`metalness: 0.82+`, `roughness: 0.2`) lit by a procedural `PMREMGenerator` space reflection environment and multi-directional rim lights.
  - Custom GLSL **Volumetric Nebula Backdrop** (domain-warped 5-octave FBM), **3-Layer Parallax Starfield** with Overdrive warp streaking, **Fresnel Hex Shield** with directional impact ripples, and **Diegetic 3D Curved Arc Gauges** around the ship.
  - HDR post-processing pipeline via `EffectComposer` (`HalfFloatType` MSAA render target, selective `UnrealBloomPass`, radial chromatic aberration, dynamic danger vignette, film grain, and `OutputPass`).

- **Easy-to-Play, High-Skill-Ceiling Arcade Mechanics**
  - **Responsive Dual Input:** Smooth pointer/touch follow with velocity-based ship banking and pitch, plus seamless **WASD / Arrow Key** support.
  - **Auto-Fire by Default:** Fires automatically when targets are active (with optional manual-fire override in Pause settings).
  - **EMP Shockwave + Overdrive (`Right-Click` / `Space` / `Double-Tap`):** Unleashes an expanding EMP ring that vaporizes nearby enemy bullets for bonus points, triggers bullet-time slow motion, and supercharges cannons with piercing hyper-bolts.
  - **Bullet Graze System:** Weaving razor-close past enemy projectiles without taking damage awards **GRAZE** score bonuses and shaves time off EMP Overdrive cooldown.
  - **Forgiving Core & Magnetic Loot:** Compact center hitbox indicator (`0.42` radius), regenerating energy shields, hull integrity, and magnetic Energy, Shield, Weapon Tier, and Overdrive pickups.

- **Progressive Wave Director & Multi-Phase Bosses**
  - Distinct enemy archetypes (**Scout**, **Striker**, **Orbiter**, **Charger**) with laser/dash attack telegraphing.
  - **Sector Bosses** every 3 waves (*Valkyrie-IX Corvette*, *Hyperion Dreadnought*, *Omega Archon*) featuring articulated dorsal rail-turrets, `60%` / `25%` phase breaks, radial bullet curtains, and sweeping dual rail-lasers.

- **Zero-Dependency Procedural Web Audio**
  - Synthesized lasers, impacts, crystalline shield deflections, shield recharge hum, multi-stage explosions, EMP bass drop, graze ticks, and an adaptive sci-fi synthwave drone routed through a master `DynamicsCompressorNode`.

---

## Controls

| Action | Primary Input | Alternate Input |
| :--- | :--- | :--- |
| **Pilot Ship** | Mouse Move / Touch Drag | `W A S D` or `Arrow Keys` |
| **Fire Cannons** | Auto-Fire (default ON) | Hold `Left Click` |
| **EMP Shockwave + Overdrive** | `Right Click` or `Spacebar` | `E` / `Q` / `Double-Tap` / HUD Button |
| **Pause / Resume** | `ESC` | `P` |
| **Mute / Unmute Audio** | `M` | Top-Right Audio Button |
| **Quick Restart** | `R` (on Pause / Game Over) | `PLAY AGAIN` Button |

---

## Project Architecture

```text
src/
├── audio/
│   └── ProceduralAudioEngine.ts   # Procedural Web Audio API SFX & adaptive synth drone
├── engine/
│   ├── __tests__/                 # Vitest unit tests (ObjectPool, CollisionSystem, WaveDirector)
│   ├── CollisionSystem.ts         # XZ hitbox, boss beam segment collision & bullet graze detection
│   ├── GameEngine.ts              # Main loop, camera transitions, hit-stop, time dilation & input
│   ├── ObjectPool.ts              # Fixed-capacity zero-allocation swap-remove pool
│   ├── ParticleSystem.ts          # GPU InstancedMesh plasma sparks, shockwave rings & hull debris
│   ├── WaveDirector.ts            # Staggered formations & multi-phase Sector Boss scheduling
│   └── types.ts                   # Shared TypeScript interfaces & HUD snapshot contracts
├── entities/
│   ├── Boss.ts                    # Multi-phase Sector Boss with sweeping dual rail-lasers
│   ├── EnemyTypes.ts              # Pooled Scout, Striker, Orbiter & Charger behaviors
│   ├── Pickups.ts                 # Pooled magnetic Energy, Shield, Weapon & Overdrive crystals
│   ├── PlayerShip.ts              # Ship movement, banking, shield regen & Overdrive state
│   └── Projectiles.ts             # Pooled InstancedMesh player & enemy plasma bolts
├── graphics/
│   ├── PostProcessing.ts          # MSAA HalfFloat EffectComposer + Bloom + Chromatic + OutputPass
│   ├── ProceduralShaders.ts       # Nebula FBM, Starfield, Fresnel Hex Shield & Diegetic Arc GLSL
│   ├── ProceduralShipBuilder.ts   # Multi-part compound THREE.Group PBR ship & asteroid builders
│   └── SceneSetup.ts              # WebGLRenderer, PMREM reflection map, lighting & asteroid belt
├── ui/
│   ├── DiegeticOverlay.tsx        # 60fps 2D Canvas for damage numbers, telegraphs & boss reticle
│   ├── GameOverScreen.tsx         # Run summary (Score, High Score, Waves, Combo, Accuracy, Grazes)
│   ├── HUD.tsx                    # Glassmorphic Score/Combo/Wave, Boss Armor Bar & EMP trigger
│   ├── PauseModal.tsx             # Pause overlay with Audio, Auto-Fire & Visual FX Quality toggles
│   └── TitleOverlay.tsx           # Clean Title Screen over live orbiting 3D starfighter
├── App.tsx
├── index.css
└── main.tsx
```

---

## Getting Started

### Prerequisites
- **Node.js** 20+ and **npm**

### Install & Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

### Verification Commands

```bash
npm run typecheck   # Strict TypeScript check (tsc --noEmit)
npm test            # Run Vitest unit test suite
npm run build       # Production build to dist/
```

---

## License

Released under the [MIT License](LICENSE).

