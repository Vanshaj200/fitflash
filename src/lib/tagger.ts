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

    this.worker = worker;
    return worker;
  }

  initModel(): void {
    if (this.status.state === 'downloading' || this.status.state === 'ready') return;
    this.emit({ state: 'downloading', progress: 5, detail: 'Initializing ONNX worker...' });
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
      }, 10000);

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

function heuristicFromFileAndShape(
  fileName: string,
  width: number,
  height: number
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
  if (n.includes('jean') || n.includes('pant') || n.includes('trouser') || n.includes('lower') || n.includes('chino') || n.includes('short')) {
    const isShort = n.includes('short');
    const isDenim = n.includes('jean');
    return {
      category: isShort ? 'shorts' : isDenim ? 'jeans' : 'trousers',
      layer: 'bottom',
      material: isDenim ? 'denim' : n.includes('lower') ? 'fleece' : 'cotton',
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

  // Aspect ratio cue when filename is generic (e.g. IMG_1234.jpg)
  const ratio = height / Math.max(1, width);
  if (ratio > 1.45) {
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
 * Compress photo on-device (Canvas -> WebP ~40KB), extract dominant color in <5ms,
 * and classify via ONNX worker if loaded (or instant local fallback).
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

  if (taggerService.isModelReady()) {
    try {
      const workerRes = await taggerService.classifyWithWorker(imageDataUrl);
      classification = workerRes;
      taggedBy = workerRes.backend;
    } catch {
      classification = heuristicFromFileAndShape(file.name, targetW, targetH);
    }
  } else {
    classification = heuristicFromFileAndShape(file.name, targetW, targetH);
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
