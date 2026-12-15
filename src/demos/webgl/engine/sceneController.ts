import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  CORE_FRAGMENT_SHADER,
  CORE_VERTEX_SHADER,
  PARTICLE_FRAGMENT_SHADER,
  PARTICLE_VERTEX_SHADER,
  SHADER_THEMES
} from './shaders';
import type { ShaderThemeKey } from './shaders';

export type GeometryPreset = 'icosahedron' | 'torusKnot' | 'octahedron';
export type RenderMode = 'shader' | 'pbr' | 'wireframe';
export type WebglContextStatus = 'running' | 'paused' | 'context-lost' | 'unsupported';

export interface WebglTelemetry {
  fps: number;
  drawCalls: number;
  triangles: number;
  dpr: number;
  width: number;
  height: number;
  status: WebglContextStatus;
}

export interface WebglControllerOptions {
  container: HTMLElement;
  onTelemetry?: (telemetry: WebglTelemetry) => void;
}

const DEFAULT_CAMERA_POS = new THREE.Vector3(0, 1.35, 4.9);
const PARTICLE_COUNT = 1600;

export class WebglSceneController {
  private readonly container: HTMLElement;
  private readonly onTelemetry?: (telemetry: WebglTelemetry) => void;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private controls: OrbitControls | null = null;

  private coreMesh: THREE.Mesh | null = null;
  private outerCageMesh: THREE.LineSegments | null = null;
  private ringPrimary: THREE.Mesh | null = null;
  private ringSecondary: THREE.Mesh | null = null;
  private beaconGroup: THREE.Group | null = null;
  private particles: THREE.Points | null = null;
  private particleMixFactors: Float32Array | null = null;

  private shaderMaterial: THREE.ShaderMaterial | null = null;
  private pbrMaterial: THREE.MeshStandardMaterial | null = null;
  private wireframeMaterial: THREE.MeshBasicMaterial | null = null;
  private particleMaterial: THREE.ShaderMaterial | null = null;

  private resizeObserver: ResizeObserver | null = null;
  private rafId: number | null = null;
  private restoreTimerId: number | null = null;
  private disposed = false;

  private userPaused = false;
  private lifecyclePaused = false;
  private contextLost = false;
  private autoRotate = true;
  private rotationSpeed = 0.55;
  private waveAmp = 0.14;
  private fresnelPower = 2.4;
  private currentTheme: ShaderThemeKey = 'aurora';
  private currentPreset: GeometryPreset = 'icosahedron';
  private currentMode: RenderMode = 'shader';

  private elapsedSec = 0;
  private lastFrameTime = 0;
  private fpsSampleStart = 0;
  private fpsFrameCount = 0;
  private currentFps = 0;
  private currentDpr = 1;
  private canvasWidth = 0;
  private canvasHeight = 0;

  private readonly handleContextLost = (event: Event) => {
    if (this.disposed) return;
    event.preventDefault();
    this.contextLost = true;
    this.stopLoop();
    this.emitTelemetry('context-lost');
  };

  private readonly handleContextRestored = () => {
    if (this.disposed) return;
    this.contextLost = false;
    this.handleResize();
    if (!this.userPaused && !this.lifecyclePaused) {
      this.startLoop();
    } else {
      this.emitTelemetry('paused');
    }
  };

  constructor(options: WebglControllerOptions) {
    this.container = options.container;
    this.onTelemetry = options.onTelemetry;
    this.init();
  }

  private init(): void {
    const rect = this.container.getBoundingClientRect();
    this.canvasWidth = Math.max(Math.floor(rect.width), 300);
    this.canvasHeight = Math.max(Math.floor(rect.height), 260);
    this.currentDpr = Math.min(window.devicePixelRatio || 1, 2);

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
    } catch {
      this.emitTelemetry('unsupported');
      return;
    }

    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.setSize(this.canvasWidth, this.canvasHeight, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
      false
    );

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#060b16', 0.055);

    this.camera = new THREE.PerspectiveCamera(
      45,
      this.canvasWidth / Math.max(this.canvasHeight, 1),
      0.1,
      60
    );
    this.camera.position.copy(DEFAULT_CAMERA_POS);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 9.5;

    this.setupLights();
    this.setupMaterials();
    this.setupObjects();
    this.setupParticles();
    this.setupResizeObserver();

    this.startLoop();
  }

  private setupLights(): void {
    if (!this.scene) return;
    const ambient = new THREE.AmbientLight('#93c5fd', 0.65);
    const keyLight = new THREE.DirectionalLight('#38bdf8', 2.4);
    keyLight.position.set(4, 5, 4);
    const rimLight = new THREE.PointLight('#f59e0b', 1.8, 16);
    rimLight.position.set(-4, -2.5, -3);
    this.scene.add(ambient, keyLight, rimLight);
  }

  private setupMaterials(): void {
    const palette = SHADER_THEMES[this.currentTheme];

    this.shaderMaterial = new THREE.ShaderMaterial({
      vertexShader: CORE_VERTEX_SHADER,
      fragmentShader: CORE_FRAGMENT_SHADER,
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uWaveAmp: { value: this.waveAmp },
        uFresnelPower: { value: this.fresnelPower },
        uColorCore: { value: new THREE.Color(palette.core) },
        uColorRim: { value: new THREE.Color(palette.rim) },
        uColorAccent: { value: new THREE.Color(palette.accent) }
      }
    });

    this.pbrMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.accent),
      emissive: new THREE.Color(palette.core),
      emissiveIntensity: 0.45,
      metalness: 0.82,
      roughness: 0.22
    });

    this.wireframeMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color(palette.rim),
      wireframe: true,
      transparent: true,
      opacity: 0.88
    });
  }

  private createCoreGeometry(preset: GeometryPreset): THREE.BufferGeometry {
    switch (preset) {
      case 'torusKnot':
        return new THREE.TorusKnotGeometry(0.95, 0.3, 160, 28);
      case 'octahedron':
        return new THREE.OctahedronGeometry(1.38, 4);
      case 'icosahedron':
      default:
        return new THREE.IcosahedronGeometry(1.28, 5);
    }
  }

  private getActiveCoreMaterial(): THREE.Material {
    if (this.currentMode === 'pbr' && this.pbrMaterial) {
      return this.pbrMaterial;
    }
    if (this.currentMode === 'wireframe' && this.wireframeMaterial) {
      return this.wireframeMaterial;
    }
    return this.shaderMaterial ?? new THREE.MeshNormalMaterial();
  }

  private setupObjects(): void {
    if (!this.scene) return;
    const palette = SHADER_THEMES[this.currentTheme];

    const coreGeo = this.createCoreGeometry(this.currentPreset);
    this.coreMesh = new THREE.Mesh(coreGeo, this.getActiveCoreMaterial());
    this.scene.add(this.coreMesh);

    const cageBase = new THREE.IcosahedronGeometry(1.88, 1);
    const cageEdges = new THREE.EdgesGeometry(cageBase);
    cageBase.dispose();
    const cageMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(palette.ring),
      transparent: true,
      opacity: 0.24
    });
    this.outerCageMesh = new THREE.LineSegments(cageEdges, cageMat);
    this.scene.add(this.outerCageMesh);

    const ringGeo1 = new THREE.TorusGeometry(2.28, 0.012, 16, 128);
    const ringMat1 = new THREE.MeshBasicMaterial({
      color: new THREE.Color(palette.rim),
      transparent: true,
      opacity: 0.48
    });
    this.ringPrimary = new THREE.Mesh(ringGeo1, ringMat1);
    this.ringPrimary.rotation.x = Math.PI * 0.36;
    this.ringPrimary.rotation.y = Math.PI * 0.14;
    this.scene.add(this.ringPrimary);

    const ringGeo2 = new THREE.TorusGeometry(2.65, 0.008, 12, 128);
    const ringMat2 = new THREE.MeshBasicMaterial({
      color: new THREE.Color(palette.accent),
      transparent: true,
      opacity: 0.32
    });
    this.ringSecondary = new THREE.Mesh(ringGeo2, ringMat2);
    this.ringSecondary.rotation.x = -Math.PI * 0.28;
    this.ringSecondary.rotation.z = Math.PI * 0.22;
    this.scene.add(this.ringSecondary);

    // 轨道信标节点
    this.beaconGroup = new THREE.Group();
    const beaconGeo = new THREE.SphereGeometry(0.055, 16, 16);
    const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(palette.rim) });
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(Math.cos(angle) * 2.28, Math.sin(angle) * 0.9, Math.sin(angle) * 2.28);
      this.beaconGroup.add(beacon);
    }
    this.scene.add(this.beaconGroup);
  }

  private setupParticles(): void {
    if (!this.scene) return;
    const palette = SHADER_THEMES[this.currentTheme];
    const colorA = new THREE.Color(palette.particlePrimary);
    const colorB = new THREE.Color(palette.particleSecondary);

    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const colors = new Float32Array(PARTICLE_COUNT * 3);
    const scales = new Float32Array(PARTICLE_COUNT);
    const mixFactors = new Float32Array(PARTICLE_COUNT);
    const blended = new THREE.Color();

    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const radius = 3.1 + Math.random() * 6.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);

      const i3 = i * 3;
      positions[i3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i3 + 1] = radius * Math.cos(phi) * 0.72;
      positions[i3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

      const mixFactor = Math.random();
      mixFactors[i] = mixFactor;
      blended.copy(colorA).lerp(colorB, mixFactor);
      colors[i3] = blended.r;
      colors[i3 + 1] = blended.g;
      colors[i3 + 2] = blended.b;

      scales[i] = 0.6 + Math.random() * 1.9;
    }

    this.particleMixFactors = mixFactors;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));

    this.particleMaterial = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.currentDpr }
      }
    });

    this.particles = new THREE.Points(geometry, this.particleMaterial);
    this.scene.add(this.particles);
  }

  private setupResizeObserver(): void {
    if (typeof ResizeObserver === 'undefined') return;
    this.resizeObserver = new ResizeObserver(() => {
      this.handleResize();
    });
    this.resizeObserver.observe(this.container);
  }

  public handleResize(): void {
    if (!this.renderer || !this.camera || this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const width = Math.max(Math.floor(rect.width), 280);
    const height = Math.max(Math.floor(rect.height), 240);
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    if (width === this.canvasWidth && height === this.canvasHeight && nextDpr === this.currentDpr) {
      return;
    }

    this.canvasWidth = width;
    this.canvasHeight = height;
    this.currentDpr = nextDpr;

    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.setSize(width, height, false);

    if (this.particleMaterial?.uniforms.uPixelRatio) {
      this.particleMaterial.uniforms.uPixelRatio.value = this.currentDpr;
    }
  }

  private startLoop(): void {
    if (this.disposed || this.rafId !== null || !this.renderer || this.contextLost) return;
    this.lastFrameTime = performance.now();
    this.fpsSampleStart = this.lastFrameTime;
    this.fpsFrameCount = 0;

    const tick = (now: number) => {
      if (this.disposed) return;
      this.rafId = window.requestAnimationFrame(tick);

      const dt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
      this.lastFrameTime = now;
      this.elapsedSec += dt;

      this.updateScene(dt);
      this.controls?.update();

      if (this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }

      this.fpsFrameCount += 1;
      const sampleElapsed = now - this.fpsSampleStart;
      if (sampleElapsed >= 450) {
        this.currentFps = Math.round((this.fpsFrameCount * 1000) / sampleElapsed);
        this.fpsFrameCount = 0;
        this.fpsSampleStart = now;
        this.emitTelemetry('running');
      }
    };

    this.rafId = window.requestAnimationFrame(tick);
    this.emitTelemetry('running');
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private updateScene(dt: number): void {
    if (this.shaderMaterial?.uniforms.uTime) {
      this.shaderMaterial.uniforms.uTime.value = this.elapsedSec;
    }
    if (this.particleMaterial?.uniforms.uTime) {
      this.particleMaterial.uniforms.uTime.value = this.elapsedSec;
    }

    if (this.autoRotate) {
      const spin = dt * this.rotationSpeed;
      if (this.coreMesh) {
        this.coreMesh.rotation.y += spin * 0.72;
        this.coreMesh.rotation.x += spin * 0.28;
      }
      if (this.outerCageMesh) {
        this.outerCageMesh.rotation.y -= spin * 0.35;
        this.outerCageMesh.rotation.z += spin * 0.16;
      }
      if (this.ringPrimary) {
        this.ringPrimary.rotation.z += spin * 0.42;
      }
      if (this.ringSecondary) {
        this.ringSecondary.rotation.y -= spin * 0.3;
      }
      if (this.beaconGroup) {
        this.beaconGroup.rotation.y += spin * 0.52;
      }
      if (this.particles) {
        this.particles.rotation.y += spin * 0.08;
      }
    }
  }

  private emitTelemetry(status: WebglContextStatus): void {
    if (!this.onTelemetry) return;
    const renderInfo = this.renderer?.info.render;
    this.onTelemetry({
      fps: status === 'running' ? this.currentFps : 0,
      drawCalls: renderInfo?.calls ?? 0,
      triangles: renderInfo?.triangles ?? 0,
      dpr: this.currentDpr,
      width: this.canvasWidth,
      height: this.canvasHeight,
      status
    });
  }

  public setGeometryPreset(preset: GeometryPreset): void {
    if (this.disposed || !this.coreMesh || this.currentPreset === preset) return;
    this.currentPreset = preset;
    const oldGeometry = this.coreMesh.geometry;
    this.coreMesh.geometry = this.createCoreGeometry(preset);
    oldGeometry.dispose();
  }

  public setRenderMode(mode: RenderMode): void {
    if (this.disposed || !this.coreMesh || this.currentMode === mode) return;
    this.currentMode = mode;
    this.coreMesh.material = this.getActiveCoreMaterial();
  }

  public setTheme(theme: ShaderThemeKey): void {
    if (this.disposed) return;
    this.currentTheme = theme;
    const palette = SHADER_THEMES[theme];

    if (this.shaderMaterial) {
      if (this.shaderMaterial.uniforms.uColorCore) {
        (this.shaderMaterial.uniforms.uColorCore.value as THREE.Color).set(palette.core);
      }
      if (this.shaderMaterial.uniforms.uColorRim) {
        (this.shaderMaterial.uniforms.uColorRim.value as THREE.Color).set(palette.rim);
      }
      if (this.shaderMaterial.uniforms.uColorAccent) {
        (this.shaderMaterial.uniforms.uColorAccent.value as THREE.Color).set(palette.accent);
      }
    }

    if (this.pbrMaterial) {
      this.pbrMaterial.color.set(palette.accent);
      this.pbrMaterial.emissive.set(palette.core);
    }

    if (this.wireframeMaterial) {
      this.wireframeMaterial.color.set(palette.rim);
    }

    if (this.outerCageMesh) {
      (this.outerCageMesh.material as THREE.LineBasicMaterial).color.set(palette.ring);
    }
    if (this.ringPrimary) {
      (this.ringPrimary.material as THREE.MeshBasicMaterial).color.set(palette.rim);
    }
    if (this.ringSecondary) {
      (this.ringSecondary.material as THREE.MeshBasicMaterial).color.set(palette.accent);
    }
    if (this.beaconGroup) {
      const firstBeacon = this.beaconGroup.children[0] as THREE.Mesh | undefined;
      if (firstBeacon) {
        (firstBeacon.material as THREE.MeshBasicMaterial).color.set(palette.rim);
      }
    }

    if (this.particles && this.particleMixFactors) {
      const colorAttr = this.particles.geometry.getAttribute('aColor');
      if (colorAttr instanceof THREE.BufferAttribute) {
        const colorA = new THREE.Color(palette.particlePrimary);
        const colorB = new THREE.Color(palette.particleSecondary);
        const blended = new THREE.Color();
        const array = colorAttr.array as Float32Array;
        const count = this.particleMixFactors.length;
        for (let i = 0; i < count; i += 1) {
          const i3 = i * 3;
          blended.copy(colorA).lerp(colorB, this.particleMixFactors[i] ?? 0);
          array[i3] = blended.r;
          array[i3 + 1] = blended.g;
          array[i3 + 2] = blended.b;
        }
        colorAttr.needsUpdate = true;
      }
    }
  }

  public setWaveAmp(value: number): void {
    if (this.disposed) return;
    this.waveAmp = value;
    if (this.shaderMaterial?.uniforms.uWaveAmp) {
      this.shaderMaterial.uniforms.uWaveAmp.value = value;
    }
  }

  public setFresnelPower(value: number): void {
    if (this.disposed) return;
    this.fresnelPower = value;
    if (this.shaderMaterial?.uniforms.uFresnelPower) {
      this.shaderMaterial.uniforms.uFresnelPower.value = value;
    }
  }

  public setRotationSpeed(value: number): void {
    if (this.disposed) return;
    this.rotationSpeed = value;
  }

  public setAutoRotate(enabled: boolean): void {
    if (this.disposed) return;
    this.autoRotate = enabled;
  }

  public resetCamera(): void {
    if (this.disposed || !this.camera || !this.controls) return;
    this.camera.position.copy(DEFAULT_CAMERA_POS);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  public setUserPaused(paused: boolean): void {
    if (this.disposed) return;
    this.userPaused = paused;
    if (paused) {
      this.stopLoop();
      this.emitTelemetry('paused');
    } else if (!this.lifecyclePaused && !this.contextLost) {
      this.startLoop();
    }
  }

  public setLifecyclePaused(paused: boolean): void {
    if (this.disposed) return;
    this.lifecyclePaused = paused;
    if (paused) {
      this.stopLoop();
      if (!this.contextLost) {
        this.emitTelemetry('paused');
      }
    } else if (!this.userPaused && !this.contextLost) {
      this.handleResize();
      this.startLoop();
    }
  }

  public simulateContextLoss(): void {
    if (!this.renderer || this.contextLost || this.disposed) return;
    this.renderer.forceContextLoss();
    if (this.restoreTimerId !== null) {
      window.clearTimeout(this.restoreTimerId);
    }
    this.restoreTimerId = window.setTimeout(() => {
      this.restoreTimerId = null;
      if (!this.disposed && this.renderer) {
        this.renderer.forceContextRestore();
      }
    }, 1600);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopLoop();

    if (this.restoreTimerId !== null) {
      window.clearTimeout(this.restoreTimerId);
      this.restoreTimerId = null;
    }

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.controls?.dispose();
    this.controls = null;

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();

    this.scene?.traverse((obj) => {
      if ('geometry' in obj && obj.geometry instanceof THREE.BufferGeometry) {
        if (!disposedGeos.has(obj.geometry)) {
          obj.geometry.dispose();
          disposedGeos.add(obj.geometry);
        }
      }
      if ('material' in obj && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((mat) => {
          if (mat instanceof THREE.Material && !disposedMats.has(mat)) {
            mat.dispose();
            disposedMats.add(mat);
          }
        });
      }
    });

    [this.shaderMaterial, this.pbrMaterial, this.wireframeMaterial, this.particleMaterial].forEach(
      (mat) => {
        if (mat && !disposedMats.has(mat)) {
          mat.dispose();
          disposedMats.add(mat);
        }
      }
    );

    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
      this.renderer.domElement.removeEventListener(
        'webglcontextrestored',
        this.handleContextRestored
      );
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }

    this.coreMesh = null;
    this.outerCageMesh = null;
    this.ringPrimary = null;
    this.ringSecondary = null;
    this.beaconGroup = null;
    this.particles = null;
    this.particleMixFactors = null;
    this.shaderMaterial = null;
    this.pbrMaterial = null;
    this.wireframeMaterial = null;
    this.particleMaterial = null;
    this.scene = null;
    this.camera = null;
  }
}
