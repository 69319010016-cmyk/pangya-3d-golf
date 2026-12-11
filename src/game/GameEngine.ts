import * as THREE from 'three';
import { CLUBS, ClubSpec } from './Clubs';
import {
  getTerrainHeight,
  getSurfaceType,
  PIN_POS,
  TEE_POS,
  HOLE_PAR,
  SurfaceType,
} from './CourseData';
import { createCourseScene, CourseSceneObjects } from './CourseScene';
import { GolferCharacter } from './GolferCharacter';
import { BallPhysics } from './BallPhysics';
import { CameraController, CameraMode } from './CameraController';
import { audioManager } from './AudioManager';

export type SwingPhase = 'aiming' | 'power_up' | 'impact_back' | 'ball_flight' | 'hole_out';

export interface GameHudState {
  stroke: number;
  par: number;
  distanceToPinYards: number;
  club: ClubSpec;
  clubIndex: number;
  lieSurface: SurfaceType;
  windSpeed: number; // mph / yards-per-sec display
  windAngleDeg: number; // relative to camera/world
  swingPhase: SwingPhase;
  gaugeValue: number; // 0..1
  lockedPower: number | null; // 0..1
  impactResult: 'none' | 'pangya' | 'nice' | 'miss';
  bannerText: string | null;
  spinX: number; // -1..1
  spinY: number; // -1..1
  zoomPreview: boolean;
  pinScreen: { x: number; y: number; visible: boolean };
  lastShotYards: number | null;
  muted: boolean;
  tomahawkActive: boolean;
  ballX: number;
  ballZ: number;
  aimYaw: number;
}

export const PANGYA_CENTER = 0.14;
export const PANGYA_TOLERANCE = 0.032;

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private course: CourseSceneObjects;
  private golfer: GolferCharacter;
  private physics: BallPhysics;
  private camCtrl: CameraController;

  private ballMesh: THREE.Mesh;
  private trailLine: THREE.Line;
  private trailPoints: THREE.Vector3[] = [];
  private aimLine: THREE.Line;
  private landingRing: THREE.Mesh;
  private pangyaBurstMesh: THREE.Mesh;
  private pangyaBurstTimer = 0;

  private animFrameId = 0;
  private lastTime = performance.now();
  private elapsed = 0;

  // Game state
  private stroke = 1;
  private clubIndex = 0;
  private aimYaw = 0;
  private wind = { x: 2.2, z: -1.4 };
  private lieSurface: SurfaceType = 'tee';
  private lastBallPos = new THREE.Vector3(TEE_POS.x, getTerrainHeight(TEE_POS.x, TEE_POS.z) + 0.14, TEE_POS.z);

  private swingPhase: SwingPhase = 'aiming';
  private gaugeValue = PANGYA_CENTER;
  private lockedPower: number | null = null;
  private impactResult: 'none' | 'pangya' | 'nice' | 'miss' = 'none';
  private bannerText: string | null = null;
  private bannerTimer = 0;
  private spinX = 0;
  private spinY = 0;
  private zoomPreview = false;
  private tomahawkActive = false;
  private isDraggingAim = false;
  private lastPointerX = 0;
  private shotStartPos = new THREE.Vector3();
  private lastShotYards: number | null = null;

  private keysPressed = new Set<string>();
  private onStateChange: (state: GameHudState) => void;
  private hudEmitAccum = 0;

  constructor(container: HTMLElement, onStateChange: (state: GameHudState) => void) {
    this.container = container;
    this.onStateChange = onStateChange;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, container.clientWidth / container.clientHeight, 0.2, 1200);

    this.course = createCourseScene(this.scene);
    this.golfer = new GolferCharacter();
    this.scene.add(this.golfer.group);

    this.physics = new BallPhysics();
    this.camCtrl = new CameraController();

    // Golf Ball
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.05 })
    );
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    // Ball Flight Trail
    const trailGeo = new THREE.BufferGeometry();
    const trailMat = new THREE.LineBasicMaterial({ color: 0x70f8ff, transparent: true, opacity: 0.85 });
    this.trailLine = new THREE.Line(trailGeo, trailMat);
    this.scene.add(this.trailLine);

    // Aiming Guide Line
    const aimGeo = new THREE.BufferGeometry();
    const aimMat = new THREE.LineDashedMaterial({ color: 0xfff59d, dashSize: 1.5, gapSize: 1.0, transparent: true, opacity: 0.75 });
    this.aimLine = new THREE.Line(aimGeo, aimMat);
    this.scene.add(this.aimLine);

    // Projected Landing Ring
    this.landingRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.35, 24),
      new THREE.MeshBasicMaterial({ color: 0xfff176, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    this.landingRing.rotation.x = -Math.PI / 2;
    this.scene.add(this.landingRing);

    // PangYa Impact Burst Ring
    this.pangyaBurstMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.9, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffea59,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    this.pangyaBurstMesh.visible = false;
    this.scene.add(this.pangyaBurstMesh);

    this.resetHole();

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);

    this.lastTime = performance.now();
    this.loop();
  }

  public resetHole() {
    this.stroke = 1;
    this.swingPhase = 'aiming';
    this.gaugeValue = PANGYA_CENTER;
    this.lockedPower = null;
    this.impactResult = 'none';
    this.bannerText = null;
    this.spinX = 0;
    this.spinY = 0;
    this.zoomPreview = false;
    this.lastShotYards = null;
    this.trailPoints = [];
    this.updateTrailGeometry();

    // Randomize gentle tropical breeze
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.5 + Math.random() * 5.0;
    this.wind = { x: Math.cos(angle) * speed, z: Math.sin(angle) * speed };

    const startY = getTerrainHeight(TEE_POS.x, TEE_POS.z) + 0.14;
    this.physics.pos.set(TEE_POS.x, startY, TEE_POS.z);
    this.physics.vel.set(0, 0, 0);
    this.physics.isMoving = false;
    this.lastBallPos.copy(this.physics.pos);
    this.lieSurface = 'tee';
    this.clubIndex = 0; // 1W

    this.aimTowardPin();
    this.golfer.resetPose();
    this.golfer.placeAtBall(this.physics.pos, this.aimYaw);
    this.camCtrl.snapToAim(this.physics.pos, this.aimYaw, false);
    this.emitHudState();
  }

  private aimTowardPin() {
    const dx = PIN_POS.x - this.physics.pos.x;
    const dz = PIN_POS.z - this.physics.pos.z;
    // yaw 0 points along -Z, so atan2(-dx, -dz)
    this.aimYaw = Math.atan2(-dx, -dz);
  }

  private autoSelectClub() {
    const dist = this.getDistanceToPin();
    if (this.lieSurface === 'green') {
      this.clubIndex = CLUBS.length - 1; // PT
      return;
    }
    if (this.lieSurface === 'bunker' && dist < 85) {
      this.clubIndex = CLUBS.findIndex((c) => c.id === 'SW');
      return;
    }
    // Pick shortest club that reaches or 1W if far
    let bestIdx = 0;
    for (let i = CLUBS.length - 2; i >= 0; i--) {
      if (CLUBS[i].maxYards >= dist * 0.96) {
        bestIdx = i;
        break;
      }
    }
    this.clubIndex = bestIdx;
  }

  public selectClub(delta: number) {
    if (this.swingPhase !== 'aiming') return;
    if (this.lieSurface === 'green') return; // Lock putter on green
    const maxIdx = CLUBS.length - 2; // exclude PT off green
    this.clubIndex = Math.max(0, Math.min(maxIdx, this.clubIndex + delta));
    audioManager.playClick();
    this.emitHudState();
  }

  public setSpin(sx: number, sy: number) {
    if (this.swingPhase !== 'aiming') return;
    this.spinX = Math.max(-1, Math.min(1, sx));
    this.spinY = Math.max(-1, Math.min(1, sy));
    this.emitHudState();
  }

  public toggleZoomPreview() {
    if (this.swingPhase !== 'aiming') return;
    this.zoomPreview = !this.zoomPreview;
    audioManager.playClick();
    this.emitHudState();
  }

  public toggleMute() {
    audioManager.muted = !audioManager.muted;
    this.emitHudState();
  }

  public toggleTomahawk() {
    if (this.swingPhase !== 'aiming' || this.lieSurface === 'green') return;
    this.tomahawkActive = !this.tomahawkActive;
    audioManager.playClick();
    this.emitHudState();
  }

  public handleSwingAction() {
    if (this.swingPhase === 'aiming') {
      this.swingPhase = 'power_up';
      this.gaugeValue = PANGYA_CENTER;
      this.lockedPower = null;
      this.impactResult = 'none';
      this.zoomPreview = false;
      this.golfer.triggerBackswing();
      audioManager.playClick();
      this.emitHudState();
    } else if (this.swingPhase === 'power_up') {
      this.lockedPower = Math.max(0.12, this.gaugeValue);
      this.swingPhase = 'impact_back';
      audioManager.playClick();
      this.emitHudState();
    } else if (this.swingPhase === 'impact_back') {
      this.executeShot();
    }
  }

  private executeShot() {
    const powerFrac = this.lockedPower ?? 0.5;
    const diff = this.gaugeValue - PANGYA_CENTER;
    const absDiff = Math.abs(diff);

    const club = CLUBS[this.clubIndex];
    const isPangYa = absDiff <= PANGYA_TOLERANCE;
    const isNice = !isPangYa && absDiff <= PANGYA_TOLERANCE * 2.4;

    if (isPangYa) {
      this.impactResult = 'pangya';
      this.showBanner(club.isPutter ? 'NICE PUTT!' : 'PANGYA!!', 1.6);
      if (!club.isPutter) {
        this.pangyaBurstMesh.position.copy(this.physics.pos);
        this.pangyaBurstMesh.lookAt(this.camera.position);
        this.pangyaBurstMesh.scale.setScalar(0.5);
        this.pangyaBurstMesh.visible = true;
        this.pangyaBurstTimer = 0.55;
      }
    } else if (isNice) {
      this.impactResult = 'nice';
      this.showBanner('NICE SHOT', 1.2);
    } else {
      this.impactResult = 'miss';
      this.showBanner('MISS!', 1.2);
    }

    // Normalized offset (-1..1), 0 when PangYa
    const impactOffset = isPangYa ? 0 : Math.max(-1, Math.min(1, diff / 0.14));

    this.shotStartPos.copy(this.physics.pos);
    this.lastBallPos.copy(this.physics.pos);
    this.trailPoints = [this.physics.pos.clone()];
    this.updateTrailGeometry();

    const useTomahawk = this.tomahawkActive && isPangYa && !club.isPutter;
    (this.trailLine.material as THREE.LineBasicMaterial).color.setHex(useTomahawk ? 0xff9f1c : 0x70f8ff);

    this.swingPhase = 'ball_flight';
    this.golfer.triggerSwing();
    audioManager.playSwing(isPangYa, !!club.isPutter);

    this.physics.launch({
      club,
      aimYaw: this.aimYaw,
      powerFrac,
      impactOffset,
      spinX: this.spinX,
      spinY: this.spinY,
      wind: this.wind,
      lieSurface: this.lieSurface,
      isTomahawk: useTomahawk,
    });
    this.tomahawkActive = false;

    this.emitHudState();
  }

  private showBanner(text: string, duration: number) {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  private getDistanceToPin(): number {
    return Math.hypot(this.physics.pos.x - PIN_POS.x, this.physics.pos.z - PIN_POS.z);
  }

  private handleResize = () => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) this.handleSwingAction();
      return;
    }
    if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      if (!e.repeat) this.selectClub(-1);
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      if (!e.repeat) this.selectClub(1);
    } else if (e.code === 'KeyZ' && !e.repeat) {
      this.toggleZoomPreview();
    } else if (e.code === 'KeyT' && !e.repeat) {
      this.toggleTomahawk();
    }
    this.keysPressed.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysPressed.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.swingPhase !== 'aiming') return;
    this.isDraggingAim = true;
    this.lastPointerX = e.clientX;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.isDraggingAim || this.swingPhase !== 'aiming') return;
    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;
    this.aimYaw -= dx * 0.0045;
    this.golfer.placeAtBall(this.physics.pos, this.aimYaw);
  };

  private handlePointerUp = () => {
    this.isDraggingAim = false;
  };

  private updateTrailGeometry() {
    this.trailLine.geometry.dispose();
    this.trailLine.geometry = new THREE.BufferGeometry().setFromPoints(this.trailPoints);
  }

  private updateAimGuides() {
    const showAim = this.swingPhase === 'aiming';
    this.aimLine.visible = showAim;
    this.landingRing.visible = showAim;
    if (!showAim) return;

    const club = CLUBS[this.clubIndex];
    const dirX = -Math.sin(this.aimYaw);
    const dirZ = -Math.cos(this.aimYaw);
    const estDist = Math.min(club.maxYards, this.getDistanceToPin() + (club.isPutter ? 0 : 10));

    const pts: THREE.Vector3[] = [];
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const d = estDist * t;
      const px = this.physics.pos.x + dirX * d;
      const pz = this.physics.pos.z + dirZ * d;
      const py = getTerrainHeight(px, pz) + 0.18 + (club.isPutter ? 0 : Math.sin(t * Math.PI) * 14);
      pts.push(new THREE.Vector3(px, py, pz));
    }

    this.aimLine.geometry.dispose();
    this.aimLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    this.aimLine.computeLineDistances();

    const lx = this.physics.pos.x + dirX * club.maxYards;
    const lz = this.physics.pos.z + dirZ * club.maxYards;
    this.landingRing.position.set(lx, getTerrainHeight(lx, lz) + 0.12, lz);
  }

  private loop = () => {
    this.animFrameId = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.elapsed += dt;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerText = null;
    }

    if (this.pangyaBurstTimer > 0) {
      this.pangyaBurstTimer -= dt;
      const progress = 1 - Math.max(0, this.pangyaBurstTimer) / 0.55;
      this.pangyaBurstMesh.scale.setScalar(0.5 + progress * 4.5);
      (this.pangyaBurstMesh.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.9;
      if (this.pangyaBurstTimer <= 0) {
        this.pangyaBurstMesh.visible = false;
      }
    }

    // Aiming rotation via keyboard
    if (this.swingPhase === 'aiming') {
      const rotSpeed = this.lieSurface === 'green' ? 0.55 : 0.9;
      if (this.keysPressed.has('ArrowLeft') || this.keysPressed.has('KeyA')) {
        this.aimYaw += rotSpeed * dt;
        this.golfer.placeAtBall(this.physics.pos, this.aimYaw);
      }
      if (this.keysPressed.has('ArrowRight') || this.keysPressed.has('KeyD')) {
        this.aimYaw -= rotSpeed * dt;
        this.golfer.placeAtBall(this.physics.pos, this.aimYaw);
      }
    }

    // 3-Click Swing Gauge animation
    if (this.swingPhase === 'power_up') {
      this.gaugeValue += dt * 0.92;
      if (this.gaugeValue >= 1.0) {
        this.gaugeValue = 1.0;
        this.lockedPower = 1.0;
        this.swingPhase = 'impact_back';
      }
    } else if (this.swingPhase === 'impact_back') {
      this.gaugeValue -= dt * 0.98;
      if (this.gaugeValue <= 0.0) {
        this.gaugeValue = 0.0;
        this.executeShot();
      }
    }

    // Physics sub-stepping
    if (this.swingPhase === 'ball_flight') {
      const subSteps = 4;
      const subDt = dt / subSteps;
      let event: 'none' | 'stopped' | 'cup_in' | 'water_hazard' = 'none';
      for (let i = 0; i < subSteps; i++) {
        event = this.physics.step(subDt);
        if (event !== 'none') break;
      }

      if (this.trailPoints.length === 0 || this.physics.pos.distanceTo(this.trailPoints[this.trailPoints.length - 1]) > 0.7) {
        this.trailPoints.push(this.physics.pos.clone());
        if (this.trailPoints.length > 120) this.trailPoints.shift();
        this.updateTrailGeometry();
      }

      if (event === 'cup_in') {
        this.lastShotYards = Math.round(this.shotStartPos.distanceTo(this.physics.pos));
        this.swingPhase = 'hole_out';
        this.showBanner('HOLE IN!', 3.0);
        this.emitHudState();
      } else if (event === 'water_hazard') {
        this.stroke += 2; // +1 shot +1 penalty
        this.physics.pos.copy(this.lastBallPos);
        this.physics.vel.set(0, 0, 0);
        this.lieSurface = getSurfaceType(this.physics.pos.x, this.physics.pos.z);
        this.swingPhase = 'aiming';
        this.gaugeValue = PANGYA_CENTER;
        this.lockedPower = null;
        this.showBanner('WATER HAZARD +1', 2.0);
        this.aimTowardPin();
        this.autoSelectClub();
        this.golfer.resetPose();
        this.golfer.placeAtBall(this.physics.pos, this.aimYaw);
        this.emitHudState();
      } else if (event === 'stopped') {
        this.lastShotYards = Math.round(this.shotStartPos.distanceTo(this.physics.pos));
        this.stroke += 1;
        this.lieSurface = getSurfaceType(this.physics.pos.x, this.physics.pos.z);
        this.swingPhase = 'aiming';
        this.gaugeValue = PANGYA_CENTER;
        this.lockedPower = null;
        this.aimTowardPin();
        this.autoSelectClub();
        this.golfer.resetPose();
        this.golfer.placeAtBall(this.physics.pos, this.aimYaw);
        this.emitHudState();
      }
    }

    this.ballMesh.position.copy(this.physics.pos);
    this.golfer.update(dt);
    this.course.update(this.elapsed, this.lieSurface === 'green');
    this.updateAimGuides();

    // Camera Mode
    let camMode: CameraMode = 'aim';
    if (this.swingPhase === 'hole_out') camMode = 'hole_out';
    else if (this.swingPhase === 'ball_flight') camMode = 'follow';
    else if (this.zoomPreview) camMode = 'zoom';
    else if (this.lieSurface === 'green') camMode = 'putt';

    const club = CLUBS[this.clubIndex];
    this.camCtrl.update(dt, this.camera, camMode, this.physics.pos, this.physics.vel, this.aimYaw, club.maxYards);

    this.renderer.render(this.scene, this.camera);

    // Emit HUD state at ~30fps during active swing/flight
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.032) {
      this.hudEmitAccum = 0;
      this.emitHudState();
    }
  };

  private getPinScreenPos(): { x: number; y: number; visible: boolean } {
    const pinY = getTerrainHeight(PIN_POS.x, PIN_POS.z) + 12;
    const v = new THREE.Vector3(PIN_POS.x, pinY, PIN_POS.z);
    v.project(this.camera);
    const visible = v.z > -1 && v.z < 1;
    const x = (v.x * 0.5 + 0.5) * this.container.clientWidth;
    const y = (-v.y * 0.5 + 0.5) * this.container.clientHeight;
    return { x, y, visible };
  }

  private emitHudState() {
    const windSpeed = Math.hypot(this.wind.x, this.wind.z);
    const windAngleDeg = (Math.atan2(this.wind.x, -this.wind.z) * 180) / Math.PI - (this.aimYaw * 180) / Math.PI;
    this.onStateChange({
      stroke: this.stroke,
      par: HOLE_PAR,
      distanceToPinYards: Math.max(0, Math.round(this.getDistanceToPin())),
      club: CLUBS[this.clubIndex],
      clubIndex: this.clubIndex,
      lieSurface: this.lieSurface,
      windSpeed: Number(windSpeed.toFixed(1)),
      windAngleDeg,
      swingPhase: this.swingPhase,
      gaugeValue: this.gaugeValue,
      lockedPower: this.lockedPower,
      impactResult: this.impactResult,
      bannerText: this.bannerText,
      spinX: this.spinX,
      spinY: this.spinY,
      zoomPreview: this.zoomPreview,
      pinScreen: this.getPinScreenPos(),
      lastShotYards: this.lastShotYards,
      muted: audioManager.muted,
      tomahawkActive: this.tomahawkActive,
      ballX: this.physics.pos.x,
      ballZ: this.physics.pos.z,
      aimYaw: this.aimYaw,
    });
  }

  public dispose() {
    cancelAnimationFrame(this.animFrameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
