import * as THREE from 'three';

const AVATAR_PALETTE = [
  '#ec4899',
  '#8b5cf6',
  '#3b82f6',
  '#06b6d4',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#6366f1',
];

export function createWoodPlanksTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#754624';
  ctx.fillRect(0, 0, 512, 512);

  const plankCount = 8;
  const plankH = 512 / plankCount;
  const tones = ['#7d4b27', '#6f4121', '#85512c', '#6b3d1e', '#794825'];

  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH;
    ctx.fillStyle = tones[i % tones.length];
    ctx.fillRect(0, y + 3, 512, plankH - 6);

    // Subtle wood grain
    ctx.strokeStyle = 'rgba(42, 22, 8, 0.22)';
    ctx.lineWidth = 2;
    for (let g = 0; g < 4; g++) {
      const gy = y + 12 + g * 12;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(160, gy + (g % 2 === 0 ? 4 : -4), 340, gy + (g % 2 === 0 ? -3 : 3), 512, gy);
      ctx.stroke();
    }

    // Dark seam between planks
    ctx.fillStyle = '#3b200d';
    ctx.fillRect(0, y, 512, 4);
  }

  // Nail dots
  ctx.fillStyle = '#361d0b';
  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH + plankH * 0.5;
    ctx.beginPath();
    ctx.arc(28, y, 3.5, 0, Math.PI * 2);
    ctx.arc(484, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDeckFloorSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.font = '900 84px "Fredoka", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(28, 14, 5, 0.45)';
  ctx.strokeText('MANCING DI SINI', 512, 132);

  ctx.fillStyle = '#f8fafc';
  ctx.fillText('MANCING DI SINI', 512, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGateSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 240;
  const ctx = canvas.getContext('2d')!;

  // Outer wooden border
  ctx.fillStyle = '#3e210d';
  ctx.fillRect(0, 0, 1024, 240);

  // Bright yellow panel
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.roundRect(16, 16, 992, 208, 16);
  ctx.fill();

  // Inner subtle highlight
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Text
  ctx.fillStyle = '#111827';
  ctx.font = '900 86px "Fredoka", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GERBANG MANCING', 512, 124);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBarrierStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  const stripes = 8;
  const w = 512 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#ef4444';
    ctx.fillRect(i * w, 0, w + 1, 64);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 512, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRodStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 64, 512);

  ctx.fillStyle = '#dc2626';
  for (let y = 40; y < 512; y += 105) {
    ctx.fillRect(0, y, 64, 24);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMoonTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(110, 100, 10, 128, 128, 128);
  grad.addColorStop(0, '#fefce8');
  grad.addColorStop(0.7, '#fef08a');
  grad.addColorStop(1, '#fde047');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  const craters = [
    { x: 90, y: 80, r: 22 },
    { x: 162, y: 98, r: 16 },
    { x: 118, y: 158, r: 26 },
    { x: 168, y: 164, r: 12 },
    { x: 74, y: 138, r: 13 },
  ];
  ctx.fillStyle = 'rgba(234, 179, 8, 0.34)';
  for (const c of craters) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlowTexture(innerColor: string, outerColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.45, outerColor);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAkamsiFaceTexture(talking: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Tan skin
  ctx.fillStyle = '#cf9e72';
  ctx.fillRect(0, 0, 256, 256);

  // Rosy cheeks
  ctx.fillStyle = 'rgba(239, 108, 130, 0.45)';
  ctx.beginPath();
  ctx.ellipse(54, 152, 18, 11, 0, 0, Math.PI * 2);
  ctx.ellipse(202, 152, 18, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyebrows above glasses
  ctx.strokeStyle = '#24150c';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(46, 84);
  ctx.lineTo(106, 90);
  ctx.moveTo(210, 84);
  ctx.lineTo(150, 90);
  ctx.stroke();

  // Sunglasses frame & lenses
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(36, 98, 82, 42);
  ctx.fillRect(138, 98, 82, 42);
  ctx.fillRect(114, 108, 28, 10);

  // Glasses glint
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(48, 130);
  ctx.lineTo(68, 106);
  ctx.moveTo(150, 130);
  ctx.lineTo(170, 106);
  ctx.stroke();

  // Mouth
  if (talking) {
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(128, 182, 14, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 6;
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(128, 174, 18, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createViewerFaceTexture(skinColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = skinColor;
  ctx.fillRect(0, 0, 256, 256);

  // Rosy cheeks
  ctx.fillStyle = 'rgba(244, 114, 146, 0.4)';
  ctx.beginPath();
  ctx.ellipse(58, 152, 16, 10, 0, 0, Math.PI * 2);
  ctx.ellipse(198, 152, 16, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.ellipse(84, 116, 12, 16, 0, 0, Math.PI * 2);
  ctx.ellipse(172, 116, 12, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eye sparkles
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(80, 110, 4.5, 0, Math.PI * 2);
  ctx.arc(168, 110, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Smile
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(128, 162, 18, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function hashColorForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export function createChestAvatarTexture(
  username: string,
  shirtColor: string,
  avatarUrl?: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const drawBase = () => {
    ctx.fillStyle = shirtColor;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle shirt collar line
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.arc(128, 16, 46, 0, Math.PI);
    ctx.fill();
  };

  const drawFallbackAvatar = () => {
    drawBase();
    const bg = hashColorForName(username);
    ctx.save();
    ctx.beginPath();
    ctx.arc(128, 126, 62, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    const letter = (username.replace(/^@+/, '').charAt(0) || '?').toUpperCase();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 66px "Fredoka", "Arial", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, 128, 130);
    ctx.restore();
  };

  drawFallbackAvatar();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  if (avatarUrl && avatarUrl.trim()) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      drawBase();
      ctx.save();
      ctx.beginPath();
      ctx.arc(128, 126, 62, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(img, 66, 64, 124, 124);
      ctx.restore();

      ctx.beginPath();
      ctx.arc(128, 126, 62, 0, Math.PI * 2);
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      tex.needsUpdate = true;
    };
    img.onerror = () => {
      // keep clean initial fallback
    };
    img.src = avatarUrl;
  }

  return tex;
}
