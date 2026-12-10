import type { LayerSlot, Material, Occasion, Season } from '../types';

export interface WorkerClassificationResult {
  category: string;
  layer: LayerSlot;
  material: Material;
  warmth: 1 | 2 | 3;
  waterResistant: boolean;
  seasons: Season[];
  occasions: Occasion[];
  backend: 'onnx-webgpu' | 'onnx-wasm';
  latencyMs: number;
}

type ImageClassifier = (
  input: string,
  options?: { topk?: number }
) => Promise<Array<{ label: string; score: number }>>;

let classifierPromise: Promise<{ fn: ImageClassifier; backend: 'onnx-webgpu' | 'onnx-wasm' }> | null =
  null;

const MODEL_ID = 'Xenova/mobilevit-small';

function mapLabelToGarment(rawLabel: string): Omit<WorkerClassificationResult, 'backend' | 'latencyMs'> {
  const l = rawLabel.toLowerCase();

  if (l.includes('trench') || l.includes('coat') || l.includes('parka') || l.includes('poncho')) {
    const rain = l.includes('trench') || l.includes('rain') || l.includes('poncho');
    return {
      category: rain ? 'trench coat' : 'winter coat',
      layer: 'outerwear',
      material: rain ? 'synthetic' : 'wool',
      warmth: 3,
      waterResistant: rain,
      seasons: rain ? ['rainy', 'winter', 'spring'] : ['winter', 'spring'],
      occasions: ['work', 'casual', 'date', 'formal'],
    };
  }

  if (l.includes('suit') || l.includes('blazer') || l.includes('jacket') || l.includes('vest')) {
    return {
      category: l.includes('suit') ? 'blazer' : 'jacket',
      layer: 'outerwear',
      material: 'wool',
      warmth: 2,
      waterResistant: false,
      seasons: ['winter', 'spring', 'rainy'],
      occasions: ['work', 'formal', 'date', 'party'],
    };
  }

  if (l.includes('sweatshirt') || l.includes('cardigan') || l.includes('sweater') || l.includes('hoodie') || l.includes('wool')) {
    return {
      category: l.includes('cardigan') ? 'cardigan' : 'sweater',
      layer: 'mid_layer',
      material: l.includes('sweatshirt') ? 'fleece' : 'wool',
      warmth: 2,
      waterResistant: false,
      seasons: ['winter', 'spring'],
      occasions: ['casual', 'work', 'date'],
    };
  }

  if (l.includes('jean') || l.includes('denim')) {
    return {
      category: 'jeans',
      layer: 'bottom',
      material: 'denim',
      warmth: 2,
      waterResistant: false,
      seasons: ['winter', 'spring', 'rainy'],
      occasions: ['casual', 'date', 'party'],
    };
  }

  if (l.includes('trouser') || l.includes('pant') || l.includes('sweatpant') || l.includes('short') || l.includes('skirt')) {
    const isShort = l.includes('short') || l.includes('miniskirt');
    return {
      category: isShort ? 'shorts' : 'trousers',
      layer: 'bottom',
      material: isShort ? 'cotton' : 'cotton',
      warmth: isShort ? 1 : 2,
      waterResistant: false,
      seasons: isShort ? ['summer', 'spring'] : ['summer', 'spring', 'winter', 'rainy'],
      occasions: isShort ? ['casual', 'active'] : ['work', 'casual', 'formal', 'date'],
    };
  }

  if (l.includes('gown') || l.includes('dress') || l.includes('kimono') || l.includes('sarong') || l.includes('overskirt')) {
    return {
      category: 'dress',
      layer: 'one_piece',
      material: l.includes('gown') ? 'silk' : 'cotton',
      warmth: 1,
      waterResistant: false,
      seasons: ['summer', 'spring'],
      occasions: ['date', 'party', 'formal'],
    };
  }

  if (l.includes('shoe') || l.includes('sandal') || l.includes('loafer') || l.includes('boot') || l.includes('clog') || l.includes('sneaker')) {
    const isBoot = l.includes('boot');
    const isSandal = l.includes('sandal');
    return {
      category: isBoot ? 'boots' : isSandal ? 'sandals' : 'sneakers',
      layer: 'footwear',
      material: isSandal ? 'synthetic' : 'leather',
      warmth: isBoot ? 3 : 1,
      waterResistant: isBoot,
      seasons: isBoot ? ['winter', 'rainy', 'spring'] : isSandal ? ['summer'] : ['summer', 'spring', 'winter'],
      occasions: isBoot ? ['work', 'casual', 'date', 'formal'] : ['casual', 'active', 'date'],
    };
  }

  // Default: shirt / jersey / t-shirt
  const formalTop = l.includes('shirt') || l.includes('polo');
  return {
    category: formalTop ? 'shirt' : 't-shirt',
    layer: 'base_top',
    material: 'cotton',
    warmth: 1,
    waterResistant: false,
    seasons: ['summer', 'spring', 'winter', 'rainy'],
    occasions: formalTop ? ['work', 'casual', 'date', 'formal'] : ['casual', 'active'],
  };
}

async function ensureClassifier(
  onProgress: (pct: number, status: string) => void
): Promise<{ fn: ImageClassifier; backend: 'onnx-webgpu' | 'onnx-wasm' }> {
  if (classifierPromise) return classifierPromise;

  classifierPromise = (async () => {
    const { pipeline, env } = await import('@huggingface/transformers');
    env.allowLocalModels = false;
    env.useBrowserCache = true;

    const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    let backend: 'onnx-webgpu' | 'onnx-wasm' = hasWebGpu ? 'onnx-webgpu' : 'onnx-wasm';

    const progressCb = (info: { status?: string; progress?: number; file?: string }) => {
      if (typeof info.progress === 'number') {
        onProgress(Math.round(info.progress), info.file ? `Caching ${info.file}` : 'Downloading model');
      } else if (info.status) {
        onProgress(info.status === 'ready' ? 100 : 15, info.status);
      }
    };

    try {
      const fn = (await pipeline('image-classification', MODEL_ID, {
        device: backend === 'onnx-webgpu' ? 'webgpu' : 'wasm',
        progress_callback: progressCb,
      })) as unknown as ImageClassifier;
      onProgress(100, 'Ready');
      return { fn, backend };
    } catch {
      backend = 'onnx-wasm';
      const fn = (await pipeline('image-classification', MODEL_ID, {
        device: 'wasm',
        progress_callback: progressCb,
      })) as unknown as ImageClassifier;
      onProgress(100, 'Ready (WASM)');
      return { fn, backend };
    }
  })();

  try {
    return await classifierPromise;
  } catch (err) {
    classifierPromise = null;
    throw err;
  }
}

self.onmessage = async (event: MessageEvent) => {
  const msg = event.data as
    | { type: 'init' }
    | { type: 'classify'; requestId: string; imageDataUrl: string };

  if (msg.type === 'init') {
    try {
      const { backend } = await ensureClassifier((progress, status) => {
        self.postMessage({ type: 'progress', progress, status });
      });
      self.postMessage({ type: 'ready', backend });
    } catch (err) {
      self.postMessage({
        type: 'error',
        error: err instanceof Error ? err.message : 'Model download failed',
      });
    }
    return;
  }

  if (msg.type === 'classify') {
    const t0 = performance.now();
    try {
      const { fn, backend } = await ensureClassifier((progress, status) => {
        self.postMessage({ type: 'progress', progress, status });
      });
      const preds = await fn(msg.imageDataUrl, { topk: 3 });
      const bestLabel = preds?.[0]?.label ?? 't-shirt';
      const mapped = mapLabelToGarment(bestLabel);
      const latencyMs = Math.round(performance.now() - t0);
      self.postMessage({
        type: 'classified',
        requestId: msg.requestId,
        result: {
          ...mapped,
          backend,
          latencyMs,
        } satisfies WorkerClassificationResult,
      });
    } catch (err) {
      self.postMessage({
        type: 'classify_error',
        requestId: msg.requestId,
        error: err instanceof Error ? err.message : 'Classification failed',
      });
    }
  }
};
