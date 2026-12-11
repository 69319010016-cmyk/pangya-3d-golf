import * as THREE from 'three';
import { getTerrainHeight, PIN_POS } from './CourseData';

export type CameraMode = 'aim' | 'zoom' | 'follow' | 'putt' | 'hole_out';

export class CameraController {
  private currentPos = new THREE.Vector3(0, 8, 12);
  private currentLook = new THREE.Vector3(0, 4, -30);

  public snapToAim(ballPos: THREE.Vector3, aimYaw: number, isPutting: boolean) {
    const dirX = -Math.sin(aimYaw);
    const dirZ = -Math.cos(aimYaw);

    if (isPutting) {
      this.currentPos.set(ballPos.x - dirX * 7.5, ballPos.y + 3.2, ballPos.z - dirZ * 7.5);
      this.currentLook.set(ballPos.x + dirX * 14, ballPos.y + 0.5, ballPos.z + dirZ * 14);
    } else {
      // Classic PangYa low-behind-shoulder view matching the reference image
      this.currentPos.set(ballPos.x - dirX * 7.2, ballPos.y + 2.4, ballPos.z - dirZ * 7.2);
      this.currentLook.set(ballPos.x + dirX * 42, ballPos.y + 4.5, ballPos.z + dirZ * 42);
    }
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    mode: CameraMode,
    ballPos: THREE.Vector3,
    ballVel: THREE.Vector3,
    aimYaw: number,
    landingEstimateYards: number
  ) {
    const targetPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();
    const dirX = -Math.sin(aimYaw);
    const dirZ = -Math.cos(aimYaw);

    if (mode === 'aim') {
      targetPos.set(ballPos.x - dirX * 7.2, ballPos.y + 2.4, ballPos.z - dirZ * 7.2);
      targetLook.set(ballPos.x + dirX * 42, ballPos.y + 4.5, ballPos.z + dirZ * 42);
    } else if (mode === 'putt') {
      targetPos.set(ballPos.x - dirX * 7.0, ballPos.y + 3.1, ballPos.z - dirZ * 7.0);
      targetLook.set(ballPos.x + dirX * 14, ballPos.y + 0.3, ballPos.z + dirZ * 14);
    } else if (mode === 'zoom') {
      // High overhead view near the projected landing zone
      const lx = ballPos.x + dirX * landingEstimateYards;
      const lz = ballPos.z + dirZ * landingEstimateYards;
      const ly = getTerrainHeight(lx, lz);
      targetPos.set(lx - dirX * 26, ly + 28, lz - dirZ * 26);
      targetLook.set(lx, ly + 1, lz);
    } else if (mode === 'follow') {
      const hSpeed = Math.hypot(ballVel.x, ballVel.z);
      const backX = hSpeed > 1 ? -ballVel.x / hSpeed : -dirX;
      const backZ = hSpeed > 1 ? -ballVel.z / hSpeed : -dirZ;
      targetPos.set(ballPos.x + backX * 10.5, Math.max(ballPos.y + 3.8, getTerrainHeight(ballPos.x, ballPos.z) + 3.0), ballPos.z + backZ * 10.5);
      targetLook.copy(ballPos).add(new THREE.Vector3(0, 0.8, 0));
    } else if (mode === 'hole_out') {
      const pinY = getTerrainHeight(PIN_POS.x, PIN_POS.z);
      targetPos.set(PIN_POS.x + 8, pinY + 5, PIN_POS.z + 10);
      targetLook.set(PIN_POS.x, pinY + 1, PIN_POS.z);
    }

    const lerpRate = mode === 'follow' ? 7.5 : 5.5;
    const alpha = 1 - Math.exp(-lerpRate * dt);
    this.currentPos.lerp(targetPos, alpha);
    this.currentLook.lerp(targetLook, alpha);

    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
  }
}
