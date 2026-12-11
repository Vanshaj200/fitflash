import type { Garment, LayerSlot, Material, Occasion, Season, StyleProfile } from '../types';
import { extractDominantColorFromImageData } from './color';
import type { WorkerClassificationResult } from '../workers/tagger.worker';

export interface ModelStatus {
  state: 'idle' | 'downloading' | 'ready' | 'fallback';
  progress: number;
  backend?: 'onnx-webgpu' | 'onnx-wasm';
  detail?: string;
}

type ProgressListener = (status: ModelStatus) => void;

class OnDeviceTaggerService {
  private worker: Worker | null = null;
  private status: ModelStatus = { state: 'idle', progress: 0 };
  private listeners = new Set<ProgressListener>();
  private pending = new Map<
    string,
    {
      resolve: (res: WorkerClassificationResult) => void;
      reject: (err: Error) => void;
    }
  >();

  subscribe(fn: ProgressListener): () => void {
    this.listeners.add(fn);
    fn(this.status);
    return () => this.listeners.delete(fn);
  }

  private emit(next: ModelStatus): void {
    this.status = next;
    for (const fn of this.listeners) fn(next);
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL('../workers/tagger.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (ev: MessageEvent) => {
      const data = ev.data;
      if (data.type === 'progress') {
        if (this.status.state !== 'ready') {
          this.emit({
            state: 'downloading',
            progress: data.progress ?? 10,
            detail: data.status,
          });
        }
      } else if (data.type === 'ready') {
        this.emit({
          state: 'ready',
          progress: 100,
          backend: data.backend,
          detail: data.backend === 'onnx-webgpu' ? 'WebGPU Active' : 'WASM Active',
        });
      } else if (data.type === 'error') {
        this.emit({
          state: 'fallback',
          progress: 100,
          detail: 'Instant local mode active',
        });
      } else if (data.type === 'classified') {
        const entry = this.pending.get(data.requestId);
        if (entry) {
          this.pending.delete(data.requestId);
          entry.resolve(data.result);
        }
      } else if (data.type === 'classify_error') {
        const entry = this.pending.get(data.requestId);
        if (entry) {
          this.pending.delete(data.requestId);
          entry.reject(new Error(data.error));
        }
      }
    };

    worker.onerror = () => {
      for (const [id, entry] of this.pending.entries()) {
        this.pending.delete(id);
        entry.reject(new Error('Classification worker unavailable'));
      }
      this.emit({
        state: 'fallback',
        progress: 100,
        detail: 'Instant local mode active',
      });
    };

    this.worker = worker;
    return worker;
  }

  initModel(): void {
    if (this.status.state === 'downloading' || this.status.state === 'ready') return;
    this.emit({ state: 'downloading', progress: 5, detail: 'Initializing clothing AI...' });
    const worker = this.ensureWorker();
    worker.postMessage({ type: 'init' });
  }

  isModelReady(): boolean {
    return this.status.state === 'ready';
  }

  async classifyWithWorker(imageDataUrl: string): Promise<WorkerClassificationResult> {
    const worker = this.ensureWorker();
    const requestId = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error('Worker timeout'));
      }, 45000);

      this.pending.set(requestId, {
        resolve: (res) => {
          clearTimeout(timer);
          resolve(res);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      worker.postMessage({ type: 'classify', requestId, imageDataUrl });
    });
  }
}

export const taggerService = new OnDeviceTaggerService();

/**
 * Lightweight <1 ms silhouette hint on Canvas ImageData:
 * Looks for a vertical leg-split in the bottom half (pants/jeans) vs wide upper shoulders (tops).
 */
export function detectBottomSilhouetteHint(
  data: Uint8ClampedArray,
  width: number,
  height: number
): boolean {
  if (width < 16 || height < 16) return false;
  // Estimate background RGB from the 4 corners
  const cornerCoords = [
    [1, 1],
    [width - 2, 1],
    [1, height - 2],
    [width - 2, height - 2],
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [cx, cy] of cornerCoords) {
    const idx = (cy * width + cx) * 4;
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
  }
  bgR /= 4;
  bgG /= 4;
  bgB /= 4;

  const isForeground = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    if (data[idx + 3] < 128) return false;
    const dist =
      Math.abs(data[idx] - bgR) +
      Math.abs(data[idx + 1] - bgG) +
      Math.abs(data[idx + 2] - bgB);
    return dist > 48;
  };

  let upperSpanSum = 0;
  let upperRows = 0;
  for (let y = Math.floor(height * 0.15); y < Math.floor(height * 0.35); y += 2) {
    let minX = width;
    let maxX = -1;
    for (let x = 0; x < width; x += 2) {
      if (isForeground(x, y)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
    if (maxX > minX) {
      upperSpanSum += (maxX - minX) / width;
      upperRows++;
    }
  }

  // Check center vertical column in bottom 30% for gap between pant legs
  let lowerLegGapCount = 0;
  let lowerTotalRows = 0;
  const centerStart = Math.floor(width * 0.45);
  const centerEnd = Math.floor(width * 0.55);

  for (let y = Math.floor(height * 0.65); y < Math.floor(height * 0.9); y += 2) {
    let leftFg = false;
    let rightFg = false;
    let centerFg = false;
    for (let x = Math.floor(width * 0.15); x < Math.floor(width * 0.4); x += 2) {
      if (isForeground(x, y)) {
        leftFg = true;
        break;
      }
    }
    for (let x = Math.floor(width * 0.6); x < Math.floor(width * 0.85); x += 2) {
      if (isForeground(x, y)) {
        rightFg = true;
        break;
      }
    }
    for (let x = centerStart; x <= centerEnd; x += 2) {
      if (isForeground(x, y)) {
        centerFg = true;
        break;
      }
    }
    lowerTotalRows++;
    if (leftFg && rightFg && !centerFg) {
      lowerLegGapCount++;
    }
  }

  const avgUpperSpan = upperRows > 0 ? upperSpanSum / upperRows : 0.5;
  const legGapRatio = lowerTotalRows > 0 ? lowerLegGapCount / lowerTotalRows : 0;

  return legGapRatio >= 0.35 && avgUpperSpan < 0.7;
}

function heuristicFromFileAndShape(
  fileName: string,
  width: number,
  height: number,
  imgData?: Uint8ClampedArray
): {
  category: string;
  layer: LayerSlot;
  material: Material;
  warmth: 1 | 2 | 3;
  waterResistant: boolean;
  seasons: Season[];
  occasions: Occasion[];
} {
  const n = fileName.toLowerCase();
  if (n.includes('jacket') || n.includes('coat') || n.includes('blazer')) {
    const rain = n.includes('rain') || n.includes('trench');
    return {
      category: rain ? 'rain jacket' : 'jacket',
      layer: 'outerwear',
      material: rain ? 'synthetic' : 'wool',
      warmth: 3,
      waterResistant: rain,
      seasons: rain ? ['rainy', 'winter', 'spring'] : ['winter', 'spring'],
      occasions: ['work', 'casual', 'date'],
    };
  }
  if (n.includes('sweater') || n.includes('hoodie') || n.includes('cardigan')) {
    return {
      category: n.includes('hoodie') ? 'hoodie' : 'sweater',
      layer: 'mid_layer',
      material: n.includes('hoodie') ? 'fleece' : 'wool',
      warmth: 2,
      waterResistant: false,
      seasons: ['winter', 'spring'],
      occasions: ['casual', 'work'],
    };
  }
  if (
    n.includes('jean') ||
    n.includes('pant') ||
    n.includes('trouser') ||
    n.includes('lower') ||
    n.includes('chino') ||
    n.includes('short') ||
    n.includes('bottom') ||
    n.includes('jogger')
  ) {
    const isShort = n.includes('short');
    const isDenim = n.includes('jean');
    return {
      category: isShort ? 'shorts' : isDenim ? 'jeans' : 'trousers',
      layer: 'bottom',
      material: isDenim ? 'denim' : n.includes('lower') || n.includes('jogger') ? 'fleece' : 'cotton',
      warmth: isShort ? 1 : n.includes('lower') || isDenim ? 2 : 1,
      waterResistant: false,
      seasons: isShort ? ['summer', 'spring'] : ['winter', 'spring', 'rainy'],
      occasions: isShort ? ['casual', 'active'] : ['casual', 'work', 'date'],
    };
  }
  if (n.includes('dress') || n.includes('gown') || n.includes('jumpsuit')) {
    return {
      category: 'dress',
      layer: 'one_piece',
      material: 'cotton',
      warmth: 1,
      waterResistant: false,
      seasons: ['summer', 'spring'],
      occasions: ['date', 'party', 'formal'],
    };
  }
  if (n.includes('shoe') || n.includes('sneaker') || n.includes('boot') || n.includes('sandal')) {
    const isBoot = n.includes('boot');
    return {
      category: isBoot ? 'boots' : 'sneakers',
      layer: 'footwear',
      material: 'leather',
      warmth: isBoot ? 3 : 1,
      waterResistant: isBoot,
      seasons: isBoot ? ['winter', 'rainy'] : ['summer', 'spring', 'winter'],
      occasions: ['casual', 'work', 'date'],
    };
  }

  const ratio = height / Math.max(1, width);
  const looksLikePants =
    ratio > 1.25 || (imgData ? detectBottomSilhouetteHint(imgData, width, height) : false);

  if (looksLikePants) {
    return {
      category: 'trousers',
      layer: 'bottom',
      material: 'cotton',
      warmth: 2,
      waterResistant: false,
      seasons: ['winter', 'spring', 'summer', 'rainy'],
      occasions: ['casual', 'work', 'date'],
    };
  }
  if (ratio < 0.72) {
    return {
      category: 'sneakers',
      layer: 'footwear',
      material: 'leather',
      warmth: 1,
      waterResistant: false,
      seasons: ['summer', 'spring', 'winter'],
      occasions: ['casual', 'active'],
    };
  }

  return {
    category: n.includes('shirt') ? 'shirt' : 't-shirt',
    layer: 'base_top',
    material: 'cotton',
    warmth: 1,
    waterResistant: false,
    seasons: ['summer', 'spring', 'winter', 'rainy'],
    occasions: ['casual', 'work', 'date'],
  };
}

function capitalize(str: string): string {
  return str.replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Guard against low-confidence CLIP overrides when deterministic shape/leg-gap cues
 * strongly indicate a bottom garment (e.g., flat-lay trousers/jeans).
 */
export function resolveClassificationWithSilhouette(
  workerRes: WorkerClassificationResult,
  hasStrongBottomSilhouette: boolean
): Omit<WorkerClassificationResult, 'backend' | 'latencyMs'> {
  const conf = workerRes.confidence ?? 0;
  if (
    hasStrongBottomSilhouette &&
    workerRes.layer !== 'bottom' &&
    workerRes.layer !== 'outerwear' &&
    conf < 0.3
  ) {
    return {
      category: 'trousers',
      layer: 'bottom',
      material: 'cotton',
      warmth: 2,
      waterResistant: false,
      seasons: ['winter', 'spring', 'summer', 'rainy'],
      occasions: ['casual', 'work', 'date'],
    };
  }
  return workerRes;
}

async function detectBottomFromDataUrl(dataUrl: string): Promise<boolean> {
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return false;
    }
    ctx.drawImage(bitmap, 0, 0);
    const imgData = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
    bitmap.close();
    return detectBottomSilhouetteHint(imgData, canvas.width, canvas.height);
  } catch {
    return false;
  }
}

/**
 * Re-classify an existing garment using the CLIP worker once the model finishes loading.
 */
export async function reclassifyGarmentWithAI(garment: Garment): Promise<Garment | null> {
  if (!taggerService.isModelReady()) return null;
  try {
    const [res, strongBottom] = await Promise.all([
      taggerService.classifyWithWorker(garment.imageDataUrl),
      detectBottomFromDataUrl(garment.imageDataUrl),
    ]);
    const resolved = resolveClassificationWithSilhouette(res, strongBottom);
    const name = `${garment.colorName} ${capitalize(resolved.material)} ${capitalize(resolved.category)}`;
    return {
      ...garment,
      name,
      layer: resolved.layer,
      category: resolved.category,
      material: resolved.material,
      warmth: resolved.warmth,
      waterResistant: resolved.waterResistant,
      seasons: resolved.seasons,
      occasions: resolved.occasions,
      taggedBy: res.backend,
      tagLatencyMs: res.latencyMs,
    };
  } catch {
    return null;
  }
}

/**
 * Compress photo on-device (Canvas -> WebP ~40KB), extract dominant color in <5ms,
 * and classify via zero-shot CLIP worker if loaded (or instant local fallback).
 */
export async function processAndTagPhoto(
  file: File,
  styleProfile: StyleProfile
): Promise<Garment> {
  const t0 = performance.now();
  const bitmap = await createImageBitmap(file);

  const maxDim = 320;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const targetW = Math.max(1, Math.round(bitmap.width * scale));
  const targetH = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  ctx.drawImage(bitmap, 0, 0, targetW, targetH);
  bitmap.close();

  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  const color = extractDominantColorFromImageData(imgData.data, targetW, targetH);
  const imageDataUrl = canvas.toDataURL('image/webp', 0.78);

  let classification: Omit<WorkerClassificationResult, 'backend' | 'latencyMs'>;
  let taggedBy: Garment['taggedBy'] = 'instant-local';

  // Ensure the AI model starts warming up automatically on first upload
  if (!taggerService.isModelReady()) {
    taggerService.initModel();
  }

  const strongBottomHint = detectBottomSilhouetteHint(imgData.data, targetW, targetH);

  if (taggerService.isModelReady()) {
    try {
      const workerRes = await taggerService.classifyWithWorker(imageDataUrl);
      classification = resolveClassificationWithSilhouette(workerRes, strongBottomHint);
      taggedBy = workerRes.backend;
    } catch {
      classification = heuristicFromFileAndShape(file.name, targetW, targetH, imgData.data);
    }
  } else {
    classification = heuristicFromFileAndShape(file.name, targetW, targetH, imgData.data);
  }

  const tagLatencyMs = Math.round(performance.now() - t0);
  const name = `${color.colorName} ${capitalize(classification.material)} ${capitalize(
    classification.category
  )}`;

  return {
    id: crypto.randomUUID(),
    name,
    imageDataUrl,
    layer: classification.layer,
    category: classification.category,
    colorHex: color.hex,
    colorName: color.colorName,
    colorFamily: color.colorFamily,
    material: classification.material,
    warmth: classification.warmth,
    waterResistant: classification.waterResistant,
    seasons: classification.seasons,
    occasions: classification.occasions,
    styleProfile,
    wearCount: 0,
    createdAt: Date.now(),
    taggedBy,
    tagLatencyMs,
  };
}
