import type { AudioQcResult } from '../types';

export interface AudioFileMeta {
  fileName: string;
  fileSize: number;
  mimeType: string;
}

const SILENCE_THRESHOLD = 0.004; // approx -48 dBFS
const CLIP_THRESHOLD = 0.995;
const WAVEFORM_BARS = 72;

function ampToDbfs(amp: number): number {
  if (amp <= 1e-6) return -96;
  return Math.max(-96, 20 * Math.log10(amp));
}

/**
 * Pure PCM analyzer used by both browser Web Audio API and Node Vitest unit tests.
 */
export function analyzePcmChannels(
  channels: Float32Array[],
  sampleRate: number,
  meta: AudioFileMeta
): AudioQcResult {
  const chCount = Math.max(1, channels.length);
  const length = channels[0]?.length ?? 0;
  const durationSec = sampleRate > 0 ? length / sampleRate : 0;

  let peak = 0;
  let clippingSamples = 0;
  let activeSquareSum = 0;
  let activeCount = 0;
  let allSquareSum = 0;

  let firstActiveIdx = -1;
  let lastActiveIdx = -1;

  for (let i = 0; i < length; i++) {
    let monoAbs = 0;
    let frameSq = 0;
    for (let c = 0; c < chCount; c++) {
      const s = channels[c][i] ?? 0;
      const abs = Math.abs(s);
      if (abs > peak) peak = abs;
      if (abs >= CLIP_THRESHOLD) clippingSamples++;
      if (abs > monoAbs) monoAbs = abs;
      frameSq += s * s;
    }
    const meanSq = frameSq / chCount;
    allSquareSum += meanSq;
    if (monoAbs >= SILENCE_THRESHOLD) {
      if (firstActiveIdx === -1) firstActiveIdx = i;
      lastActiveIdx = i;
      activeSquareSum += meanSq;
      activeCount++;
    }
  }

  const peakDbfs = ampToDbfs(peak);
  const overallRms = length > 0 ? Math.sqrt(allSquareSum / length) : 0;
  const activeRms = activeCount > 0 ? Math.sqrt(activeSquareSum / activeCount) : overallRms;
  const rmsDbfs = ampToDbfs(overallRms);
  // Approximate integrated LUFS from gated active RMS
  const estLufs = Math.max(-60, ampToDbfs(activeRms) - 0.7);

  const leadingSilenceSec =
    firstActiveIdx === -1 ? durationSec : sampleRate > 0 ? firstActiveIdx / sampleRate : 0;
  const trailingSilenceSec =
    lastActiveIdx === -1 || sampleRate <= 0
      ? 0
      : Math.max(0, (length - 1 - lastActiveIdx) / sampleRate);

  // Extract normalized waveform peaks
  const waveform: number[] = [];
  const step = Math.max(1, Math.floor(length / WAVEFORM_BARS));
  for (let b = 0; b < WAVEFORM_BARS; b++) {
    const start = b * step;
    const end = Math.min(length, start + step);
    let blockPeak = 0;
    // Sample stride for speed on long tracks
    const stride = Math.max(1, Math.floor((end - start) / 400));
    for (let i = start; i < end; i += stride) {
      const abs = Math.abs(channels[0]?.[i] ?? 0);
      if (abs > blockPeak) blockPeak = abs;
    }
    waveform.push(Number(Math.min(1, Math.max(0.05, blockPeak)).toFixed(3)));
  }

  const warnings: string[] = [];
  let hasFail = false;

  if (durationSec < 32) {
    hasFail = true;
    warnings.push('曲長不足 32 秒：Spotify 需播放滿 30 秒才計入有效串流，建議至少 2 分鐘以上。');
  } else if (durationSec < 90) {
    warnings.push('曲長偏短（低於 1 分 30 秒），若為氛圍／駕駛音樂建議 2:30–4:30 提升完整聆聽體驗。');
  }

  if (sampleRate < 44100) {
    hasFail = true;
    warnings.push(`取樣率 ${sampleRate} Hz 低於串流標準（建議 44.1 kHz / 48 kHz WAV）。`);
  }

  if (clippingSamples > 25 || peakDbfs >= -0.05) {
    hasFail = true;
    warnings.push(
      `偵測到明顯削波／爆音風險（Peak ${peakDbfs.toFixed(1)} dBFS，超限取樣 ${clippingSamples} 點），建議母帶預留 -1.0 dBTP 餘裕。`
    );
  } else if (peakDbfs > -0.8) {
    warnings.push(`峰值 ${peakDbfs.toFixed(1)} dBFS 偏貼近 0 dBFS，串流轉碼前建議保留約 -1.0 dBTP 餘裕。`);
  }

  if (estLufs > -8.5) {
    warnings.push(`估算響度偏高（約 ${estLufs.toFixed(1)} LUFS），Spotify 可能會自動壓低音量（目標約 -14 LUFS）。`);
  } else if (estLufs < -21) {
    warnings.push(`估算響度偏低（約 ${estLufs.toFixed(1)} LUFS），與同類歌單相比聽感可能過小聲。`);
  }

  if (leadingSilenceSec > 2.5) {
    warnings.push(`開頭靜音達 ${leadingSilenceSec.toFixed(1)} 秒，建議修剪至 0.5 秒內避免聽眾跳過。`);
  }

  if (trailingSilenceSec > 5.0) {
    warnings.push(`結尾靜音達 ${trailingSilenceSec.toFixed(1)} 秒，建議修剪多餘空白。`);
  }

  if (chCount < 2) {
    warnings.push('檔案為單聲道（Mono），串流發行建議輸出立體聲（Stereo）。');
  }

  const status: AudioQcResult['status'] = hasFail ? 'fail' : warnings.length > 0 ? 'warn' : 'pass';

  return {
    fileName: meta.fileName,
    fileSize: meta.fileSize,
    mimeType: meta.mimeType,
    durationSec: Number(durationSec.toFixed(2)),
    sampleRate,
    channels: chCount,
    peakDbfs: Number(peakDbfs.toFixed(2)),
    rmsDbfs: Number(rmsDbfs.toFixed(2)),
    estLufs: Number(estLufs.toFixed(2)),
    clippingSamples,
    leadingSilenceSec: Number(leadingSilenceSec.toFixed(2)),
    trailingSilenceSec: Number(trailingSilenceSec.toFixed(2)),
    waveform,
    status,
    warnings,
    analyzedAt: new Date().toISOString(),
  };
}

export async function analyzeAudioFile(file: File): Promise<AudioQcResult> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('此瀏覽器不支援 Web Audio API 音訊解碼');
  }
  const buffer = await file.arrayBuffer();
  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(buffer.slice(0));
    const channels: Float32Array[] = [];
    for (let c = 0; c < audioBuffer.numberOfChannels; c++) {
      channels.push(audioBuffer.getChannelData(c));
    }
    return analyzePcmChannels(channels, audioBuffer.sampleRate, {
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type || 'audio/mpeg',
    });
  } finally {
    await ctx.close().catch(() => undefined);
  }
}
