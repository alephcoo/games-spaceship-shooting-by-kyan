import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CinematicPostShader } from './ProceduralShaders';

/**
 * Post-processing pipeline using a HalfFloat MSAA render target,
 * selective HDR UnrealBloomPass, radial chromatic aberration + grain/vignette ShaderPass,
 * and final ACES Filmic OutputPass.
 */
export class PostProcessing {
  readonly composer: EffectComposer;
  readonly bloomPass: UnrealBloomPass;
  readonly cinematicPass: ShaderPass;
  private readonly renderTarget: THREE.WebGLRenderTarget;
  private maxDpr = 2;
  private bloomScale = 1.0;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    width: number,
    height: number
  ) {
    const w = Math.max(width, 1);
    const h = Math.max(height, 1);
    const pr = Math.min(window.devicePixelRatio || 1, 2);

    this.renderTarget = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: 4,
    });

    this.composer = new EffectComposer(renderer, this.renderTarget);
    this.composer.setPixelRatio(pr);

    const renderPass = new RenderPass(scene, camera);
    this.composer.addPass(renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(w * pr, h * pr),
      0.78, // strength
      0.42, // radius
      0.78 // threshold: keeps hulls sharp while engines/lasers/shields glow
    );
    this.composer.addPass(this.bloomPass);

    this.cinematicPass = new ShaderPass(CinematicPostShader);
    this.composer.addPass(this.cinematicPass);

    const outputPass = new OutputPass();
    this.composer.addPass(outputPass);
    this.composer.setSize(w, h);
  }

  setQuality(quality: 'ultra' | 'balanced', width: number, height: number): void {
    this.maxDpr = quality === 'ultra' ? 2 : 1.25;
    this.bloomScale = quality === 'ultra' ? 1.0 : 0.65;
    this.resize(width, height);
  }

  updateUniforms(
    elapsedTime: number,
    chromaticImpulse: number,
    damageFlash: number,
    overdrive: number,
    lowHull: number
  ): void {
    this.cinematicPass.uniforms.uTime.value = elapsedTime;
    this.cinematicPass.uniforms.uChromatic.value = 0.00055 + chromaticImpulse * 0.0085;
    this.cinematicPass.uniforms.uDamageFlash.value = damageFlash;
    this.cinematicPass.uniforms.uOverdrive.value = overdrive;
    this.cinematicPass.uniforms.uLowHull.value = lowHull;

    this.bloomPass.strength = (0.76 + overdrive * 0.24 + chromaticImpulse * 0.25) * this.bloomScale;
  }

  render(): void {
    this.composer.render();
  }

  resize(width: number, height: number): void {
    const w = Math.max(width, 1);
    const h = Math.max(height, 1);
    const pr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
  }

  dispose(): void {
    this.bloomPass.dispose();
    this.composer.dispose();
    this.renderTarget.dispose();
  }
}

