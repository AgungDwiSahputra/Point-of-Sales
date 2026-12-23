import { extractStoragePath } from '@/features/catalog/catalogUtils';
import { describeError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

const BUCKET = 'product-images';
const MAX_EDGE = 800;
const QUALITY = 0.82;
const MAX_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB sebelum dikompres

export type UploadImageResult = { ok: true; url: string } | { ok: false; error: string };

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('File gambar tidak bisa dibaca.'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), mime, quality));
}

async function compressImage(
  file: File,
  maxEdge: number,
  quality: number
): Promise<{ blob: Blob; ext: string; mime: string }> {
  const img = await loadImage(file);
  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung kompresi gambar.');
  ctx.drawImage(img, 0, 0, width, height);

  const webp = await canvasToBlob(canvas, 'image/webp', quality);
  if (webp && webp.type === 'image/webp') {
    return { blob: webp, ext: 'webp', mime: 'image/webp' };
  }

  const jpeg = await canvasToBlob(canvas, 'image/jpeg', quality);
  if (!jpeg) throw new Error('Gagal mengompres gambar.');
  return { blob: jpeg, ext: 'jpg', mime: 'image/jpeg' };
}

async function uploadStoreImage(
  storeId: string,
  file: File,
  options: { prefix?: string; maxEdge: number; quality: number; errorLabel: string }
): Promise<UploadImageResult> {
  if (!file.type.startsWith('image/')) {
    return { ok: false, error: 'Pilih file gambar (JPG, PNG, atau WebP).' };
  }
  if (file.size > MAX_INPUT_BYTES) {
    return { ok: false, error: 'Ukuran file terlalu besar (maksimal 10 MB).' };
  }

  try {
    const { blob, ext, mime } = await compressImage(file, options.maxEdge, options.quality);
    const path = `${storeId}/${options.prefix ?? ''}${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
      contentType: mime,
      cacheControl: '31536000',
      upsert: false,
    });
    if (error) return { ok: false, error: describeError(error, options.errorLabel) };

    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
    return { ok: true, url: data.publicUrl };
  } catch (error) {
    return { ok: false, error: describeError(error, options.errorLabel) };
  }
}

export function uploadProductImage(storeId: string, file: File): Promise<UploadImageResult> {
  return uploadStoreImage(storeId, file, {
    maxEdge: MAX_EDGE,
    quality: QUALITY,
    errorLabel: 'Gagal mengunggah foto produk.',
  });
}

// Resolusi lebih tinggi supaya kode QRIS tetap tajam saat dipindai pembeli.
export function uploadQrisImage(storeId: string, file: File): Promise<UploadImageResult> {
  return uploadStoreImage(storeId, file, {
    prefix: 'qris-',
    maxEdge: 1200,
    quality: 0.92,
    errorLabel: 'Gagal mengunggah gambar QRIS.',
  });
}

// Foto bukti pengantaran disimpan di <storeId>/delivery/ agar kasir maupun pemilik bisa mengunggah.
export function uploadDeliveryProofImage(storeId: string, file: File): Promise<UploadImageResult> {
  return uploadStoreImage(storeId, file, {
    prefix: 'delivery/',
    maxEdge: 1200,
    quality: 0.82,
    errorLabel: 'Gagal mengunggah foto bukti antar.',
  });
}

// Hapus file gambar lama dari bucket Storage (best-effort, tidak menggagalkan penyimpanan).
export async function deleteStoreImage(url: string | null | undefined): Promise<void> {
  const path = extractStoragePath(url, BUCKET);
  if (!path) return;
  try {
    await supabase.storage.from(BUCKET).remove([path]);
  } catch {
    // Abaikan kegagalan penghapusan agar tidak mengganggu alur pengguna.
  }
}
