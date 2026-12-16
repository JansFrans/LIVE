import * as THREE from 'three';
import { FishItem } from '../types';

export function createFish3DModel(fish: FishItem): THREE.Group {
  const group = new THREE.Group();

  if (fish.kind === 'mystery') {
    return createMysteryModel(fish);
  }

  if (fish.rarity === 'zonk') {
    return createZonkModel(fish);
  }

  if (fish.id === 'secret_gurita' || /gurita/i.test(fish.name)) {
    return createOctopusModel();
  }

  if (fish.id === 'secret_naga' || /naga/i.test(fish.name)) {
    return createSeaDragonModel();
  }

  if (fish.id === 'secret_hiu' || /hiu/i.test(fish.name)) {
    return createSharkModel();
  }

  // Standard or Rare blocky fish
  const scale = fish.rarity === 'rare' ? 1.35 : 1.05;
  const bodyColor = new THREE.Color(fish.color || '#60a5fa');
  const bellyColor = bodyColor.clone().lerp(new THREE.Color('#f8fafc'), 0.45);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.35,
    emissive: fish.rarity === 'rare' ? bodyColor : new THREE.Color(0x000000),
    emissiveIntensity: fish.rarity === 'rare' ? 0.25 : 0,
  });
  const bellyMat = new THREE.MeshLambertMaterial({ color: bellyColor });
  const finMat = new THREE.MeshLambertMaterial({
    color: bodyColor.clone().multiplyScalar(0.75),
  });
  const eyeWhite = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const eyePupil = new THREE.MeshLambertMaterial({ color: 0x0f172a });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.72), bodyMat);
  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.66), bellyMat);
  belly.position.y = -0.14;

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.26), finMat);
  tail.position.z = -0.44;

  const dorsal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.32), finMat);
  dorsal.position.set(0, 0.24, -0.05);

  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.1), eyeWhite);
  eyeL.position.set(-0.16, 0.06, 0.2);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.16;

  const pupilL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.05), eyePupil);
  pupilL.position.set(-0.17, 0.06, 0.22);
  const pupilR = pupilL.clone();
  pupilR.position.x = 0.17;

  group.add(body, belly, tail, dorsal, eyeL, eyeR, pupilL, pupilR);
  group.scale.setScalar(scale);
  return group;
}

function createSharkModel(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    emissive: 0x1e293b,
    emissiveIntensity: 0.3,
  });
  const bellyMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 1.15), mat);
  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.96), bellyMat);
  belly.position.y = -0.16;
  const dorsal = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.38, 0.32), mat);
  dorsal.position.set(0, 0.36, -0.05);
  dorsal.rotation.x = -0.25;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.34), mat);
  tail.position.z = -0.7;

  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.09), eyeMat);
  eyeL.position.set(-0.21, 0.08, 0.34);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.21;

  g.add(body, belly, dorsal, tail, eyeL, eyeR);
  g.scale.setScalar(1.25);
  return g;
}

function createOctopusModel(): THREE.Group {
  const g = new THREE.Group();
  const pinkMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xbe185d,
    emissiveIntensity: 0.25,
  });
  const eyeMat = new THREE.MeshLambertMaterial({ color: 0x111827 });

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.54, 0.56), pinkMat);
  head.position.y = 0.22;
  g.add(head);

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, 0.16), pinkMat);
    leg.position.set(Math.cos(angle) * 0.22, -0.18, Math.sin(angle) * 0.22);
    g.add(leg);
  }

  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.06), eyeMat);
  eyeL.position.set(-0.14, 0.22, 0.28);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.14;
  g.add(eyeL, eyeR);
  return g;
}

function createSeaDragonModel(): THREE.Group {
  const g = new THREE.Group();
  const greenMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x15803d,
    emissiveIntensity: 0.35,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xa16207,
    emissiveIntensity: 0.4,
  });

  const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.5), greenMat);
  seg1.position.z = 0.25;
  const seg2 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.48), greenMat);
  seg2.position.set(0, -0.05, -0.2);
  const seg3 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.42), greenMat);
  seg3.position.set(0, 0.05, -0.58);

  const hornL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.08), goldMat);
  hornL.position.set(-0.14, 0.32, 0.28);
  hornL.rotation.z = 0.25;
  const hornR = hornL.clone();
  hornR.position.x = 0.14;
  hornR.rotation.z = -0.25;

  g.add(seg1, seg2, seg3, hornL, hornR);
  g.scale.setScalar(1.25);
  return g;
}

function createMysteryModel(item: FishItem): THREE.Group {
  const group = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.72, roughness: 0.25 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.35 });
  const glow = new THREE.MeshBasicMaterial({ color: item.color || '#facc15' });

  if (/peti|harta karun/i.test(item.name)) {
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.48, 0.5), wood);
    chest.position.y = 0.02;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.18, 0.56), gold);
    lid.position.y = 0.32;
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.08), gold);
    lock.position.set(0, 0.2, 0.3);
    group.add(chest, lid, lock);
  } else if (/bom/i.test(item.name)) {
    const bomb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), dark);
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.25, 6), gold);
    fuse.position.set(0.12, 0.34, 0);
    const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), glow);
    spark.position.set(0.12, 0.52, 0);
    group.add(bomb, fuse, spark);
  } else if (/botol/i.test(item.name)) {
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 0.72, 8),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 })
    );
    const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 6), wood);
    cork.position.y = 0.42;
    group.add(bottle, cork);
  } else if (/kunci/i.test(item.name)) {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.66), gold);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.055, 6, 12), gold);
    ring.position.z = 0.38;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.12), gold);
    tooth.position.z = -0.28;
    group.add(shaft, ring, tooth);
  } else if (/bebek|duck/i.test(item.name)) {
    const yellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.52 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), yellow);
    body.scale.set(1.15, 0.85, 1.25);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), yellow);
    head.position.set(0, 0.24, 0.28);
    const beak = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.16), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    beak.position.set(0, 0.2, 0.49);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), dark);
    eye.position.set(-0.12, 0.29, 0.43);
    const otherEye = eye.clone();
    otherEye.position.x = 0.12;
    group.add(body, head, beak, eye, otherEye);
  } else if (/telur|egg/i.test(item.name)) {
    const egg = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 12), glow);
    egg.scale.set(0.82, 1.25, 0.82);
    const crack = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 5, 8), gold);
    crack.position.y = 0.16;
    group.add(egg, crack);
    for (let i = 0; i < 4; i++) {
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 5, 5), gold);
      const angle = (i / 4) * Math.PI * 2;
      spot.position.set(Math.cos(angle) * 0.23, Math.sin(angle) * 0.2, 0.2);
      group.add(spot);
    }
  } else if (/mahkota|crown/i.test(item.name)) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.18, 8, 1, true), gold);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.07, 8), gold);
    base.position.y = -0.09;
    group.add(band, base);
    for (let i = 0; i < 5; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 5), gold);
      const angle = (i / 5) * Math.PI * 2;
      spike.position.set(Math.cos(angle) * 0.26, 0.2, Math.sin(angle) * 0.26);
      group.add(spike);
    }
  } else if (/peta|map/i.test(item.name)) {
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.55), new THREE.MeshLambertMaterial({ color: 0xfef3c7 }));
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.07), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
    mark.position.set(-0.08, 0.045, 0.02);
    const fold = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.57), gold);
    fold.position.x = 0.34;
    group.add(paper, mark, fold);
  } else if (/kelapa|coconut/i.test(item.name)) {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), wood);
    const husk = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), new THREE.MeshLambertMaterial({ color: 0xf5f5dc }));
    husk.scale.set(0.55, 0.78, 0.78);
    husk.position.z = 0.13;
    group.add(shell, husk);
  } else {
    const mystery = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.58, 0.58), glow);
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.1, 0.12), gold);
    ribbon.position.y = 0.04;
    group.add(mystery, ribbon);
  }

  group.scale.setScalar(item.rarity === 'secret' ? 1.35 : item.rarity === 'rare' ? 1.15 : 1);
  return group;
}

function createZonkModel(fish: FishItem): THREE.Group {
  const g = new THREE.Group();
  if (/sandal/i.test(fish.name)) {
    const sole = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.08, 0.65),
      new THREE.MeshLambertMaterial({ color: 0x38bdf8 })
    );
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.12, 0.18),
      new THREE.MeshLambertMaterial({ color: 0xf8fafc })
    );
    strap.position.set(0, 0.08, 0.08);
    g.add(sole, strap);
  } else if (/kaleng/i.test(fish.name)) {
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.42, 10),
      new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.7, metalness: 0.4 })
    );
    g.add(can);
  } else {
    const junk = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.32, 0.38),
      new THREE.MeshLambertMaterial({ color: fish.color || '#65a30d' })
    );
    g.add(junk);
  }
  return g;
}
