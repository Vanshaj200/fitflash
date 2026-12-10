interface DetectedFace {
  boundingBox: { x: number; y: number; width: number; height: number };
}

interface NativeFaceDetector {
  detect: (source: ImageBitmap) => Promise<DetectedFace[]>;
}

declare global {
  interface Window {
    FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => NativeFaceDetector;
  }
}

export interface FaceSignature {
  vector: number[];
  faceBox: { x: number; y: number; width: number; height: number };
}

export function isNativeFaceDetectorSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.FaceDetector === 'function';
}

function samplePatchVector(
  ctx: CanvasRenderingContext2D,
  box: { x: number; y: number; width: number; height: number }
): number[] {
  const grid = 8;
  const tmp = document.createElement('canvas');
  tmp.width = grid;
  tmp.height = grid;
  const tctx = tmp.getContext('2d');
  if (!tctx) return [];

  tctx.drawImage(
    ctx.canvas,
    Math.max(0, box.x),
    Math.max(0, box.y),
    Math.max(1, box.width),
    Math.max(1, box.height),
    0,
    0,
    grid,
    grid
  );
  const data = tctx.getImageData(0, 0, grid, grid).data;
  const vec: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    // Normalized grayscale luma for lighting-tolerant cosine comparison
    const luma = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
    vec.push(luma);
  }
  const mean = vec.reduce((a, b) => a + b, 0) / vec.length;
  return vec.map((v) => v - mean);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 0 ? dot / denom : 0;
}

/**
 * Extract a compact on-device face signature from an image file or data URL.
 * Uses the browser's native FaceDetector when supported.
 */
export async function extractFaceSignature(source: Blob | string): Promise<FaceSignature | null> {
  if (!isNativeFaceDetectorSupported() || !window.FaceDetector) {
    return null;
  }

  let bitmap: ImageBitmap;
  if (typeof source === 'string') {
    const res = await fetch(source);
    const blob = await res.blob();
    bitmap = await createImageBitmap(blob);
  } else {
    bitmap = await createImageBitmap(source);
  }

  try {
    const detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 3 });
    const faces = await detector.detect(bitmap);
    if (faces.length === 0) return null;

    // Pick largest primary face in the photo
    const primary = faces.reduce((best, cur) =>
      cur.boundingBox.width * cur.boundingBox.height >
      best.boundingBox.width * best.boundingBox.height
        ? cur
        : best
    );

    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0);

    const vector = samplePatchVector(ctx, primary.boundingBox);
    return { vector, faceBox: primary.boundingBox };
  } finally {
    bitmap.close();
  }
}

/**
 * Check whether an imported photo contains the user's reference face.
 * If no reference is set or the browser lacks FaceDetector, returns true (falls back to garment check).
 */
export async function matchesUserFaceOrFallback(
  file: File,
  referenceDataUrl?: string
): Promise<{ accepted: boolean; reason: string }> {
  if (!referenceDataUrl) {
    return { accepted: true, reason: 'no-reference' };
  }
  if (!isNativeFaceDetectorSupported()) {
    return { accepted: true, reason: 'face-detector-unsupported' };
  }

  const [refSig, photoSig] = await Promise.all([
    extractFaceSignature(referenceDataUrl),
    extractFaceSignature(file),
  ]);

  if (!refSig) {
    return { accepted: true, reason: 'reference-undetected' };
  }
  if (!photoSig) {
    return { accepted: false, reason: 'no-user-face' };
  }

  const sim = cosineSimilarity(refSig.vector, photoSig.vector);
  return sim >= 0.45
    ? { accepted: true, reason: 'face-matched' }
    : { accepted: false, reason: 'different-person' };
}
