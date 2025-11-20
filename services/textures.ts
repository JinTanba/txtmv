import { CeilingTextureSettings, FloorTextureSettings, TextureSettings } from '../types';

// ========== Color Utils ==========
type RGB = { r: number; g: number; b: number };
type HSL = { h: number; s: number; l: number };

function clamp01(v: number) { return Math.max(0, Math.min(1, v)); }

export function hexToRgb(hex: string): RGB {
  const m = hex.replace('#', '').trim();
  const n = m.length === 3
    ? m.split('').map((c) => c + c).join('')
    : m;
  const int = parseInt(n, 16);
  return {
    r: (int >> 16) & 255,
    g: (int >> 8) & 255,
    b: int & 255,
  };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(Math.round(r))}${toHex(Math.round(g))}${toHex(Math.round(b))}`;
}

export function rgbToHsl({ r, g, b }: RGB): HSL {
  const r1 = r / 255, g1 = g / 255, b1 = b / 255;
  const max = Math.max(r1, g1, b1), min = Math.min(r1, g1, b1);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r1: h = (g1 - b1) / d + (g1 < b1 ? 6 : 0); break;
      case g1: h = (b1 - r1) / d + 2; break;
      case b1: h = (r1 - g1) / d + 4; break;
    }
    h /= 6;
  }
  return { h, s, l };
}

export function hslToRgb({ h, s, l }: HSL): RGB {
  let r: number, g: number, b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1/6) return p + (q - p) * 6 * t;
      if (t < 1/2) return q;
      if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1/3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1/3);
  }
  return { r: r * 255, g: g * 255, b: b * 255 };
}

export function lighten(hex: string, amount: number): string {
  const hsl = rgbToHsl(hexToRgb(hex));
  const l = clamp01(hsl.l + amount);
  return rgbToHex(hslToRgb({ ...hsl, l }));
}

export function darken(hex: string, amount: number): string {
  const hsl = rgbToHsl(hexToRgb(hex));
  const l = clamp01(hsl.l - amount);
  return rgbToHex(hslToRgb({ ...hsl, l }));
}

export function desaturate(hex: string, amount: number): string {
  const hsl = rgbToHsl(hexToRgb(hex));
  const s = clamp01(hsl.s * (1 - amount));
  return rgbToHex(hslToRgb({ ...hsl, s }));
}

// ========== Procedural Texture Generators ==========

/**
 * 生成した Canvas を dataURL で返す（PNG）
 */
function canvasToDataURL(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL('image/png');
}

/**
 * カーペット風タイル模様のテクスチャ
 * - 交互に明暗タイルを敷き、繊維ノイズを軽く載せる
 */
export function generateCarpetTexture(settings: FloorTextureSettings, size = 256): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const base = settings.baseColor;
  const accent = settings.accentColor;

  // 8x8 タイル
  const tiles = 8;
  const tileSize = size / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const useAccent = (x + y) % 2 === 0;
      ctx.fillStyle = useAccent ? accent : base;
      ctx.fillRect(x * tileSize, y * tileSize, tileSize, tileSize);
    }
  }

  // 線状の繊維ノイズ（細いストライプ）
  ctx.globalAlpha = 0.08;
  for (let i = 0; i < size; i += 2) {
    ctx.fillStyle = darken(base, 0.08);
    ctx.fillRect(0, i, size, 1);
  }
  ctx.globalAlpha = 1;

  return canvasToDataURL(canvas);
}

/**
 * 天井のグリッドパネルっぽいテクスチャ
 */
export function generateCeilingGridTexture(settings: CeilingTextureSettings, size = 256): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // パネル下地
  ctx.fillStyle = settings.baseColor;
  ctx.fillRect(0, 0, size, size);

  // ごく弱いノイズ
  ctx.globalAlpha = 0.05;
  for (let i = 0; i < 2000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = Math.random() < 0.5 ? lighten(settings.baseColor, 0.03) : darken(settings.baseColor, 0.03);
    ctx.fillRect(x, y, 1, 1);
  }
  ctx.globalAlpha = 1;

  // グリッド線
  ctx.strokeStyle = settings.gridColor;
  ctx.lineWidth = 2;
  const cells = 4;
  const pitch = size / cells;
  for (let i = 0; i <= cells; i++) {
    const p = Math.round(i * pitch) + 0.5; // crisp lines
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
  }

  return canvasToDataURL(canvas);
}

// ========== Image Analysis ==========

/**
 * 参照画像から上側（天井）と下側（床）の代表色を推定し、デフォルメ向けに少し調整して返す
 */
export async function analyzeReferenceImage(input: File | string): Promise<{
  floorBase: string; floorAccent: string; ceilingBase: string; ceilingGrid: string;
}> {
  const img = await loadImage(input);
  const { width, height } = img;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);

  // 上40% = 天井、下35% = 床（中央は机などを避ける）
  const ceilingRect = { x: 0, y: 0, w: width, h: Math.floor(height * 0.4) };
  const floorRect = { x: 0, y: Math.floor(height * 0.65), w: width, h: Math.floor(height * 0.35) };

  const avgCeiling = averageColor(ctx, ceilingRect, 4);
  const avgFloor = averageColor(ctx, floorRect, 4);

  // デフォルメ調整
  const ceilingBase = lighten(desaturate(rgbToHex(avgCeiling), 0.5), 0.15); // ほぼ白っぽく
  const ceilingGrid = darken(ceilingBase, 0.35); // グリッド線は濃い目

  const floorBase0 = desaturate(rgbToHex(avgFloor), 0.2);
  const floorBase = darken(floorBase0, 0.05);
  const floorAccent = lighten(floorBase, 0.08);

  return { floorBase, floorAccent, ceilingBase, ceilingGrid };
}

function averageColor(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; w: number; h: number },
  step = 5
): RGB {
  let r = 0, g = 0, b = 0, n = 0;
  const image = ctx.getImageData(rect.x, rect.y, rect.w, rect.h).data;
  for (let y = 0; y < rect.h; y += step) {
    for (let x = 0; x < rect.w; x += step) {
      const idx = ((y * rect.w) + x) * 4;
      const rr = image[idx], gg = image[idx + 1], bb = image[idx + 2];
      // 露出飛びを軽減：極端な白/黒は除外
      const max = Math.max(rr, gg, bb);
      const min = Math.min(rr, gg, bb);
      if (max > 250 || min < 5) continue;
      r += rr; g += gg; b += bb; n++;
    }
  }
  if (n === 0) return { r: 200, g: 200, b: 200 };
  return { r: r / n, g: g / n, b: b / n };
}

async function loadImage(input: File | string): Promise<HTMLImageElement> {
  const src = typeof input === 'string' ? input : await fileToDataUrl(input);
  return await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ========== Helper to Generate URLs from Settings ==========
export function generateTextureDataURLs(settings: TextureSettings): { floor: string; ceiling: string } {
  const floor = generateCarpetTexture(settings.floor);
  const ceiling = generateCeilingGridTexture(settings.ceiling);
  return { floor, ceiling };
}


