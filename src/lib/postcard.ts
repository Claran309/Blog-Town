export type TownPostcardMeta = {
  title: string;
  seasonLabel: string;
  colorMode: 'day' | 'night';
  dateText: string;
  hostLabel: string;
};

const CANVAS_WIDTH = 1440;
const CANVAS_HEIGHT = 1120;
const PHOTO_WIDTH = 1320;
const PHOTO_HEIGHT = 840;
const PHOTO_X = (CANVAS_WIDTH - PHOTO_WIDTH) / 2;
const PHOTO_Y = 58;

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load scene image for postcard'));
    img.src = src;
  });

/**
 * Composes a 1440x1120 museum-white (or night-slate) Polaroid postcard around
 * a raw 3D WebGL town capture and returns a PNG data URL.
 */
export async function composeTownPostcard(
  sceneDataUrl: string,
  meta: TownPostcardMeta,
): Promise<string> {
  if (typeof document === 'undefined') {
    throw new Error('composeTownPostcard requires a browser DOM environment');
  }
  const img = await loadImage(sceneDataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }

  const isNight = meta.colorMode === 'night';
  const paperFill = isNight ? '#111827' : '#fdfdfb';
  const outerBorder = isNight ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.09)';
  const innerHairline = isNight ? 'rgba(226, 232, 240, 0.2)' : 'rgba(15, 23, 42, 0.12)';
  const titleColor = isNight ? '#f8fafc' : '#0f172a';
  const subColor = isNight ? '#cbd5e1' : '#475569';
  const dateColor = isNight ? '#e2e8f0' : '#1e293b';
  const hostColor = isNight ? '#94a3b8' : '#64748b';
  const accentColor = isNight ? '#60a5fa' : '#2563eb';
  const ruleColor = isNight ? 'rgba(148, 163, 184, 0.16)' : 'rgba(15, 23, 42, 0.08)';

  // Base Polaroid paper card
  ctx.fillStyle = paperFill;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Subtle top-to-bottom warm museum paper sheen
  const paperGradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
  if (isNight) {
    paperGradient.addColorStop(0, 'rgba(30, 41, 59, 0.34)');
    paperGradient.addColorStop(1, 'rgba(15, 23, 42, 0.12)');
  } else {
    paperGradient.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    paperGradient.addColorStop(1, 'rgba(241, 245, 249, 0.42)');
  }
  ctx.fillStyle = paperGradient;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Subtle shadow frame around the photo window
  ctx.save();
  ctx.shadowColor = isNight ? 'rgba(0, 0, 0, 0.45)' : 'rgba(15, 23, 42, 0.12)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = isNight ? '#0b1220' : '#ffffff';
  ctx.fillRect(PHOTO_X, PHOTO_Y, PHOTO_WIDTH, PHOTO_HEIGHT);
  ctx.restore();

  // Center-cropped 1320x840 3D town photograph
  const sourceW = img.naturalWidth || img.width || PHOTO_WIDTH;
  const sourceH = img.naturalHeight || img.height || PHOTO_HEIGHT;
  const targetRatio = PHOTO_WIDTH / PHOTO_HEIGHT;
  const sourceRatio = sourceW / sourceH;
  let sx = 0;
  let sy = 0;
  let sw = sourceW;
  let sh = sourceH;
  if (sourceRatio > targetRatio) {
    sw = sourceH * targetRatio;
    sx = (sourceW - sw) / 2;
  } else {
    sh = sourceW / targetRatio;
    sy = (sourceH - sh) / 2;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(PHOTO_X, PHOTO_Y, PHOTO_WIDTH, PHOTO_HEIGHT);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, PHOTO_X, PHOTO_Y, PHOTO_WIDTH, PHOTO_HEIGHT);
  ctx.restore();

  // Crisp 1px inner hairline around the photograph
  ctx.strokeStyle = innerHairline;
  ctx.lineWidth = 1;
  ctx.strokeRect(PHOTO_X + 0.5, PHOTO_Y + 0.5, PHOTO_WIDTH - 1, PHOTO_HEIGHT - 1);

  // Outer museum frame border
  ctx.strokeStyle = outerBorder;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, CANVAS_WIDTH - 2, CANVAS_HEIGHT - 2);

  // Refined bottom caption area
  const footerTop = PHOTO_Y + PHOTO_HEIGHT;
  const dividerY = footerTop + 34;
  ctx.strokeStyle = ruleColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PHOTO_X, dividerY);
  ctx.lineTo(PHOTO_X + PHOTO_WIDTH, dividerY);
  ctx.stroke();

  const sansFont = "'IBM Plex Sans Variable', 'IBM Plex Sans SC', 'Microsoft YaHei UI', 'PingFang SC', system-ui, sans-serif";
  const monoFont = "'Space Mono', 'Cascadia Mono', 'Consolas', ui-monospace, monospace";

  // Left: title + season/day-night stamp
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = titleColor;
  ctx.font = `700 32px ${sansFont}`;
  ctx.fillText(meta.title, PHOTO_X, dividerY + 58);

  const modeLabel = isNight ? '夜间' : '日间';
  const stampText = `${meta.seasonLabel} · ${modeLabel}`;
  const dotY = dividerY + 93;
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(PHOTO_X + 5, dotY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = subColor;
  ctx.font = `500 20px ${sansFont}`;
  ctx.fillText(stampText, PHOTO_X + 18, dividerY + 100);

  // Right: date stamp + host label
  const rightX = PHOTO_X + PHOTO_WIDTH;
  ctx.textAlign = 'right';
  ctx.fillStyle = dateColor;
  ctx.font = `700 26px ${monoFont}`;
  ctx.fillText(meta.dateText, rightX, dividerY + 56);

  ctx.fillStyle = hostColor;
  ctx.font = `500 18px ${monoFont}`;
  ctx.fillText(meta.hostLabel, rightX, dividerY + 98);

  return canvas.toDataURL('image/png');
}

/** Triggers a browser file download using a temporary anchor element. */
export function downloadBlobOrUrl(href: string, filename: string): void {
  if (typeof document === 'undefined') return;
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}
