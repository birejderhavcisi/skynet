export const MAX_DOC_BYTES = 350 * 1024;
export const MAX_DOC_DATA_CHARS = 495000;

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Dosya okunamadı.'));
      }
    };
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.readAsDataURL(file);
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/data:([^;]+);/);
  const mime = mimeMatch?.[1] || 'application/octet-stream';
  const binary = atob(parts[1] || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function downloadDocument(
  docName: string | undefined,
  docData: string | undefined,
  onError?: (msg: string) => void
): void {
  if (!docData || !docData.startsWith('data:')) {
    onError?.('Bu belgenin dosya verisi bulunamadı.');
    return;
  }
  try {
    const blob = dataUrlToBlob(docData);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = docName || 'skynet-belge';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch {
    onError?.('Belge açılamadı veya indirilemedi.');
  }
}
