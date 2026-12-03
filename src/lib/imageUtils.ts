const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

export interface CompressedImageResult {
  file: File;
  previewUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

/**
 * Reduce y comprime una fotografía tomada desde celular o computadora
 * antes de subirla a Supabase Storage, conservando buena nitidez.
 */
export async function compressImageFile(
  inputFile: File,
  options: {maxDimension?: number; quality?: number} = {}
): Promise<CompressedImageResult> {
  const maxDimension = options.maxDimension ?? 960;
  const quality = options.quality ?? 0.82;

  if (!inputFile.type.startsWith('image/') && !ALLOWED_IMAGE_TYPES.has(inputFile.type)) {
    throw new Error('Selecciona un archivo de imagen válido (JPG, PNG o WebP).');
  }

  const imageBitmapOrElement = await loadImageFromFile(inputFile);
  const srcWidth = imageBitmapOrElement.width;
  const srcHeight = imageBitmapOrElement.height;

  const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el procesador de imágenes del navegador.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(imageBitmapOrElement, 0, 0, targetWidth, targetHeight);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) {
          resolve(result);
        } else {
          reject(new Error('No se pudo comprimir la imagen.'));
        }
      },
      'image/jpeg',
      quality
    );
  });

  const safeBaseName = inputFile.name
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 40);

  const compressedFile = new File([blob], `${safeBaseName || 'foto'}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });

  const previewUrl = URL.createObjectURL(compressedFile);

  return {
    file: compressedFile,
    previewUrl,
    width: targetWidth,
    height: targetHeight,
    sizeBytes: compressedFile.size,
  };
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo leer la imagen seleccionada.'));
    };
    img.src = objectUrl;
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
