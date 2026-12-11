import * as THREE from 'three';
import {
  getTerrainHeight,
  getTerrainNormal,
  getSurfaceType,
  PIN_POS,
  TEE_POS,
  WATER_LEVEL,
} from './CourseData';

export interface CourseSceneObjects {
  root: THREE.Group;
  flagMesh: THREE.Mesh;
  beamMesh: THREE.Mesh;
  greenGridGroup: THREE.Group;
  clouds: THREE.Group[];
  waterMesh: THREE.Mesh;
  update: (time: number, isPutting: boolean) => void;
}

function createTeePadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const cx = 256;
  const cy = 256;

  // Outer yellow-green ring
  ctx.fillStyle = '#c8e048';
  ctx.beginPath();
  ctx.arc(cx, cy, 252, 0, Math.PI * 2);
  ctx.fill();

  // Main ocean-teal base
  ctx.fillStyle = '#2596be';
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.fill();

  // Swirl patterns (green & cyan arcs)
  ctx.fillStyle = '#3dc47e';
  ctx.beginPath();
  ctx.arc(cx - 45, cy - 30, 120, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#29b6d8';
  ctx.beginPath();
  ctx.arc(cx + 60, cy + 40, 100, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#6fe067';
  ctx.beginPath();
  ctx.arc(cx + 25, cy - 65, 72, 0, Math.PI * 2);
  ctx.fill();

  // Center tee circle
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCatFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d9cbb8';
  ctx.fillRect(0, 0, 256, 256);

  // Cute eyes ^ ^
  ctx.strokeStyle = '#3b2f2f';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(84, 110, 16, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(172, 110, 16, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();

  // Blush
  ctx.fillStyle = 'rgba(240, 130, 130, 0.55)';
  ctx.beginPath();
  ctx.ellipse(66, 136, 16, 9, 0, 0, Math.PI * 2);
  ctx.ellipse(190, 136, 16, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // w mouth
  ctx.beginPath();
  ctx.moveTo(104, 140);
  ctx.quadraticCurveTo(116, 158, 128, 140);
  ctx.quadraticCurveTo(140, 158, 152, 140);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildLushTree(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45 * scale, 0.75 * scale, 4.5 * scale, 8), trunkMat);
  trunk.position.y = 2.2 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  const leafColors = [0x2e7d32, 0x388e3c, 0x43a047, 0x558b2f];
  const blobs = [
    { x: 0, y: 5.8, z: 0, r: 3.1 },
    { x: -1.9, y: 4.8, z: 1.0, r: 2.3 },
    { x: 2.0, y: 5.0, z: -0.8, r: 2.4 },
    { x: 0.4, y: 7.4, z: 0.6, r: 2.2 },
    { x: -0.9, y: 5.2, z: -1.7, r: 2.1 },
  ];
  blobs.forEach((b, idx) => {
    const mat = new THREE.MeshStandardMaterial({ color: leafColors[idx % leafColors.length], roughness: 0.85 });
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(b.r * scale, 1), mat);
    mesh.position.set(b.x * scale, b.y * scale, b.z * scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  });
  return g;
}

function buildGiantMushroom(height: number, capRadius: number, tiltX: number, tiltZ: number): THREE.Group {
  const g = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({ color: 0xded3be, roughness: 0.8 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(capRadius * 0.12, capRadius * 0.18, height, 10), stemMat);
  stem.position.y = height * 0.5;
  stem.castShadow = true;
  g.add(stem);

  const capGeo = new THREE.ConeGeometry(capRadius, capRadius * 0.55, 14);
  const capMat = new THREE.MeshStandardMaterial({ color: 0x8f4e2a, roughness: 0.72 });
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.y = height;
  cap.rotation.set(tiltX, 0, tiltZ);
  cap.castShadow = true;
  cap.receiveShadow = true;
  g.add(cap);

  // Underside gills
  const gillMat = new THREE.MeshStandardMaterial({ color: 0x5c3621, roughness: 0.9, side: THREE.DoubleSide });
  const gill = new THREE.Mesh(new THREE.CircleGeometry(capRadius * 0.96, 14), gillMat);
  gill.position.y = height - capRadius * 0.25;
  gill.rotation.set(Math.PI / 2 + tiltX, 0, tiltZ);
  g.add(gill);

  return g;
}

function buildPalmTree(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5333, roughness: 0.9 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * scale, 0.45 * scale, 8 * scale, 7), trunkMat);
  trunk.position.y = 4 * scale;
  trunk.rotation.z = 0.08;
  trunk.castShadow = true;
  g.add(trunk);

  const frondMat = new THREE.MeshStandardMaterial({ color: 0x3b8c3b, roughness: 0.8, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.9 * scale, 3.8 * scale, 4), frondMat);
    frond.position.set(Math.cos(angle) * 1.4 * scale - 0.3 * scale, 7.8 * scale, Math.sin(angle) * 1.4 * scale);
    frond.rotation.z = -Math.PI * 0.35;
    frond.rotation.y = -angle;
    frond.castShadow = true;
    g.add(frond);
  }
  return g;
}

function buildCatMascot(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd9cbb8, roughness: 0.75 });
  const faceMat = new THREE.MeshStandardMaterial({ map: createCatFaceTexture(), roughness: 0.75 });

  // Slightly tapered stone/box body
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 2.2, 4), [
    bodyMat,
    bodyMat,
    bodyMat,
    bodyMat,
  ]);
  body.rotation.y = Math.PI / 4;
  body.position.y = 1.1;
  body.castShadow = true;
  g.add(body);

  // Front face plate
  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), faceMat);
  facePlane.position.set(0, 1.15, 0.82);
  facePlane.rotation.x = -0.12;
  g.add(facePlane);

  // Cat ears
  const earGeo = new THREE.ConeGeometry(0.35, 0.6, 4);
  const earL = new THREE.Mesh(earGeo, bodyMat);
  earL.position.set(-0.52, 2.35, 0);
  earL.rotation.y = Math.PI / 4;
  earL.castShadow = true;
  const earR = new THREE.Mesh(earGeo, bodyMat);
  earR.position.set(0.52, 2.35, 0);
  earR.rotation.y = Math.PI / 4;
  earR.castShadow = true;
  g.add(earL, earR);

  return g;
}

function buildLighthouse(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.65 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd69e2e, roughness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2d3748, roughness: 0.5 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.2, 4, 12), whiteMat);
  base.position.y = 2;
  base.castShadow = true;
  g.add(base);

  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.0, 18, 12), whiteMat);
  tower.position.y = 13;
  tower.castShadow = true;
  g.add(tower);

  const ring = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 1.2, 12), goldMat);
  ring.position.y = 22.2;
  g.add(ring);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 3.2, 10), darkMat);
  lantern.position.y = 24.4;
  g.add(lantern);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 3.2, 12), goldMat);
  roof.position.y = 27.6;
  roof.castShadow = true;
  g.add(roof);

  return g;
}

function buildSignpost(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.9 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.4, 8), woodMat);
  post.position.y = 1.7;
  post.castShadow = true;
  g.add(post);

  const board1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.42, 0.14), woodMat);
  board1.position.set(0.25, 2.8, 0);
  board1.rotation.y = 0.25;
  board1.castShadow = true;
  const board2 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.38, 0.14), woodMat);
  board2.position.set(-0.2, 2.25, 0);
  board2.rotation.y = -0.3;
  board2.castShadow = true;
  g.add(board1, board2);

  return g;
}

export function createCourseScene(scene: THREE.Scene): CourseSceneObjects {
  const root = new THREE.Group();
  scene.add(root);

  // Sky background & atmospheric fog
  scene.background = new THREE.Color(0x74b9ef);
  scene.fog = new THREE.FogExp2(0x9bd2f5, 0.0014);

  // Lighting
  const hemi = new THREE.HemisphereLight(0xdff4ff, 0x3b6e38, 0.85);
  root.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff5de, 1.55);
  sun.position.set(95, 130, 50);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 600;
  sun.shadow.camera.left = -120;
  sun.shadow.camera.right = 120;
  sun.shadow.camera.top = 120;
  sun.shadow.camera.bottom = -460;
  sun.shadow.bias = -0.0005;
  root.add(sun);

  // Ocean plane
  const waterGeo = new THREE.PlaneGeometry(1600, 1600);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x1c88b8,
    roughness: 0.22,
    metalness: 0.15,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(0, WATER_LEVEL, -220);
  waterMesh.receiveShadow = true;
  root.add(waterMesh);

  // Terrain Mesh (260 wide x 540 long)
  const width = 260;
  const depth = 540;
  const segX = 130;
  const segZ = 270;
  const terrainGeo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  terrainGeo.rotateX(-Math.PI / 2);
  // Shift so z goes from +40 down to -500
  terrainGeo.translate(0, 0, -230);

  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const color = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    const surf = getSurfaceType(x, z);
    if (surf === 'green') {
      color.setHex(0x4fd15a);
    } else if (surf === 'fairway') {
      // Subtle PangYa mowed stripe effect
      const stripe = Math.floor((z + 500) / 8) % 2 === 0;
      color.setHex(stripe ? 0x54b848 : 0x48a83e);
    } else if (surf === 'tee') {
      color.setHex(0x48a83e);
    } else if (surf === 'bunker') {
      color.setHex(0xebd294);
    } else if (surf === 'path') {
      color.setHex(0xc9b07d);
    } else if (surf === 'water') {
      color.setHex(0xc4b082);
    } else {
      // Rough with slight variation
      const noise = Math.sin(x * 0.2) * Math.cos(z * 0.2) * 0.04;
      color.setRGB(0.22 + noise, 0.50 + noise, 0.18);
    }
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // Circular Patterned Tee Pad (matching reference)
  const teePadGeo = new THREE.CircleGeometry(6.2, 48);
  const teePadMat = new THREE.MeshStandardMaterial({
    map: createTeePadTexture(),
    roughness: 0.85,
  });
  const teePad = new THREE.Mesh(teePadGeo, teePadMat);
  teePad.rotation.x = -Math.PI / 2;
  teePad.position.set(TEE_POS.x, getTerrainHeight(TEE_POS.x, TEE_POS.z) + 0.04, TEE_POS.z);
  teePad.receiveShadow = true;
  root.add(teePad);

  // Left-side lush trees (matching reference)
  const leftTrees = [
    { x: -24, z: -18, s: 1.55 },
    { x: -34, z: -48, s: 1.35 },
    { x: -46, z: -95, s: 1.7 },
    { x: -38, z: -175, s: 1.4 },
    { x: -25, z: -310, s: 1.5 },
  ];
  leftTrees.forEach((t) => {
    const tree = buildLushTree(t.s);
    tree.position.set(t.x, getTerrainHeight(t.x, t.z) - 0.3, t.z);
    root.add(tree);
  });

  // Right-side Giant Mushrooms cluster (matching reference)
  const mushrooms = [
    { x: 14.5, z: -16, h: 6.2, r: 2.3, tx: 0.08, tz: -0.06 },
    { x: 18.0, z: -19, h: 8.8, r: 3.1, tx: -0.05, tz: 0.08 },
    { x: 22.5, z: -15, h: 9.6, r: 3.3, tx: 0.06, tz: 0.05 },
    { x: 25.0, z: -22, h: 7.4, r: 2.5, tx: -0.08, tz: -0.04 },
    { x: 16.5, z: -26, h: 5.5, r: 2.0, tx: 0.04, tz: -0.07 },
    { x: 20.5, z: -30, h: 6.8, r: 2.4, tx: -0.04, tz: 0.06 },
    { x: 27.5, z: -28, h: 4.8, r: 1.8, tx: 0.05, tz: 0.03 },
  ];
  mushrooms.forEach((m) => {
    const mush = buildGiantMushroom(m.h, m.r, m.tx, m.tz);
    mush.position.set(m.x, getTerrainHeight(m.x, m.z) - 0.2, m.z);
    root.add(mush);
  });

  // Cat Mascot & Rock on right side near tee
  const cat = buildCatMascot();
  cat.position.set(8.2, getTerrainHeight(8.2, -13.5) - 0.1, -13.5);
  cat.rotation.y = -0.35;
  root.add(cat);

  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6f685f, roughness: 0.95 });
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.3, 1), rockMat);
  rock.scale.set(1.3, 0.85, 1.1);
  rock.position.set(12.2, getTerrainHeight(12.2, -14.5) + 0.4, -14.5);
  rock.castShadow = true;
  root.add(rock);

  // Wooden Signpost
  const sign = buildSignpost();
  sign.position.set(6.8, getTerrainHeight(6.8, -20.5) - 0.1, -20.5);
  root.add(sign);

  // Coastal Lighthouse (distant right-center)
  const lighthouse = buildLighthouse();
  lighthouse.position.set(50, getTerrainHeight(50, -300) - 0.5, -300);
  root.add(lighthouse);

  // Palm trees along right coast & near green
  const palms = [
    { x: 38, z: -120, s: 1.2 },
    { x: 42, z: -195, s: 1.35 },
    { x: 44, z: -345, s: 1.25 },
    { x: 46, z: -410, s: 1.4 },
    { x: -22, z: -425, s: 1.3 },
  ];
  palms.forEach((p) => {
    const palm = buildPalmTree(p.s);
    palm.position.set(p.x, getTerrainHeight(p.x, p.z) - 0.2, p.z);
    root.add(palm);
  });

  // Yellow Fairway Yardage Pillars (like the yellow markers seen mid-fairway in reference)
  const markerMat = new THREE.MeshStandardMaterial({ color: 0xe6b830, roughness: 0.6 });
  [
    { x: -12, z: -175 },
    { x: 18, z: -175 },
  ].forEach((m) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 3.2, 8), markerMat);
    pillar.position.set(m.x, getTerrainHeight(m.x, m.z) + 1.5, m.z);
    pillar.castShadow = true;
    root.add(pillar);
  });

  // Hole Cup, Flagstick & Light Beam at PIN_POS
  const pinY = getTerrainHeight(PIN_POS.x, PIN_POS.z);
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48, 0.48, 0.2, 20),
    new THREE.MeshBasicMaterial({ color: 0x111111 })
  );
  cup.position.set(PIN_POS.x, pinY + 0.02, PIN_POS.z);
  root.add(cup);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 6.5, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
  );
  pole.position.set(PIN_POS.x, pinY + 3.25, PIN_POS.z);
  pole.castShadow = true;
  root.add(pole);

  const flagMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 1.3, 6, 2),
    new THREE.MeshStandardMaterial({ color: 0xff4757, side: THREE.DoubleSide, roughness: 0.6 })
  );
  flagMesh.position.set(PIN_POS.x + 1.1, pinY + 5.7, PIN_POS.z);
  root.add(flagMesh);

  // Translucent Cyan-Green Pin Light Beam (signature PangYa target beam)
  const beamGeo = new THREE.CylinderGeometry(0.35, 0.9, 130, 12, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x38ef7d,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.set(PIN_POS.x, pinY + 65, PIN_POS.z);
  root.add(beamMesh);

  // Green Slope Grid (visible when putting)
  const greenGridGroup = new THREE.Group();
  const dotGeo = new THREE.SphereGeometry(0.14, 6, 6);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xfff176 });
  for (let gx = -14; gx <= 14; gx += 3.5) {
    for (let gz = -14; gz <= 14; gz += 3.5) {
      if (Math.hypot(gx, gz) > 15.5) continue;
      const wx = PIN_POS.x + gx;
      const wz = PIN_POS.z + gz;
      const wy = getTerrainHeight(wx, wz) + 0.12;
      const n = getTerrainNormal(wx, wz);
      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.position.set(wx, wy, wz);
      dot.userData = { baseX: wx, baseZ: wz, wy, nx: n.x, nz: n.z };
      greenGridGroup.add(dot);
    }
  }
  greenGridGroup.visible = false;
  root.add(greenGridGroup);

  // Fluffy Clouds
  const clouds: THREE.Group[] = [];
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  for (let i = 0; i < 12; i++) {
    const cg = new THREE.Group();
    const parts = 3 + (i % 3);
    for (let p = 0; p < parts; p++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(8 + (p % 2) * 4, 10, 10), cloudMat);
      puff.position.set((p - 1) * 9, (p % 2) * 2.5, (p % 3) * 3);
      puff.scale.set(1.4, 0.75, 1.0);
      cg.add(puff);
    }
    cg.position.set(-180 + i * 38, 65 + (i % 4) * 12, -260 - (i % 3) * 90);
    clouds.push(cg);
    root.add(cg);
  }

  return {
    root,
    flagMesh,
    beamMesh,
    greenGridGroup,
    clouds,
    waterMesh,
    update(time: number, isPutting: boolean) {
      // Gentle ocean wave shimmer
      waterMesh.position.y = WATER_LEVEL + Math.sin(time * 1.2) * 0.08;

      // Flutter flag
      flagMesh.rotation.y = Math.sin(time * 4.5) * 0.18;
      // Pulse beam
      beamMesh.visible = !isPutting;
      (beamMesh.material as THREE.MeshBasicMaterial).opacity = 0.18 + Math.sin(time * 2.5) * 0.06;

      // Drift clouds slowly
      clouds.forEach((c, idx) => {
        c.position.x += 0.015 * (idx % 2 === 0 ? 1 : 0.7);
        if (c.position.x > 260) c.position.x = -260;
      });

      // Animate green slope dots in putting mode
      greenGridGroup.visible = isPutting;
      if (isPutting) {
        const phase = (time * 1.4) % 1;
        greenGridGroup.children.forEach((child) => {
          const { baseX, baseZ, wy, nx, nz } = child.userData;
          child.position.set(baseX + nx * phase * 24, wy, baseZ + nz * phase * 24);
        });
      }
    },
  };
}
