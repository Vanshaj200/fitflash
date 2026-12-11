import type { LayerSlot, Material, Occasion, Season } from '../types';

export interface WorkerClassificationResult {
  category: string;
  layer: LayerSlot;
  material: Material;
  warmth: 1 | 2 | 3;
  waterResistant: boolean;
  seasons: Season[];
  occasions: Occasion[];
  confidence?: number;
  rawLabel?: string;
  backend: 'onnx-webgpu' | 'onnx-wasm';
  latencyMs: number;
}

type ZeroShotClassifier = (
  images: string,
  candidateLabels: string[],
  options?: { hypothesis_template?: string }
) => Promise<Array<{ label: string; score: number }>>;

let classifierPromise: Promise<{ fn: ZeroShotClassifier; backend: 'onnx-webgpu' | 'onnx-wasm' }> | null =
  null;

const MODEL_ID = 'Xenova/clip-vit-base-patch32';

const CLOTHING_CANDIDATES: {
  prompt: string;
  result: Omit<WorkerClassificationResult, 'backend' | 'latencyMs' | 'confidence' | 'rawLabel'>;
}[] = [
  {
    prompt: 'upper body t-shirt or polo shirt',
    result: {
      category: 't-shirt',
      layer: 'base_top',
      material: 'cotton',
      warmth: 1,
      waterResistant: false,
      seasons: ['summer', 'spring', 'winter', 'rainy'],
      occasions: ['casual', 'active', 'date'],
    },
  },
  {
    prompt: 'button-up collared dress shirt or blouse',
    result: {
      category: 'shirt',
      layer: 'base_top',
      material: 'cotton',
      warmth: 1,
      waterResistant: false,
      seasons: ['summer', 'spring', 'winter', 'rainy'],
      occasions: ['work', 'formal', 'date', 'casual'],
    },
  },
  {
    prompt: 'knit sweater, hoodie, or cardigan',
    result: {
      category: 'sweater',
      layer: 'mid_layer',
      material: 'wool',
      warmth: 2,
      waterResistant: false,
      seasons: ['winter', 'spring'],
      occasions: ['casual', 'work', 'date'],
    },
  },
  {
    prompt: 'jacket, blazer, or winter coat',
    result: {
      category: 'jacket',
      layer: 'outerwear',
      material: 'wool',
      warmth: 3,
      waterResistant: false,
      seasons: ['winter', 'spring'],
      occasions: ['work', 'date', 'formal', 'casual'],
    },
  },
  {
    prompt: 'raincoat or trench coat',
    result: {
      category: 'rain jacket',
      layer: 'outerwear',
      material: 'synthetic',
      warmth: 2,
      waterResistant: true,
      seasons: ['rainy', 'winter', 'spring'],
      occasions: ['casual', 'work', 'active'],
    },
  },
  {
    prompt: 'pair of denim jeans',
    result: {
      category: 'jeans',
      layer: 'bottom',
      material: 'denim',
      warmth: 2,
      waterResistant: false,
      seasons: ['winter', 'spring', 'rainy'],
      occasions: ['casual', 'date', 'party', 'work'],
    },
  },
  {
    prompt: 'pair of trousers, pants, chinos, or sweatpants',
    result: {
      category: 'trousers',
      layer: 'bottom',
      material: 'cotton',
      warmth: 2,
      waterResistant: false,
      seasons: ['winter', 'spring', 'summer', 'rainy'],
      occasions: ['work', 'casual', 'formal', 'date'],
    },
  },
  {
    prompt: 'pair of shorts or skirt',
    result: {
      category: 'shorts',
      layer: 'bottom',
      material: 'cotton',
      warmth: 1,
      waterResistant: false,
      seasons: ['summer', 'spring'],
      occasions: ['casual', 'active', 'date'],
    },
  },
  {
    prompt: 'full length dress or jumpsuit',
    result: {
      category: 'dress',
      layer: 'one_piece',
      material: 'cotton',
      warmth: 1,
      waterResistant: false,
      seasons: ['summer', 'spring'],
      occasions: ['date', 'party', 'formal'],
    },
  },
  {
    prompt: 'pair of sneakers or running shoes',
    result: {
      category: 'sneakers',
      layer: 'footwear',
      material: 'leather',
      warmth: 1,
      waterResistant: false,
      seasons: ['summer', 'spring', 'winter'],
      occasions: ['casual', 'active', 'date'],
    },
  },
  {
    prompt: 'pair of leather boots',
    result: {
      category: 'boots',
      layer: 'footwear',
      material: 'leather',
      warmth: 3,
      waterResistant: true,
      seasons: ['winter', 'rainy', 'spring'],
      occasions: ['work', 'casual', 'date', 'formal'],
    },
  },
];

const CANDIDATE_PROMPTS = CLOTHING_CANDIDATES.map((c) => c.prompt);

function mapPromptToGarment(label: string) {
  const found = CLOTHING_CANDIDATES.find((c) => c.prompt === label);
  return found?.result ?? CLOTHING_CANDIDATES[0].result;
}

async function ensureClassifier(
  onProgress: (pct: number, status: string) => void
): Promise<{ fn: ZeroShotClassifier; backend: 'onnx-webgpu' | 'onnx-wasm' }> {
  if (classifierPromise) return classifierPromise;

  classifierPromise = (async () => {
    const { pipeline, env } = await import('@huggingface/transformers');
    env.allowLocalModels = false;
    env.useBrowserCache = true;

    const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    let backend: 'onnx-webgpu' | 'onnx-wasm' = hasWebGpu ? 'onnx-webgpu' : 'onnx-wasm';

    const progressCb = (info: { status?: string; progress?: number; file?: string }) => {
      if (typeof info.progress === 'number') {
        onProgress(
          Math.round(info.progress),
          info.file ? `Caching ${info.file}` : 'Downloading clothing AI'
        );
      } else if (info.status) {
        onProgress(info.status === 'ready' ? 100 : 10, info.status);
      }
    };

    try {
      const fn = (await pipeline('zero-shot-image-classification', MODEL_ID, {
        device: backend === 'onnx-webgpu' ? 'webgpu' : 'wasm',
        dtype: 'q8',
        progress_callback: progressCb,
      })) as unknown as ZeroShotClassifier;
      onProgress(100, 'Ready');
      return { fn, backend };
    } catch {
      backend = 'onnx-wasm';
      const fn = (await pipeline('zero-shot-image-classification', MODEL_ID, {
        device: 'wasm',
        dtype: 'q8',
        progress_callback: progressCb,
      })) as unknown as ZeroShotClassifier;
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
      const preds = await fn(msg.imageDataUrl, CANDIDATE_PROMPTS, {
        hypothesis_template: 'A clothing item photo of a {}.',
      });
      const best = preds?.[0];
      const mapped = mapPromptToGarment(best?.label ?? '');
      const latencyMs = Math.round(performance.now() - t0);
      self.postMessage({
        type: 'classified',
        requestId: msg.requestId,
        result: {
          ...mapped,
          confidence: best?.score,
          rawLabel: best?.label,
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
