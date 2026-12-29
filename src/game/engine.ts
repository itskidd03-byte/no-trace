import * as THREE from 'three';
import type { GameSettings, WeatherKind } from './types';
import type { LampDef } from './worldkit';
import { glowTexture, snowTexture } from './textures';

const SKY_VERT = `
varying vec3 vWorldPosition;
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPosition.xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SKY_FRAG = `
uniform vec3 topColor;
uniform vec3 bottomColor;
uniform float exponent;
varying vec3 vWorldPosition;
void main() {
  float h = normalize(vWorldPosition).y;
  float f = pow(max(h, 0.0), exponent);
  vec3 col = mix(bottomColor, topColor, f);
  gl_FragColor = vec4(col, 1.0);
}`;

type Phase = 'night' | 'dawn' | 'day' | 'dusk';

function lerpColor(a: THREE.Color, b: THREE.Color, t: number): THREE.Color {
  return a.clone().lerp(b, Math.max(0, Math.min(1, t)));
}

export class Engine {
  container: HTMLElement;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  settings: GameSettings;
  keys = new Set<string>();
  touchMove = { x: 0, y: 0 };
  touchSprint = false;
  lookDx = 0; lookDy = 0;
  onKey: ((e: KeyboardEvent) => void) | null = null;
  /** Mouse buttons on the game canvas: 0 = left, 2 = right. */
  onMouse: ((button: number, down: boolean) => void) | null = null;
  onPointerLock: ((locked: boolean) => void) | null = null;
  pointerLockWanted = false;
  isTouch: boolean;
  fps = 60;
  time = 0;
  /** Adaptive resolution multiplier (0.55–1). Lowers itself when frames are slow. */
  renderScale = 1;
  autoQuality = true;
  private basePR = 1;
  private perfAccum = 0; private perfFrames = 0; private slowT = 0; private fastT = 0; private lastPerfNow = 0;
  private shadowT = 0;
  private halos: THREE.Points | null = null;
  private haloMat: THREE.PointsMaterial | null = null;
  private nightMats: { mat: THREE.MeshStandardMaterial; day: number; night: number }[] = [];
  private roadMats: THREE.MeshStandardMaterial[] = [];
  private puddleMat: THREE.MeshStandardMaterial | null = null;
  private puddleMesh: THREE.Object3D | null = null;
  private splash: THREE.Points | null = null;
  private splashT = 0;

  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private ambient: THREE.AmbientLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private skyGroup: THREE.Group;
  private stars: THREE.Points;
  private starsMat: THREE.PointsMaterial;
  private sunDisc: THREE.Mesh;
  private moonDisc: THREE.Mesh;
  private rain: THREE.Points;
  private rainMat: THREE.PointsMaterial;
  private hemiBase = 0.75;
  private clouds: THREE.Mesh[] = [];
  private envScene: THREE.Scene;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private pool: THREE.PointLight[] = [];
  private lampList: LampDef[] = [];
  private lampTimer = 0;
  private focus = new THREE.Vector3();
  private lampScale = 1;
  private mode: 'world' | 'interior' = 'world';
  private weather: WeatherKind = 'clear';
  private phase: Phase = 'day';
  private envTimer = 0;
  private frameSamples = 0;
  private frameAccum = 0;
  private resizeHandler = (): void => this.resize();
  private lightningTimer = 0;
  private lightningFlash = 0;
  private cloudGroup = new THREE.Group();
  private moonGlow: THREE.Sprite;
  private sunBase = 0;
  private ambientBase = 0.24;
  private fxRoot: HTMLDivElement | null = null;
  private fxTint: HTMLDivElement | null = null;
  private fxGrain: HTMLDivElement | null = null;
  private fxVignette: HTMLDivElement | null = null;
  private grainUrl = '';

  constructor(container: HTMLElement, settings: GameSettings) {
    this.container = container;
    this.settings = settings;
    this.isTouch = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    this.renderer = new THREE.WebGLRenderer({ antialias: settings.quality !== 'low', powerPreference: 'high-performance', alpha: false, stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.id = 'game-canvas';
    this.renderer.domElement.tabIndex = 0;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1200);
    this.camera.position.set(40, 30, 70);

    // Lights
    this.hemi = new THREE.HemisphereLight(0xa8c8ea, 0x4a4338, 0.75);
    this.scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0x36404f, 0.35);
    this.scene.add(this.ambient);
    this.sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 190;
    const ext = 46;
    this.sun.shadow.camera.left = -ext; this.sun.shadow.camera.right = ext; this.sun.shadow.camera.top = ext; this.sun.shadow.camera.bottom = -ext;
    this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.035;
    this.scene.add(this.sun); this.scene.add(this.sun.target);

    // Sky dome + celestial bodies + stars
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { topColor: { value: new THREE.Color(0x3f78bd) }, bottomColor: { value: new THREE.Color(0xbcd7ea) }, exponent: { value: 0.72 } },
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.skyGroup = new THREE.Group();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(520, 24, 14), this.skyMat);
    this.sky.frustumCulled = false;
    this.skyGroup.add(this.sky);
    this.sunDisc = new THREE.Mesh(new THREE.SphereGeometry(15, 14, 10), new THREE.MeshBasicMaterial({ color: 0xfff2cf, fog: false }));
    this.moonDisc = new THREE.Mesh(new THREE.SphereGeometry(10, 14, 10), new THREE.MeshBasicMaterial({ color: 0xdfe8ff, fog: false }));
    this.skyGroup.add(this.sunDisc, this.moonDisc);
    // Soft glow sprite around the moon (gives the night sky a light source to read against)
    this.moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xbcd2ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.moonGlow.scale.set(86, 86, 1);
    this.moonGlow.position.set(310, 250, 220);
    this.moonGlow.visible = false;
    this.skyGroup.add(this.moonGlow);
    const starGeo = new THREE.BufferGeometry();
    const starPos: number[] = [];
    for (let i = 0; i < 650; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * 1.25 + 0.05, r = 490;
      starPos.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    this.starsMat = new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.stars = new THREE.Points(starGeo, this.starsMat);
    this.stars.frustumCulled = false;
    this.skyGroup.add(this.stars);
    this.scene.add(this.skyGroup);

    // Clouds
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xf2f3f5, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
    for (let i = 0; i < 14; i++) {
      const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), cloudMat.clone());
      const a = (i / 14) * Math.PI * 2, rad = 120 + (i % 4) * 65;
      c.position.set(Math.cos(a) * rad + 40, 78 + (i % 3) * 11, Math.sin(a) * rad * 0.8);
      c.scale.set(26 + (i % 3) * 10, 5 + (i % 2) * 2.5, 15 + (i % 4) * 5);
      this.clouds.push(c); this.cloudGroup.add(c);
    }
    this.scene.add(this.cloudGroup);

    // Rain
    const rainGeo = new THREE.BufferGeometry();
    const rp = new Float32Array(1300 * 3);
    for (let i = 0; i < 1300; i++) { rp[i * 3] = (Math.random() - 0.5) * 50; rp[i * 3 + 1] = Math.random() * 24; rp[i * 3 + 2] = (Math.random() - 0.5) * 50; }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    this.rainMat = new THREE.PointsMaterial({ color: 0xaec7dc, size: 0.085, transparent: true, opacity: 0.55, depthWrite: false, fog: false, map: snowTexture() });
    this.rain = new THREE.Points(rainGeo, this.rainMat);
    this.rain.frustumCulled = false; this.rain.visible = false;
    this.scene.add(this.rain);

    // Rain splashes on the ground (short-lived dots around the camera)
    {
      const sp = new Float32Array(420 * 3);
      for (let i = 0; i < 420; i++) { sp[i * 3] = (Math.random() - 0.5) * 44; sp[i * 3 + 1] = 0.06; sp[i * 3 + 2] = (Math.random() - 0.5) * 44; }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
      this.splash = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfe0ee, size: 0.085, transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
      this.splash.frustumCulled = false; this.splash.visible = false;
      this.scene.add(this.splash);
    }

    // Light pool
    for (let i = 0; i < 6; i++) {
      const l = new THREE.PointLight(0xffd9a8, 0, 22, 1.7);
      this.scene.add(l); this.pool.push(l);
    }

    // Environment map from a small procedural scene
    this.envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(new THREE.SphereGeometry(50, 16, 10), new THREE.MeshBasicMaterial({ color: 0x8fb6df, side: THREE.BackSide }));
    this.envScene.add(envSky);
    const envGround = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ color: 0x4b463d }));
    envGround.rotation.x = -Math.PI / 2; envGround.position.y = -6; this.envScene.add(envGround);
    const envSun = new THREE.Mesh(new THREE.BoxGeometry(14, 14, 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    envSun.position.set(22, 28, -20); envSun.lookAt(0, 0, 0); this.envScene.add(envSun);
    const envFill = new THREE.Mesh(new THREE.BoxGeometry(18, 8, 2), new THREE.MeshBasicMaterial({ color: 0xffd9a8 }));
    envFill.position.set(-25, 10, 12); envFill.lookAt(0, 0, 0); this.envScene.add(envFill);

    this.scene.fog = new THREE.FogExp2(0xbcd7ea, 0.0034);
    this.buildOverlay();
    this.applyQuality(settings);
    this.bindInput();
    window.addEventListener('resize', this.resizeHandler);
    this.resize();
  }

  /** Cheap finishing layer over the canvas: colour tint by time/weather, light film grain and a soft vignette. */
  private buildOverlay(): void {
    if (typeof document === 'undefined') return;
    try {
      const root = document.createElement('div');
      root.className = 'engine-fx';
      root.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1;';
      const tint = document.createElement('div');
      tint.style.cssText = 'position:absolute;inset:0;pointer-events:none;mix-blend-mode:soft-light;opacity:0;background:#7f9ec4;transition:opacity 0.6s ease;';
      const grain = document.createElement('div');
      grain.style.cssText = 'position:absolute;inset:-40px;pointer-events:none;mix-blend-mode:overlay;opacity:0.055;background-repeat:repeat;';
      const gc = document.createElement('canvas'); gc.width = 96; gc.height = 96;
      const gctx = gc.getContext('2d');
      if (gctx) {
        const img = gctx.createImageData(96, 96);
        for (let i = 0; i < img.data.length; i += 4) {
          const v = 90 + Math.floor(Math.random() * 130);
          img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = Math.floor(Math.random() * 255);
        }
        gctx.putImageData(img, 0, 0);
        this.grainUrl = gc.toDataURL('image/png');
        grain.style.backgroundImage = `url(${this.grainUrl})`;
        grain.style.backgroundSize = '128px 128px';
      }
      const vig = document.createElement('div');
      vig.style.cssText = 'position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center, transparent 50%, rgba(2,3,6,0.42) 100%);opacity:0.8;';
      root.append(tint, grain, vig);
      this.container.appendChild(root);
      this.fxRoot = root; this.fxTint = tint; this.fxGrain = grain; this.fxVignette = vig;
    } catch { this.fxRoot = null; }
  }

  /** Colour grade the finishing layer by phase and weather. */
  private updateOverlay(): void {
    if (!this.fxRoot || !this.fxTint || !this.fxGrain || !this.fxVignette) return;
    const w = this.weather as string;
    if (this.mode === 'interior') {
      this.fxTint.style.background = '#8aa0b8'; this.fxTint.style.opacity = '0.06';
      this.fxGrain.style.opacity = '0.03'; this.fxVignette.style.opacity = '0.55';
      return;
    }
    const wet = w === 'rain' || w === 'storm' || w === 'fog' || w === 'cloudy' || w === 'snow';
    let color = '#ffffff'; let op = 0.04;
    if (this.phase === 'night') { color = w === 'snow' || w === 'fog' ? '#5870a0' : '#1f3f86'; op = wet ? 0.2 : 0.24; }
    else if (this.phase === 'dusk') { color = '#ff9450'; op = 0.2; }
    else if (this.phase === 'dawn') { color = '#ffab73'; op = 0.15; }
    else { color = wet ? '#9db2c6' : '#fff4dd'; op = wet ? 0.12 : 0.05; }
    this.fxTint.style.background = color; this.fxTint.style.opacity = String(op);
    this.fxGrain.style.opacity = w === 'clear' ? '0.04' : '0.06';
    this.fxVignette.style.opacity = this.phase === 'night' ? '0.85' : '0.7';
  }

  private bindInput(): void {
    window.addEventListener('keydown', (e) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat) this.onKey?.(e);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === this.renderer.domElement) { this.lookDx += e.movementX; this.lookDy += e.movementY; }
    });
    this.renderer.domElement.addEventListener('click', () => {
      if (this.pointerLockWanted && !this.isTouch && document.pointerLockElement !== this.renderer.domElement) {
        this.renderer.domElement.requestPointerLock?.();
      }
    });
    // Combat mouse input. A click that only grabs the pointer must not also throw a punch.
    this.renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
    this.renderer.domElement.addEventListener('mousedown', (e) => {
      const locked = document.pointerLockElement === this.renderer.domElement;
      if (e.button === 0 && !locked) return;
      if (e.button === 0 || e.button === 2) this.onMouse?.(e.button, true);
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0 || e.button === 2) this.onMouse?.(e.button, false);
    });
    document.addEventListener('pointerlockchange', () => {
      this.onPointerLock?.(document.pointerLockElement === this.renderer.domElement);
    });
  }

  get pointerLocked(): boolean {
    return document.pointerLockElement === this.renderer.domElement;
  }

  requestLock(): void {
    if (this.pointerLockWanted && !this.isTouch && document.pointerLockElement !== this.renderer.domElement) {
      try { const p = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined; if (p?.catch) p.catch(() => {}); } catch { /* ignore */ }
    }
  }

  exitLock(): void {
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.();
  }

  consumeLook(): { dx: number; dy: number } {
    const out = { dx: this.lookDx, dy: this.lookDy };
    this.lookDx = 0; this.lookDy = 0;
    return out;
  }

  addLook(dx: number, dy: number): void {
    this.lookDx += dx; this.lookDy += dy;
  }

  applyQuality(settings: GameSettings): void {
    this.settings = settings;
    const q = settings.quality;
    let pr = Math.min(window.devicePixelRatio || 1, q === 'high' ? 2 : q === 'medium' ? 1.35 : 1);
    if (settings.lowMemory) pr = Math.min(pr, 0.8);
    if (this.isTouch) pr = Math.min(pr, q === 'high' ? 1.5 : 1);
    this.basePR = pr;
    this.renderScale = 1; this.slowT = 0; this.fastT = 0; this.perfAccum = 0; this.perfFrames = 0;
    this.renderer.setPixelRatio(this.basePR * this.renderScale);
    this.renderer.shadowMap.enabled = q !== 'low';
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.shadowT = 0;
    this.sun.castShadow = q !== 'low';
    const size = q === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); (this.sun.shadow as any).map = null; }
    }
    const ext = q === 'high' ? 46 : 38;
    this.sun.shadow.camera.left = -ext; this.sun.shadow.camera.right = ext; this.sun.shadow.camera.top = ext; this.sun.shadow.camera.bottom = -ext;
    this.sun.shadow.camera.updateProjectionMatrix();
    // environment reflections
    if (q === 'high' && !settings.lowMemory) {
      if (!this.scene.environment) {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.envRT = pmrem.fromScene(this.envScene, 0.05);
        this.scene.environment = this.envRT.texture;
        this.scene.environmentIntensity = 0.42;
        pmrem.dispose();
      }
    } else {
      this.scene.environment = null;
      if (this.envRT) { this.envRT.dispose(); this.envRT = null; }
    }
    this.resize();
  }

  resize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  setWorldMode(): void {
    this.mode = 'world';
    this.skyGroup.visible = true; this.cloudGroup.visible = true;
    this.scene.background = null;
    this.hemi.intensity = Math.max(this.hemi.intensity, 0.2);
    if (this.halos) this.halos.visible = true;
  }

  setInteriorMode(): void {
    this.mode = 'interior';
    this.skyGroup.visible = false; this.cloudGroup.visible = false; this.rain.visible = false;
    if (this.halos) this.halos.visible = false;
    if (this.splash) this.splash.visible = false;
    this.scene.background = new THREE.Color(0x090b0e);
    this.scene.fog = new THREE.FogExp2(0x090b0e, 0.0022);
    this.sun.intensity = 0.0;
    this.hemi.intensity = 0.38;
    this.hemi.color.setHex(0xcfd6e2); this.hemi.groundColor.setHex(0x302a25);
    this.ambient.intensity = 0.42;
  }

  setLamps(lamps: LampDef[]): void {
    this.lampList = lamps; this.lampTimer = 0;
    // Soft additive halos around every lamp head (one draw call, visible at dusk/night/fog)
    if (!this.halos) {
      this.haloMat = new THREE.PointsMaterial({ size: 2.6, map: glowTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, sizeAttenuation: true, fog: false });
      this.halos = new THREE.Points(new THREE.BufferGeometry(), this.haloMat);
      this.halos.frustumCulled = false; this.halos.renderOrder = 3;
      this.scene.add(this.halos);
    }
    // Only real street/building lamps get a halo (skip low bench and prop lights)
    const hl = lamps.filter((l) => l.intensity >= 12);
    const pos = new Float32Array(hl.length * 3); const col = new Float32Array(hl.length * 3);
    const c = new THREE.Color();
    hl.forEach((l, i) => { pos[i * 3] = l.x; pos[i * 3 + 1] = l.y; pos[i * 3 + 2] = l.z; c.setHex(l.color); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; });
    this.halos.geometry.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.halos.geometry = geo;
  }

  /** Materials whose emissive glow rises at night (lit windows). */
  setNightMats(mats: { mat: THREE.MeshStandardMaterial; day: number; night: number }[]): void {
    this.nightMats = mats;
  }

  /** Road and puddle materials that react to rain. */
  setWeatherMats(w: { roadMats: THREE.MeshStandardMaterial[]; puddleMat: THREE.MeshStandardMaterial; puddleMesh: THREE.Object3D }): void {
    this.roadMats = w.roadMats; this.puddleMat = w.puddleMat; this.puddleMesh = w.puddleMesh;
  }

  /** True when vehicle lights should be on (night, dusk, dawn). */
  get lightsOn(): boolean {
    return this.mode === 'world' && (this.phase === 'night' || this.phase === 'dusk' || this.phase === 'dawn');
  }

  get perf(): { fps: number; scale: number; phase: Phase; shadow: boolean } {
    return { fps: Math.round(this.fps * 10) / 10, scale: Math.round(this.renderScale * 100) / 100, phase: this.phase, shadow: this.renderer.shadowMap.enabled };
  }

  setLampScale(scale: number): void {
    this.lampScale = scale;
  }

  setFocus(x: number, z: number): void {
    this.focus.set(x, 0, z);
  }

  private updateLights(): void {
    // Assign nearest pooled point lights.
    const active = this.lampList;
    if (active.length) {
      const sorted = [...active].sort((a, b) => ((a.x - this.focus.x) ** 2 + (a.z - this.focus.z) ** 2) - ((b.x - this.focus.x) ** 2 + (b.z - this.focus.z) ** 2));
      const nightFactor = this.mode === 'interior' ? 1 : (this.phase === 'night' ? 1 : this.phase === 'dawn' || this.phase === 'dusk' ? 0.75 : 0.22);
      for (let i = 0; i < this.pool.length; i++) {
        const l = this.pool[i]; const d = sorted[i];
        if (!d) { l.intensity = 0; continue; }
        l.position.set(d.x, d.y, d.z); l.color.setHex(d.color); l.distance = d.distance; l.decay = 1.7;
        const dist = Math.hypot(d.x - this.focus.x, d.z - this.focus.z);
        const fade = Math.max(0, 1 - Math.max(0, dist - 34) / 30);
        l.intensity = d.intensity * nightFactor * this.lampScale * fade * (this.phase === 'night' ? 1.35 : 1);
      }
    } else {
      for (const l of this.pool) l.intensity = 0;
    }
  }

  private applyWeatherAndTime(minutes: number, weather: WeatherKind): void {
    this.weather = weather;
    const hour = minutes / 60;
    // Sun elevation: 0 at 06:00 and 20:00, peak at 13:00
    const dayT = (hour - 6) / 14;
    const elev = Math.sin(Math.max(0, Math.min(1, dayT)) * Math.PI);
    const isDay = elev > 0.02 && hour >= 6 && hour <= 20;
    const phase: Phase = (hour >= 20.3 || hour < 5.2) ? 'night' : (hour < 7.2 ? 'dawn' : (hour > 18.6 ? 'dusk' : 'day'));
    this.phase = phase;

    const nightTop = new THREE.Color(0x050912), nightBot = new THREE.Color(0x111a2c);
    const dawnTop = new THREE.Color(0x2a3c68), dawnBot = new THREE.Color(0xe99a6f);
    const dayTop = new THREE.Color(0x3a74bd), dayBot = new THREE.Color(0xb9d4e8);
    const duskTop = new THREE.Color(0x2a2f5e), duskBot = new THREE.Color(0xe4845c);
    let top = dayTop, bot = dayBot;
    if (phase === 'night') { top = nightTop; bot = nightBot; }
    else if (phase === 'dawn') { top = dawnTop; bot = dawnBot; }
    else if (phase === 'dusk') { top = duskTop; bot = duskBot; }
    else {
      // Soft transitions near dawn/day boundaries by hour
      if (hour < 7.6) { const t = (hour - 6.6) / 1.0; top = lerpColor(dawnTop, dayTop, t); bot = lerpColor(dawnBot, dayBot, t); }
      else if (hour > 17.8) { const t = (hour - 17.8) / 1.0; top = lerpColor(dayTop, duskTop, t); bot = lerpColor(dayBot, duskBot, t); }
    }
    const snow = (weather as string) === 'snow';
    let sunIntensity = isDay ? 2.6 * Math.max(0.25, elev) : 0.0;
    let hemiInt = isDay ? 0.8 : (phase === 'night' ? 0.2 : 0.5);
    // Low sun goes warm and orange; higher sun is closer to white daylight.
    const lowSun = Math.max(0, 1 - elev / 0.34);
    const warmLow = new THREE.Color(0xff8a4a);
    const sunColor = (phase === 'dusk' || phase === 'dawn')
      ? new THREE.Color(0xffb27a).lerp(warmLow, lowSun * 0.8)
      : new THREE.Color(0xfff0d8).lerp(warmLow, lowSun * 0.55);
    const gray = new THREE.Color(0x6d747c);
    if (weather === 'cloudy') { sunIntensity *= 0.55; hemiInt *= 0.9; top.lerp(gray, 0.45); bot.lerp(gray, 0.5); }
    else if (weather === 'rain') { sunIntensity *= 0.3; hemiInt *= 0.78; top.lerp(gray, 0.62); bot.lerp(gray, 0.68); }
    else if (weather === 'storm') { sunIntensity *= 0.16; hemiInt *= 0.62; top.lerp(gray, 0.8); bot.lerp(gray, 0.82); }
    else if (weather === 'fog') { sunIntensity *= 0.42; hemiInt *= 0.92; top.lerp(new THREE.Color(0xb9bdc2), 0.66); bot.lerp(new THREE.Color(0xc9cbcd), 0.78); }
    else if (snow) { sunIntensity *= 0.34; hemiInt *= 0.95; top.lerp(new THREE.Color(0xc3ccd8), 0.72); bot.lerp(new THREE.Color(0xe2e8ef), 0.8); }
    // night tint under weather
    if (phase === 'night') { top.lerp(new THREE.Color(0x020308), 0.15); bot = bot.clone().lerp(new THREE.Color(0x0a0d14), 0.15); }

    if (this.mode === 'world') {
      this.skyMat.uniforms.topColor.value.copy(top);
      this.skyMat.uniforms.bottomColor.value.copy(bot);
      const fogBase = weather === 'fog' ? 0.0148 : snow ? 0.0092 : weather === 'storm' ? 0.0078 : weather === 'rain' ? 0.0056 : weather === 'cloudy' ? 0.0042 : 0.003;
      // thicker haze around sunrise and sunset
      const fogDensity = fogBase * ((phase === 'dawn' || phase === 'dusk') && weather !== 'fog' && weather !== 'storm' ? 1.4 : 1);
      (this.scene.fog as THREE.FogExp2).color.copy(bot);
      (this.scene.fog as THREE.FogExp2).density = fogDensity;
      this.sun.color.copy(sunColor);
      if (!isDay) {
        // cool moonlight, brighter on clear nights so shapes read in the dark
        this.sun.color.setHex(0x93b0e0);
        this.sun.intensity = 0.42 * (weather === 'clear' ? 1 : weather === 'cloudy' || snow ? 0.75 : 0.55);
        this.hemi.color.setHex(snow ? 0x4a5a78 : 0x3d5278); this.hemi.groundColor.setHex(snow ? 0x2a2e36 : 0x1c1a1c);
      } else {
        this.hemi.color.setHex(0xa8c8ea); this.hemi.groundColor.setHex(snow ? 0x7d8288 : 0x4a4338);
      }
      this.hemi.intensity = hemiInt;
      this.hemiBase = hemiInt;
      this.ambientBase = isDay ? 0.24 : 0.32;
      this.ambient.intensity = this.ambientBase;
      this.sunBase = this.sun.intensity;
      this.starsMat.opacity = phase === 'night' ? (weather === 'clear' ? 1.0 : weather === 'cloudy' ? 0.38 : snow ? 0.12 : 0.06) : 0.0;
      this.starsMat.size = weather === 'clear' ? 2.0 : 1.7;
      this.sunDisc.visible = elev > 0.02;
      this.moonDisc.visible = !isDay;
      this.moonGlow.visible = !isDay;
      this.moonGlow.material.opacity = weather === 'clear' ? 0.5 : weather === 'cloudy' ? 0.3 : snow || weather === 'fog' ? 0.2 : 0.1;
      this.rain.visible = this.mode === 'world' && (weather === 'rain' || weather === 'storm' || snow);
      this.rainMat.opacity = snow ? 0.92 : weather === 'storm' ? 0.72 : 0.5;
      this.rainMat.size = snow ? 0.2 : weather === 'storm' ? 0.1 : 0.085;
      this.rainMat.color.setHex(snow ? 0xffffff : 0xaec7dc);

      // Lamp halos: strong at night and in wet/foggy air, off in daylight
      if (this.haloMat) {
        const wet = weather === 'fog' || weather === 'rain' || weather === 'storm' || snow;
        this.haloMat.opacity = phase === 'night' ? (wet ? 0.85 : 0.7) : (phase === 'dusk' || phase === 'dawn') ? (wet ? 0.55 : 0.4) : 0;
        this.haloMat.size = phase === 'night' && wet ? 3.6 : phase === 'night' ? 2.6 : 2.1;
      }
      // Lit windows at night
      const glowF = phase === 'night' ? 1 : (phase === 'dusk' || phase === 'dawn') ? 0.65 : 0;
      for (const n of this.nightMats) n.mat.emissiveIntensity = n.day + (n.night - n.day) * glowF;
      // Wet roads and puddles
      const wetT = weather === 'storm' ? 1 : weather === 'rain' ? 0.88 : snow ? 0.3 : weather === 'cloudy' ? 0.25 : 0;
      for (const m of this.roadMats) { m.roughness = 0.88 - 0.6 * wetT; m.metalness = 0.04 + 0.34 * wetT; }
      // Reflections get a little stronger when the ground is wet (environment maps only exist on high quality)
      if (this.scene.environment) this.scene.environmentIntensity = 0.42 + wetT * (phase === 'night' ? 0.34 : 0.18);
      if (this.puddleMat) {
        const target = weather === 'storm' || weather === 'rain' ? (phase === 'night' ? 0.8 : 0.56) : snow ? 0.2 : 0;
        this.puddleMat.opacity += (target - this.puddleMat.opacity) * 0.4;
        this.puddleMat.roughness = phase === 'night' ? 0.03 : 0.06;
        this.puddleMat.metalness = wetT > 0.4 ? 0.55 : 0.15;
        if (this.puddleMesh) this.puddleMesh.visible = this.puddleMat.opacity > 0.02;
      }
    } else {
      this.sun.intensity = 0;
      this.hemi.intensity = 0.36 + (this.lightningFlash > 0 ? 0.5 : 0);
      this.ambient.intensity = 0.42;
    }

    // Sun/moon positions relative to the focus.
    const az = ((hour - 6) / 24) * Math.PI * 2;
    const sx = Math.cos(az) * 54, sz = Math.sin(az) * 54;
    // A lower sun at sunrise/sunset throws longer shadows across the streets.
    const sy = 5 + elev * 66;
    if (this.mode === 'world') {
      if (isDay) this.sun.position.set(this.focus.x + sx, sy, this.focus.z + sz);
      else this.sun.position.set(this.focus.x - 36, 58, this.focus.z + 28);
      this.sun.target.position.set(this.focus.x, 0, this.focus.z);
      this.sun.target.updateMatrixWorld();
      this.sunDisc.position.set(sx * 7.8, Math.max(8, sy * 6.4), sz * 7.8);
      this.moonDisc.position.set(310, 250, 220);
      this.skyGroup.position.set(this.camera.position.x, 0, this.camera.position.z);
    }
    this.updateOverlay();
  }

  setWeatherInstant(minutes: number, weather: WeatherKind): void {
    this.applyWeatherAndTime(minutes, weather);
  }

  /** Call every frame before rendering. */
  render(dt: number, minutes: number, weather: WeatherKind, lampScale = 1): void {
    this.time += dt;
    // Real frame time (dt is clamped by the game loop, so it cannot measure slow frames)
    const nowMs = performance.now();
    const realDt = this.lastPerfNow ? Math.min(2, Math.max(0.001, (nowMs - this.lastPerfNow) / 1000)) : dt;
    this.lastPerfNow = nowMs;
    this.frameSamples++; this.frameAccum += realDt;
    if (this.frameAccum > 0.5) { this.fps = this.frameSamples / this.frameAccum; this.frameSamples = 0; this.frameAccum = 0; }
    // Adaptive resolution: lower the pixel ratio when frames stay slow, raise it again when fast
    this.perfAccum += realDt; this.perfFrames++;
    if (this.perfAccum >= 1.2) {
      const avg = this.perfAccum / this.perfFrames; this.perfAccum = 0; this.perfFrames = 0;
      if (this.autoQuality && !document.hidden) {
        if (avg > 1 / 26) { this.slowT += 1.2; this.fastT = 0; }
        else if (avg < 1 / 50) { this.fastT += 1.2; this.slowT = 0; }
        else { this.slowT = 0; this.fastT = 0; }
        const minS = this.settings.quality === 'low' ? 0.6 : 0.55;
        if (this.slowT >= 2.4 && this.renderScale > minS) {
          this.renderScale = Math.max(minS, this.renderScale - 0.12); this.slowT = 0;
          this.renderer.setPixelRatio(this.basePR * this.renderScale);
        } else if (this.fastT >= 6 && this.renderScale < 1) {
          this.renderScale = Math.min(1, this.renderScale + 0.08); this.fastT = 0;
          this.renderer.setPixelRatio(this.basePR * this.renderScale);
        }
      }
    }
    this.lampScale = lampScale;
    this.envTimer -= dt;
    if (this.envTimer <= 0) {
      this.envTimer = 0.2;
      this.applyWeatherAndTime(minutes, weather);
      this.lampTimer -= 0.2;
      if (this.lampTimer <= 0) { this.lampTimer = 0.35; this.updateLights(); }
    }
    // Shadow budget: high + full resolution refreshes every frame, otherwise 20–30 Hz
    if (this.renderer.shadowMap.enabled) {
      const interval = (this.settings.quality === 'high' && this.renderScale > 0.85) ? 0 : (this.settings.quality === 'high' ? 1 / 30 : 1 / 20);
      this.shadowT -= dt;
      if (interval <= 0 || this.shadowT <= 0) { this.shadowT = interval; this.renderer.shadowMap.needsUpdate = true; }
    }
    // Sky follows camera
    this.skyGroup.position.set(this.camera.position.x, 0, this.camera.position.z);
    // clouds drift
    this.cloudGroup.position.x = ((this.time * 0.55) % 260);
    if (this.mode === 'world') {
      const rainOn = this.rain.visible;
      const isSnow = (this.weather as string) === 'snow';
      if (rainOn) {
        const pos = this.rain.geometry.attributes.position as THREE.BufferAttribute;
        const arr = pos.array as Float32Array;
        const speed = isSnow ? 3.2 : this.weather === 'storm' ? 34 : 24;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i + 1] -= dt * speed;
          if (isSnow) {
            // Flakes drift sideways as they fall, slowly, on two crossed waves.
            arr[i] += Math.sin(this.time * 0.8 + arr[i + 2] * 0.45) * dt * 1.7;
            arr[i + 2] += Math.cos(this.time * 0.55 + arr[i + 1] * 0.3) * dt * 0.9;
          } else {
            arr[i] -= dt * 2.4;
          }
          if (arr[i + 1] < 0) { arr[i + 1] = 22 + Math.random() * 6; arr[i] = (Math.random() - 0.5) * 52; arr[i + 2] = (Math.random() - 0.5) * 52; }
        }
        pos.needsUpdate = true;
        this.rain.position.set(this.camera.position.x, 0, this.camera.position.z);
        // ground splashes: flicker short-lived dots around the camera (rain and storm only)
        if (this.splash && !isSnow) {
          this.splash.visible = true;
          this.splash.position.set(this.camera.position.x, 0, this.camera.position.z);
          this.splashT -= dt;
          if (this.splashT <= 0) {
            this.splashT = 0.07;
            const spos = this.splash.geometry.attributes.position as THREE.BufferAttribute; const sa = spos.array as Float32Array;
            for (let k = 0; k < 130; k++) { const i = Math.floor(Math.random() * 420) * 3; sa[i] = (Math.random() - 0.5) * 44; sa[i + 2] = (Math.random() - 0.5) * 44; }
            spos.needsUpdate = true;
          }
        }
      } else if (this.splash) this.splash.visible = false;
      if (this.weather === 'storm') {
        this.lightningTimer -= dt;
        if (this.lightningTimer <= 0) { this.lightningTimer = 5 + Math.random() * 9; this.lightningFlash = 0.22; }
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash -= dt;
        const flash = Math.max(0, this.lightningFlash) * 6;
        this.renderer.toneMappingExposure = 1.05 + flash * 0.8;
        // The whole street lights up for a moment: sky light, ambient, sun/moon and the fixed lamps.
        this.hemi.intensity = this.hemiBase + flash * 0.8;
        this.ambient.intensity = this.ambientBase + flash * 0.9;
        this.sun.intensity = this.sunBase + flash * 1.6;
        this.lampScale = lampScale * (1 + flash * 0.8);
        this.updateLights();
      } else { this.renderer.toneMappingExposure = 1.05; this.hemi.intensity = this.hemiBase; this.ambient.intensity = this.ambientBase; this.sun.intensity = this.sunBase; }
    }
    // Light film-grain jitter on the finishing layer
    if (this.fxGrain && this.mode === 'world') {
      const step = Math.floor(this.time * 14) % 8;
      this.fxGrain.style.transform = `translate(${((step * 13) % 31) - 15}px, ${((step * 7) % 23) - 11}px)`;
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    window.removeEventListener('resize', this.resizeHandler);
    this.fxRoot?.remove();
    this.fxRoot = null;
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
