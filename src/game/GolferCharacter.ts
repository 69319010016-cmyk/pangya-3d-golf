import * as THREE from 'three';

/**
 * Stylized straw-hat golfer character matching the reference screenshot
 * (straw hat, white t-shirt, red shorts, sandals, golf club).
 */
export class GolferCharacter {
  public group: THREE.Group;
  private torsoGroup: THREE.Group;
  private armsGroup: THREE.Group;
  private swingState: 'idle' | 'backswing' | 'downswing' | 'follow' = 'idle';
  private animTime = 0;

  constructor() {
    this.group = new THREE.Group();
    this.torsoGroup = new THREE.Group();
    this.armsGroup = new THREE.Group();

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.75 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f7, roughness: 0.8 });
    const shortsMat = new THREE.MeshStandardMaterial({ color: 0xb92b27, roughness: 0.8 });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xc9a35b, roughness: 0.85 });
    const hatBandMat = new THREE.MeshStandardMaterial({ color: 0x4a3520, roughness: 0.8 });
    const sandalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x2b211a, roughness: 0.85 });
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0x4a5568, metalness: 0.6, roughness: 0.3 });
    const headClubMat = new THREE.MeshStandardMaterial({ color: 0x2d3748, metalness: 0.8, roughness: 0.25 });

    // Legs
    const legGeo = new THREE.CylinderGeometry(0.11, 0.09, 0.78, 8);
    const legL = new THREE.Mesh(legGeo, skinMat);
    legL.position.set(-0.16, 0.42, 0);
    legL.castShadow = true;
    const legR = new THREE.Mesh(legGeo, skinMat);
    legR.position.set(0.16, 0.42, 0);
    legR.castShadow = true;
    this.group.add(legL, legR);

    // Sandals
    const footGeo = new THREE.BoxGeometry(0.16, 0.08, 0.34);
    const footL = new THREE.Mesh(footGeo, sandalMat);
    footL.position.set(-0.16, 0.05, 0.06);
    const footR = new THREE.Mesh(footGeo, sandalMat);
    footR.position.set(0.16, 0.05, 0.06);
    this.group.add(footL, footR);

    // Red Shorts
    const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.42, 10), shortsMat);
    shorts.position.y = 0.92;
    shorts.castShadow = true;
    this.group.add(shorts);

    // Torso pivot
    this.torsoGroup.position.set(0, 1.1, 0);
    this.group.add(this.torsoGroup);

    // White T-shirt
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.65, 10), shirtMat);
    torso.position.y = 0.32;
    torso.rotation.x = 0.22; // Slight athletic lean toward ball
    torso.castShadow = true;
    this.torsoGroup.add(torso);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 14), skinMat);
    head.position.set(0, 0.85, 0.14);
    head.castShadow = true;
    this.torsoGroup.add(head);

    // Hair
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    hair.position.set(0, 0.87, 0.12);
    hair.rotation.x = -0.2;
    this.torsoGroup.add(hair);

    // Straw Hat (brim + crown + band)
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 1.03, 0.12);
    hatGroup.rotation.x = -0.15;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.04, 18), hatMat);
    brim.castShadow = true;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.24, 14), hatMat);
    crown.position.y = 0.13;
    crown.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.285, 0.06, 14), hatBandMat);
    band.position.y = 0.05;
    hatGroup.add(brim, crown, band);
    this.torsoGroup.add(hatGroup);

    // Arms & Golf Club pivot
    this.armsGroup.position.set(0, 0.58, 0.14);
    this.torsoGroup.add(this.armsGroup);

    const armGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.62, 8);
    const armL = new THREE.Mesh(armGeo, skinMat);
    armL.position.set(-0.22, -0.25, 0.14);
    armL.rotation.set(-0.45, 0, -0.3);
    const armR = new THREE.Mesh(armGeo, skinMat);
    armR.position.set(0.22, -0.25, 0.14);
    armR.rotation.set(-0.45, 0, 0.3);
    this.armsGroup.add(armL, armR);

    // Golf Club
    const clubGroup = new THREE.Group();
    clubGroup.position.set(0, -0.48, 0.3);
    clubGroup.rotation.x = 0.45;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.35, 6), shaftMat);
    shaft.position.y = -0.58;
    const clubHead = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.24), headClubMat);
    clubHead.position.set(0, -1.25, 0.08);
    clubHead.castShadow = true;
    clubGroup.add(shaft, clubHead);
    this.armsGroup.add(clubGroup);
  }

  /**
   * Positions the golfer beside the ball, facing perpendicular to the aim direction.
   */
  public placeAtBall(ballPos: THREE.Vector3, aimYaw: number) {
    // Golfer stands to the left of the aim line (-X in aim space)
    const rightX = Math.cos(aimYaw);
    const rightZ = -Math.sin(aimYaw);
    this.group.position.set(ballPos.x - rightX * 1.15, ballPos.y, ballPos.z - rightZ * 1.15);
    // Face toward the ball (+right vector)
    this.group.rotation.y = aimYaw + Math.PI / 2;
  }

  public triggerBackswing() {
    this.swingState = 'backswing';
    this.animTime = 0;
  }

  public triggerSwing() {
    this.swingState = 'downswing';
    this.animTime = 0;
  }

  public resetPose() {
    this.swingState = 'idle';
    this.animTime = 0;
    this.torsoGroup.rotation.set(0, 0, 0);
    this.armsGroup.rotation.set(0, 0, 0);
  }

  public update(dt: number) {
    this.animTime += dt;
    if (this.swingState === 'idle') {
      this.armsGroup.rotation.z = Math.sin(this.animTime * 2.2) * 0.03;
    } else if (this.swingState === 'backswing') {
      const t = Math.min(1, this.animTime * 2.4);
      this.torsoGroup.rotation.y = -0.45 * t;
      this.armsGroup.rotation.z = -1.35 * t;
    } else if (this.swingState === 'downswing') {
      const t = Math.min(1, this.animTime * 7.5);
      this.torsoGroup.rotation.y = -0.45 + 1.15 * t;
      this.armsGroup.rotation.z = -1.35 + 2.85 * t;
      if (t >= 1) {
        this.swingState = 'follow';
        this.animTime = 0;
      }
    } else if (this.swingState === 'follow') {
      // Hold follow-through pose
      this.torsoGroup.rotation.y = 0.7;
      this.armsGroup.rotation.z = 1.5;
    }
  }
}
