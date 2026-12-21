import { N8AOPostPass } from 'n8ao';
import { BlendFunction, BloomEffect, EffectPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import {
  Color, DepthTexture, HalfFloatType, PerspectiveCamera, Scene, UnsignedIntType, Vector2, WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { Accumulator } from './accumulation';

/** Tampilan per adegan yang bisa berubah halus saat skala berubah. */
export interface Look {
  aoRadius: number;
  aoIntensity: number;
  bloom: number;
  exposure: number;
  /** Jari-jari bukaan lensa dalam satuan dunia; 0 = semua tajam. */
  aperture: number;
}

/**
 * Urutan gambar: adegan (HDR, MSAA) -> oklusi ambien -> akumulasi -> bloom, tone mapping, vignette.
 */
export class Pipeline {
  readonly accumulator: Accumulator;
  private readonly renderer: WebGLRenderer;
  private readonly sceneTarget: WebGLRenderTarget;
  private readonly shadedTarget: WebGLRenderTarget;
  private readonly occlusion: N8AOPostPass;
  private readonly bloom: BloomEffect;
  private readonly finish: EffectPass;

  constructor(renderer: WebGLRenderer, samples: number) {
    this.renderer = renderer;
    this.accumulator = new Accumulator(renderer);
    const depthTexture = new DepthTexture(1, 1, UnsignedIntType);
    this.sceneTarget = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples, depthTexture });
    this.shadedTarget = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });

    const camera = new PerspectiveCamera();
    this.occlusion = new N8AOPostPass(new Scene(), camera, 1, 1);
    // Sampel sedikit sudah cukup: saat kamera diam, derau tersisa dirata-ratakan oleh akumulasi.
    this.occlusion.setQualityMode('Performance');
    this.occlusion.configuration.halfRes = true;
    this.occlusion.configuration.transparencyAware = false;
    this.occlusion.configuration.distanceFalloff = 1;
    this.occlusion.configuration.color = new Color(0, 0, 0);
    this.occlusion.setDepthTexture(depthTexture);

    this.bloom = new BloomEffect({ intensity: 0.5, luminanceThreshold: 1, luminanceSmoothing: 0.35, mipmapBlur: true, radius: 0.72, levels: 7 });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    const vignette = new VignetteEffect({ offset: 0.32, darkness: 0.52, blendFunction: BlendFunction.NORMAL });
    this.finish = new EffectPass(camera, this.bloom, tone, vignette);
    this.finish.dithering = true;
    this.finish.renderToScreen = true;
    this.finish.setRenderer(renderer);
    this.finish.initialize(renderer, false, HalfFloatType);
  }

  setStage(scene: Scene, camera: PerspectiveCamera): void {
    this.occlusion.scene = scene;
    this.occlusion.camera = camera;
  }

  setSize(width: number, height: number): void {
    this.sceneTarget.setSize(width, height);
    this.shadedTarget.setSize(width, height);
    this.occlusion.setSize(width, height);
    this.accumulator.setSize(width, height);
    this.finish.setSize(width, height);
  }

  beginDissolve(): void {
    this.accumulator.beginDissolve(this.renderer, this.shadedTarget.texture);
  }

  /** `accumulate` salah saat kamera bergerak: riwayat dilewati sehingga bingkainya lebih murah. */
  render(scene: Scene, camera: PerspectiveCamera, look: Look, accumulate: boolean, minimumWeight: number, dt: number): void {
    const { renderer, occlusion } = this;
    occlusion.configuration.aoRadius = look.aoRadius;
    occlusion.configuration.intensity = look.aoIntensity;
    this.bloom.intensity = look.bloom;
    renderer.toneMappingExposure = look.exposure;

    renderer.setRenderTarget(this.sceneTarget);
    renderer.clear();
    renderer.render(scene, camera);
    occlusion.render(renderer, this.sceneTarget, this.shadedTarget, dt);
    const { accumulator } = this;
    const image = accumulate || accumulator.dissolving
      ? accumulator.blend(renderer, this.shadedTarget.texture, minimumWeight, dt)
      : this.shadedTarget;
    this.finish.render(renderer, image, null, dt);
  }

  get size(): Vector2 {
    return new Vector2(this.sceneTarget.width, this.sceneTarget.height);
  }
}
