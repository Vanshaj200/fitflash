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

export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FaceSignature {
  vector: number[];
  faceBox: FaceBox;
  imageWidth: number;
  imageHeight: number;
}

export function isNativeFaceDetectorSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.FaceDetector === 'function';
}

function samplePatchVector(ctx: CanvasRenderingContext2D, box: FaceBox): number[] {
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
 * Compute an outfit crop rectangle below the detected face in <1 ms
 * so thumbnails and garment classification focus strictly on the clothing.
 */
export function computeOutfitCropBox(
  faceBox: FaceBox,
  imageWidth: number,
  imageHeight: number
): FaceBox | null {
  const topY = Math.round(faceBox.y + faceBox.height * 1.1);
  const remainingHeight = imageHeight - topY;
  if (remainingHeight < Math.max(48, faceBox.height * 0.9)) {
    return null; // Tight headshot with no visible outfit
  }

  const faceCenterX = faceBox.x + faceBox.width / 2;
  const cropWidth = Math.min(imageWidth, Math.round(faceBox.width * 3.4));
  const x = Math.max(0, Math.min(imageWidth - cropWidth, Math.round(faceCenterX - cropWidth / 2)));

  return {
    x,
    y: Math.max(0, topY),
    width: Math.max(1, cropWidth),
    height: Math.max(1, remainingHeight),
  };
}

/**
 * Extract a compact on-device face signature from an image file or data URL.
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
    return {
      vector,
      faceBox: primary.boundingBox,
      imageWidth: bitmap.width,
      imageHeight: bitmap.height,
    };
  } finally {
    bitmap.close();
  }
}

/**
 * Crop a matched photo down to the outfit region below the user's face in <5 ms.
 */
export async function cropFileToOutfit(file: File, cropBox: FaceBox): Promise<File> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = cropBox.width;
    canvas.height = cropBox.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(
      bitmap,
      cropBox.x,
      cropBox.y,
      cropBox.width,
      cropBox.height,
      0,
      0,
      cropBox.width,
      cropBox.height
    );

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.85)
    );
    if (!blob) return file;
    return new File([blob], file.name, { type: 'image/webp' });
  } finally {
    bitmap.close();
  }
}

/**
 * Match photo against a pre-extracted reference face signature and optionally crop to the outfit.
 */
export async function matchesUserFaceOrFallback(
  file: File,
  precomputedRefSig: FaceSignature | null | undefined
): Promise<{ accepted: boolean; reason: string; croppedFile?: File }> {
  if (!precomputedRefSig) {
    return { accepted: true, reason: 'no-reference' };
  }
  if (!isNativeFaceDetectorSupported()) {
    return { accepted: true, reason: 'face-detector-unsupported' };
  }

  const photoSig = await extractFaceSignature(file);
  if (!photoSig) {
    return { accepted: false, reason: 'no-user-face' };
  }

  const sim = cosineSimilarity(precomputedRefSig.vector, photoSig.vector);
  if (sim < 0.45) {
    return { accepted: false, reason: 'different-person' };
  }

  const cropBox = computeOutfitCropBox(
    photoSig.faceBox,
    photoSig.imageWidth,
    photoSig.imageHeight
  );
  if (!cropBox) {
    return { accepted: true, reason: 'face-matched-headshot' };
  }

  const croppedFile = await cropFileToOutfit(file, cropBox);
  return { accepted: true, reason: 'face-matched-cropped', croppedFile };
}
