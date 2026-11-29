import * as THREE from 'three';

/**
 * Volumetric-style procedural deep-space nebula fragment shader with multi-octave
 * domain-warped FBM clouds, subtle twinkling background stars, and warp reaction.
 */
export function createNebulaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uCamOffset: { value: new THREE.Vector2(0, 0) },
      uOverdrive: { value: 0 },
      uBossFactor: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;

      uniform float uTime;
      uniform float uScroll;
      uniform vec2 uCamOffset;
      uniform float uOverdrive;
      uniform float uBossFactor;

      float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float val = 0.0;
        float amp = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          val += amp * noise(p);
          p = rot * p * 2.03;
          amp *= 0.5;
        }
        return val;
      }

      void main() {
        vec2 uv = vUv * 2.0 - 1.0;
        uv.x *= 1.55;

        // Parallax camera & forward scroll drift
        vec2 p = uv * 1.45 + uCamOffset * 0.08 + vec2(0.0, -uScroll * 0.012);

        // Domain-warped FBM for volumetric swirling gas filaments
        vec2 q = vec2(
          fbm(p + vec2(0.0, uTime * 0.015)),
          fbm(p + vec2(5.2, 1.3 - uTime * 0.012))
        );
        vec2 r = vec2(
          fbm(p + 3.2 * q + vec2(1.7, 9.2) + 0.018 * uTime),
          fbm(p + 3.2 * q + vec2(8.3, 2.8) - 0.014 * uTime)
        );
        float f = fbm(p + 2.4 * r);
        float density = smoothstep(0.18, 0.92, f);

        // Deep space base palette
        vec3 deepVoid = vec3(0.010, 0.018, 0.045);
        vec3 cosmicIndigo = vec3(0.045, 0.085, 0.22);
        vec3 astralCyan = vec3(0.04, 0.34, 0.52);
        vec3 nebulaViolet = vec3(0.28, 0.07, 0.36);
        vec3 bossCrimson = vec3(0.45, 0.06, 0.16);

        vec3 cloud = mix(deepVoid, cosmicIndigo, clamp(f * 1.35, 0.0, 1.0));
        cloud = mix(cloud, astralCyan, smoothstep(0.35, 0.85, q.x) * density * 0.72);

        vec3 secondaryAccent = mix(nebulaViolet, bossCrimson, uBossFactor * 0.65);
        cloud = mix(cloud, secondaryAccent, smoothstep(0.38, 0.88, r.y) * density * 0.62);

        // Bright ionized ridge cores
        float ridge = pow(max(0.0, 1.0 - abs(q.y - r.x) * 2.6), 3.0) * density;
        vec3 ridgeColor = mix(vec3(0.22, 0.78, 0.96), vec3(0.95, 0.45, 0.75), uBossFactor * 0.5);
        cloud += ridgeColor * ridge * (0.28 + uOverdrive * 0.35);

        // Micro-star dust embedded deep inside the nebula
        vec2 starGrid = floor((uv + vec2(0.0, -uScroll * 0.008)) * 120.0);
        vec2 starLocal = fract((uv + vec2(0.0, -uScroll * 0.008)) * 120.0) - 0.5;
        float starRnd = hash(starGrid);
        if (starRnd > 0.972) {
          float d = length(starLocal);
          float twinkle = 0.65 + 0.35 * sin(uTime * 3.0 + starRnd * 62.8);
          float starGlow = smoothstep(0.26, 0.0, d) * twinkle;
          cloud += vec3(0.65, 0.86, 1.0) * starGlow * 0.55;
        }

        // Subtle atmospheric edge fade so sky feels boundless
        float vignette = smoothstep(2.1, 0.3, length(uv));
        cloud *= (0.65 + 0.35 * vignette);

        gl_FragColor = vec4(cloud, 1.0);
      }
    `,
    depthWrite: false,
  });
}

/**
 * Multi-layered GPU-animated parallax starfield that stretches into warp streaks during overdrive.
 */
export function createStarfieldMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uOverdrive: { value: 0 },
      uDepthSpan: { value: 180.0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aSpeed;
      attribute float aSize;
      attribute float aPhase;
      attribute vec3 aColor;

      uniform float uTime;
      uniform float uScroll;
      uniform float uOverdrive;
      uniform float uDepthSpan;
      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vAlpha;
      varying float vStretch;

      void main() {
        vec3 pos = position;
        float speedFactor = aSpeed * (1.0 + uOverdrive * 1.45);
        // Wrap smoothly along Z from -120 to +60
        float shiftedZ = mod(pos.z + 120.0 + uScroll * speedFactor, uDepthSpan) - 120.0;
        pos.z = shiftedZ;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float twinkle = 0.72 + 0.28 * sin(uTime * 2.6 + aPhase);
        vColor = aColor;
        vAlpha = twinkle;
        vStretch = uOverdrive * aSpeed;

        float distScale = 240.0 / max(10.0, -mvPosition.z);
        gl_PointSize = clamp(aSize * distScale * uPixelRatio * (1.0 + uOverdrive * 1.15), 1.5, 22.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision mediump float;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vStretch;

      void main() {
        vec2 coord = gl_PointCoord - 0.5;
        // Compress horizontally when overdrive stretches stars vertically into warp streaks
        float xScale = 1.0 + clamp(vStretch * 1.8, 0.0, 2.4);
        vec2 scaled = vec2(coord.x * xScale, coord.y);
        float d = length(scaled);
        if (d > 0.5) discard;

        float core = smoothstep(0.5, 0.04, d);
        float hot = smoothstep(0.18, 0.0, d);
        vec3 col = vColor * (core * 1.15 + hot * 0.9);
        gl_FragColor = vec4(col, core * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Fresnel + hexagonal energy shield shader with directional impact ripples.
 */
export function createShieldMaterial(baseColor = 0x22d3ee): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(baseColor) },
      uIntensity: { value: 0.05 },
      uHitDir: { value: new THREE.Vector3(0, 0, -1) },
      uHitStrength: { value: 0.0 },
      uHitAge: { value: 10.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vLocalPos = normalize(position);
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform vec3 uHitDir;
      uniform float uHitStrength;
      uniform float uHitAge;

      // Procedural tri-planar hex lattice approximation
      float hexPattern(vec3 p) {
        vec3 q = p * 9.5;
        float g1 = abs(sin(q.x + q.y * 0.577) * sin(q.z - q.y * 0.577));
        float g2 = abs(sin(q.y * 1.15 + uTime * 1.2));
        return smoothstep(0.18, 0.02, min(g1, g2 * 0.45 + g1 * 0.55));
      }

      void main() {
        float fresnel = pow(1.0 - max(0.0, dot(normalize(vNormalW), normalize(vViewDir))), 2.6);
        float hex = hexPattern(vLocalPos);

        // Directional impact shockwave across the shield sphere
        float hitAlign = max(0.0, dot(normalize(vLocalPos), normalize(uHitDir)));
        float hitDist = acos(clamp(hitAlign, -1.0, 1.0));
        float ringPos = uHitAge * 6.5;
        float ring = exp(-abs(hitDist - ringPos) * 5.0) * exp(-uHitAge * 3.2) * uHitStrength;
        float spot = pow(hitAlign, 6.0) * exp(-uHitAge * 4.5) * uHitStrength;

        float alpha = fresnel * (uIntensity + hex * uIntensity * 0.65) + (ring * (0.45 + hex * 0.8) + spot * 0.75);
        alpha = clamp(alpha, 0.0, 0.95);
        if (alpha < 0.01) discard;

        vec3 col = uColor * (1.2 + ring * 2.2 + spot * 1.8) + vec3(0.6, 0.95, 1.0) * (ring * 0.8);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Diegetic 3D curved arc gauges rendered beneath the player ship:
 * - Left curved arc: Shield integrity (cyan -> amber/red pulse when depleted)
 * - Right curved arc: EMP Overdrive / Special readiness (gold charging -> glowing cyan-gold ready)
 */
export function createDiegeticArcMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uShield: { value: 1.0 },
      uHull: { value: 1.0 },
      uSpecial: { value: 1.0 },
      uOverdriveActive: { value: 0.0 },
      uShieldRecharging: { value: 0.0 },
      uVisible: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;

      uniform float uTime;
      uniform float uShield;
      uniform float uHull;
      uniform float uSpecial;
      uniform float uOverdriveActive;
      uniform float uShieldRecharging;
      uniform float uVisible;

      const float PI = 3.14159265;

      float arcMask(float dist, float radius, float halfThick) {
        return smoothstep(halfThick + 0.008, halfThick - 0.004, abs(dist - radius));
      }

      void main() {
        if (uVisible < 0.01) discard;

        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        // Angle: 0 = right (+X), PI = left (-X), +PI/2 = up (-Z forward)
        float angle = atan(p.y, p.x);

        vec3 col = vec3(0.0);
        float alpha = 0.0;

        // Subtle inner tactical ring
        float innerRing = arcMask(r, 0.56, 0.005);
        col += vec3(0.18, 0.65, 0.95) * innerRing * 0.22;
        alpha += innerRing * 0.22;

        // LEFT ARC (Shield): centered on PI (left), spanning +-64 deg
        float leftAngleDist = abs(abs(angle) - PI);
        float span = 1.12; // ~64 degrees half-span
        if (leftAngleDist < span) {
          float arcTrack = arcMask(r, 0.78, 0.018);
          float progress = clamp((p.y / 0.78) * 0.55 + 0.5, 0.0, 1.0);

          // Track background
          col += vec3(0.08, 0.22, 0.35) * arcTrack * 0.28;
          alpha += arcTrack * 0.28;

          if (progress <= uShield + 0.005) {
            float rechargePulse = uShieldRecharging > 0.5 ? (0.85 + 0.35 * sin(uTime * 10.0)) : 1.0;
            vec3 shieldCol = mix(vec3(1.0, 0.35, 0.25), vec3(0.15, 0.92, 1.0), smoothstep(0.0, 0.45, uShield));
            col += shieldCol * arcTrack * 1.45 * rechargePulse;
            alpha += arcTrack * 0.85;
          }
        }

        // RIGHT ARC (Special / Overdrive): centered on 0 (right), spanning +-64 deg
        float rightAngleDist = abs(angle);
        if (rightAngleDist < span) {
          float arcTrack = arcMask(r, 0.78, 0.018);
          float progress = clamp((p.y / 0.78) * 0.55 + 0.5, 0.0, 1.0);

          col += vec3(0.28, 0.2, 0.08) * arcTrack * 0.28;
          alpha += arcTrack * 0.28;

          if (progress <= uSpecial + 0.005) {
            bool ready = uSpecial >= 0.995;
            float readyPulse = ready ? (1.15 + 0.35 * sin(uTime * 6.5)) : 1.0;
            vec3 specCol = uOverdriveActive > 0.5
              ? vec3(0.4, 1.0, 0.95)
              : (ready ? vec3(1.0, 0.85, 0.28) : vec3(0.95, 0.58, 0.18));
            col += specCol * arcTrack * 1.45 * readyPulse;
            alpha += arcTrack * 0.85;
          }
        }

        alpha *= uVisible;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Post-processing shader combining radial chromatic aberration on impacts,
 * subtle film grain, overdrive warp tint, and dynamic danger vignette.
 */
export const CinematicPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uChromatic: { value: 0.00055 },
    uDamageFlash: { value: 0.0 },
    uOverdrive: { value: 0.0 },
    uLowHull: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uChromatic;
    uniform float uDamageFlash;
    uniform float uOverdrive;
    uniform float uLowHull;

    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      vec2 dir = dist > 0.0001 ? centered / dist : vec2(0.0);

      // Radial chromatic aberration (stronger toward screen corners and during impacts)
      float offset = uChromatic * (0.4 + dist * 1.8) + uOverdrive * 0.0012 * dist;
      float r = texture2D(tDiffuse, vUv + dir * offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir * offset).b;
      vec3 color = vec3(r, g, b);

      // Overdrive subtle cyan radial edge energy
      float edgeMask = smoothstep(0.32, 0.85, dist);
      if (uOverdrive > 0.01) {
        float streak = sin(atan(centered.y, centered.x) * 28.0 + uTime * 14.0) * 0.5 + 0.5;
        color += vec3(0.06, 0.35, 0.48) * edgeMask * uOverdrive * (0.28 + 0.24 * streak);
      }

      // Vignette + damage / low hull edge pulse
      float vignette = smoothstep(0.95, 0.32, dist);
      color *= mix(0.62, 1.0, vignette);

      float dangerPulse = uLowHull * (0.35 + 0.35 * sin(uTime * 5.2));
      float redOverlay = max(uDamageFlash, dangerPulse);
      if (redOverlay > 0.005) {
        color = mix(color, vec3(0.88, 0.08, 0.14), edgeMask * redOverlay * 0.42);
      }

      // Subtle anti-banding film grain
      float grain = (rand(vUv * 512.0 + fract(uTime * 17.3)) - 0.5) * 0.016;
      color += grain;

      gl_FragColor = vec4(max(color, 0.0), 1.0);
    }
  `,
};

