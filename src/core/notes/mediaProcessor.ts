import type { RuntimePlatform } from '../../platform/PlatformBridge';

export interface ProcessedMediaResult {
  fileName: string;
  mimeType: string;
  compressed: boolean;
  sizeBytes: number;
  dataB64: string;
}

const MAX_DIMENSION = 1600;
const TARGET_MAX_BYTES = 500 * 1024;

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function estimateBase64Bytes(b64: string): number {
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

export function shouldCompressMedia(
  runtime: RuntimePlatform,
  desktopMobilePreference: 'compressed' | 'uncompressed',
): boolean {
  if (runtime === 'web') return true;
  return desktopMobilePreference === 'compressed';
}

function readDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read media blob'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Invalid image file'));
    img.src = src;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
}

/**
 * Processes an attached image file into an encrypted-ready base64 payload.
 * Enforces WebP compression (<= 1600px, targeting <= 500 KB) on Web runtime.
 */
export async function processNoteMediaFile(
  file: File,
  runtime: RuntimePlatform,
  desktopMobilePreference: 'compressed' | 'uncompressed',
): Promise<ProcessedMediaResult> {
  const compress = shouldCompressMedia(runtime, desktopMobilePreference);

  if (!compress || !file.type.startsWith('image/')) {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    return {
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      compressed: false,
      sizeBytes: bytes.byteLength,
      dataB64: bytesToBase64(bytes),
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.82;
    let blob = await canvasToBlob(canvas, 'image/webp', quality);
    while (blob && blob.size > TARGET_MAX_BYTES && quality > 0.42) {
      quality -= 0.12;
      blob = await canvasToBlob(canvas, 'image/webp', quality);
    }
    if (!blob) {
      blob = await canvasToBlob(canvas, 'image/jpeg', 0.8);
    }
    if (!blob) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      return {
        fileName: file.name,
        mimeType: file.type || 'image/png',
        compressed: false,
        sizeBytes: bytes.byteLength,
        dataB64: bytesToBase64(bytes),
      };
    }
    const dataUrl = await readDataUrl(blob);
    const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    return {
      fileName: `${baseName}.${ext}`,
      mimeType: blob.type,
      compressed: true,
      sizeBytes: blob.size,
      dataB64: b64,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
