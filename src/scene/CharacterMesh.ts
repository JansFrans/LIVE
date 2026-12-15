import * as THREE from 'three';
import {
  createAkamsiFaceTexture,
  createChestAvatarTexture,
  createViewerFaceTexture,
} from './textures';

const SKIN_TONES = ['#f1c29b', '#dca377', '#b97b4f', '#8d5524', '#f4cfb0'];
const SHIRT_COLORS = ['#7c3aed', '#ef4444', '#2563eb', '#c08457', '#10b981', '#ec4899', '#f59e0b'];
const PANTS_COLORS = ['#1e293b', '#334155', '#1f2937', '#3f2e21', '#1e3a5f'];
const HAT_COLORS = ['#b45309', '#dc2626', '#1d4ed8', '#111827', '#78350f', '#059669'];

function seededPick<T>(arr: T[], seed: number, offset = 0): T {
  return arr[Math.abs(seed + offset) % arr.length];
}

function hashStr(str: string): number {
  let h = 17;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export interface R6Rig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  torso: THREE.Mesh;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  headAnchor: THREE.Object3D;
}

export class AkamsiCharacter {
  public rig: R6Rig;
  private faceMat: THREE.MeshLambertMaterial;
  private smileTex: THREE.CanvasTexture;
  private talkTex: THREE.CanvasTexture;
  private isTalking = false;
  private talkPhase = 0;
  private pointSeaTimer = 0;
  private cheerTimer = 0;
  private shakeTimer = 0;

  constructor() {
    this.smileTex = createAkamsiFaceTexture(false);
    this.talkTex = createAkamsiFaceTexture(true);
    this.faceMat = new THREE.MeshLambertMaterial({ map: this.smileTex });
    this.rig = this.buildAkamsi();
  }

  private buildAkamsi(): R6Rig {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const blackMat = new THREE.MeshLambertMaterial({ color: 0x121318 });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xcf9e72 });
    const khakiMat = new THREE.MeshLambertMaterial({ color: 0xcbb792 });
    const shoeMat = new THREE.MeshLambertMaterial({ color: 0x221710 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x713f12,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.7,
    });
    const beltMat = new THREE.MeshLambertMaterial({ color: 0x2c1b10 });
    const buckleMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });

    // Legs (khaki cargo pants)
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.22, 0.78, 0);
    const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.72, 0.42), khakiMat);
    lLeg.position.y = -0.36;
    lLeg.castShadow = true;
    const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.48), shoeMat);
    lShoe.position.set(0, -0.7, 0.03);
    leftLegPivot.add(lLeg, lShoe);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.22, 0.78, 0);
    const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.72, 0.42), khakiMat);
    rLeg.position.y = -0.36;
    rLeg.castShadow = true;
    const rShoe = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.48), shoeMat);
    rShoe.position.set(0, -0.7, 0.03);
    // Cargo pocket on right leg
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.22), new THREE.MeshLambertMaterial({ color: 0xb7a078 }));
    pocket.position.set(0.21, -0.35, 0);
    rightLegPivot.add(rLeg, rShoe, pocket);

    bodyGroup.add(leftLegPivot, rightLegPivot);

    // Torso (black long-sleeve shirt + belt + chunky gold chain)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.86, 0.46), blackMat);
    torso.position.y = 1.21;
    torso.castShadow = true;
    bodyGroup.add(torso);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.1, 0.48), beltMat);
    belt.position.y = 0.82;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.06), buckleMat);
    buckle.position.set(0, 0.82, 0.24);
    bodyGroup.add(belt, buckle);

    // Gold chain necklace on chest
    const chainGroup = new THREE.Group();
    chainGroup.position.set(0, 1.48, 0.24);
    const chainLinks = [
      { x: -0.22, y: 0.06, r: 0.4 },
      { x: -0.11, y: -0.04, r: 0.25 },
      { x: 0.0, y: -0.09, r: 0 },
      { x: 0.11, y: -0.04, r: -0.25 },
      { x: 0.22, y: 0.06, r: -0.4 },
    ];
    for (const ln of chainLinks) {
      const link = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.08, 0.07), goldMat);
      link.position.set(ln.x, ln.y, 0);
      link.rotation.z = ln.r;
      chainGroup.add(link);
    }
    const pendant = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.08), goldMat);
    pendant.position.set(0, -0.18, 0.02);
    chainGroup.add(pendant);
    bodyGroup.add(chainGroup);

    // Arms (black sleeves + tan hands)
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.6, 1.56, 0);
    const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.66, 0.36), blackMat);
    lArm.position.y = -0.32;
    lArm.castShadow = true;
    const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.32), skinMat);
    lHand.position.y = -0.7;
    leftArmPivot.add(lArm, lHand);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.6, 1.56, 0);
    const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.66, 0.36), blackMat);
    rArm.position.y = -0.32;
    rArm.castShadow = true;
    const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.32), skinMat);
    rHand.position.y = -0.7;
    rightArmPivot.add(rArm, rHand);

    bodyGroup.add(leftArmPivot, rightArmPivot);

    // Head + Black Fedora Hat
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.66, 0);

    const headMaterials = [
      skinMat, // +x
      skinMat, // -x
      skinMat, // +y
      skinMat, // -y
      this.faceMat, // +z front
      skinMat, // -z
    ];
    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.62), headMaterials);
    headMesh.position.y = 0.31;
    headMesh.castShadow = true;
    headGroup.add(headMesh);

    // Black fedora hat
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.07, 0.92), blackMat);
    brim.position.y = 0.62;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.26, 0.66), blackMat);
    crown.position.y = 0.76;
    const hatBand = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.06, 0.68),
      new THREE.MeshLambertMaterial({ color: 0x334155 })
    );
    hatBand.position.y = 0.68;
    headGroup.add(brim, crown, hatBand);

    const headAnchor = new THREE.Object3D();
    headAnchor.position.set(-0.35, 0.34, 0);
    headGroup.add(headAnchor);

    bodyGroup.add(headGroup);
    root.scale.setScalar(1.36);

    return {
      root,
      bodyGroup,
      headGroup,
      torso,
      leftArmPivot,
      rightArmPivot,
      leftLegPivot,
      rightLegPivot,
      headAnchor,
    };
  }

  public setTalking(talking: boolean): void {
    this.isTalking = talking;
    if (!talking) {
      this.faceMat.map = this.smileTex;
      this.faceMat.needsUpdate = true;
      this.talkPhase = 0;
    }
  }

  public update(dt: number, elapsed: number): void {
    // Smooth idle groove & breathing
    this.rig.bodyGroup.position.y = Math.sin(elapsed * 2.4) * 0.028;
    this.rig.bodyGroup.rotation.z = Math.sin(elapsed * 1.3) * 0.022;

    if (this.pointSeaTimer > 0) {
      this.pointSeaTimer -= dt;
      this.rig.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.rig.leftArmPivot.rotation.x, -1.45, dt * 12);
      this.rig.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.rig.leftArmPivot.rotation.z, 0.55, dt * 12);
      this.rig.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rig.rightArmPivot.rotation.x, 0.25, dt * 10);
      this.rig.headGroup.rotation.y = THREE.MathUtils.lerp(this.rig.headGroup.rotation.y, 0.35, dt * 10);
      this.rig.headGroup.rotation.x = -0.1;
      return;
    }

    if (this.cheerTimer > 0) {
      this.cheerTimer -= dt;
      this.rig.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 11)) * 0.16;
      this.rig.leftArmPivot.rotation.x = -2.4 + Math.sin(elapsed * 12) * 0.25;
      this.rig.rightArmPivot.rotation.x = -2.4 - Math.sin(elapsed * 12) * 0.25;
      return;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      this.rig.headGroup.rotation.y = Math.sin(elapsed * 18) * 0.32;
    }

    if (this.isTalking) {
      this.talkPhase += dt * 12;
      const mouthOpen = Math.sin(this.talkPhase) > 0;
      const desiredMap = mouthOpen ? this.talkTex : this.smileTex;
      if (this.faceMat.map !== desiredMap) {
        this.faceMat.map = desiredMap;
        this.faceMat.needsUpdate = true;
      }
      // Expressive nodding + hand gestures
      this.rig.headGroup.rotation.x = Math.sin(elapsed * 7.8) * 0.09;
      if (this.shakeTimer <= 0) {
        this.rig.headGroup.rotation.y = Math.sin(elapsed * 3.4) * 0.14;
      }
      this.rig.leftArmPivot.rotation.x = -0.62 + Math.sin(elapsed * 6.8) * 0.32;
      this.rig.leftArmPivot.rotation.z = 0.24 + Math.sin(elapsed * 4.2) * 0.08;
      this.rig.rightArmPivot.rotation.x = -0.2 + Math.cos(elapsed * 5.2) * 0.16;
    } else {
      this.rig.headGroup.rotation.x = THREE.MathUtils.lerp(this.rig.headGroup.rotation.x, Math.sin(elapsed * 1.1) * 0.03, dt * 6);
      if (this.shakeTimer <= 0) {
        this.rig.headGroup.rotation.y = THREE.MathUtils.lerp(
          this.rig.headGroup.rotation.y,
          Math.sin(elapsed * 0.9) * 0.12,
          dt * 4
        );
      }
      this.rig.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.rig.leftArmPivot.rotation.x, Math.sin(elapsed * 1.5) * 0.06, dt * 6);
      this.rig.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.rig.leftArmPivot.rotation.z, 0.06, dt * 6);
      this.rig.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rig.rightArmPivot.rotation.x, -Math.sin(elapsed * 1.5) * 0.06, dt * 6);
    }
  }

  public shakeHead(): void {
    this.shakeTimer = 1.1;
  }

  public pointToSea(duration = 1.4): void {
    this.pointSeaTimer = duration;
  }

  public cheerJump(duration = 1.6): void {
    this.cheerTimer = duration;
  }
}

export type ViewerMotionState = 'idle' | 'walk' | 'cast' | 'hold_rod' | 'pull_rod' | 'celebrate' | 'sad' | 'panic';

export class ViewerCharacter {
  public id: string;
  public username: string;
  public rig: R6Rig;
  public motionState: ViewerMotionState = 'idle';
  public targetPos = new THREE.Vector3();
  public isVip = false;

  private seed: number;
  private walkTime = 0;
  private idleOffset: number;

  constructor(id: string, username: string, avatarUrl?: string, isVip = false) {
    this.id = id;
    this.username = username;
    this.isVip = isVip;
    this.seed = hashStr(username);
    this.idleOffset = (this.seed % 100) * 0.06;
    this.rig = this.buildViewer(username, avatarUrl);
  }

  private buildViewer(username: string, avatarUrl?: string): R6Rig {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const skinColor = seededPick(SKIN_TONES, this.seed, 1);
    const shirtColor = seededPick(SHIRT_COLORS, this.seed, 2);
    const pantsColor = seededPick(PANTS_COLORS, this.seed, 3);
    const hatColor = seededPick(HAT_COLORS, this.seed, 4);

    const skinMat = new THREE.MeshLambertMaterial({ color: skinColor });
    const shirtMat = new THREE.MeshLambertMaterial({ color: shirtColor });
    const pantsMat = new THREE.MeshLambertMaterial({ color: pantsColor });
    const shoeMat = new THREE.MeshLambertMaterial({ color: 0x111827 });

    // Legs
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.18, 0.66, 0);
    const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.58, 0.34), pantsMat);
    lLeg.position.y = -0.29;
    lLeg.castShadow = true;
    const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.12, 0.38), shoeMat);
    lShoe.position.set(0, -0.58, 0.02);
    leftLegPivot.add(lLeg, lShoe);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.18, 0.66, 0);
    const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.58, 0.34), pantsMat);
    rLeg.position.y = -0.29;
    rLeg.castShadow = true;
    const rShoe = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.12, 0.38), shoeMat);
    rShoe.position.set(0, -0.58, 0.02);
    rightLegPivot.add(rLeg, rShoe);

    bodyGroup.add(leftLegPivot, rightLegPivot);

    // Torso with chest avatar on front (+z)
    const chestTex = createChestAvatarTexture(username, shirtColor, avatarUrl);
    const chestMat = new THREE.MeshLambertMaterial({ map: chestTex });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.72, 0.38), [
      shirtMat,
      shirtMat,
      shirtMat,
      shirtMat,
      chestMat, // +z front chest
      shirtMat,
    ]);
    torso.position.y = 1.02;
    torso.castShadow = true;
    bodyGroup.add(torso);

    // Arms
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.48, 1.32, 0);
    const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.28), shirtMat);
    lArm.position.y = -0.26;
    lArm.castShadow = true;
    const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.26), skinMat);
    lHand.position.y = -0.56;
    leftArmPivot.add(lArm, lHand);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.48, 1.32, 0);
    const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.28), shirtMat);
    rArm.position.y = -0.26;
    rArm.castShadow = true;
    const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.26), skinMat);
    rHand.position.y = -0.56;
    rightArmPivot.add(rArm, rHand);

    bodyGroup.add(leftArmPivot, rightArmPivot);

    // Head
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.4, 0);
    const faceTex = createViewerFaceTexture(skinColor);
    const faceMat = new THREE.MeshLambertMaterial({ map: faceTex });
    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.54, 0.54), [
      skinMat,
      skinMat,
      skinMat,
      skinMat,
      faceMat,
      skinMat,
    ]);
    headMesh.position.y = 0.27;
    headMesh.castShadow = true;
    headGroup.add(headMesh);

    // Hat / Hair style variant
    const hatMat = new THREE.MeshLambertMaterial({ color: hatColor });
    const style = this.seed % 3;
    if (style === 0) {
      // Bucket / adventurer hat
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.74), hatMat);
      brim.position.y = 0.54;
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.2, 0.54), hatMat);
      top.position.y = 0.65;
      headGroup.add(brim, top);
    } else if (style === 1) {
      // Cap with front visor
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.58), hatMat);
      cap.position.y = 0.56;
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.24), hatMat);
      visor.position.set(0, 0.5, 0.34);
      headGroup.add(cap, visor);
    } else {
      // Blocky hair top
      const hairMat = new THREE.MeshLambertMaterial({
        color: seededPick([0x1c1917, 0x451a03, 0x713f12, 0x312e81], this.seed, 5),
      });
      const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.16, 0.58), hairMat);
      hairTop.position.y = 0.56;
      headGroup.add(hairTop);
    }

    // Optional golden VIP crown halo
    if (this.isVip) {
      const crownMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.45,
      });
      const crown = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.32), crownMat);
      crown.position.y = 0.82;
      headGroup.add(crown);
    }

    const headAnchor = new THREE.Object3D();
    headAnchor.position.set(0, 0.96, 0);
    headGroup.add(headAnchor);

    bodyGroup.add(headGroup);

    return {
      root,
      bodyGroup,
      headGroup,
      torso,
      leftArmPivot,
      rightArmPivot,
      leftLegPivot,
      rightLegPivot,
      headAnchor,
    };
  }

  public update(dt: number, elapsed: number): void {
    const t = elapsed + this.idleOffset;

    if (this.motionState === 'walk') {
      this.walkTime += dt * 12;
      const swing = Math.sin(this.walkTime) * 0.72;
      this.rig.leftLegPivot.rotation.x = swing;
      this.rig.rightLegPivot.rotation.x = -swing;
      this.rig.leftArmPivot.rotation.x = -swing * 0.85;
      this.rig.rightArmPivot.rotation.x = swing * 0.85;
      this.rig.bodyGroup.position.y = Math.abs(Math.sin(this.walkTime)) * 0.07;
      this.rig.bodyGroup.rotation.z = Math.sin(this.walkTime) * 0.05;
      this.rig.headGroup.rotation.x = 0;
      this.rig.headGroup.rotation.y = Math.sin(t * 2) * 0.06;
    } else if (this.motionState === 'hold_rod') {
      this.rig.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.rig.leftLegPivot.rotation.x, 0, dt * 8);
      this.rig.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rig.rightLegPivot.rotation.x, 0, dt * 8);
      this.rig.leftArmPivot.rotation.x = -0.88 + Math.sin(t * 2.8) * 0.06;
      this.rig.rightArmPivot.rotation.x = -0.98 + Math.sin(t * 2.8) * 0.06;
      this.rig.bodyGroup.position.y = Math.sin(t * 2.6) * 0.025;
      this.rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(this.rig.bodyGroup.rotation.x, 0, dt * 6);
    } else if (this.motionState === 'pull_rod') {
      // Leaning back straining against a biting fish!
      this.rig.bodyGroup.rotation.x = -0.22 + Math.sin(t * 20) * 0.08;
      this.rig.leftArmPivot.rotation.x = -1.25 + Math.sin(t * 22) * 0.2;
      this.rig.rightArmPivot.rotation.x = -1.25 - Math.sin(t * 22) * 0.2;
      this.rig.leftLegPivot.rotation.x = 0.22;
      this.rig.rightLegPivot.rotation.x = -0.18;
    } else if (this.motionState === 'cast') {
      this.rig.bodyGroup.rotation.x = 0.14;
      this.rig.leftArmPivot.rotation.x = -1.75;
      this.rig.rightArmPivot.rotation.x = -1.75;
    } else if (this.motionState === 'celebrate') {
      this.rig.bodyGroup.rotation.x = 0;
      this.rig.bodyGroup.position.y = Math.abs(Math.sin(t * 10)) * 0.28;
      this.rig.bodyGroup.rotation.y = Math.sin(t * 5) * 0.25;
      this.rig.leftArmPivot.rotation.x = -2.6 + Math.sin(t * 11) * 0.3;
      this.rig.rightArmPivot.rotation.x = -2.6 - Math.sin(t * 11) * 0.3;
      this.rig.leftLegPivot.rotation.x = Math.sin(t * 10) * 0.28;
      this.rig.rightLegPivot.rotation.x = -Math.sin(t * 10) * 0.28;
    } else if (this.motionState === 'panic') {
      // Rapid flailing in the air during shark throw or tornado!
      this.rig.leftArmPivot.rotation.x = -2.2 + Math.sin(t * 28) * 1.1;
      this.rig.rightArmPivot.rotation.x = -2.2 - Math.sin(t * 28) * 1.1;
      this.rig.leftArmPivot.rotation.z = -0.6 + Math.cos(t * 24) * 0.4;
      this.rig.rightArmPivot.rotation.z = 0.6 - Math.cos(t * 24) * 0.4;
      this.rig.leftLegPivot.rotation.x = Math.sin(t * 26) * 0.95;
      this.rig.rightLegPivot.rotation.x = -Math.sin(t * 26) * 0.95;
    } else if (this.motionState === 'sad') {
      this.walkTime += dt * 7;
      const swing = Math.sin(this.walkTime) * 0.38;
      this.rig.leftLegPivot.rotation.x = swing;
      this.rig.rightLegPivot.rotation.x = -swing;
      this.rig.leftArmPivot.rotation.x = 0.15;
      this.rig.rightArmPivot.rotation.x = 0.15;
      this.rig.headGroup.rotation.x = 0.34;
    } else {
      // Lively idle breathing + casual looking around
      this.rig.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.rig.leftLegPivot.rotation.x, 0, dt * 8);
      this.rig.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rig.rightLegPivot.rotation.x, 0, dt * 8);
      this.rig.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.rig.leftArmPivot.rotation.x, Math.sin(t * 1.8) * 0.05, dt * 8);
      this.rig.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rig.rightArmPivot.rotation.x, -Math.sin(t * 1.8) * 0.05, dt * 8);
      this.rig.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.rig.leftArmPivot.rotation.z, 0.04, dt * 8);
      this.rig.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rig.rightArmPivot.rotation.z, -0.04, dt * 8);
      this.rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(this.rig.bodyGroup.rotation.x, 0, dt * 8);
      this.rig.bodyGroup.rotation.y = THREE.MathUtils.lerp(this.rig.bodyGroup.rotation.y, 0, dt * 8);
      this.rig.bodyGroup.rotation.z = Math.sin(t * 1.4) * 0.025;
      this.rig.headGroup.rotation.x = THREE.MathUtils.lerp(this.rig.headGroup.rotation.x, Math.sin(t * 1.2) * 0.04, dt * 6);
      this.rig.headGroup.rotation.y = Math.sin(t * 0.85) * 0.16;
      this.rig.bodyGroup.position.y = Math.sin(t * 2.6) * 0.032;
    }
  }
}
