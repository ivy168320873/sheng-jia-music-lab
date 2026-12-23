import { stopActiveAudio } from './audioPlayer';
import ComposerWorker from '../core/compose.worker?worker&inline';
import { escapeHTML } from '../core/format';
import { getMediaBlob, formatBytes } from '../core/mediaDb';
import type { MediaKind } from '../core/mediaDb';
import { sanitizeRecipe, trackRecipe } from '../core/localComposer';
import type { LocalRecipe, LocalProfile, ArrangementMode } from '../core/localComposer';
import { coverArt } from '../core/localCover';
import type { Track } from '../types';

const profileNames: Record<LocalProfile,string> = {night:'深夜駕駛',space:'宇宙療癒',lofi:'日系 Lo-fi',tech:'科技氛圍'};
function safeName(title:string):string{return title.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,80)||'Untitled';}
function downloadFile(blob:Blob, name:string):void{
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),10000);
}
function canvasBlob(canvas:HTMLCanvasElement):Promise<Blob>{
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('封面編碼失敗')),'image/png'));
}
export function renderLocalProduction(track:Track):string{
  const r=trackRecipe(track);
  const full=r.seconds;
  return `<section class="local-production" data-local-production="${escapeHTML(track.id)}">
  <div class="track-summary"><div><h3>${track.genre==='open'?'封面與影音工具':'V3.1 舊版程序化音樂製作'}</h3><p class="subtle">本機程序化合成 · 44.1 kHz / 16-bit / Stereo WAV · 不需 API Key</p></div><span class="pill ok">0 API 費用</span></div>
  ${track.genre==='open'?'<div class="note">此曲目來自開放式 AI，保留原始音檔；可使用封面與影片工具。若要重新作曲，請回到開放式 AI 創作頁。</div>':''}
  ${track.released?'<div class="note">已發行曲目可產生與下載試聽版本，但禁止在此直接覆蓋發行音檔或封面。請建立新曲目。</div>':''}
  <div class="formrows-3">
  <div class="field"><label>本機配器</label><select data-local-profile>${Object.entries(profileNames).map(([id,label])=>`<option value="${id}" ${id===r.profile?'selected':''}>${label}</option>`).join('')}</select></div>
  <div class="field"><label>生成長度</label><select data-local-duration>${[...new Set([15,30,full,60,150,180,240,300])].sort((a,b)=>a-b).map(n=>`<option value="${n}" ${n===full?'selected':''}>${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}${n<=30?'（試聽）':''}</option>`).join('')}</select></div>
  <div class="field"><label>創作種子</label><div class="actions" style="flex-wrap:nowrap"><input data-local-seed type="number" min="1" max="2147483647" value="${r.seed}" /><button type="button" class="btn small" data-local-action="seed">隨機</button></div></div>
  </div>
  <div class="field"><label>編曲變化</label><select data-local-arrangement>
    <option value="evolving" ${r.arrangement==='evolving'?'selected':''}>進展式 · 主題與和聲變奏（推薦）</option>
    <option value="cinematic" ${r.arrangement==='cinematic'?'selected':''}>電影感 · 更多層次與高潮</option>
    <option value="classic" ${r.arrangement==='classic'?'selected':''}>經典循環 · V3.0 舊引擎</option>
  </select></div>
  <p class="subtle">V3.1 讓不同段落改變和弦走向、旋律節奏、配器、鼓組與力度，並保留主題辨識度。</p>
  <p class="subtle">使用已儲存的 BPM 與編曲段落；自訂曲風及心情文字仍供外部 AI 提示詞使用，本機則採上方配器。</p>
  <div class="actions"><button type="button" class="btn primary" data-local-action="generate" ${track.genre==='open'?'disabled':''}>舊版合成音檔</button><button type="button" class="btn" data-local-action="cover">生成專輯封面</button></div>
  <progress data-local-progress value="0" max="100" hidden></progress>
  <div class="subtle" data-local-status role="status">選擇 15 或 30 秒先試聽，或直接生成完整曲目。</div>
  <audio data-local-audio controls preload="metadata" hidden></audio>
  <canvas data-local-canvas width="500" height="500" aria-label="本機抽象專輯封面" hidden></canvas>
  <div class="actions">
    <button class="btn small" type="button" data-local-action="wav">下載 WAV / 已存音檔</button>
    <button class="btn small" type="button" data-local-action="png">下載 3000×3000 PNG</button>
    <button class="btn small" type="button" data-local-action="attachAudio" disabled>採用音檔・儲存＋QC</button>
    <button class="btn small" type="button" data-local-action="attachCover" ${track.released?'disabled':''}>採用封面・儲存＋QC</button>
  </div>
  <div class="formrows" style="margin-top:12px">
    <div class="field"><label>音樂影片比例</label><select data-local-ratio><option value="landscape">16:9 YouTube</option><option value="portrait">9:16 Shorts / Reels</option></select></div>
    <div class="field"><label>影片長度</label><select data-local-video-duration><option value="15">15 秒</option><option value="30">30 秒</option><option value="0">完整音樂</option></select></div>
  </div>
  <div class="actions"><button class="btn" type="button" data-local-action="video">製作音樂影片</button><button class="btn small danger" type="button" data-local-action="cancel" hidden>取消</button></div>
  <p class="subtle">影片使用所產生或曲庫內的音訊及程序化動態封面，依瀏覽器支援輸出 WebM / MP4，須保持頁面開啟。生成結果請先完整聆聽；付費串流權利與上架仍須另行核對。</p>
  </section>`;
}

type Attach = (kind:MediaKind, file:File, recipe:LocalRecipe)=>Promise<void>;
export function mountLocalProduction(panel:HTMLElement,track:Track,attach:Attach,notify:(message:string)=>void):()=>void{
  const q=<T extends HTMLElement>(s:string)=>panel.querySelector<T>(s)!;
  const status=q<HTMLElement>('[data-local-status]'),progress=q<HTMLProgressElement>('[data-local-progress]');
  const audioEl=q<HTMLAudioElement>('[data-local-audio]'),canvasEl=q<HTMLCanvasElement>('[data-local-canvas]');
  const button=(action:string)=>q<HTMLButtonElement>('[data-local-action="'+action+'"]');
  const controls=['generate','cover','wav','png','attachAudio','attachCover','seed','video'];
  let worker:Worker|null=null, audio:Blob|null=null, audioRecipe:LocalRecipe|null=null, previewUrl:string|null=null, coverRecipe:LocalRecipe|null=null;
  let disposed=false, busy=false, videoStop:(()=>void)|null=null;
  let loadEpoch=0;
  const base=trackRecipe(track), fileBase=safeName(track.title);
  function recipe():LocalRecipe{
    return sanitizeRecipe({...base,seed:q<HTMLInputElement>('[data-local-seed]').valueAsNumber,seconds:Number(q<HTMLSelectElement>('[data-local-duration]').value),profile:q<HTMLSelectElement>('[data-local-profile]').value,arrangement:q<HTMLSelectElement>('[data-local-arrangement]').value as ArrangementMode});
  }
  function message(value:string){if(!disposed)status.textContent=value;}
  function setBusy(on:boolean){
    busy=on;for(const a of controls)button(a).disabled=on;
    button('generate').disabled=on||track.genre==='open';
    button('attachAudio').disabled=on||!audio||track.released||track.genre==='open';
    button('attachCover').disabled=on||track.released;
    for(const selector of ['[data-local-profile]','[data-local-arrangement]','[data-local-duration]','[data-local-seed]','[data-local-ratio]','[data-local-video-duration]'])q<HTMLInputElement|HTMLSelectElement>(selector).disabled=on;
    // Cancel is safe while rendering or recording, not while persisting a media file.
    button('cancel').hidden=!on||(!worker&&!videoStop);
  }
  function resetPreview(){
    audioEl.pause();audioEl.removeAttribute('src');audioEl.hidden=true;
    if(previewUrl)URL.revokeObjectURL(previewUrl);
    previewUrl=null;audio=null;audioRecipe=null;
  }
  function cancel(){
    loadEpoch++;
    if(worker){worker.terminate();worker=null;}
    if(videoStop){const stop=videoStop;videoStop=null;stop();}
    if(!disposed){setBusy(false);progress.hidden=true;message('已取消，原有曲庫音檔未受影響。');}
  }
  function startAudio(){
    if(track.genre==='open')return;
    resetPreview();const r=recipe(), epoch=++loadEpoch;
    try{
      worker=new ComposerWorker();setBusy(true);progress.hidden=false;progress.value=0;message(r.arrangement==='classic'?'正在合成經典循環…':'正在生成段落、和聲、旋律及配器…');
      worker.onerror=e=>{if(epoch!==loadEpoch||disposed)return;worker?.terminate();worker=null;setBusy(false);progress.hidden=true;message('生成失敗：'+(e.message||'瀏覽器 Worker 錯誤'));};
      worker.onmessage=(event:MessageEvent<{progress?:number;error?:string;audio?:ArrayBuffer}>)=>{
        if(epoch!==loadEpoch||disposed)return;
        const d=event.data;
        if(d.progress!==undefined)progress.value=d.progress;
        if(d.error){worker?.terminate();worker=null;setBusy(false);progress.hidden=true;message('生成失敗：'+d.error);return;}
        if(d.audio){worker?.terminate();worker=null;audio=new Blob([d.audio],{type:'audio/wav'});audioRecipe=r;previewUrl=URL.createObjectURL(audio);audioEl.src=previewUrl;audioEl.hidden=false;progress.value=100;setBusy(false);message('完成 · '+formatBytes(audio.size)+' · 請試聽後採用或下載。');}
      };
      worker.postMessage(r);
    }catch(err){worker?.terminate();worker=null;setBusy(false);progress.hidden=true;message('生成失敗：'+String(err));}
  }
  function previewCover(){
    coverRecipe=recipe();coverArt(canvasEl,track.title,coverRecipe);canvasEl.hidden=false;message('原創抽象封面已產生，可匯出為 3000×3000 PNG。');
  }
  async function png():Promise<File>{
    const r=coverRecipe||recipe();
    const canvas=document.createElement('canvas');canvas.width=canvas.height=3000;coverArt(canvas,track.title,r);
    return new File([await canvasBlob(canvas)],fileBase+'_Cover.png',{type:'image/png'});
  }
  async function audioFile():Promise<{blob:Blob;name:string}|null>{
    if(audio)return {blob:audio,name:fileBase+'.wav'};
    const existing=await getMediaBlob(track.id,'audio');
    return existing?{blob:existing.blob,name:existing.name}:null;
  }
  async function exportVideo(){
    if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream||!window.AudioContext){message('目前瀏覽器不支援音畫錄製，請下載音檔及封面交由剪輯軟體製作。');return;}
    const epoch=++loadEpoch;
    let ac:AudioContext|null=null,stream:MediaStream|null=null,rec:MediaRecorder|null=null,source:AudioBufferSourceNode|null=null;
    let timer=0,animation=0,closed=false;
    const chunks:Blob[]=[];
    const valid=()=>!disposed&&epoch===loadEpoch&&!closed;
    function cleanup(){
      if(closed)return;closed=true;window.clearInterval(timer);cancelAnimationFrame(animation);
      if(rec&&rec.state!=='inactive'){rec.onstop=null;rec.stop();}
      stream?.getTracks().forEach(t=>t.stop());try{source?.stop();}catch{/* already stopped */}
      void ac?.close().catch(()=>undefined);videoStop=null;if(!disposed)setBusy(false);
    }
    videoStop=cleanup;setBusy(true);progress.hidden=false;progress.value=0;
    try{
      // Resume while the click still provides a user gesture.
      ac=new AudioContext();await ac.resume();const media=await audioFile();
      if(!valid()){cleanup();return;}if(!media)throw new Error('請先生成音檔，或在曲庫上傳音檔。');
      audioEl.pause();message('準備影片編碼…');
      const decoded=await ac.decodeAudioData(await media.blob.arrayBuffer());
      if(!valid()){cleanup();return;}
      const limit=Number(q<HTMLSelectElement>('[data-local-video-duration]').value)||decoded.duration;
      const length=Math.min(decoded.duration,limit);
      const canvas=document.createElement('canvas');const portrait=q<HTMLSelectElement>('[data-local-ratio]').value==='portrait';
      canvas.width=portrait?720:1280;canvas.height=portrait?1280:720;
      const r=audioRecipe||coverRecipe||recipe();coverArt(canvas,track.title,r,true);
      const bg=document.createElement('canvas');bg.width=canvas.width;bg.height=canvas.height;
      bg.getContext('2d')!.drawImage(canvas,0,0);const c=canvas.getContext('2d')!;
      source=ac.createBufferSource();source.buffer=decoded;const dest=ac.createMediaStreamDestination();source.connect(dest);
      stream=canvas.captureStream(24);for(const t of dest.stream.getAudioTracks())stream.addTrack(t);
      const mime=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
      rec=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:1800000}:undefined);
      rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      rec.onerror=()=>{cleanup();message('錄製失敗，請改用支援的桌面瀏覽器。');};
      rec.onstop=()=>{
        if(!valid()){cleanup();return;}
        const type=rec!.mimeType||mime||'video/webm',blob=new Blob(chunks,{type});
        if(blob.size>1000){downloadFile(blob,fileBase+'_'+Math.round(length)+'s.'+(type.includes('mp4')?'mp4':'webm'));message('影片已匯出 · '+formatBytes(blob.size));}
        else message('未產生有效影片，請使用桌面瀏覽器重試。');cleanup();
      };
      rec.start(1000);const started=ac.currentTime;source.start(0,0,length);
      function frame(){
        if(!valid()||!ac)return;
        const elapsed=ac.currentTime-started;c.drawImage(bg,0,0);const y=canvas.height*.64;const w=Math.min(canvas.width,720)*.56;
        for(let i=0;i<36;i++){const height=5+Math.abs(Math.sin(elapsed*3+i*.42)+.4*Math.sin(elapsed*7+i))*24;c.fillStyle='rgba(141,233,187,.65)';c.fillRect(canvas.width/2-w/2+i*w/36,y-height/2,w/60,height);}
        animation=requestAnimationFrame(frame);
      }
      frame();timer=window.setInterval(()=>{if(!valid()||!ac||!rec)return;const t=ac.currentTime-started;progress.value=Math.min(100,t/length*100);message('影片錄製 '+Math.min(Math.floor(t),Math.ceil(length))+' / '+Math.ceil(length)+' 秒（請保持頁面開啟）');if(t>=length&&rec.state==='recording'){window.clearInterval(timer);rec.stop();}},200);
    }catch(err){cleanup();if(!disposed)message('影片製作失敗：'+(err instanceof Error?err.message:String(err)));}
  }
  const onClick=async(e:Event)=>{
    const action=(e.target as HTMLElement).closest<HTMLButtonElement>('[data-local-action]')?.dataset.localAction;
    if(!action)return;e.stopPropagation();
    if(action==='cancel'){cancel();return;}
    if(busy)return;
    try{
      if(action==='seed'){q<HTMLInputElement>('[data-local-seed]').value=String(1+Math.floor(Math.random()*2147483646));message('已變更種子，重新生成可得到不同旋律。');}
      else if(action==='generate')startAudio();
      else if(action==='cover')previewCover();
      else if(action==='wav'){const media=await audioFile();if(!disposed){if(media)downloadFile(media.blob,media.name);else message('請先生成音檔或上傳音檔。');}}
      else if(action==='png'){setBusy(true);try{const f=await png();if(!disposed)downloadFile(f,f.name);}finally{if(!disposed)setBusy(false);}}
      else if(action==='attachAudio'&&audio&&audioRecipe){
        if(track.released)return;
        if(track.audioQc&&!confirm('採用新音檔將取代曲庫內原有音檔，並重置發行自查。建議先下載原檔備份，確定繼續？'))return;
        setBusy(true);message('正在儲存音檔並執行本機 QC…');
        try{await attach('audio',new File([audio],fileBase+'.wav',{type:'audio/wav'}),audioRecipe);notify('已將音檔存入曲庫並完成 QC。');}
        finally{if(!disposed)setBusy(false);}
      }
      else if(action==='attachCover'){
        if(track.released)return;
        if(track.coverQc&&!confirm('將取代曲庫既有封面。請先備份原圖，確定繼續？'))return;
        setBusy(true);message('正在產生高解析封面並儲存…');
        try{const r=coverRecipe||recipe(),f=await png();if(!disposed){await attach('cover',f,r);notify('封面已儲存並完成規格檢測。');}}
        finally{if(!disposed)setBusy(false);}
      }
      else if(action==='video')await exportVideo();
    }catch(err){message('操作失敗：'+(err instanceof Error?err.message:String(err)));notify('操作失敗，請確認瀏覽器的權限與儲存空間。');}
  };
  audioEl.addEventListener('play',stopActiveAudio);
  panel.addEventListener('click',onClick);
  setBusy(false);
  return ()=>{disposed=true;panel.removeEventListener('click',onClick);audioEl.removeEventListener('play',stopActiveAudio);cancel();resetPreview();};
}
