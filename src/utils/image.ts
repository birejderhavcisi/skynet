/**
 * Resizes and compresses a user-selected image file to a Base64 data URL.
 */
export function compressImageToDataUrl(
  file: File,
  maxDimension = 960,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Görsel okunamadı'));
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Geçersiz görsel verisi'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Görsel işlenemedi'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          reject(new Error('Görsel sıkıştırılamadı'));
        }
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export const MAX_CHAT_IMAGE_CHARS = 480000;

/**
 * Compresses a chat photo progressively so it stays crisp and guaranteed
 * to fit cleanly inside a Firestore message document.
 */
export async function compressImageForChat(
  file: File,
  maxChars = MAX_CHAT_IMAGE_CHARS
): Promise<string> {
  const attempts: [number, number][] = maxChars <= 220000
    ? [
        [720, 0.72],
        [560, 0.62],
        [440, 0.54],
      ]
    : [
        [1024, 0.84],
        [820, 0.76],
        [640, 0.66],
        [480, 0.58],
      ];
  for (const [maxDim, quality] of attempts) {
    const dataUrl = await compressImageToDataUrl(file, maxDim, quality);
    if (dataUrl.length <= maxChars) {
      return dataUrl;
    }
  }
  throw new Error('Görsel boyutu çok büyük, farklı bir fotoğraf seç.');
}
