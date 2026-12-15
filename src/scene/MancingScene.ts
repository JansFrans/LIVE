import * as THREE from 'three';
import gsap from 'gsap';
import { AkamsiCharacter, ViewerCharacter } from './CharacterMesh';
import { createFish3DModel } from './FishModels';
import {
  createBarrierStripeTexture,
  createDeckFloorSignTexture,
  createGateSignTexture,
  createGlowTexture,
  createMoonTexture,
  createRodStripeTexture,
  createWoodPlanksTexture,
} from './textures';
import { FishItem } from '../types';

export interface NameplateProjection {
  id: string;
  username: string;
  avatarUrl?: string;
  isVip: boolean;
  screenX: number;
  screenY: number;
  scale: number;
  visible: boolean;
}

interface RippleEffect {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  gravity: number;
}

export class MancingScene {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private readonly defaultCamPos = new THREE.Vector3(0, 4.35, 12.6);
  private readonly defaultCamLook = new THREE.Vector3(0, 2.05, -0.2);
  private camLookTarget = new THREE.Vector3(0, 2.05, -0.2);

  private oceanMesh!: THREE.Mesh;
  private oceanBasePos!: Float32Array;
  private starsPoints!: THREE.Points;
  private firefliesPoints!: THREE.Points;
  private firefliesBase!: Float32Array;
  private flashLight!: THREE.PointLight;

  private shakeIntensity = 0;
  private shakeTimer = 0;

  private barrierPivot!: THREE.Group;
  private rodPivot!: THREE.Group;
  private rodTipAnchor!: THREE.Object3D;
  private bobberGroup!: THREE.Group;
  private fishingLine!: THREE.Line;

  private boatGroup!: THREE.Group;
  private boatHomePos = new THREE.Vector3(-2.32, 0.14, 1.35);
  private boatOccupant: ViewerCharacter | null = null;

  public akamsi!: AkamsiCharacter;
  private viewers = new Map<string, ViewerCharacter>();
  private viewerMeta = new Map<string, { avatarUrl?: string; isVip: boolean }>();

  private ripples: RippleEffect[] = [];
  private particles: Particle[] = [];
  private activeCatchMesh: THREE.Group | null = null;

  private bobberState: 'idle' | 'casting' | 'waiting' | 'strike' | 'reeling' = 'idle';
  private bobberHomePos = new THREE.Vector3(-0.35, 0.03, 4.35);
  private clock = new THREE.Clock();
  private speedMultiplier = 1.0;

  private onNameplatesUpdate?: (items: NameplateProjection[], akamsiBubblePos: { x: number; y: number }) => void;

  constructor(
    canvas: HTMLCanvasElement,
    onNameplatesUpdate?: (items: NameplateProjection[], akamsiBubblePos: { x: number; y: number }) => void
  ) {
    this.canvas = canvas;
    this.onNameplatesUpdate = onNameplatesUpdate;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(1080, 1920, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x081632);
    this.scene.fog = new THREE.FogExp2(0x081632, 0.018);

    this.camera = new THREE.PerspectiveCamera(46, 1080 / 1920, 0.1, 160);
    this.camera.position.copy(this.defaultCamPos);
    this.camera.lookAt(this.camLookTarget);

    this.buildLights();
    this.buildSkyAndMoon();
    this.buildOcean();
    this.buildDockAndGate();
    this.buildFishingRig();
    this.buildBoat();
    this.buildAkamsi();

    this.animate();
  }

  public setAnimationSpeed(speed: number): void {
    this.speedMultiplier = Math.max(0.5, Math.min(2.0, speed));
  }

  private dur(baseSeconds: number): number {
    return baseSeconds / this.speedMultiplier;
  }

  private buildLights(): void {
    const ambient = new THREE.HemisphereLight(0x9ec5ff, 0x162447, 1.35);
    this.scene.add(ambient);

    const moonLight = new THREE.DirectionalLight(0xfff4c2, 1.15);
    moonLight.position.set(8, 16, 6);
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.set(1024, 1024);
    moonLight.shadow.camera.near = 1;
    moonLight.shadow.camera.far = 45;
    moonLight.shadow.camera.left = -8;
    moonLight.shadow.camera.right = 8;
    moonLight.shadow.camera.top = 10;
    moonLight.shadow.camera.bottom = -10;
    this.scene.add(moonLight);

    // Warm lantern point lights on gate pillars
    const lanternLeft = new THREE.PointLight(0xfbbf24, 2.5, 9);
    lanternLeft.position.set(-1.95, 4.9, -0.2);
    const lanternRight = new THREE.PointLight(0xfbbf24, 2.5, 9);
    lanternRight.position.set(1.95, 4.9, -0.2);
    this.scene.add(lanternLeft, lanternRight);

    // Subtle front fill for crisp character readability
    const frontFill = new THREE.DirectionalLight(0xc7d2fe, 0.65);
    frontFill.position.set(-3, 5, 10);
    this.scene.add(frontFill);

    // Dynamic event flash light (Secret / Shark / Tornado)
    this.flashLight = new THREE.PointLight(0xffffff, 0, 28);
    this.flashLight.position.set(0, 4.5, 2.5);
    this.scene.add(this.flashLight);
  }

  private buildSkyAndMoon(): void {
    // Twinkling stars
    const starCount = 260;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 65;
      positions[i * 3 + 1] = 2 + Math.random() * 28;
      positions[i * 3 + 2] = -35 - Math.random() * 25;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 0.24,
      transparent: true,
      opacity: 0.85,
    });
    this.starsPoints = new THREE.Points(geo, mat);
    this.scene.add(this.starsPoints);

    // Moon in top-right sky (clear of title)
    const moonTex = createMoonTexture();
    const moonMat = new THREE.SpriteMaterial({ map: moonTex, transparent: true });
    const moon = new THREE.Sprite(moonMat);
    moon.position.set(8.2, 16.2, -45);
    moon.scale.set(4.4, 4.4, 1);
    this.scene.add(moon);

    const glowTex = createGlowTexture('rgba(254, 240, 138, 0.52)', 'rgba(250, 204, 21, 0.06)');
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending })
    );
    glow.position.copy(moon.position);
    glow.scale.set(14, 14, 1);
    this.scene.add(glow);

    // Floating warm fireflies / sea-mist motes around the dock & lanterns
    const ffCount = 34;
    const ffPos = new Float32Array(ffCount * 3);
    for (let i = 0; i < ffCount; i++) {
      ffPos[i * 3] = (Math.random() - 0.5) * 6.5;
      ffPos[i * 3 + 1] = 0.8 + Math.random() * 4.5;
      ffPos[i * 3 + 2] = -6 + Math.random() * 10;
    }
    this.firefliesBase = new Float32Array(ffPos);
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    const ffMat = new THREE.PointsMaterial({
      color: 0xfef08a,
      size: 0.14,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.firefliesPoints = new THREE.Points(ffGeo, ffMat);
    this.scene.add(this.firefliesPoints);
  }

  private buildOcean(): void {
    const geo = new THREE.PlaneGeometry(90, 90, 64, 64);
    geo.rotateX(-Math.PI / 2);
    this.oceanBasePos = new Float32Array(geo.attributes.position.array);

    const mat = new THREE.MeshPhongMaterial({
      color: 0x0b3470,
      emissive: 0x051638,
      specular: 0xfef08a,
      shininess: 35,
      flatShading: true,
    });

    this.oceanMesh = new THREE.Mesh(geo, mat);
    this.oceanMesh.position.set(0, 0, -12);
    this.oceanMesh.receiveShadow = true;
    this.scene.add(this.oceanMesh);

    // Soft moonlight reflection strip on the right ocean surface
    const shimmerTex = createGlowTexture('rgba(254, 249, 195, 0.28)', 'rgba(56, 189, 248, 0.02)');
    const shimmer = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 26),
      new THREE.MeshBasicMaterial({
        map: shimmerTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    shimmer.rotation.x = -Math.PI / 2;
    shimmer.position.set(5.2, 0.05, -14);
    this.scene.add(shimmer);
  }

  private buildDockAndGate(): void {
    const woodTex = createWoodPlanksTexture();
    woodTex.repeat.set(1, 5);
    const deckMat = new THREE.MeshLambertMaterial({ map: woodTex });
    const darkWoodMat = new THREE.MeshLambertMaterial({ color: 0x452510 });
    const postWoodMat = new THREE.MeshLambertMaterial({ color: 0x522c14 });
    const ropeMat = new THREE.MeshLambertMaterial({ color: 0xd6c7a9 });

    // Main dock deck (extends from z = -20 to z = +3.1)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.36, 23.2), deckMat);
    deck.position.set(0, 0.27, -8.45);
    deck.receiveShadow = true;
    this.scene.add(deck);

    // Side rails / curbs
    const leftRail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 23.2), darkWoodMat);
    leftRail.position.set(-1.82, 0.5, -8.45);
    const rightRail = leftRail.clone();
    rightRail.position.x = 1.82;
    this.scene.add(leftRail, rightRail);

    // Support pilings under the dock
    for (let z = 2.6; z >= -18; z -= 3.2) {
      for (const x of [-1.72, 1.72]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 1.3, 10), darkWoodMat);
        piling.position.set(x, -0.1, z);
        this.scene.add(piling);
      }
    }

    // Mooring bollards with rope wrap at dock corners & gate front
    const bollardCoords = [
      [-1.7, 2.85],
      [1.7, 2.85],
      [-1.7, 0.3],
      [1.7, 0.3],
    ];
    for (const [bx, bz] of bollardCoords) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.9, 10), postWoodMat);
      post.position.set(bx, 0.72, bz);
      post.castShadow = true;
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.14, 10), ropeMat);
      rope.position.set(bx, 0.95, bz);
      this.scene.add(post, rope);
    }

    // Painted floor text "MANCING DI SINI"
    const floorSignTex = createDeckFloorSignTexture();
    const floorSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.1, 0.78),
      new THREE.MeshBasicMaterial({ map: floorSignTex, transparent: true, depthWrite: false })
    );
    floorSign.rotation.x = -Math.PI / 2;
    floorSign.position.set(0, 0.462, 2.62);
    this.scene.add(floorSign);

    // Tall Gate Frame ("GERBANG MANCING")
    const gateGroup = new THREE.Group();
    gateGroup.position.set(0, 0, -0.25);

    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 5.0, 0.36), postWoodMat);
    pillarL.position.set(-1.75, 2.8, 0);
    pillarL.castShadow = true;

    const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 5.0, 0.36), postWoodMat);
    pillarR.position.set(1.75, 2.8, 0);
    pillarR.castShadow = true;

    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.34, 0.44), darkWoodMat);
    topBeam.position.set(0, 4.95, 0);

    // Glowing lanterns on gate posts
    const lanternMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const lBoxL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.24), lanternMat);
    lBoxL.position.set(-1.75, 5.28, 0);
    const lBoxR = lBoxL.clone();
    lBoxR.position.x = 1.75;

    // Yellow signboard (high enough so speech bubble sits cleanly below it)
    const signTex = createGateSignTexture();
    const signMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.25, 0.82, 0.14),
      new THREE.MeshLambertMaterial({ map: signTex })
    );
    signMesh.position.set(0, 4.18, 0.08);
    signMesh.castShadow = true;

    gateGroup.add(pillarL, pillarR, topBeam, lBoxL, lBoxR, signMesh);
    this.scene.add(gateGroup);

    // Mechanical Red-White Barrier Arm
    const barrierPost = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.05, 0.22), darkWoodMat);
    barrierPost.position.set(0.45, 0.92, -0.18);
    this.scene.add(barrierPost);

    this.barrierPivot = new THREE.Group();
    this.barrierPivot.position.set(0.45, 1.32, -0.18);

    const stripeTex = createBarrierStripeTexture();
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.18, 0.14),
      new THREE.MeshLambertMaterial({ map: stripeTex })
    );
    arm.position.set(-1.1, 0, 0);
    arm.castShadow = true;

    const hingeCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.2, 12),
      new THREE.MeshLambertMaterial({ color: 0x334155 })
    );
    hingeCap.rotation.x = Math.PI / 2;

    this.barrierPivot.add(arm, hingeCap);
    this.scene.add(this.barrierPivot);
  }

  private buildFishingRig(): void {
    // Rod holder on front-left of dock
    const holder = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 1.15, 0.22),
      new THREE.MeshLambertMaterial({ color: 0x1e293b })
    );
    holder.position.set(-1.42, 0.96, 1.82);
    holder.castShadow = true;
    this.scene.add(holder);

    // Fishing rod pivot (angled slightly forward & outward-left so line stays clear of faces)
    this.rodPivot = new THREE.Group();
    this.rodPivot.position.set(-1.42, 1.32, 1.82);
    this.rodPivot.rotation.set(0.46, 0, 0.06);

    const rodTex = createRodStripeTexture();
    const rodMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.065, 3.6, 8),
      new THREE.MeshLambertMaterial({ map: rodTex })
    );
    rodMesh.position.y = 1.65;
    rodMesh.castShadow = true;

    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.5, 8),
      new THREE.MeshLambertMaterial({ color: 0x111827 })
    );
    handle.position.y = 0.05;

    this.rodTipAnchor = new THREE.Object3D();
    this.rodTipAnchor.position.set(0, 3.45, 0);

    this.rodPivot.add(rodMesh, handle, this.rodTipAnchor);
    this.scene.add(this.rodPivot);

    // Blocky Red-White Bobber (Pelampung)
    this.bobberGroup = new THREE.Group();
    const whiteHalf = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.14, 0.24),
      new THREE.MeshLambertMaterial({ color: 0xf8fafc })
    );
    whiteHalf.position.y = 0.04;
    const redHalf = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.14, 0.24),
      new THREE.MeshLambertMaterial({ color: 0xef4444 })
    );
    redHalf.position.y = 0.18;
    const yellowPin = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.16, 0.07),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    yellowPin.position.y = 0.3;

    this.bobberGroup.add(whiteHalf, redHalf, yellowPin);
    this.bobberGroup.position.copy(this.bobberHomePos);
    this.scene.add(this.bobberGroup);

    // Thin white fishing line connecting rod tip to bobber
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 3, 2),
      this.bobberHomePos.clone(),
    ]);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.78,
    });
    this.fishingLine = new THREE.Line(lineGeo, lineMat);
    this.scene.add(this.fishingLine);
  }

  private buildBoat(): void {
    this.boatGroup = new THREE.Group();
    this.boatGroup.position.copy(this.boatHomePos);

    const whiteHull = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const redTrim = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
    const benchWood = new THREE.MeshLambertMaterial({ color: 0x7c4a26 });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.52, 2.7), whiteHull);
    hull.position.y = 0.12;
    hull.castShadow = true;

    const rimL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 2.78), redTrim);
    rimL.position.set(-0.64, 0.42, 0);
    const rimR = rimL.clone();
    rimR.position.x = 0.64;

    const rimFront = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.16), redTrim);
    rimFront.position.set(0, 0.42, 1.32);
    const rimBack = rimFront.clone();
    rimBack.position.z = -1.32;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.1, 2.4), benchWood);
    deck.position.y = 0.34;

    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.12, 0.38), benchWood);
    bench.position.set(0, 0.46, 0.25);

    this.boatGroup.add(hull, rimL, rimR, rimFront, rimBack, deck, bench);
    this.scene.add(this.boatGroup);
  }

  private buildAkamsi(): void {
    this.akamsi = new AkamsiCharacter();
    this.akamsi.rig.root.scale.setScalar(1.24);
    this.akamsi.rig.root.position.set(1.0, 0.45, 0.55);
    this.akamsi.rig.root.rotation.y = -0.22;
    this.scene.add(this.akamsi.rig.root);
  }

  // =====================================================================
  // Viewer Management & Queue Positioning
  // =====================================================================

  public syncQueueCharacters(
    queue: { id: string; username: string; avatarUrl?: string; isVip?: boolean }[],
    activeFishingId?: string
  ): void {
    const visibleLimit = 10;
    const activeIds = new Set<string>();
    if (activeFishingId) activeIds.add(activeFishingId);

    const visibleQueue = queue.slice(0, visibleLimit);
    visibleQueue.forEach((v, idx) => {
      activeIds.add(v.id);
      let char = this.viewers.get(v.id);
      if (!char) {
        char = new ViewerCharacter(v.id, v.username, v.avatarUrl, Boolean(v.isVip));
        // Spawn behind the dock and walk/slide in smoothly
        char.rig.root.position.set(-0.55, 0.45, -13.5 - idx * 0.5);
        this.scene.add(char.rig.root);
        this.viewers.set(v.id, char);
      }
      this.viewerMeta.set(v.id, { avatarUrl: v.avatarUrl, isVip: Boolean(v.isVip) });

      if (v.id !== activeFishingId) {
        const slotPos = this.getQueueSlotPosition(idx);
        this.moveCharacterTo(char, slotPos, 0.55);
      }
    });

    // Clean up viewers who are no longer visible/active and not in boat
    for (const [id, char] of this.viewers.entries()) {
      if (!activeIds.has(id) && this.boatOccupant?.id !== id) {
        this.scene.remove(char.rig.root);
        this.viewers.delete(id);
        this.viewerMeta.delete(id);
      }
    }
  }

  public getQueueSlotPosition(index: number): THREE.Vector3 {
    const xPattern = [-0.55, -0.22, -0.82, -0.28, -0.78];
    const xOffset = index < xPattern.length ? xPattern[index] : index % 2 === 0 ? -0.3 : -0.78;
    const zPos = -0.85 - index * 1.42;
    return new THREE.Vector3(xOffset, 0.45, zPos);
  }

  public moveCharacterTo(char: ViewerCharacter, dest: THREE.Vector3, durationSec = 0.65): Promise<void> {
    const dist = char.rig.root.position.distanceTo(dest);
    if (dist < 0.05) {
      char.motionState = 'idle';
      return Promise.resolve();
    }

    char.motionState = 'walk';
    return new Promise((resolve) => {
      gsap.killTweensOf(char.rig.root.position);
      gsap.to(char.rig.root.position, {
        x: dest.x,
        y: dest.y,
        z: dest.z,
        duration: this.dur(durationSec),
        ease: 'power2.out',
        onComplete: () => {
          char.motionState = 'idle';
          resolve();
        },
      });
    });
  }

  public async playVipCutEffect(viewerId: string): Promise<void> {
    const char = this.viewers.get(viewerId);
    if (!char) return;
    const frontSlot = this.getQueueSlotPosition(0);
    this.spawnGoldSparkles(new THREE.Vector3(frontSlot.x, 1.3, frontSlot.z), 20);
    char.motionState = 'walk';
    await new Promise<void>((resolve) => {
      gsap.killTweensOf(char.rig.root.position);
      gsap.to(char.rig.root.position, {
        x: frontSlot.x,
        y: frontSlot.y,
        z: frontSlot.z,
        duration: this.dur(0.42),
        ease: 'back.out(1.3)',
        onComplete: () => {
          char.motionState = 'idle';
          this.spawnGoldSparkles(new THREE.Vector3(frontSlot.x, 1.3, frontSlot.z), 16);
          resolve();
        },
      });
    });
  }

  // =====================================================================
  // Gate & Fishing Choreography
  // =====================================================================

  public openGate(): Promise<void> {
    return new Promise((resolve) => {
      gsap.to(this.barrierPivot.rotation, {
        z: -Math.PI / 2,
        duration: this.dur(0.45),
        ease: 'back.out(1.4)',
        onComplete: resolve,
      });
    });
  }

  public closeGate(): Promise<void> {
    return new Promise((resolve) => {
      gsap.to(this.barrierPivot.rotation, {
        z: 0,
        duration: this.dur(0.38),
        ease: 'bounce.out',
        onComplete: resolve,
      });
    });
  }

  public async walkPlayerToFishingSpot(viewerId: string): Promise<void> {
    const char = this.viewers.get(viewerId);
    if (!char) return;
    await this.moveCharacterTo(char, new THREE.Vector3(-0.48, 0.45, 1.68), 0.72);
    char.motionState = 'hold_rod';
  }

  public async playCastAndStrike(viewerId: string): Promise<void> {
    const char = this.viewers.get(viewerId);
    if (char) char.motionState = 'cast';

    // Pull rod back, then whip forward
    this.bobberState = 'casting';
    await new Promise<void>((resolve) => {
      const tl = gsap.timeline({ onComplete: resolve });
      tl.to(this.rodPivot.rotation, {
        x: -0.25,
        duration: this.dur(0.26),
        ease: 'power2.out',
      })
        .to(this.rodPivot.rotation, {
          x: 0.78,
          duration: this.dur(0.24),
          ease: 'power3.in',
          onStart: () => {
            if (char) char.motionState = 'hold_rod';
          },
        })
        .to(
          this.bobberGroup.position,
          {
            x: this.bobberHomePos.x,
            y: this.bobberHomePos.y,
            z: this.bobberHomePos.z,
            duration: this.dur(0.32),
            ease: 'power2.out',
            onComplete: () => {
              this.spawnRipple(this.bobberHomePos.x, this.bobberHomePos.z);
            },
          },
          '<'
        );
    });

    this.bobberState = 'waiting';
    await this.wait(this.dur(0.95));

    // Strike! Rapid bobber tug + water splash + character leans back pulling
    this.bobberState = 'strike';
    if (char) char.motionState = 'pull_rod';
    this.spawnSplash(this.bobberHomePos.x, this.bobberHomePos.z, 22);
    this.spawnRipple(this.bobberHomePos.x, this.bobberHomePos.z);

    await new Promise<void>((resolve) => {
      gsap.to(this.rodPivot.rotation, {
        x: 0.98,
        duration: this.dur(0.12),
        yoyo: true,
        repeat: 5,
        onComplete: resolve,
      });
    });
  }

  public async playReelAndReveal(viewerId: string, fish: FishItem): Promise<void> {
    const char = this.viewers.get(viewerId);
    this.bobberState = 'reeling';

    // Pull rod high & zoom camera in smoothly
    gsap.to(this.rodPivot.rotation, {
      x: 0.16,
      duration: this.dur(0.32),
      ease: 'back.out(1.4)',
    });

    gsap.to(this.camera.position, {
      x: -0.15,
      y: 3.45,
      z: 9.8,
      duration: this.dur(0.5),
      ease: 'power2.out',
    });

    // Spawn 3D Fish jumping in an arc from ocean to player
    if (this.activeCatchMesh) {
      this.scene.remove(this.activeCatchMesh);
    }
    const fishMesh = createFish3DModel(fish);
    fishMesh.position.copy(this.bobberHomePos);
    fishMesh.position.y = -0.2;
    this.scene.add(fishMesh);
    this.activeCatchMesh = fishMesh;

    this.spawnSplash(this.bobberHomePos.x, this.bobberHomePos.z, 26);

    if (fish.rarity === 'secret') {
      this.flashScene(0xc084fc, 8, 0.7);
      this.shakeCamera(0.22, 0.55);
      this.akamsi.cheerJump(1.8);
      this.spawnColoredBurst(new THREE.Vector3(-0.1, 1.5, 1.9), [0xfacc15, 0xc084fc, 0xf472b6], 34);
    } else if (fish.rarity === 'rare') {
      this.flashScene(0xfbbf24, 5, 0.45);
      this.spawnColoredBurst(new THREE.Vector3(-0.1, 1.5, 1.9), [0xfacc15, 0x38bdf8], 22);
    }

    const endPos = new THREE.Vector3(-0.1, 1.55, 1.9);
    await new Promise<void>((resolve) => {
      const proxy = { t: 0 };
      gsap.to(proxy, {
        t: 1,
        duration: this.dur(0.65),
        ease: 'power2.out',
        onUpdate: () => {
          const p = proxy.t;
          fishMesh.position.lerpVectors(this.bobberHomePos, endPos, p);
          fishMesh.position.y += Math.sin(p * Math.PI) * 1.9;
          fishMesh.rotation.y += 0.16;
          fishMesh.rotation.z = Math.sin(p * Math.PI * 3) * 0.25;
        },
        onComplete: resolve,
      });
    });

    if (char) {
      char.motionState = fish.rarity === 'zonk' ? 'sad' : 'celebrate';
    }

    // Hold celebration moment
    await this.wait(this.dur(1.8));

    // Reset rod, bobber, camera, remove fish mesh
    if (this.activeCatchMesh) {
      this.scene.remove(this.activeCatchMesh);
      this.activeCatchMesh = null;
    }

    this.bobberState = 'idle';
    gsap.to(this.rodPivot.rotation, {
      x: 0.46,
      duration: this.dur(0.4),
    });
    gsap.to(this.bobberGroup.position, {
      x: this.bobberHomePos.x,
      y: this.bobberHomePos.y,
      z: this.bobberHomePos.z,
      duration: this.dur(0.35),
    });
    gsap.to(this.camera.position, {
      x: this.defaultCamPos.x,
      y: this.defaultCamPos.y,
      z: this.defaultCamPos.z,
      duration: this.dur(0.6),
      ease: 'power2.inOut',
    });
  }

  public async playBoardBoatAndDepart(viewerId: string, onBoarded?: () => void): Promise<void> {
    const char = this.viewers.get(viewerId);
    if (!char) return;

    // Walk to left dock edge
    await this.moveCharacterTo(char, new THREE.Vector3(-1.52, 0.45, 1.35), 0.55);

    // Hop onto boat
    char.motionState = 'idle';
    await new Promise<void>((resolve) => {
      const proxy = { t: 0 };
      const start = char.rig.root.position.clone();
      const end = new THREE.Vector3(this.boatHomePos.x, 0.52, this.boatHomePos.z + 0.15);
      gsap.to(proxy, {
        t: 1,
        duration: this.dur(0.42),
        ease: 'power1.inOut',
        onUpdate: () => {
          char.rig.root.position.lerpVectors(start, end, proxy.t);
          char.rig.root.position.y += Math.sin(proxy.t * Math.PI) * 0.65;
        },
        onComplete: resolve,
      });
    });

    // Parent character inside boat
    this.boatOccupant = char;
    this.boatGroup.add(char.rig.root);
    char.rig.root.position.set(0, 0.36, 0.1);
    onBoarded?.();

    // Boat sails out to the left/front
    await new Promise<void>((resolve) => {
      gsap.to(this.boatGroup.position, {
        x: -7.5,
        z: 4.5,
        duration: this.dur(1.15),
        ease: 'power2.in',
        onComplete: resolve,
      });
    });

    // Remove occupant and glide replacement boat in from left-back
    this.boatGroup.remove(char.rig.root);
    this.boatOccupant = null;
    this.viewers.delete(viewerId);
    this.viewerMeta.delete(viewerId);

    this.boatGroup.position.set(-7.5, 0.14, -1.5);
    await new Promise<void>((resolve) => {
      gsap.to(this.boatGroup.position, {
        x: this.boatHomePos.x,
        z: this.boatHomePos.z,
        duration: this.dur(0.85),
        ease: 'power2.out',
        onComplete: resolve,
      });
    });
  }

  public async playZonkWalkOff(viewerId: string): Promise<void> {
    const char = this.viewers.get(viewerId);
    if (!char) return;
    char.motionState = 'sad';
    await new Promise<void>((resolve) => {
      gsap.to(char.rig.root.position, {
        x: 2.35,
        z: -4.5,
        duration: this.dur(0.95),
        ease: 'power1.in',
        onComplete: resolve,
      });
    });
    this.scene.remove(char.rig.root);
    this.viewers.delete(viewerId);
    this.viewerMeta.delete(viewerId);
  }

  // =====================================================================
  // REJECTION: YEET VIEWER TO GIANT SHARK!
  // =====================================================================

  public async playSharkRejection(viewerId: string): Promise<void> {
    const char = this.viewers.get(viewerId);
    if (!char) return;

    this.akamsi.pointToSea(1.7);
    this.flashScene(0xef4444, 7, 0.5);

    const sharkSpot = new THREE.Vector3(1.85, 0.0, 3.25);
    const { group: shark, jawPivot } = this.createGiantSharkMesh();
    shark.position.set(sharkSpot.x, -2.8, sharkSpot.z);
    shark.rotation.y = -0.35;
    this.scene.add(shark);

    // 1. Shark breaches slightly menacingly + camera shifts slightly
    gsap.to(shark.position, {
      y: -0.45,
      duration: this.dur(0.42),
      ease: 'power2.out',
    });
    gsap.to(jawPivot.rotation, {
      x: 0.65, // open jaws wide!
      duration: this.dur(0.4),
    });

    // 2. Throw viewer in high spinning parabolic arc over dock railing into shark's mouth
    char.motionState = 'panic';
    const startPos = char.rig.root.position.clone();
    await new Promise<void>((resolve) => {
      const proxy = { t: 0 };
      gsap.to(proxy, {
        t: 1,
        duration: this.dur(0.88),
        ease: 'power1.inOut',
        onUpdate: () => {
          const p = proxy.t;
          char.rig.root.position.lerpVectors(startPos, new THREE.Vector3(sharkSpot.x, 0.3, sharkSpot.z), p);
          char.rig.root.position.y += Math.sin(p * Math.PI) * 3.4;
          char.rig.root.rotation.x += 0.22;
          char.rig.root.rotation.z += 0.17;
        },
        onComplete: resolve,
      });
    });

    // 3. CHOMP! Shark lunges up, snaps jaws shut, huge water splash & camera shake!
    this.shakeCamera(0.32, 0.55);
    this.flashScene(0xef4444, 9, 0.35);
    this.spawnSplash(sharkSpot.x, sharkSpot.z, 36);
    this.spawnRipple(sharkSpot.x, sharkSpot.z);
    this.spawnColoredBurst(new THREE.Vector3(sharkSpot.x, 0.8, sharkSpot.z), [0xef4444, 0xf8fafc, 0x38bdf8], 20);

    await new Promise<void>((resolve) => {
      const tl = gsap.timeline({ onComplete: resolve });
      tl.to(shark.position, {
        y: 0.55,
        duration: this.dur(0.18),
        ease: 'power3.out',
      })
        .to(
          jawPivot.rotation,
          {
            x: -0.05, // CHOMP SHUT!
            duration: this.dur(0.14),
            ease: 'power4.in',
            onComplete: () => {
              // Viewer eaten -> hide
              this.scene.remove(char.rig.root);
              this.viewers.delete(viewerId);
              this.viewerMeta.delete(viewerId);
            },
          },
          '<'
        )
        .to(shark.position, {
          y: -3.2,
          duration: this.dur(0.55),
          delay: this.dur(0.22),
          ease: 'power2.in',
        });
    });

    this.scene.remove(shark);
  }

  // =====================================================================
  // GIFT CHAOS: TORNADO VORTEX & TIDAL WAVE TROLL!
  // =====================================================================

  public async playTornadoChaos(vipId: string, tossedIds: string[]): Promise<void> {
    this.flashScene(0xa855f7, 9, 0.9);
    this.shakeCamera(0.26, 2.2);
    this.akamsi.cheerJump(1.6);

    const tornado = this.createTornadoMesh();
    tornado.position.set(-0.55, 0.45, -11.5);
    this.scene.add(tornado);

    // Move tornado down the dock sweeping all non-VIP viewers into the air!
    const sweepDuration = this.dur(2.0);
    const sweepProxy = { z: -11.5, spin: 0 };

    const tossedChars = tossedIds
      .map((id) => ({ id, char: this.viewers.get(id) }))
      .filter((x): x is { id: string; char: ViewerCharacter } => Boolean(x.char));

    // Launch each tossed viewer into spinning flight when the tornado sweeps near them
    const launched = new Set<string>();

    await new Promise<void>((resolve) => {
      gsap.to(sweepProxy, {
        z: 3.6,
        spin: Math.PI * 18,
        duration: sweepDuration,
        ease: 'power1.inOut',
        onUpdate: () => {
          tornado.position.z = sweepProxy.z;
          tornado.position.x = -0.55 + Math.sin(sweepProxy.spin * 0.2) * 0.45;
          tornado.rotation.y = sweepProxy.spin;

          for (const item of tossedChars) {
            if (launched.has(item.id)) continue;
            if (item.char.rig.root.position.z <= sweepProxy.z + 1.2) {
              launched.add(item.id);
              this.yeetViewerByTornado(item.id, item.char);
            }
          }
        },
        onComplete: resolve,
      });
    });

    // Ensure any remaining tossed viewers are launched too
    for (const item of tossedChars) {
      if (!launched.has(item.id)) {
        launched.add(item.id);
        this.yeetViewerByTornado(item.id, item.char);
      }
    }

    // Dissolve tornado cleanly
    await new Promise<void>((resolve) => {
      gsap.to(tornado.scale, {
        x: 0.01,
        y: 0.01,
        z: 0.01,
        duration: this.dur(0.35),
        ease: 'power2.in',
        onComplete: () => {
          this.scene.remove(tornado);
          resolve();
        },
      });
    });

    // VIP lands dramatically in front slot
    await this.playVipCutEffect(vipId);
  }

  // =====================================================================
  // EXTRA TROLL EFFECTS: METEOR, LIGHTNING, UFO ABDUCTION, SHARK FRENZY
  // =====================================================================

  public async playMeteorChaos(vipId: string, targetIds: string[]): Promise<void> {
    this.flashScene(0xf97316, 9, 0.8);
    this.akamsi.cheerJump(1.4);

    const targets = targetIds
      .map((id) => this.viewers.get(id))
      .filter((c): c is ViewerCharacter => Boolean(c));

    const meteorCount = 4;
    const tasks: Promise<void>[] = [];

    for (let i = 0; i < meteorCount; i++) {
      const targetChar = targets[i % Math.max(1, targets.length)];
      const impactPos = targetChar
        ? targetChar.rig.root.position.clone()
        : new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.45, -1.5 - i * 1.6);

      tasks.push(
        this.wait(this.dur(i * 0.22)).then(() =>
          this.dropSingleMeteor(impactPos, targetChar)
        )
      );
    }

    await Promise.all(tasks);
    await this.playVipCutEffect(vipId);
  }

  private async dropSingleMeteor(impactPos: THREE.Vector3, hitChar?: ViewerCharacter): Promise<void> {
    const meteor = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.62, 0.62),
      new THREE.MeshStandardMaterial({
        color: 0xea580c,
        emissive: 0xf97316,
        emissiveIntensity: 0.9,
      })
    );
    const halo = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.84, 0.84),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.42 })
    );
    meteor.add(core, halo);
    meteor.position.set(impactPos.x + 3.2, 8.5, impactPos.z - 2.0);
    this.scene.add(meteor);

    await new Promise<void>((resolve) => {
      gsap.to(meteor.position, {
        x: impactPos.x,
        y: impactPos.y + 0.3,
        z: impactPos.z,
        duration: this.dur(0.45),
        ease: 'power2.in',
        onUpdate: () => {
          meteor.rotation.x += 0.22;
          meteor.rotation.y += 0.18;
        },
        onComplete: resolve,
      });
    });

    this.scene.remove(meteor);
    this.shakeCamera(0.28, 0.4);
    this.flashScene(0xf97316, 8, 0.35);
    this.spawnColoredBurst(impactPos.clone().setY(0.8), [0xef4444, 0xf97316, 0xfacc15], 24);

    if (hitChar && hitChar.motionState !== 'panic') {
      hitChar.motionState = 'panic';
      gsap.to(hitChar.rig.root.position, {
        y: 2.6,
        duration: this.dur(0.32),
        yoyo: true,
        repeat: 1,
        ease: 'power2.out',
        onComplete: () => {
          hitChar.motionState = 'idle';
        },
      });
      gsap.to(hitChar.rig.root.rotation, {
        y: Math.PI * 2,
        duration: this.dur(0.64),
      });
    }
  }

  public async playLightningChaos(vipId: string, targetIds: string[]): Promise<void> {
    this.akamsi.shakeHead();
    const targets = targetIds
      .map((id) => this.viewers.get(id))
      .filter((c): c is ViewerCharacter => Boolean(c));

    const strikes = Math.min(4, Math.max(2, targets.length));
    for (let i = 0; i < strikes; i++) {
      const hitChar = targets[i % Math.max(1, targets.length)];
      const strikePos = hitChar
        ? hitChar.rig.root.position.clone()
        : new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.45, -1.2 - i * 1.4);

      const bolt = this.createLightningBoltMesh();
      bolt.position.set(strikePos.x, strikePos.y, strikePos.z);
      this.scene.add(bolt);

      this.flashScene(0x7dd3fc, 11, 0.28);
      this.shakeCamera(0.3, 0.35);
      this.spawnColoredBurst(strikePos.clone().setY(1.2), [0x38bdf8, 0xfef08a, 0xffffff], 18);

      if (hitChar) {
        hitChar.motionState = 'panic';
        gsap.to(hitChar.rig.root.position, {
          y: 2.1,
          duration: this.dur(0.24),
          yoyo: true,
          repeat: 1,
          onComplete: () => {
            hitChar.motionState = 'idle';
          },
        });
        gsap.to(hitChar.rig.root.rotation, {
          z: 0.35,
          duration: this.dur(0.1),
          yoyo: true,
          repeat: 5,
          onComplete: () => {
            hitChar.rig.root.rotation.z = 0;
          },
        });
      }

      await this.wait(this.dur(0.26));
      this.scene.remove(bolt);
    }

    await this.playVipCutEffect(vipId);
  }

  private createLightningBoltMesh(): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 });
    const offsets = [0, 0.35, -0.3, 0.25, -0.15, 0];
    for (let i = 0; i < offsets.length; i++) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.35, 0.18), mat);
      seg.position.set(offsets[i], 0.8 + i * 1.2, 0);
      seg.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.24;
      const halo = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.38, 0.38), glowMat);
      halo.position.copy(seg.position);
      halo.rotation.copy(seg.rotation);
      g.add(seg, halo);
    }
    return g;
  }

  public async playUfoAbductionChaos(vipId: string, abductedIds: string[]): Promise<void> {
    this.flashScene(0x4ade80, 7, 0.8);
    this.akamsi.pointToSea(1.8);

    const ufo = this.createUfoMesh();
    ufo.position.set(-4.5, 8.5, -2.5);
    this.scene.add(ufo);

    // Swoop in over queue
    await new Promise<void>((resolve) => {
      gsap.to(ufo.position, {
        x: -0.45,
        y: 5.4,
        z: -2.2,
        duration: this.dur(0.75),
        ease: 'power2.out',
        onUpdate: () => {
          ufo.rotation.y += 0.14;
        },
        onComplete: resolve,
      });
    });

    // Turn on tractor beam cone
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.7, 5.2, 16, 1, true), beamMat);
    beam.position.set(0, -2.6, 0);
    ufo.add(beam);

    // Abduct selected viewers up into UFO!
    const victims = abductedIds
      .map((id) => ({ id, char: this.viewers.get(id) }))
      .filter((v): v is { id: string; char: ViewerCharacter } => Boolean(v.char));

    const abductPromises = victims.map((v, idx) => {
      v.char.motionState = 'panic';
      return new Promise<void>((resolve) => {
        gsap.to(v.char.rig.root.position, {
          x: ufo.position.x + (idx - 1) * 0.35,
          y: ufo.position.y - 0.3,
          z: ufo.position.z,
          duration: this.dur(1.05),
          delay: this.dur(idx * 0.15),
          ease: 'power2.in',
          onUpdate: () => {
            v.char.rig.root.rotation.y += 0.25;
            v.char.rig.root.scale.multiplyScalar(0.985);
          },
          onComplete: () => {
            this.scene.remove(v.char.rig.root);
            this.viewers.delete(v.id);
            this.viewerMeta.delete(v.id);
            resolve();
          },
        });
      });
    });

    await Promise.all(abductPromises);
    ufo.remove(beam);
    beam.geometry.dispose();
    beamMat.dispose();

    // Zoom UFO away into the sky
    await new Promise<void>((resolve) => {
      gsap.to(ufo.position, {
        x: 5.5,
        y: 12.0,
        z: -12.0,
        duration: this.dur(0.65),
        ease: 'power3.in',
        onComplete: () => {
          this.scene.remove(ufo);
          resolve();
        },
      });
    });

    await this.playVipCutEffect(vipId);
  }

  private createUfoMesh(): THREE.Group {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.65, 0.36, 16),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.25 })
    );
    const dome = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.65, 1.15),
      new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 0.7 })
    );
    dome.position.y = 0.42;
    g.add(disc, dome);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bulb = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.2, 0.2),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfacc15 : 0x38bdf8 })
      );
      bulb.position.set(Math.cos(a) * 1.45, -0.05, Math.sin(a) * 1.45);
      g.add(bulb);
    }
    return g;
  }

  public async playSharkFrenzyChaos(vipId: string, eatenIds: string[]): Promise<void> {
    this.flashScene(0xef4444, 8, 0.7);
    this.akamsi.pointToSea(1.7);

    const targets = eatenIds
      .map((id) => ({ id, char: this.viewers.get(id) }))
      .filter((x): x is { id: string; char: ViewerCharacter } => Boolean(x.char));

    const spots = [
      new THREE.Vector3(2.15, 0.0, 2.2),
      new THREE.Vector3(-2.35, 0.0, -2.5),
      new THREE.Vector3(2.25, 0.0, -1.8),
    ];

    await Promise.all(
      targets.map((victim, i) => {
        const spot = spots[i % spots.length];
        return this.wait(this.dur(i * 0.25)).then(() =>
          this.singleFrenzyChomp(victim.id, victim.char, spot)
        );
      })
    );

    await this.playVipCutEffect(vipId);
  }

  private async singleFrenzyChomp(
    id: string,
    char: ViewerCharacter,
    sharkSpot: THREE.Vector3
  ): Promise<void> {
    const { group: shark, jawPivot } = this.createGiantSharkMesh();
    shark.scale.setScalar(0.85);
    shark.position.set(sharkSpot.x, -2.6, sharkSpot.z);
    shark.rotation.y = sharkSpot.x > 0 ? -0.55 : 0.55;
    this.scene.add(shark);

    gsap.to(shark.position, { y: -0.4, duration: this.dur(0.32) });
    gsap.to(jawPivot.rotation, { x: 0.65, duration: this.dur(0.32) });

    char.motionState = 'panic';
    const start = char.rig.root.position.clone();
    await new Promise<void>((resolve) => {
      const proxy = { t: 0 };
      gsap.to(proxy, {
        t: 1,
        duration: this.dur(0.65),
        ease: 'power1.inOut',
        onUpdate: () => {
          const p = proxy.t;
          char.rig.root.position.lerpVectors(start, new THREE.Vector3(sharkSpot.x, 0.3, sharkSpot.z), p);
          char.rig.root.position.y += Math.sin(p * Math.PI) * 2.8;
          char.rig.root.rotation.x += 0.24;
          char.rig.root.rotation.z += 0.18;
        },
        onComplete: resolve,
      });
    });

    this.shakeCamera(0.24, 0.35);
    this.spawnSplash(sharkSpot.x, sharkSpot.z, 22);
    this.spawnRipple(sharkSpot.x, sharkSpot.z);

    await new Promise<void>((resolve) => {
      const tl = gsap.timeline({ onComplete: resolve });
      tl.to(shark.position, { y: 0.45, duration: this.dur(0.15) })
        .to(
          jawPivot.rotation,
          {
            x: -0.05,
            duration: this.dur(0.12),
            onComplete: () => {
              this.scene.remove(char.rig.root);
              this.viewers.delete(id);
              this.viewerMeta.delete(id);
            },
          },
          '<'
        )
        .to(shark.position, { y: -2.8, duration: this.dur(0.4), delay: this.dur(0.15) });
    });

    this.scene.remove(shark);
  }

  private yeetViewerByTornado(id: string, char: ViewerCharacter): void {
    gsap.killTweensOf(char.rig.root.position);
    char.motionState = 'panic';
    const side = Math.random() > 0.5 ? 1 : -1;
    const destX = side * (3.2 + Math.random() * 2.5);
    const destZ = -1 + Math.random() * 5.5;
    const start = char.rig.root.position.clone();

    const proxy = { t: 0 };
    gsap.to(proxy, {
      t: 1,
      duration: this.dur(1.05),
      ease: 'power1.out',
      onUpdate: () => {
        const p = proxy.t;
        char.rig.root.position.x = THREE.MathUtils.lerp(start.x, destX, p) + Math.sin(p * Math.PI * 4) * 0.55;
        char.rig.root.position.z = THREE.MathUtils.lerp(start.z, destZ, p);
        char.rig.root.position.y = Math.max(-0.5, start.y + Math.sin(p * Math.PI) * 4.4 - p * 0.9);
        char.rig.root.rotation.y += 0.35;
        char.rig.root.rotation.z += 0.24 * side;
      },
      onComplete: () => {
        this.spawnSplash(destX, destZ, 14);
        this.spawnRipple(destX, destZ);
        this.scene.remove(char.rig.root);
        this.viewers.delete(id);
        this.viewerMeta.delete(id);
      },
    });
  }

  public async playWaveTrollChaos(vipId: string, tossedIds: string[]): Promise<void> {
    this.flashScene(0x38bdf8, 8, 0.7);
    this.shakeCamera(0.22, 1.1);

    // Sweeping glowing cyan tidal wave wall
    const waveMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.82,
    });
    const wave = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.85, 0.9), waveMat);
    wave.position.set(0, 0.95, -10.5);
    this.scene.add(wave);

    const tossedChars = tossedIds
      .map((id) => this.viewers.get(id))
      .filter((c): c is ViewerCharacter => Boolean(c));

    await new Promise<void>((resolve) => {
      gsap.to(wave.position, {
        z: 4.5,
        duration: this.dur(1.15),
        ease: 'power2.inOut',
        onUpdate: () => {
          for (const char of tossedChars) {
            if (Math.abs(char.rig.root.position.z - wave.position.z) < 0.8 && char.motionState !== 'panic') {
              char.motionState = 'panic';
              this.spawnSplash(char.rig.root.position.x, char.rig.root.position.z, 10);
              gsap.to(char.rig.root.position, {
                y: 2.3,
                duration: this.dur(0.32),
                yoyo: true,
                repeat: 1,
                ease: 'power2.out',
                onComplete: () => {
                  char.motionState = 'idle';
                },
              });
              gsap.to(char.rig.root.rotation, {
                y: Math.PI * 2,
                duration: this.dur(0.64),
              });
            }
          }
        },
        onComplete: () => {
          this.scene.remove(wave);
          wave.geometry.dispose();
          waveMat.dispose();
          resolve();
        },
      });
    });

    await this.playVipCutEffect(vipId);
  }

  // =====================================================================
  // EXTRA TROLL EFFECTS: METEOR, LIGHTNING, UFO ABDUCTION, SHARK FRENZY
  // =====================================================================

  public async playMeteorChaos(vipId: string, targetIds: string[]): Promise<void> {
    this.flashScene(0xf97316, 9, 0.8);
    this.akamsi.cheerJump(1.4);

    const targets = targetIds
      .map((id) => this.viewers.get(id))
      .filter((c): c is ViewerCharacter => Boolean(c));

    const meteorCount = 4;
    const tasks: Promise<void>[] = [];

    for (let i = 0; i < meteorCount; i++) {
      const targetChar = targets[i % Math.max(1, targets.length)];
      const impactPos = targetChar
        ? targetChar.rig.root.position.clone()
        : new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.45, -1.5 - i * 1.6);

      tasks.push(
        this.wait(this.dur(i * 0.22)).then(() =>
          this.dropSingleMeteor(impactPos, targetChar)
        )
      );
    }

    await Promise.all(tasks);
    await this.playVipCutEffect(vipId);
  }

  private async dropSingleMeteor(impactPos: THREE.Vector3, hitChar?: ViewerCharacter): Promise<void> {
    const meteor = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.62, 0.62),
      new THREE.MeshStandardMaterial({
        color: 0xea580c,
        emissive: 0xf97316,
        emissiveIntensity: 0.9,
      })
    );
    const halo = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.84, 0.84),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.42 })
    );
    meteor.add(core, halo);
    meteor.position.set(impactPos.x + 3.2, 8.5, impactPos.z - 2.0);
    this.scene.add(meteor);

    await new Promise<void>((resolve) => {
      gsap.to(meteor.position, {
        x: impactPos.x,
        y: impactPos.y + 0.3,
        z: impactPos.z,
        duration: this.dur(0.45),
        ease: 'power2.in',
        onUpdate: () => {
          meteor.rotation.x += 0.22;
          meteor.rotation.y += 0.18;
        },
        onComplete: resolve,
      });
    });

    this.scene.remove(meteor);
    this.shakeCamera(0.28, 0.4);
    this.flashScene(0xf97316, 8, 0.35);
    this.spawnColoredBurst(impactPos.clone().setY(0.8), [0xef4444, 0xf97316, 0xfacc15], 24);

    if (hitChar && hitChar.motionState !== 'panic') {
      hitChar.motionState = 'panic';
      gsap.to(hitChar.rig.root.position, {
        y: 2.6,
        duration: this.dur(0.32),
        yoyo: true,
        repeat: 1,
        ease: 'power2.out',
        onComplete: () => {
          hitChar.motionState = 'idle';
        },
      });
      gsap.to(hitChar.rig.root.rotation, {
        y: Math.PI * 2,
        duration: this.dur(0.64),
      });
    }
  }

  public async playLightningChaos(vipId: string, targetIds: string[]): Promise<void> {
    this.akamsi.shakeHead();
    const targets = targetIds
      .map((id) => this.viewers.get(id))
      .filter((c): c is ViewerCharacter => Boolean(c));

    const strikes = Math.min(4, Math.max(2, targets.length));
    for (let i = 0; i < strikes; i++) {
      const hitChar = targets[i % Math.max(1, targets.length)];
      const strikePos = hitChar
        ? hitChar.rig.root.position.clone()
        : new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.45, -1.2 - i * 1.4);

      const bolt = this.createLightningBoltMesh();
      bolt.position.set(strikePos.x, strikePos.y, strikePos.z);
      this.scene.add(bolt);

      this.flashScene(0x7dd3fc, 11, 0.28);
      this.shakeCamera(0.3, 0.35);
      this.spawnColoredBurst(strikePos.clone().setY(1.2), [0x38bdf8, 0xfef08a, 0xffffff], 18);

      if (hitChar) {
        hitChar.motionState = 'panic';
        gsap.to(hitChar.rig.root.position, {
          y: 2.1,
          duration: this.dur(0.24),
          yoyo: true,
          repeat: 1,
          onComplete: () => {
            hitChar.motionState = 'idle';
          },
        });
        gsap.to(hitChar.rig.root.rotation, {
          z: 0.35,
          duration: this.dur(0.1),
          yoyo: true,
          repeat: 5,
          onComplete: () => {
            hitChar.rig.root.rotation.z = 0;
          },
        });
      }

      await this.wait(this.dur(0.26));
      this.scene.remove(bolt);
    }

    await this.playVipCutEffect(vipId);
  }

  private createLightningBoltMesh(): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 });
    const offsets = [0, 0.35, -0.3, 0.25, -0.15, 0];
    for (let i = 0; i < offsets.length; i++) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.35, 0.18), mat);
      seg.position.set(offsets[i], 0.8 + i * 1.2, 0);
      seg.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.24;
      const halo = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.38, 0.38), glowMat);
      halo.position.copy(seg.position);
      halo.rotation.copy(seg.rotation);
      g.add(seg, halo);
    }
    return g;
  }

  public async playUfoAbductionChaos(vipId: string, abductedIds: string[]): Promise<void> {
    this.flashScene(0x4ade80, 7, 0.8);
    this.akamsi.pointToSea(1.8);

    const ufo = this.createUfoMesh();
    ufo.position.set(-4.5, 8.5, -2.5);
    this.scene.add(ufo);

    // Swoop in over queue
    await new Promise<void>((resolve) => {
      gsap.to(ufo.position, {
        x: -0.45,
        y: 5.4,
        z: -2.2,
        duration: this.dur(0.75),
        ease: 'power2.out',
        onUpdate: () => {
          ufo.rotation.y += 0.14;
        },
        onComplete: resolve,
      });
    });

    // Turn on tractor beam cone
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.7, 5.2, 16, 1, true), beamMat);
    beam.position.set(0, -2.6, 0);
    ufo.add(beam);

    // Abduct selected viewers up into UFO!
    const victims = abductedIds
      .map((id) => ({ id, char: this.viewers.get(id) }))
      .filter((v): v is { id: string; char: ViewerCharacter } => Boolean(v.char));

    const abductPromises = victims.map((v, idx) => {
      v.char.motionState = 'panic';
      return new Promise<void>((resolve) => {
        gsap.to(v.char.rig.root.position, {
          x: ufo.position.x + (idx - 1) * 0.35,
          y: ufo.position.y - 0.3,
          z: ufo.position.z,
          duration: this.dur(1.05),
          delay: this.dur(idx * 0.15),
          ease: 'power2.in',
          onUpdate: () => {
            v.char.rig.root.rotation.y += 0.25;
            v.char.rig.root.scale.multiplyScalar(0.985);
          },
          onComplete: () => {
            this.scene.remove(v.char.rig.root);
            this.viewers.delete(v.id);
            this.viewerMeta.delete(v.id);
            resolve();
          },
        });
      });
    });

    await Promise.all(abductPromises);
    ufo.remove(beam);
    beam.geometry.dispose();
    beamMat.dispose();

    // Zoom UFO away into the sky
    await new Promise<void>((resolve) => {
      gsap.to(ufo.position, {
        x: 5.5,
        y: 12.0,
        z: -12.0,
        duration: this.dur(0.65),
        ease: 'power3.in',
        onComplete: () => {
          this.scene.remove(ufo);
          resolve();
        },
      });
    });

    await this.playVipCutEffect(vipId);
  }

  private createUfoMesh(): THREE.Group {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.65, 0.36, 16),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.25 })
    );
    const dome = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.65, 1.15),
      new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 0.7 })
    );
    dome.position.y = 0.42;
    g.add(disc, dome);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bulb = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.2, 0.2),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfacc15 : 0x38bdf8 })
      );
      bulb.position.set(Math.cos(a) * 1.45, -0.05, Math.sin(a) * 1.45);
      g.add(bulb);
    }
    return g;
  }

  public async playSharkFrenzyChaos(vipId: string, eatenIds: string[]): Promise<void> {
    this.flashScene(0xef4444, 8, 0.7);
    this.akamsi.pointToSea(1.7);

    const targets = eatenIds
      .map((id) => ({ id, char: this.viewers.get(id) }))
      .filter((x): x is { id: string; char: ViewerCharacter } => Boolean(x.char));

    const spots = [
      new THREE.Vector3(2.15, 0.0, 2.2),
      new THREE.Vector3(-2.35, 0.0, -2.5),
      new THREE.Vector3(2.25, 0.0, -1.8),
    ];

    await Promise.all(
      targets.map((victim, i) => {
        const spot = spots[i % spots.length];
        return this.wait(this.dur(i * 0.25)).then(() =>
          this.singleFrenzyChomp(victim.id, victim.char, spot)
        );
      })
    );

    await this.playVipCutEffect(vipId);
  }

  private async singleFrenzyChomp(
    id: string,
    char: ViewerCharacter,
    sharkSpot: THREE.Vector3
  ): Promise<void> {
    const { group: shark, jawPivot } = this.createGiantSharkMesh();
    shark.scale.setScalar(0.85);
    shark.position.set(sharkSpot.x, -2.6, sharkSpot.z);
    shark.rotation.y = sharkSpot.x > 0 ? -0.55 : 0.55;
    this.scene.add(shark);

    gsap.to(shark.position, { y: -0.4, duration: this.dur(0.32) });
    gsap.to(jawPivot.rotation, { x: 0.65, duration: this.dur(0.32) });

    char.motionState = 'panic';
    const start = char.rig.root.position.clone();
    await new Promise<void>((resolve) => {
      const proxy = { t: 0 };
      gsap.to(proxy, {
        t: 1,
        duration: this.dur(0.65),
        ease: 'power1.inOut',
        onUpdate: () => {
          const p = proxy.t;
          char.rig.root.position.lerpVectors(start, new THREE.Vector3(sharkSpot.x, 0.3, sharkSpot.z), p);
          char.rig.root.position.y += Math.sin(p * Math.PI) * 2.8;
          char.rig.root.rotation.x += 0.24;
          char.rig.root.rotation.z += 0.18;
        },
        onComplete: resolve,
      });
    });

    this.shakeCamera(0.24, 0.35);
    this.spawnSplash(sharkSpot.x, sharkSpot.z, 22);
    this.spawnRipple(sharkSpot.x, sharkSpot.z);

    await new Promise<void>((resolve) => {
      const tl = gsap.timeline({ onComplete: resolve });
      tl.to(shark.position, { y: 0.45, duration: this.dur(0.15) })
        .to(
          jawPivot.rotation,
          {
            x: -0.05,
            duration: this.dur(0.12),
            onComplete: () => {
              this.scene.remove(char.rig.root);
              this.viewers.delete(id);
              this.viewerMeta.delete(id);
            },
          },
          '<'
        )
        .to(shark.position, { y: -2.8, duration: this.dur(0.4), delay: this.dur(0.15) });
    });

    this.scene.remove(shark);
  }

  private createGiantSharkMesh(): { group: THREE.Group; jawPivot: THREE.Group } {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4 });
    const bellyMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const toothMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.35, 3.2), skinMat);
    body.position.y = 0.25;
    const snout = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.75, 1.25), skinMat);
    snout.position.set(0, 0.55, 1.9);
    const dorsal = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.15, 0.85), skinMat);
    dorsal.position.set(0, 1.35, -0.2);
    dorsal.rotation.x = -0.3;

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.2), eyeMat);
    eyeL.position.set(-0.72, 0.65, 1.45);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.72;

    // Upper teeth
    for (let x = -0.45; x <= 0.45; x += 0.3) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.12), toothMat);
      t.position.set(x, 0.14, 2.35);
      group.add(t);
    }

    // Lower jaw pivot
    const jawPivot = new THREE.Group();
    jawPivot.position.set(0, 0.1, 1.25);
    const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.38, 1.2), bellyMat);
    lowerJaw.position.set(0, -0.18, 0.55);
    jawPivot.add(lowerJaw);

    for (let x = -0.45; x <= 0.45; x += 0.3) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.12), toothMat);
      t.position.set(x, 0.06, 1.05);
      jawPivot.add(t);
    }

    group.add(body, snout, dorsal, eyeL, eyeR, jawPivot);
    return { group, jawPivot };
  }

  private createTornadoMesh(): THREE.Group {
    const g = new THREE.Group();
    const ringCount = 9;
    for (let i = 0; i < ringCount; i++) {
      const radius = 0.45 + i * 0.28;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x38bdf8 : 0xa855f7,
        transparent: true,
        opacity: 0.42 - i * 0.02,
        wireframe: i % 3 === 0,
      });
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.15, radius * 0.85, 0.62, 12, 1, true),
        mat
      );
      ring.position.y = i * 0.62;
      ring.position.x = Math.sin(i * 0.9) * 0.14;
      g.add(ring);
    }
    return g;
  }

  public shakeCamera(intensity: number, durationSec: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, durationSec);
  }

  public flashScene(colorHex: number, intensity: number, durationSec: number): void {
    this.flashLight.color.setHex(colorHex);
    gsap.killTweensOf(this.flashLight);
    this.flashLight.intensity = intensity;
    gsap.to(this.flashLight, {
      intensity: 0,
      duration: this.dur(durationSec),
      ease: 'power2.out',
    });
  }

  private spawnColoredBurst(origin: THREE.Vector3, colors: number[], count: number): void {
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 3.8,
          1.8 + Math.random() * 3.4,
          (Math.random() - 0.5) * 3.8
        ),
        age: 0,
        maxAge: 0.95,
        gravity: 4.5,
      });
    }
  }

  public resetViewers(): void {
    for (const char of this.viewers.values()) {
      this.scene.remove(char.rig.root);
    }
    this.viewers.clear();
    this.viewerMeta.clear();
    if (this.boatOccupant) {
      this.boatGroup.remove(this.boatOccupant.rig.root);
      this.boatOccupant = null;
    }
  }

  // =====================================================================
  // FX: Water Ripples, Splashes, Gold Sparkles
  // =====================================================================

  private spawnRipple(x: number, z: number): void {
    const geo = new THREE.RingGeometry(0.16, 0.26, 24);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.06, z);
    this.scene.add(mesh);
    this.ripples.push({ mesh, age: 0, maxAge: 0.9 });
  }

  private spawnSplash(x: number, z: number, count: number): void {
    const geo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xe0f2fe : 0x38bdf8,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, 0.12, z);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 2.4, 2.2 + Math.random() * 2.2, (Math.random() - 0.5) * 2.4),
        age: 0,
        maxAge: 0.65,
        gravity: 9.5,
      });
    }
  }

  private spawnGoldSparkles(origin: THREE.Vector3, count: number): void {
    const geo = new THREE.BoxGeometry(0.13, 0.13, 0.13);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xfacc15 : 0xfef08a,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 3.2, 1.5 + Math.random() * 2.8, (Math.random() - 0.5) * 3.2),
        age: 0,
        maxAge: 0.9,
        gravity: 3.5,
      });
    }
  }

  private wait(sec: number): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, sec * 1000));
  }

  // =====================================================================
  // Render & Update Loop
  // =====================================================================

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta()) * this.speedMultiplier;
    const elapsed = this.clock.elapsedTime;

    // Ocean wave vertex displacement
    const pos = this.oceanMesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const bx = this.oceanBasePos[i * 3];
      const bz = this.oceanBasePos[i * 3 + 2];
      const wave =
        Math.sin(bx * 0.45 + elapsed * 1.6) * 0.08 +
        Math.cos(bz * 0.35 + elapsed * 1.2) * 0.08;
      pos.setY(i, wave);
    }
    pos.needsUpdate = true;

    // Twinkle stars & float fireflies softly
    const starMat = this.starsPoints.material as THREE.PointsMaterial;
    starMat.opacity = 0.7 + Math.sin(elapsed * 1.4) * 0.2;

    const ffPos = this.firefliesPoints.geometry.attributes.position;
    for (let i = 0; i < ffPos.count; i++) {
      const bx = this.firefliesBase[i * 3];
      const by = this.firefliesBase[i * 3 + 1];
      const bz = this.firefliesBase[i * 3 + 2];
      ffPos.setXYZ(
        i,
        bx + Math.sin(elapsed * 0.8 + i) * 0.28,
        by + Math.cos(elapsed * 1.1 + i * 1.7) * 0.22,
        bz + Math.sin(elapsed * 0.6 + i * 0.5) * 0.2
      );
    }
    ffPos.needsUpdate = true;

    // Gentle boat rocking on water
    if (Math.abs(this.boatGroup.position.x - this.boatHomePos.x) < 0.3) {
      this.boatGroup.position.y = this.boatHomePos.y + Math.sin(elapsed * 1.9) * 0.05;
    }
    this.boatGroup.rotation.z = Math.sin(elapsed * 1.7) * 0.035;
    this.boatGroup.rotation.x = Math.cos(elapsed * 1.3) * 0.025;

    // Bobber animation
    if (this.bobberState === 'idle' || this.bobberState === 'waiting') {
      this.bobberGroup.position.y = this.bobberHomePos.y + Math.sin(elapsed * 3.2) * 0.045;
      this.bobberGroup.rotation.z = Math.sin(elapsed * 2.5) * 0.08;
    } else if (this.bobberState === 'strike') {
      this.bobberGroup.position.y = this.bobberHomePos.y - 0.08 + Math.sin(elapsed * 28) * 0.14;
      this.bobberGroup.position.x = this.bobberHomePos.x + Math.sin(elapsed * 34) * 0.1;
    }

    // Update fishing line vertices from rodTipAnchor to bobber top
    const tipWorld = new THREE.Vector3();
    this.rodTipAnchor.getWorldPosition(tipWorld);
    const bobberTop = new THREE.Vector3();
    this.bobberGroup.getWorldPosition(bobberTop);
    bobberTop.y += 0.32;
    const linePos = this.fishingLine.geometry.attributes.position;
    linePos.setXYZ(0, tipWorld.x, tipWorld.y, tipWorld.z);
    linePos.setXYZ(1, bobberTop.x, bobberTop.y, bobberTop.z);
    linePos.needsUpdate = true;

    // Update Akamsi & Viewers
    this.akamsi.update(dt, elapsed);
    for (const v of this.viewers.values()) {
      v.update(dt, elapsed);
    }

    // Update Ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dt;
      const p = r.age / r.maxAge;
      if (p >= 1) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.ripples.splice(i, 1);
      } else {
        const s = 1 + p * 4.5;
        r.mesh.scale.set(s, s, 1);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.8;
      }
    }

    // Update Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dt;
      const p = pt.age / pt.maxAge;
      if (p >= 1) {
        this.scene.remove(pt.mesh);
        (pt.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      } else {
        pt.vel.y -= pt.gravity * dt;
        pt.mesh.position.addScaledVector(pt.vel, dt);
        pt.mesh.rotation.x += dt * 4;
        pt.mesh.rotation.y += dt * 5;
        (pt.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - p;
      }
    }

    // Subtle camera breathing + active camera shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer > 0 ? this.shakeIntensity : 0;
      shakeX = (Math.random() - 0.5) * 2 * decay;
      shakeY = (Math.random() - 0.5) * 2 * decay;
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }

    const swayX = Math.sin(elapsed * 0.45) * 0.05;
    const swayY = Math.cos(elapsed * 0.6) * 0.04;
    this.camera.lookAt(
      this.camLookTarget.x + swayX + shakeX,
      this.camLookTarget.y + swayY + shakeY,
      this.camLookTarget.z
    );
    this.renderer.render(this.scene, this.camera);

    this.emitProjections();
  };

  private emitProjections(): void {
    if (!this.onNameplatesUpdate) return;
    const projections: NameplateProjection[] = [];
    const tmp = new THREE.Vector3();

    for (const [id, char] of this.viewers.entries()) {
      if (this.boatOccupant?.id === id) continue;
      char.rig.headAnchor.getWorldPosition(tmp);
      tmp.project(this.camera);
      const visible = tmp.z < 1 && tmp.y > -0.95 && tmp.y < 0.85;
      const sx = (tmp.x * 0.5 + 0.5) * 1080;
      const sy = (-tmp.y * 0.5 + 0.5) * 1920;
      const dist = char.rig.root.position.distanceTo(this.camera.position);
      const scale = THREE.MathUtils.clamp(11.5 / Math.max(5, dist), 0.55, 1.05);
      const meta = this.viewerMeta.get(id);

      projections.push({
        id,
        username: char.username,
        avatarUrl: meta?.avatarUrl,
        isVip: Boolean(meta?.isVip),
        screenX: sx,
        screenY: sy,
        scale,
        visible,
      });
    }

    // Project Akamsi bubble anchor
    const akPos = new THREE.Vector3();
    this.akamsi.rig.headAnchor.getWorldPosition(akPos);
    akPos.project(this.camera);
    const akScreen = {
      x: (akPos.x * 0.5 + 0.5) * 1080,
      y: (-akPos.y * 0.5 + 0.5) * 1920,
    };

    this.onNameplatesUpdate(projections, akScreen);
  }
}
