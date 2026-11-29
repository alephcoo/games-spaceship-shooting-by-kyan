import * as THREE from 'three';
import type { EnemyKind } from '../engine/types';
import { createDiegeticArcMaterial, createShieldMaterial } from './ProceduralShaders';

export interface PlayerShipRig {
  root: THREE.Group;
  hullGroup: THREE.Group;
  thrusters: THREE.Mesh[];
  shieldMesh: THREE.Mesh;
  shieldMat: THREE.ShaderMaterial;
  diegeticMesh: THREE.Mesh;
  diegeticMat: THREE.ShaderMaterial;
  hitboxDot: THREE.Mesh;
  accentMats: THREE.MeshStandardMaterial[];
}

export interface EnemyMeshRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  spinner: THREE.Object3D | null;
  hullMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
}

export interface BossMeshRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftTurret: THREE.Group;
  rightTurret: THREE.Group;
  coreGroup: THREE.Group;
  shieldMesh: THREE.Mesh;
  shieldMat: THREE.ShaderMaterial;
  hullMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
}

// Shared static geometries created once to minimize GPU memory footprint
const sharedGeos = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cone: new THREE.ConeGeometry(0.5, 1, 8),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  octa: new THREE.OctahedronGeometry(0.5, 0),
  torus: new THREE.TorusGeometry(1, 0.08, 8, 28),
  sphere: new THREE.SphereGeometry(1, 24, 18),
};

function createExtrudedWing(
  points: Array<[number, number]>,
  depth: number,
  bevelSize = 0.04
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize,
    bevelThickness: bevelSize,
  });
  // Lay wing flat on XZ plane: shape X -> +X, shape Y -> -Z (forward)
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

/**
 * Builds the player's "Aegis-VII Starhawk" starfighter pointing along -Z.
 */
export function buildPlayerShip(): PlayerShipRig {
  const root = new THREE.Group();
  const hullGroup = new THREE.Group();
  root.add(hullGroup);

  const primaryArmor = new THREE.MeshStandardMaterial({
    color: 0xdbe7f3,
    metalness: 0.82,
    roughness: 0.2,
  });

  const darkTitanium = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.86,
    roughness: 0.26,
  });

  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x091a2e,
    metalness: 0.3,
    roughness: 0.06,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.55,
  });

  const cyanTrim = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    metalness: 0.3,
    roughness: 0.2,
    emissive: 0x22d3ee,
    emissiveIntensity: 2.4,
  });

  const thrusterMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Main sleek fuselage spine
  const fuselageGeo = new THREE.ConeGeometry(0.36, 2.5, 6);
  fuselageGeo.rotateX(-Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeo, primaryArmor);
  fuselage.scale.set(1.05, 0.62, 1.0);
  fuselage.position.set(0, 0.04, -0.15);
  hullGroup.add(fuselage);

  // Armored lower keel / belly
  const keel = new THREE.Mesh(sharedGeos.box, darkTitanium);
  keel.scale.set(0.46, 0.22, 1.55);
  keel.position.set(0, -0.06, 0.08);
  hullGroup.add(keel);

  // Tinted glass cockpit canopy
  const canopyGeo = new THREE.SphereGeometry(0.24, 16, 12);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.scale.set(0.82, 0.62, 2.2);
  canopy.position.set(0, 0.2, -0.25);
  hullGroup.add(canopy);

  // Swept delta wings (symmetric without negative scale so winding stays outward)
  const wingPoints: Array<[number, number]> = [
    [0.2, 0.35],
    [1.36, -0.58],
    [1.22, -0.78],
    [0.24, -0.44],
  ];
  const rightWing = new THREE.Mesh(createExtrudedWing(wingPoints, 0.07, 0.03), primaryArmor);
  rightWing.position.set(0.68, -0.01, 0.16);
  hullGroup.add(rightWing);

  const leftWing = new THREE.Mesh(
    createExtrudedWing(
      wingPoints.slice().reverse().map(([x, y]) => [-x, y]),
      0.07,
      0.03
    ),
    primaryArmor
  );
  leftWing.position.set(-0.68, -0.01, 0.16);
  hullGroup.add(leftWing);

  // Dark wing armor inlays & forward canards
  const canardPoints: Array<[number, number]> = [
    [0.14, 0.18],
    [0.54, -0.14],
    [0.44, -0.26],
    [0.14, -0.12],
  ];
  const rightCanard = new THREE.Mesh(
    createExtrudedWing(canardPoints, 0.045, 0.02),
    darkTitanium
  );
  rightCanard.position.set(0.35, 0.02, -0.62);
  hullGroup.add(rightCanard);

  const leftCanard = new THREE.Mesh(
    createExtrudedWing(
      canardPoints.slice().reverse().map(([x, y]) => [-x, y]),
      0.045,
      0.02
    ),
    darkTitanium
  );
  leftCanard.position.set(-0.35, 0.02, -0.62);
  hullGroup.add(leftCanard);

  // Angled wingtip vertical fins + glowing cyan wingtip rails
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(sharedGeos.box, darkTitanium);
    fin.scale.set(0.06, 0.34, 0.62);
    fin.position.set(side * 1.18, 0.12, 0.45);
    fin.rotation.z = side * -0.28;
    hullGroup.add(fin);

    const trimStrip = new THREE.Mesh(sharedGeos.box, cyanTrim);
    trimStrip.scale.set(0.035, 0.055, 0.68);
    trimStrip.position.set(side * 1.2, 0.14, 0.42);
    trimStrip.rotation.z = side * -0.28;
    hullGroup.add(trimStrip);

    // Wing-mounted pulse cannon pods
    const pod = new THREE.Mesh(sharedGeos.cyl, darkTitanium);
    pod.rotation.x = Math.PI / 2;
    pod.scale.set(0.14, 0.78, 0.14);
    pod.position.set(side * 0.56, -0.05, -0.12);
    hullGroup.add(pod);

    const muzzle = new THREE.Mesh(sharedGeos.cyl, cyanTrim);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.scale.set(0.08, 0.14, 0.08);
    muzzle.position.set(side * 0.56, -0.05, -0.54);
    hullGroup.add(muzzle);
  }

  // Twin rear engine nacelles + glowing plasma exhaust cones
  const thrusters: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const nacelle = new THREE.Mesh(sharedGeos.cyl, darkTitanium);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.scale.set(0.24, 0.72, 0.24);
    nacelle.position.set(side * 0.31, 0.02, 0.62);
    hullGroup.add(nacelle);

    const ring = new THREE.Mesh(sharedGeos.torus, cyanTrim);
    ring.scale.set(0.11, 0.11, 0.11);
    ring.position.set(side * 0.31, 0.02, 0.98);
    hullGroup.add(ring);

    const coneGeo = new THREE.ConeGeometry(0.1, 0.95, 10);
    coneGeo.rotateX(Math.PI / 2); // Base at front, point trails +Z
    coneGeo.translate(0, 0, 0.48);
    const plasma = new THREE.Mesh(coneGeo, thrusterMat);
    plasma.position.set(side * 0.31, 0.02, 0.96);
    hullGroup.add(plasma);
    thrusters.push(plasma);
  }

  // Nose trim spike
  const noseAccent = new THREE.Mesh(sharedGeos.box, cyanTrim);
  noseAccent.scale.set(0.05, 0.05, 0.55);
  noseAccent.position.set(0, 0.14, -0.95);
  hullGroup.add(noseAccent);

  // Subtle bullet-hell core indicator (helps player read their true tiny hitbox)
  const hitboxMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.0,
    depthTest: false,
  });
  const hitboxDot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), hitboxMat);
  hitboxDot.position.set(0, 0.36, 0);
  root.add(hitboxDot);

  // Fresnel Hex Energy Shield Dome
  const shieldMat = createShieldMaterial(0x22d3ee);
  const shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1.52, 28, 20), shieldMat);
  shieldMesh.scale.set(1.05, 0.65, 1.15);
  root.add(shieldMesh);

  // Diegetic Curved Arc Gauges beneath ship
  const diegeticMat = createDiegeticArcMaterial();
  const diegeticMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), diegeticMat);
  diegeticMesh.rotation.x = -Math.PI / 2;
  diegeticMesh.position.y = -0.35;
  root.add(diegeticMesh);

  return {
    root,
    hullGroup,
    thrusters,
    shieldMesh,
    shieldMat,
    diegeticMesh,
    diegeticMat,
    hitboxDot,
    accentMats: [cyanTrim],
  };
}

/**
 * Builds distinct high-contrast enemy ships pointing along -Z in local space.
 */
export function buildEnemyMesh(kind: EnemyKind): EnemyMeshRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const hullColorMap: Record<EnemyKind, number> = {
    scout: 0x334155,
    striker: 0x292524,
    orbiter: 0x312e81,
    charger: 0x3f1d2b,
  };

  const accentColorMap: Record<EnemyKind, number> = {
    scout: 0xf97316,
    striker: 0xef4444,
    orbiter: 0xd946ef,
    charger: 0xf43f5e,
  };

  const baseEmissive = new THREE.Color(0x000000);
  const hullMat = new THREE.MeshStandardMaterial({
    color: hullColorMap[kind],
    metalness: 0.8,
    roughness: 0.24,
    emissive: baseEmissive.clone(),
    emissiveIntensity: 0,
  });

  const accentColor = accentColorMap[kind];
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.2,
    roughness: 0.2,
    emissive: accentColor,
    emissiveIntensity: 2.3,
  });

  let spinner: THREE.Object3D | null = null;

  if (kind === 'scout') {
    // Sleek twin-pronged dart interceptor
    const nose = new THREE.Mesh(sharedGeos.cone, hullMat);
    nose.rotation.x = -Math.PI / 2;
    nose.scale.set(0.62, 1.55, 0.34);
    bodyGroup.add(nose);

    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(sharedGeos.box, hullMat);
      wing.scale.set(0.65, 0.08, 0.45);
      wing.position.set(side * 0.42, 0, 0.18);
      wing.rotation.y = side * 0.42;
      bodyGroup.add(wing);

      const vane = new THREE.Mesh(sharedGeos.box, accentMat);
      vane.scale.set(0.06, 0.09, 0.52);
      vane.position.set(side * 0.62, 0.03, 0.24);
      bodyGroup.add(vane);
    }

    const visor = new THREE.Mesh(sharedGeos.box, accentMat);
    visor.scale.set(0.28, 0.09, 0.26);
    visor.position.set(0, 0.14, -0.18);
    bodyGroup.add(visor);
  } else if (kind === 'striker') {
    // Angular armored gunship with twin cannons
    const core = new THREE.Mesh(sharedGeos.box, hullMat);
    core.scale.set(0.95, 0.38, 1.45);
    bodyGroup.add(core);

    const nose = new THREE.Mesh(sharedGeos.cone, hullMat);
    nose.rotation.x = -Math.PI / 2;
    nose.scale.set(0.85, 0.9, 0.36);
    nose.position.set(0, 0, -0.95);
    bodyGroup.add(nose);

    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(sharedGeos.box, hullMat);
      wing.scale.set(0.92, 0.14, 0.72);
      wing.position.set(side * 0.85, -0.02, 0.12);
      wing.rotation.z = side * -0.18;
      bodyGroup.add(wing);

      const barrel = new THREE.Mesh(sharedGeos.cyl, hullMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.scale.set(0.18, 1.1, 0.18);
      barrel.position.set(side * 0.68, 0.04, -0.42);
      bodyGroup.add(barrel);

      const barrelTip = new THREE.Mesh(sharedGeos.box, accentMat);
      barrelTip.scale.set(0.12, 0.12, 0.25);
      barrelTip.position.set(side * 0.68, 0.04, -0.95);
      bodyGroup.add(barrelTip);
    }

    const coreEye = new THREE.Mesh(sharedGeos.octa, accentMat);
    coreEye.scale.set(0.32, 0.24, 0.4);
    coreEye.position.set(0, 0.2, -0.1);
    bodyGroup.add(coreEye);
  } else if (kind === 'orbiter') {
    // Armored gyroscopic sentinel with rotating shield vanes
    const core = new THREE.Mesh(sharedGeos.octa, accentMat);
    core.scale.set(0.82, 0.62, 0.82);
    bodyGroup.add(core);

    const spinGroup = new THREE.Group();
    bodyGroup.add(spinGroup);
    spinner = spinGroup;

    const ring = new THREE.Mesh(sharedGeos.torus, hullMat);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(1.02, 1.02, 1.5);
    spinGroup.add(ring);

    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      const fin = new THREE.Mesh(sharedGeos.box, hullMat);
      fin.scale.set(0.28, 0.22, 0.66);
      fin.position.set(Math.cos(angle) * 1.05, 0, Math.sin(angle) * 1.05);
      fin.rotation.y = -angle;
      spinGroup.add(fin);

      const tip = new THREE.Mesh(sharedGeos.box, accentMat);
      tip.scale.set(0.12, 0.24, 0.14);
      tip.position.set(Math.cos(angle) * 1.24, 0, Math.sin(angle) * 1.24);
      tip.rotation.y = -angle;
      spinGroup.add(tip);
    }
  } else {
    // 'charger': Razor-winged needle spear-fighter
    const spear = new THREE.Mesh(sharedGeos.cone, hullMat);
    spear.rotation.x = -Math.PI / 2;
    spear.scale.set(0.55, 2.35, 0.34);
    bodyGroup.add(spear);

    for (const side of [-1, 1]) {
      const blade = new THREE.Mesh(sharedGeos.box, hullMat);
      blade.scale.set(0.22, 0.08, 1.45);
      blade.position.set(side * 0.56, 0, -0.18);
      blade.rotation.y = side * -0.25;
      bodyGroup.add(blade);

      const edge = new THREE.Mesh(sharedGeos.box, accentMat);
      edge.scale.set(0.05, 0.09, 1.35);
      edge.position.set(side * 0.65, 0.02, -0.22);
      edge.rotation.y = side * -0.25;
      bodyGroup.add(edge);
    }

    const reactor = new THREE.Mesh(sharedGeos.sphere, accentMat);
    reactor.scale.set(0.22, 0.18, 0.42);
    reactor.position.set(0, 0.12, 0.25);
    bodyGroup.add(reactor);
  }

  return {
    root,
    bodyGroup,
    spinner,
    hullMat,
    accentMat,
    baseEmissive,
    baseEmissiveIntensity: 2.3,
  };
}

/**
 * Builds an imposing multi-part sector boss dreadnought with rotating turrets and core.
 */
export function buildBossMesh(tier: number): BossMeshRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const hullColor = tier % 2 === 1 ? 0x1e293b : 0x2e1065;
  const accentHex = tier % 2 === 1 ? 0xf43f5e : 0xa855f7;

  const hullMat = new THREE.MeshStandardMaterial({
    color: hullColor,
    metalness: 0.85,
    roughness: 0.2,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
  });

  const trimArmor = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.88,
    roughness: 0.18,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    metalness: 0.25,
    roughness: 0.18,
    emissive: accentHex,
    emissiveIntensity: 2.5,
  });

  // Heavy central citadel hull
  const mainHull = new THREE.Mesh(sharedGeos.box, hullMat);
  mainHull.scale.set(2.4, 0.85, 3.6);
  bodyGroup.add(mainHull);

  const prow = new THREE.Mesh(sharedGeos.cone, trimArmor);
  prow.rotation.x = -Math.PI / 2;
  prow.scale.set(2.1, 1.9, 0.72);
  prow.position.set(0, 0, -2.6);
  bodyGroup.add(prow);

  // Swept armored dreadnought wings (symmetric outward normals)
  const bossWingPoints: Array<[number, number]> = [
    [0.8, 1.3],
    [4.2, -0.4],
    [3.8, -1.5],
    [1.0, -1.1],
  ];
  const rightWing = new THREE.Mesh(createExtrudedWing(bossWingPoints, 0.26, 0.05), hullMat);
  rightWing.position.set(2.45, -0.05, 0.15);
  bodyGroup.add(rightWing);

  const leftWing = new THREE.Mesh(
    createExtrudedWing(
      bossWingPoints.slice().reverse().map(([x, y]) => [-x, y]),
      0.26,
      0.05
    ),
    hullMat
  );
  leftWing.position.set(-2.45, -0.05, 0.15);
  bodyGroup.add(leftWing);

  // Glowing wing conduit strips
  for (const side of [-1, 1]) {
    const conduit = new THREE.Mesh(sharedGeos.box, accentMat);
    conduit.scale.set(2.2, 0.12, 0.16);
    conduit.position.set(side * 2.5, 0.18, -0.15);
    conduit.rotation.y = side * 0.28;
    bodyGroup.add(conduit);

    // Dual outer thrusters
    const thruster = new THREE.Mesh(sharedGeos.cyl, trimArmor);
    thruster.rotation.x = Math.PI / 2;
    thruster.scale.set(0.55, 1.1, 0.55);
    thruster.position.set(side * 1.45, 0, 1.95);
    bodyGroup.add(thruster);

    const glow = new THREE.Mesh(sharedGeos.torus, accentMat);
    glow.scale.set(0.24, 0.24, 0.24);
    glow.position.set(side * 1.45, 0, 2.48);
    bodyGroup.add(glow);
  }

  // Spinning reactor core prism
  const coreGroup = new THREE.Group();
  coreGroup.position.set(0, 0.56, -0.2);
  bodyGroup.add(coreGroup);

  const coreCrystal = new THREE.Mesh(sharedGeos.octa, accentMat);
  coreCrystal.scale.set(0.95, 0.65, 0.95);
  coreGroup.add(coreCrystal);

  const coreRing = new THREE.Mesh(sharedGeos.torus, trimArmor);
  coreRing.rotation.x = Math.PI / 2;
  coreRing.scale.set(0.85, 0.85, 1.2);
  coreGroup.add(coreRing);

  // Articulated Twin Dorsal Rail-Turrets
  const buildTurret = (): THREE.Group => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(sharedGeos.cyl, trimArmor);
    base.scale.set(0.68, 0.35, 0.68);
    g.add(base);

    for (const s of [-0.16, 0.16]) {
      const barrel = new THREE.Mesh(sharedGeos.box, trimArmor);
      barrel.scale.set(0.12, 0.12, 1.15);
      barrel.position.set(s, 0.1, -0.55);
      g.add(barrel);

      const tip = new THREE.Mesh(sharedGeos.box, accentMat);
      tip.scale.set(0.13, 0.13, 0.2);
      tip.position.set(s, 0.1, -1.12);
      g.add(tip);
    }
    return g;
  };

  const leftTurret = buildTurret();
  leftTurret.position.set(-1.95, 0.36, -0.45);
  bodyGroup.add(leftTurret);

  const rightTurret = buildTurret();
  rightTurret.position.set(1.95, 0.36, -0.45);
  bodyGroup.add(rightTurret);

  // Boss Fresnel Shield Sphere
  const shieldMat = createShieldMaterial(accentHex);
  const shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(4.4, 28, 20), shieldMat);
  shieldMesh.scale.set(1.12, 0.52, 0.85);
  root.add(shieldMesh);

  return {
    root,
    bodyGroup,
    leftTurret,
    rightTurret,
    coreGroup,
    shieldMesh,
    shieldMat,
    hullMat,
    accentMat,
  };
}

/**
 * Generates a rim-lit faceted space asteroid with deterministic vertex displacement.
 */
export function buildAsteroidGeometry(seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const noise =
      Math.sin(x * 3.1 + seed) * 0.16 +
      Math.cos(y * 4.2 + seed * 1.7) * 0.14 +
      Math.sin(z * 2.7 - seed * 0.9) * 0.15;
    const scale = 1.0 + noise;
    pos.setXYZ(i, x * scale, y * scale * 0.82, z * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

