import type { CoverQcResult } from '../types';

export interface CoverFileMeta {
  fileName: string;
  fileSize: number;
  mimeType: string;
}

export function evaluateCoverDimensions(
  width: number,
  height: number,
  meta: CoverFileMeta
): CoverQcResult {
  const isSquare = width > 0 && width === height;
  const warnings: string[] = [];
  let hasFail = false;

  if (!isSquare) {
    hasFail = true;
    warnings.push(`目前尺寸為 ${width}×${height} px（非 1:1 正方形），串流發行商會拒絕非正方形封面。`);
  }

  const minSide = Math.min(width, height);
  if (minSide < 1400) {
    hasFail = true;
    warnings.push(`解析度低於 1400×1400 px 最低門檻，請重新輸出高解析版本。`);
  } else if (minSide < 3000) {
    warnings.push(`目前為 ${width}×${height} px，DistroKid / Apple Music / Spotify 推薦使用 3000×3000 px JPG 或 PNG。`);
  }

  if (meta.fileSize > 25 * 1024 * 1024) {
    warnings.push('圖檔容量超過 25 MB，部分發行商可能有檔案大小上限。');
  }

  const status: CoverQcResult['status'] = hasFail ? 'fail' : warnings.length > 0 ? 'warn' : 'pass';

  return {
    fileName: meta.fileName,
    fileSize: meta.fileSize,
    mimeType: meta.mimeType,
    width,
    height,
    isSquare,
    status,
    warnings,
    analyzedAt: new Date().toISOString(),
  };
}

export function analyzeCoverFile(file: File): Promise<CoverQcResult> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const result = evaluateCoverDimensions(img.naturalWidth, img.naturalHeight, {
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || 'image/png',
      });
      URL.revokeObjectURL(url);
      resolve(result);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('無法讀取圖片尺寸，請確認為有效 PNG / JPG / WebP 檔案'));
    };
    img.src = url;
  });
}
