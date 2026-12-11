import * as THREE from 'three';
import { ClubSpec } from './Clubs';
import {
  getTerrainHeight,
  getTerrainNormal,
  getSurfaceType,
  PIN_POS,
  HOLE_RADIUS,
  WATER_LEVEL,
  SurfaceType,
} from './CourseData';
import { audioManager } from './AudioManager';

export interface ShotParams {
  club: ClubSpec;
  aimYaw: number; // radians, 0 = -Z
  powerFrac: number; // 0..1
  impactOffset: number; // -1..1 (0 = PangYa!)
  spinX: number; // -1..1 (sidespin)
  spinY: number; // -1..1 (topspin < 0, backspin > 0)
  wind: { x: number; z: number };
  lieSurface: SurfaceType;
  isTomahawk?: boolean;
}

export type BallEvent = 'none' | 'stopped' | 'cup_in' | 'water_hazard';

export class BallPhysics {
  public pos = new THREE.Vector3(0, 3.2, 0);
  public vel = new THREE.Vector3(0, 0, 0);
  public isMoving = false;
  public isAirborne = false;

  private spinX = 0;
  private spinY = 0;
  private wind = { x: 0, z: 0 };
  private isPutt = false;
  private restTimer = 0;
  private bounceCooldown = 0;

  public launch(params: ShotParams) {
    const { club, aimYaw, powerFrac, impactOffset, spinX, spinY, wind, lieSurface } = params;
    this.wind = wind;
    this.spinX = spinX + impactOffset * 0.65;
    this.spinY = spinY;
    this.isPutt = !!club.isPutter;
    this.restTimer = 0;
    this.bounceCooldown = 0;

    // Surface power penalty
    let surfFactor = 1.0;
    if (lieSurface === 'rough') surfFactor = 0.85;
    else if (lieSurface === 'bunker') surfFactor = 0.68;

    // Impact error penalty
    const accuracyPenalty = 1 - Math.abs(impactOffset) * 0.12;
    const effectivePower = Math.max(0.05, powerFrac) * surfFactor * accuracyPenalty;

    // Aim deviation from missed PangYa impact
    const yawError = impactOffset * (club.isPutter ? 0.08 : 0.14);
    const finalYaw = aimYaw + yawError;
    const dirX = -Math.sin(finalYaw);
    const dirZ = -Math.cos(finalYaw);

    if (club.isPutter) {
      // Putting: pure ground roll calibrated to ~35y max
      const puttSpeed = effectivePower * 21.5;
      this.vel.set(dirX * puttSpeed, 0, dirZ * puttSpeed);
      this.isAirborne = false;
    } else {
      // Calibrated so 1W (230y) -> carry ~180y + roll ~50y
      const gravity = 24.0;
      const loftDeg = params.isTomahawk ? Math.min(58, club.loftDeg + 20) : club.loftDeg;
      const loftRad = (loftDeg * Math.PI) / 180;
      const carryScale = params.isTomahawk ? 1.05 : 1 - club.rollFactor * 0.55;
      const targetCarry = club.maxYards * carryScale * effectivePower;
      const sin2 = Math.max(0.25, Math.sin(2 * loftRad));
      const speed = Math.sqrt((targetCarry * gravity) / sin2) * 1.05;

      const horizSpeed = speed * Math.cos(loftRad);
      const vertSpeed = speed * Math.sin(loftRad);

      this.vel.set(dirX * horizSpeed, vertSpeed, dirZ * horizSpeed);
      this.isAirborne = true;
      if (params.isTomahawk) {
        this.spinY = 0.95; // Tomahawk drops and stops
      }
    }

    this.isMoving = true;
  }

  public step(dt: number): BallEvent {
    if (!this.isMoving) return 'none';
    if (this.bounceCooldown > 0) this.bounceCooldown -= dt;

    const gravity = 24.0;

    if (this.isAirborne) {
      // Gravity
      this.vel.y -= gravity * dt;

      // Air drag
      const drag = 0.0028 * this.vel.length();
      this.vel.x -= this.vel.x * drag * dt;
      this.vel.z -= this.vel.z * drag * dt;

      // Wind influence (stronger at higher altitude)
      const windFactor = 0.24;
      this.vel.x += this.wind.x * windFactor * dt;
      this.vel.z += this.wind.z * windFactor * dt;

      // Magnus sidespin curve
      const horizLen = Math.hypot(this.vel.x, this.vel.z);
      if (horizLen > 1) {
        const rightX = -this.vel.z / horizLen;
        const rightZ = this.vel.x / horizLen;
        const curveAccel = this.spinX * 4.2;
        this.vel.x += rightX * curveAccel * dt;
        this.vel.z += rightZ * curveAccel * dt;
      }
    }

    // Integrate position
    this.pos.addScaledVector(this.vel, dt);

    // Check water hazard or out-of-map bounds
    const surf = getSurfaceType(this.pos.x, this.pos.z);
    const outOfMap = Math.abs(this.pos.x) > 125 || this.pos.z > 45 || this.pos.z < -495;
    if (outOfMap || this.pos.y <= WATER_LEVEL || (surf === 'water' && this.pos.y <= WATER_LEVEL + 0.3)) {
      this.isMoving = false;
      return 'water_hazard';
    }

    // Check cup-in
    const distToPin = Math.hypot(this.pos.x - PIN_POS.x, this.pos.z - PIN_POS.z);
    const groundY = getTerrainHeight(this.pos.x, this.pos.z);
    const speed = this.vel.length();
    if (distToPin <= HOLE_RADIUS && this.pos.y <= groundY + 0.6 && speed < 15) {
      this.pos.set(PIN_POS.x, groundY - 0.1, PIN_POS.z);
      this.vel.set(0, 0, 0);
      this.isMoving = false;
      audioManager.playCupIn();
      return 'cup_in';
    }

    // Terrain collision & rolling
    if (!this.isAirborne || this.pos.y <= groundY + 0.14) {
      this.pos.y = groundY + 0.14;
      const normal = getTerrainNormal(this.pos.x, this.pos.z);

      if (this.isAirborne && this.vel.y < -2.4) {
        // Bounce
        const restitution = surf === 'bunker' ? 0.12 : surf === 'rough' ? 0.28 : surf === 'green' ? 0.36 : 0.42;
        const vDotN = this.vel.x * normal.x + this.vel.y * normal.y + this.vel.z * normal.z;
        if (vDotN < 0) {
          this.vel.x -= (1 + restitution) * vDotN * normal.x;
          this.vel.y -= (1 + restitution) * vDotN * normal.y;
          this.vel.z -= (1 + restitution) * vDotN * normal.z;

          // Damp horizontal speed on bounce so high-speed drives don't roll 500+ yards
          const surfBounceDamp = surf === 'bunker' ? 0.25 : surf === 'rough' ? 0.48 : surf === 'green' ? 0.68 : 0.62;
          const spinBrake = Math.max(0.3, 1 - this.spinY * 0.25);
          this.vel.x *= surfBounceDamp * spinBrake;
          this.vel.z *= surfBounceDamp * spinBrake;

          if (this.spinY > 0.3 && (surf === 'green' || surf === 'fairway')) {
            const hLen = Math.hypot(this.vel.x, this.vel.z) || 1;
            this.vel.x -= (this.vel.x / hLen) * this.spinY * 1.4;
            this.vel.z -= (this.vel.z / hLen) * this.spinY * 1.4;
          }
          this.spinY *= 0.3;

          if (this.bounceCooldown <= 0) {
            audioManager.playBounce(surf);
            this.bounceCooldown = 0.12;
          }
        }
        this.isAirborne = this.vel.y > 1.8;
      } else {
        // Rolling on surface
        this.isAirborne = false;
        this.vel.y = 0;

        // Slope gravity along terrain normal
        const slopeAccel = this.isPutt ? 12.5 : 10.0;
        this.vel.x += normal.x * slopeAccel * dt;
        this.vel.z += normal.z * slopeAccel * dt;

        // Rolling friction by surface (exponential damping + linear stop)
        let damp = 1.6;
        let friction = 6.5;
        if (surf === 'green') {
          damp = 0.85;
          friction = 3.2;
        } else if (surf === 'fairway' || surf === 'tee') {
          damp = 1.55;
          friction = 6.0;
        } else if (surf === 'rough') {
          damp = 3.2;
          friction = 12.0;
        } else if (surf === 'bunker') {
          damp = 6.0;
          friction = 20.0;
        } else if (surf === 'path') {
          damp = 1.3;
          friction = 5.0;
        }

        const dampFactor = Math.exp(-damp * dt);
        this.vel.x *= dampFactor;
        this.vel.z *= dampFactor;

        const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
        if (horizSpeed > 0.01) {
          const decel = Math.min(horizSpeed, friction * dt);
          this.vel.x -= (this.vel.x / horizSpeed) * decel;
          this.vel.z -= (this.vel.z / horizSpeed) * decel;
        }
      }
    }

    // Check stop condition
    const totalHoriz = Math.hypot(this.vel.x, this.vel.z);
    if (!this.isAirborne && totalHoriz < 0.22) {
      this.restTimer += dt;
      if (this.restTimer > 0.22) {
        this.vel.set(0, 0, 0);
        this.isMoving = false;
        return 'stopped';
      }
    } else {
      this.restTimer = 0;
    }

    return 'none';
  }
}
