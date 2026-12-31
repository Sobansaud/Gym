export interface CompressedIdCardResult {
  imageDataUrl: string;
  thumbDataUrl: string;
  mimeType: string;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode uploaded image file.'));
    img.src = src;
  });
}

function renderResizedJpeg(
  img: HTMLImageElement,
  maxWidth: number,
  maxHeight: number,
  quality: number
): string {
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
  width = Math.max(1, Math.round(width * ratio));
  height = Math.max(1, Math.round(height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser canvas is unavailable for image processing.');

  ctx.fillStyle = '#111317';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Compresses an uploaded ID card image into a crisp, lightweight JPEG
 * so uploads and profile loads complete quickly.
 */
export async function compressIdCardImage(file: File): Promise<CompressedIdCardResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image file is too large (max 15 MB).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await loadImageElement(rawDataUrl);

  let quality = 0.88;
  let imageDataUrl = renderResizedJpeg(img, 1200, 1200, quality);
  while (imageDataUrl.length > 520000 && quality > 0.55) {
    quality -= 0.08;
    imageDataUrl = renderResizedJpeg(img, 1000, 1000, quality);
  }

  const thumbDataUrl = renderResizedJpeg(img, 240, 240, 0.78);

  return {
    imageDataUrl,
    thumbDataUrl,
    mimeType: 'image/jpeg',
  };
}

/**
 * Compresses a member profile picture with high clarity (crisp portrait quality).
 */
export async function compressProfilePicture(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image file is too large (max 15 MB).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await loadImageElement(rawDataUrl);
  let quality = 0.9;
  let out = renderResizedJpeg(img, 1024, 1024, quality);
  while (out.length > 600000 && quality > 0.6) {
    quality -= 0.08;
    out = renderResizedJpeg(img, 900, 900, quality);
  }
  return out;
}

/**
 * Generates a lightweight, high-contrast digital gym membership ID card image
 * for sample demo members.
 */
export function createDemoIdCardImages(params: {
  memberId: string;
  fullName: string;
  phone: string;
  renewalDate: string;
  accentHex: string;
}): CompressedIdCardResult {
  const canvas = document.createElement('canvas');
  canvas.width = 560;
  canvas.height = 340;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    return {
      imageDataUrl: '',
      thumbDataUrl: '',
      mimeType: 'image/jpeg',
    };
  }

  const grad = ctx.createLinearGradient(0, 0, 560, 340);
  grad.addColorStop(0, '#14171D');
  grad.addColorStop(1, '#0A0B0E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 560, 340);

  ctx.fillStyle = params.accentHex;
  ctx.fillRect(0, 0, 560, 9);

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(16, 20, 528, 300);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('IRONPULSE FITNESS CLUB', 34, 58);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = '12px sans-serif';
  ctx.fillText('OFFICIAL MEMBER PASS · DEMO RECORD', 34, 80);

  ctx.fillStyle = '#1E222B';
  ctx.fillRect(34, 106, 112, 138);
  ctx.strokeStyle = params.accentHex;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(34, 106, 112, 138);

  const initials = params.fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  ctx.fillStyle = params.accentHex;
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(initials || 'GM', 90, 188);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#9CA3AF';
  ctx.font = '11px sans-serif';
  ctx.fillText('MEMBER ID', 170, 124);
  ctx.fillStyle = params.accentHex;
  ctx.font = 'bold 19px monospace';
  ctx.fillText(params.memberId, 170, 148);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = '11px sans-serif';
  ctx.fillText('FULL NAME', 170, 182);
  ctx.fillStyle = '#F9FAFB';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(params.fullName.slice(0, 24), 170, 206);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = '11px sans-serif';
  ctx.fillText('MOBILE / WHATSAPP', 170, 242);
  ctx.fillStyle = '#E5E7EB';
  ctx.font = '14px monospace';
  ctx.fillText(params.phone, 170, 262);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = '11px sans-serif';
  ctx.fillText('VALID UNTIL', 376, 242);
  ctx.fillStyle = '#E5E7EB';
  ctx.font = '14px monospace';
  ctx.fillText(params.renewalDate, 376, 262);

  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(34, 286, 492, 20);
  ctx.fillStyle = '#9CA3AF';
  ctx.font = '10px monospace';
  ctx.fillText(`VERIFIED PASS  |  ${params.memberId}  |  RM MEMBERSHIP`, 46, 300);

  const imageDataUrl = canvas.toDataURL('image/jpeg', 0.72);

  const tCanvas = document.createElement('canvas');
  tCanvas.width = 160;
  tCanvas.height = 98;
  const tCtx = tCanvas.getContext('2d');
  if (tCtx) {
    tCtx.drawImage(canvas, 0, 0, 160, 98);
  }
  const thumbDataUrl = tCanvas.toDataURL('image/jpeg', 0.6);

  return {
    imageDataUrl,
    thumbDataUrl,
    mimeType: 'image/jpeg',
  };
}
