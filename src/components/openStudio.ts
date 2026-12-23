import { audioUrl, checkAce, downloadAce, normalizeEndpoint, queryAce, submitAce } from '../core/aceStep';
import type { AceConnection, AceResult, CreativeRequest, VoiceMode } from '../core/aceStep';

interface Take { result: AceResult; blob: Blob; url: string; saved: boolean }
const isLocal = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
let endpoint = isLocal ? location.origin + '/ace' : '';
try { endpoint = localStorage.getItem('sj-ace-endpoint') || endpoint; } catch {}
let token = ''; // Deliberately only kept in memory.
let status = '尚未連接生成引擎';
let request: CreativeRequest = {title:'',prompt:'',voice:'instrumental',lyrics:'',language:'unknown',duration:60,bpm:null,key:'',meter:'',variants:1,thinking:true,seed:null};
let completedRequest: CreativeRequest | null = null;
let task: {conn:AceConnection;id:string;input:CreativeRequest}|null = null;
let running = false;
let controller: AbortController | null = null;
let takes: Take[] = [];
let ui: (()=>void)|null = null;
const emit = () => ui?.();
const sleep = (ms:number,signal:AbortSignal)=>new Promise<void>((resolve,reject)=>{
  const abort=()=>{clearTimeout(timer);reject(new DOMException('已停止','AbortError'));};
  const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);
  signal.addEventListener('abort',abort,{once:true});
  if(signal.aborted)abort();
});
const errorText=(e:unknown)=>e instanceof Error ? e.message : String(e);
const getConnection=():AceConnection=>({base:normalizeEndpoint(endpoint),token:token.trim()});
function clearTakes(){for(const t of takes)URL.revokeObjectURL(t.url);takes=[];}
async function poll(signal:AbortSignal){
  if(!task)return;
  const current=task;
  for(;;){
    const result=await queryAce(current.conn,current.id,signal);
    if(result){
      status='模型完成生成，下載音檔中…';emit();
      // Guard against unexpected or cross-origin download targets before any request.
      for(const item of result)audioUrl(current.conn,item.file);
      const ready:Take[]=[];
      for(const item of result){
        const blob=await downloadAce(current.conn,item,signal);
        ready.push({result:item,blob,url:'',saved:false});
      }
      clearTakes();
      takes=ready.map(t=>({...t,url:URL.createObjectURL(t.blob)}));
      completedRequest=current.input;task=null;
      status='已收到 '+takes.length+' 首 AI 生成音檔。請先試聽、再決定是否收錄。';return;
    }
    status='模型排隊或運算中… 你可以切換頁面，回來查看進度。';emit();
    await sleep(4000,signal);
  }
}
async function run(action:()=>Promise<void>){
  if(running)return;
  running=true;controller=new AbortController();emit();
  try{await action();}
  catch(e){status=controller.signal.aborted?'已停止本機等待；伺服器可能仍在運算，可繼續查詢。':'未完成：'+errorText(e)+'（如無法連線，請檢查引擎是否啟動、HTTPS/CORS 或本機連接設定。）';}
  finally{running=false;controller=null;emit();}
}
export function mountOpenStudio(root:HTMLElement, onSave:(input:CreativeRequest,result:AceResult,file:File)=>Promise<void>):()=>void{
  root.innerHTML=`
    <div class="open-studio panel">
      <div class="open-intro"><div><h2>自由創作</h2><p class="subtle">不綁固定曲風、和弦或樂器。由 ACE-Step 模型依你的描述生成完整音樂。</p></div><span class="pill info">ACE-Step 1.5</span></div>
      <form id="ace-form">
        <div class="field"><label for="ace-title">曲名（選填）</label><input id="ace-title" maxlength="120" placeholder="為作品命名" /></div>
        <div class="field"><label for="ace-prompt">描述你想聽到的音樂</label><textarea id="ace-prompt" required maxlength="2500" rows="5" placeholder="例如：破碎節拍與冷冽電子音色，突然轉入抒情鋼琴；後半情緒爆發，以弦樂收束。也可以指定風格、樂器、旋律、段落、聲線或讓模型自由決定。"></textarea></div>
        <div class="formrows"><div class="field"><label for="ace-voice">人聲設定</label><select id="ace-voice"><option value="instrumental">純音樂・無人聲</option><option value="auto">歌曲・AI 構思歌詞</option><option value="lyrics">歌曲・自訂歌詞</option></select></div>
        <div class="field" id="ace-language-field"><label for="ace-language">歌唱語言</label><select id="ace-language"><option value="unknown">由模型決定</option><option value="zh">中文</option><option value="en">英文</option><option value="ja">日文</option><option value="ko">韓文</option><option value="es">西班牙文</option><option value="fr">法文</option></select></div></div>
        <div class="field" id="ace-lyrics-field"><label for="ace-lyrics">歌詞與段落（可使用 [Verse]、[Chorus] 等標記）</label><textarea id="ace-lyrics" rows="6" maxlength="5000" placeholder="[Verse 1]&#10;…&#10;[Chorus]&#10;…"></textarea></div>
        <div class="formrows"><div class="field"><label for="ace-duration">長度（秒）</label><input id="ace-duration" type="number" min="10" max="600" required /></div>
        <div class="field"><label for="ace-variants">每次生成</label><select id="ace-variants"><option value="1">1 首</option><option value="2">2 首供比較</option></select></div></div>
        <details class="ace-details"><summary>進階設定（預設讓 AI 自由發揮）</summary>
          <div class="formrows"><div class="field"><label for="ace-bpm">BPM</label><input type="number" id="ace-bpm" min="30" max="300" placeholder="自動" /></div><div class="field"><label for="ace-key">調性</label><input id="ace-key" maxlength="30" placeholder="自動，例如 D minor" /></div></div>
          <div class="formrows"><div class="field"><label for="ace-meter">拍號</label><select id="ace-meter"><option value="">自動</option><option value="2">2/4</option><option value="3">3/4</option><option value="4">4/4</option><option value="6">6/8</option></select></div><div class="field"><label for="ace-seed">種子（重現參數）</label><input id="ace-seed" type="number" min="0" max="2147483647" placeholder="每次隨機" /></div></div>
          <label class="ace-check"><input type="checkbox" id="ace-thinking" /> 使用模型音樂規劃（需要已載入 LM）</label>
        </details>
        <details class="ace-details" id="ace-connection"><summary>生成引擎設定</summary>
          <div class="field"><label for="ace-endpoint">ACE-Step API 網址</label><input id="ace-endpoint" type="url" placeholder="https://你的私人引擎網址" /></div>
          <div class="field"><label for="ace-token">API 金鑰（若引擎需要；不儲存）</label><input id="ace-token" type="password" autocomplete="off" placeholder="留空表示無金鑰" /></div>
          <div class="actions"><button type="button" class="btn" id="ace-test">測試連線</button><a href="https://github.com/ivy168320873/sheng-jia-music-lab#v40-本機-ai-引擎安裝" target="_blank" rel="noopener">本機引擎安裝指引</a></div>
          <p class="subtle">在電腦安裝 ACE-Step 後用本機工作台，或設定你自己的 HTTPS、支援 CORS 的私人 API。GitHub Pages 不提供模型運算；手機本身不能透過 localhost 連接另一台電腦。網址會儲存在本機，金鑰只保留在本次頁面記憶體。</p>
        </details>
        <div class="ace-status" role="status" id="ace-status"></div>
        <div class="actions"><button class="btn primary" id="ace-generate" type="submit">生成原創音樂</button><button class="btn" type="button" id="ace-stop">停止等待</button><button class="btn" type="button" id="ace-resume">繼續查詢任務</button><button class="btn ghost" type="button" id="ace-discard">放棄查詢</button></div>
      </form>
    </div>
    <div class="panel" id="ace-results"><h2>生成作品</h2><p class="subtle">收到實際 WAV 音檔後可試聽、下載及收錄曲庫。沒有模型連線時不會以固定合成器代替。</p><div id="ace-takes"></div></div>`;
  const $=<T extends HTMLElement=HTMLElement>(id:string)=>root.querySelector<T>('#'+id)!;
  const get=(id:string)=>$(id as string) as HTMLInputElement;
  const form=$<HTMLFormElement>('ace-form');
  const set=(id:string,value:unknown)=>{get(id).value=String(value??'');};
  set('ace-title',request.title);set('ace-prompt',request.prompt);set('ace-voice',request.voice);set('ace-lyrics',request.lyrics);set('ace-language',request.language);set('ace-duration',request.duration);set('ace-variants',request.variants);set('ace-bpm',request.bpm);set('ace-key',request.key);set('ace-meter',request.meter);set('ace-seed',request.seed);get('ace-thinking').checked=request.thinking;set('ace-endpoint',endpoint);set('ace-token',token);
  $<HTMLDetailsElement>('ace-connection').open=!endpoint;
  function capture(){
    const n=(id:string)=>get(id).value===''?null:Number(get(id).value);
    request={title:get('ace-title').value,prompt:get('ace-prompt').value,voice:get('ace-voice').value as VoiceMode,lyrics:get('ace-lyrics').value,language:get('ace-language').value,duration:Number(get('ace-duration').value),variants:Number(get('ace-variants').value),bpm:n('ace-bpm'),key:get('ace-key').value,meter:get('ace-meter').value,thinking:get('ace-thinking').checked,seed:n('ace-seed')};
    endpoint=get('ace-endpoint').value;token=get('ace-token').value;
    try{localStorage.setItem('sj-ace-endpoint',endpoint);}catch{}
    $('ace-language-field').hidden=request.voice==='instrumental';
    $('ace-lyrics-field').hidden=request.voice!=='lyrics';
  }
  form.addEventListener('input',capture);capture();
  let rendered:Take[]|null=null;
  function refresh(){
    $('ace-status').textContent=status;
    $<HTMLButtonElement>('ace-generate').disabled=running||!!task;
    $<HTMLButtonElement>('ace-test').disabled=running;
    $('ace-stop').hidden=!running;$('ace-resume').hidden=running||!task;$('ace-discard').hidden=running||!task;
    if(rendered!==takes){
      rendered=takes;$('ace-takes').replaceChildren();
      for(const [index,take] of takes.entries()){
        const box=document.createElement('div');box.className='ace-take';
        const title=document.createElement('strong');title.textContent=(completedRequest?.title||'未命名作品')+' · 版本 '+(index+1);
        const detail=document.createElement('p');detail.className='subtle';detail.textContent=[take.result.dit_model,take.result.metas?.keyscale,take.result.metas?.bpm?take.result.metas.bpm+' BPM':null,take.result.seed_value?'種子 '+take.result.seed_value:null].filter(Boolean).join(' · ');
        const audio=document.createElement('audio');audio.controls=true;audio.preload='metadata';audio.src=take.url;
        const actions=document.createElement('div');actions.className='actions';
        const link=document.createElement('a');link.className='btn';link.href=take.url;link.download='AI_Song_'+(index+1)+'.wav';link.textContent='下載 WAV';
        const save=document.createElement('button');save.type='button';save.className='btn primary';save.textContent=take.saved?'已收錄':'收錄曲庫';save.disabled=take.saved;
        save.onclick=async()=>{if(!completedRequest)return;save.disabled=true;try{
          const input={...completedRequest,title:(completedRequest.title.trim()||'AI 原創作品')+(takes.length>1?' '+(index===0?'A':'B'):'')};
          await onSave(input,take.result,new File([take.blob],link.download,{type:'audio/wav'}));take.saved=true;save.textContent='已收錄';
        }catch(e){status='收錄失敗：'+errorText(e);save.disabled=false;emit();}};
        actions.append(link,save);box.append(title,detail,audio,actions);$('ace-takes').append(box);
      }
    }
  }
  ui=refresh;refresh();
  $('ace-test').onclick=()=>{capture();void run(async()=>{status='正在檢查引擎…';emit();const model=await checkAce(getConnection(),controller!.signal);status='API 已連線：'+model+'。實際生成仍取決於模型及硬體。';});};
  form.onsubmit=e=>{e.preventDefault();capture();if(task)return;void run(async()=>{
    if(takes.some(t=>!t.saved)&&!confirm('新生成成功後將取代未收錄的試聽結果，是否繼續？'))return;
    const conn=getConnection();const input={...request};status='提交音樂生成任務…';emit();
    const id=await submitAce(conn,input,controller!.signal);
    task={conn,id,input};await poll(controller!.signal);
  });};
  $('ace-stop').onclick=()=>controller?.abort();
  $('ace-resume').onclick=()=>void run(()=>poll(controller!.signal));
  $('ace-discard').onclick=()=>{if(confirm('放棄此任務的查詢？伺服器可能繼續運算。')){task=null;status='已放棄查詢，可開始新創作。';emit();}};
  return ()=>{if(ui===refresh)ui=null;root.querySelectorAll('audio').forEach(a=>a.pause());};
}
