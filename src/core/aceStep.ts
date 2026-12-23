// ACE-Step 1.5 official asynchronous REST contract (docs/en/API.md).
export type VoiceMode = 'instrumental' | 'lyrics' | 'auto';
export interface CreativeRequest {
  title: string; prompt: string; voice: VoiceMode; lyrics: string; language: string;
  duration: number; bpm: number | null; key: string; meter: string; variants: number;
  thinking: boolean; seed: number | null;
}
export interface AceConnection { base: string; token: string }
export interface AceResult {
  file: string; prompt?: string; lyrics?: string; metas?: { bpm?: number; duration?: number; keyscale?: string; timesignature?: string };
  seed_value?: string; dit_model?: string; lm_model?: string;
}
export function normalizeEndpoint(input: string): string {
  if (!input.trim()) throw new Error('請先設定音樂生成引擎網址。');
  const u = new URL(input.trim());
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (u.username || u.password || u.search || u.hash || (u.protocol !== 'https:' && !(u.protocol === 'http:' && loopback)))
    throw new Error('請使用 HTTPS 引擎網址；HTTP 僅允許本機 localhost。');
  return u.href.replace(/\/+$/, '');
}
export function buildAcePayload(input: CreativeRequest): Record<string, unknown> {
  const prompt = input.prompt.trim();
  if (!prompt) throw new Error('請描述你想創作的音樂。');
  if (input.voice === 'lyrics' && !input.lyrics.trim()) throw new Error('請填寫歌詞，或選擇 AI 構思歌詞。');
  if (!Number.isFinite(input.duration) || input.duration < 10 || input.duration > 600) throw new Error('長度需介於 10–600 秒。');
  const payload: Record<string, unknown> = {
    task_type: 'text2music', audio_duration: input.duration, audio_format: 'wav',
    batch_size: Math.min(2, Math.max(1, input.variants)), thinking: input.thinking || input.voice === 'auto',
    use_random_seed: input.seed === null, use_cot_caption: true, use_cot_language: input.language === 'unknown',
  };
  if (input.seed !== null) payload.seed = input.seed;
  if (input.bpm !== null) payload.bpm = input.bpm;
  if (input.key.trim()) payload.key_scale = input.key.trim();
  if (input.meter) payload.time_signature = input.meter;
  if (input.voice === 'auto') {
    payload.sample_mode = true;
    payload.sample_query = prompt + (input.language !== 'unknown' ? '\nLyrics language: ' + input.language : '') + '\nOriginal song with singing and original lyrics.';
  } else {
    payload.prompt = prompt + (input.voice === 'instrumental' ? '\nInstrumental only, no singing or speech.' : '');
    payload.lyrics = input.voice === 'instrumental' ? '[Instrumental]' : input.lyrics.trim();
  }
  payload.vocal_language = input.voice === 'instrumental' ? 'unknown' : input.language;
  return payload;
}
async function jsonCall<T>(conn: AceConnection, path: string, signal: AbortSignal, body?: Record<string, unknown>): Promise<T> {
  const r = await fetch(normalizeEndpoint(conn.base) + path, {
    method: body ? 'POST' : 'GET', cache: 'no-store', redirect: 'error', signal,
    headers: { ...(body ? {'Content-Type':'application/json'} : {}), ...(conn.token ? { Authorization: 'Bearer ' + conn.token } : {}) },
    ...(body ? {body:JSON.stringify(body)} : {}),
  });
  if (!r.ok) throw new Error('引擎 HTTP ' + r.status + '（請確認 API 網址、權限與服務狀態）');
  const v = await r.json();
  if (v.code !== 200 || v.error) throw new Error('引擎回報：' + String(v.error || v.code || '非 ACE-Step API').slice(0,500));
  return v.data as T;
}
export async function checkAce(conn: AceConnection, signal: AbortSignal): Promise<string> {
  const data = await jsonCall<{status?:string;service?:string}>(conn, '/health', signal);
  if (data?.status !== 'ok' || !String(data.service || '').toLowerCase().includes('ace-step')) throw new Error('未偵測到 ACE-Step 健康檢查回應。');
  const models = await jsonCall<{default_model?:string}>(conn, '/v1/models', signal);
  return models.default_model || 'ACE-Step';
}
export async function submitAce(conn: AceConnection, input: CreativeRequest, signal: AbortSignal): Promise<string> {
  const data = await jsonCall<{task_id?:string}>(conn,'/release_task',signal,buildAcePayload(input));
  if (!data?.task_id) throw new Error('引擎未回傳任務 ID。');
  return data.task_id;
}
export async function queryAce(conn: AceConnection, id: string, signal: AbortSignal): Promise<AceResult[] | null> {
  const data = await jsonCall<Array<{task_id:string;status:number;result:unknown}>>(conn,'/query_result',signal,{task_id_list:[id]});
  const job = data?.find(x=>x.task_id===id);
  if (!job) throw new Error('查無此生成任務。');
  if (job.status === 2) throw new Error('生成失敗。請確認模型已載入、語言模型設定及可用記憶體。');
  if (job.status !== 1) return null;
  const results = typeof job.result === 'string' ? JSON.parse(job.result) : job.result;
  if (!Array.isArray(results)) throw new Error('引擎回傳的音檔資訊格式不符。');
  const valid = results.filter((r): r is AceResult=>typeof r?.file==='string' && r.file.length>0);
  if (!valid.length) throw new Error('引擎沒有返回可下載音檔。');
  return valid.slice(0,2);
}
// Only accept the documented audio-download endpoint on the configured engine.
export function audioUrl(conn: AceConnection, file: string): string {
  const base = normalizeEndpoint(conn.base);
  const upstream = new URL(file, base + '/');
  const root = new URL(base);
  const path = root.pathname.replace(/\/$/, '') + '/v1/audio';
  if (upstream.origin !== root.origin || !['/v1/audio', path].includes(upstream.pathname) || !upstream.searchParams.has('path'))
    throw new Error('音檔回傳網址不在已設定引擎的音檔 API。');
  return base + '/v1/audio' + upstream.search;
}
export async function downloadAce(conn: AceConnection, result: AceResult, signal: AbortSignal): Promise<Blob> {
  const res = await fetch(audioUrl(conn,result.file), {signal, cache:'no-store', redirect:'error',
    headers: conn.token ? {Authorization:'Bearer '+conn.token} : {}});
  if (!res.ok) throw new Error('下載音檔失敗 HTTP '+res.status);
  const blob = await res.blob();
  if (blob.size < 44 || blob.size > 150*1024*1024) throw new Error('回傳音檔為空或超過 150 MB。');
  const header = new Uint8Array(await blob.slice(0,12).arrayBuffer());
  if (String.fromCharCode(...header.slice(0,4))!=='RIFF' || String.fromCharCode(...header.slice(8,12))!=='WAVE')
    throw new Error('引擎未回傳要求的 WAV 音檔。');
  return new Blob([blob],{type:'audio/wav'});
}
