import * as THREE from 'three';
import { createNebulaMaterial, createStarfieldMaterial } from './ProceduralShaders';
import { buildAsteroidGeometry } from './ProceduralShipBuilder';

interface AsteroidItem {
  mesh: THREE.Mesh;
  speed: number;
  rotSpeedX: number;
  rotSpeedY: number;
  rotSpeedZ: number;
  baseX: number;
}

/**
 * Sets up the Three.js scene, PBR procedural space reflection environment,
 * multi-directional rim lighting, volumetric nebula shader backdrop,
 * 3-layer parallax starfield, and drifting asteroid debris field.
 */
export class SceneSetup {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;

  private readonly nebulaMesh: THREE.Mesh;
  private readonly nebulaMat: THREE.ShaderMaterial;
  private readonly starPoints: THREE.Points;
  private readonly starMat: THREE.ShaderMaterial;
  private readonly asteroids: AsteroidItem[] = [];
  private readonly asteroidGeos: THREE.BufferGeometry[] = [];
  private asteroidMat: THREE.MeshStandardMaterial | null = null;
  private readonly envRT: THREE.WebGLRenderTarget;

  private scrollDistance = 0;
  private maxDpr = 2;

  constructor(container: HTMLElement) {
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x02040a);
    this.scene.fog = new THREE.FogExp2(0x030614, 0.0045);

    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.5, 320);
    this.camera.position.set(0, 31, 14.5);
    this.camera.lookAt(0, 0, -2.5);

    // Procedural PMREM environment so high-metalness PBR hulls catch rich space reflections
    this.envRT = this.buildProceduralEnvironment();
    this.scene.environment = this.envRT.texture;

    // Multi-directional + rim lighting for sculpted ship silhouettes
    const hemi = new THREE.HemisphereLight(0x7dd3fc, 0x1e1b4b, 0.72);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 2.4);
    keyLight.position.set(16, 28, 12);
    this.scene.add(keyLight);

    const rimCyan = new THREE.DirectionalLight(0x22d3ee, 1.9);
    rimCyan.position.set(-22, 10, -18);
    this.scene.add(rimCyan);

    const bounceMagenta = new THREE.DirectionalLight(0xe879f9, 1.05);
    bounceMagenta.position.set(8, -14, -10);
    this.scene.add(bounceMagenta);

    // Volumetric procedural nebula backdrop plane positioned deep below combat arena
    this.nebulaMat = createNebulaMaterial();
    const nebulaGeo = new THREE.PlaneGeometry(340, 260, 1, 1);
    this.nebulaMesh = new THREE.Mesh(nebulaGeo, this.nebulaMat);
    this.nebulaMesh.rotation.x = -Math.PI / 2 + 0.34;
    this.nebulaMesh.position.set(0, -68, -28);
    this.scene.add(this.nebulaMesh);

    // Multi-layered parallax starfield
    const { points, material } = this.createParallaxStarfield(1800);
    this.starPoints = points;
    this.starMat = material;
    this.scene.add(this.starPoints);

    // Drifting rim-lit asteroid belt below combat plane
    this.createAsteroidField(28);
  }

  private buildProceduralEnvironment(): THREE.WebGLRenderTarget {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x050918);

    const panelGeo = new THREE.PlaneGeometry(14, 14);
    const makePanel = (color: number, intensity: number, pos: [number, number, number]) => {
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
        side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(panelGeo, mat);
      m.position.set(...pos);
      m.lookAt(0, 0, 0);
      envScene.add(m);
    };

    makePanel(0xbae6fd, 2.8, [12, 18, 10]);
    makePanel(0x22d3ee, 2.4, [-16, 8, -12]);
    makePanel(0xc084fc, 1.8, [6, -12, -16]);
    makePanel(0x1e3a8a, 1.4, [0, 14, -18]);

    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    panelGeo.dispose();
    return rt;
  }

  private createParallaxStarfield(count: number): {
    points: THREE.Points;
    material: THREE.ShaderMaterial;
  } {
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const colors = new Float32Array(count * 3);

    const palette = [
      new THREE.Color(0xe0f2fe),
      new THREE.Color(0x7dd3fc),
      new THREE.Color(0xfef08a),
      new THREE.Color(0xe9d5ff),
      new THREE.Color(0xffffff),
    ];

    for (let i = 0; i < count; i++) {
      const tier = i % 3; // 0 = far/slow, 1 = mid, 2 = near/fast
      const y = tier === 0 ? -48 - Math.random() * 14 : tier === 1 ? -26 - Math.random() * 16 : -6 - Math.random() * 14;
      const x = (Math.random() - 0.5) * 185;
      const z = Math.random() * 180 - 120;

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      speeds[i] = tier === 0 ? 0.35 : tier === 1 ? 0.95 : 2.1;
      sizes[i] = (tier === 0 ? 1.1 : tier === 1 ? 1.7 : 2.5) * (0.75 + Math.random() * 0.65);
      phases[i] = Math.random() * Math.PI * 2;

      const c = palette[Math.floor(Math.random() * palette.length)];
      const brightness = tier === 0 ? 0.6 : tier === 1 ? 0.88 : 1.15;
      colors[i * 3] = c.r * brightness;
      colors[i * 3 + 1] = c.g * brightness;
      colors[i * 3 + 2] = c.b * brightness;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    const material = createStarfieldMaterial();
    const points = new THREE.Points(geo, material);
    points.frustumCulled = false;
    return { points, material };
  }

  private createAsteroidField(count: number): void {
    const geos = [0, 1, 2, 3].map((seed) => buildAsteroidGeometry(seed * 7.13));
    this.asteroidGeos.push(...geos);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.45,
      roughness: 0.72,
      flatShading: true,
    });
    this.asteroidMat = mat;

    for (let i = 0; i < count; i++) {
      const geo = geos[i % geos.length];
      const mesh = new THREE.Mesh(geo, mat);
      const scale = 0.65 + Math.random() * 2.1;
      mesh.scale.set(scale, scale * (0.8 + Math.random() * 0.4), scale);

      const baseX = (Math.random() - 0.5) * 68;
      const y = -6.5 - Math.random() * 22;
      const z = Math.random() * 110 - 75;
      mesh.position.set(baseX, y, z);

      this.scene.add(mesh);
      this.asteroids.push({
        mesh,
        speed: 4.5 + Math.random() * 6.5,
        rotSpeedX: (Math.random() - 0.5) * 0.7,
        rotSpeedY: (Math.random() - 0.5) * 0.8,
        rotSpeedZ: (Math.random() - 0.5) * 0.6,
        baseX,
      });
    }
  }

  updateBackground(
    dt: number,
    elapsedTime: number,
    overdriveFactor: number,
    bossFactor: number
  ): void {
    const baseSpeed = 12 + overdriveFactor * 22;
    this.scrollDistance += dt * baseSpeed;

    this.nebulaMat.uniforms.uTime.value = elapsedTime;
    this.nebulaMat.uniforms.uScroll.value = this.scrollDistance;
    this.nebulaMat.uniforms.uCamOffset.value.set(
      this.camera.position.x,
      this.camera.position.z
    );
    this.nebulaMat.uniforms.uOverdrive.value = overdriveFactor;
    this.nebulaMat.uniforms.uBossFactor.value = bossFactor;

    this.starMat.uniforms.uTime.value = elapsedTime;
    this.starMat.uniforms.uScroll.value = this.scrollDistance * 1.1;
    this.starMat.uniforms.uOverdrive.value = overdriveFactor;

    const asteroidSpeedMult = 1 + overdriveFactor * 1.8;
    for (let i = 0; i < this.asteroids.length; i++) {
      const a = this.asteroids[i];
      a.mesh.position.z += a.speed * asteroidSpeedMult * dt;
      a.mesh.rotation.x += a.rotSpeedX * dt;
      a.mesh.rotation.y += a.rotSpeedY * dt;
      a.mesh.rotation.z += a.rotSpeedZ * dt;

      if (a.mesh.position.z > 36) {
        a.mesh.position.z = -78 - Math.random() * 18;
        a.mesh.position.x = (Math.random() - 0.5) * 70;
      }
    }
  }

  setMaxDpr(maxDpr: number, width: number, height: number): void {
    this.maxDpr = maxDpr;
    this.resize(width, height);
  }

  resize(width: number, height: number): void {
    const w = Math.max(width, 1);
    const h = Math.max(height, 1);
    const pr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.starMat.uniforms.uPixelRatio.value = pr;
  }

  dispose(): void {
    this.envRT.dispose();
    this.nebulaMat.dispose();
    this.nebulaMesh.geometry.dispose();
    this.starMat.dispose();
    this.starPoints.geometry.dispose();
    for (const geo of this.asteroidGeos) geo.dispose();
    this.asteroidMat?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}

