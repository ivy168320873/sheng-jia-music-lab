// Local-only bridge: serves production UI and forwards the four ACE-Step REST endpoints.
// No external dependencies. Never bind this process or ACE-Step directly to the public Internet.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
const dist=resolve(fileURLToPath(new URL('../dist/',import.meta.url)));
if(!existsSync(resolve(dist,'index.html'))){console.error('First run npm run build');process.exit(1);}
const port=Number(process.env.STUDIO_PORT||8787);
const acePort=Number(process.env.ACESTEP_API_PORT||8001);
const origin='http://127.0.0.1:'+port;
const allowedHosts=new Set(['127.0.0.1:'+port,'localhost:'+port]);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png'};
const routes=new Map([['/health','GET'],['/v1/models','GET'],['/release_task','POST'],['/query_result','POST'],['/v1/audio','GET']]);
const allowedPayload=new Set(['task_type','audio_duration','audio_format','batch_size','thinking','use_random_seed','use_cot_caption','use_cot_language','seed','bpm','key_scale','time_signature','sample_mode','sample_query','prompt','lyrics','vocal_language']);
const audioPaths=new Set();
function fail(res,status,msg){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({code:status,error:msg,data:null}));}
async function body(req){
 let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>65536)throw new Error('Request too large');chunks.push(chunk);}
 const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 if(!value||Array.isArray(value)||typeof value!=='object')throw new Error('Invalid JSON');return value;
}
const server=createServer(async(req,res)=>{
 try{
  if(!allowedHosts.has(req.headers.host))return fail(res,403,'Local studio only');
  if(req.headers.origin&&!allowedHosts.has(new URL(req.headers.origin).host))return fail(res,403,'Origin denied');
  const url=new URL(req.url,origin);
  if(url.pathname.startsWith('/ace/')){
   const path=url.pathname.slice(4);
   if(routes.get(path)!==req.method)return fail(res,404,'Unsupported ACE-Step endpoint');
   if(path==='/v1/audio'&&!audioPaths.has(url.searchParams.get('path')))return fail(res,403,'Audio must be returned from this session’s generation task');
   let payload;
   if(req.method==='POST'){
    const input=await body(req);
    if(path==='/release_task'){
     payload=Object.fromEntries(Object.entries(input).filter(([k])=>allowedPayload.has(k)));
     payload.task_type='text2music';
     if(payload.audio_format!=='wav'||!Number.isFinite(payload.audio_duration)||payload.audio_duration<10||payload.audio_duration>600||![1,2].includes(payload.batch_size))return fail(res,400,'Invalid generation settings');
    }else{if(!Array.isArray(input.task_id_list)||input.task_id_list.length!==1||typeof input.task_id_list[0]!=='string')return fail(res,400,'Invalid task ID');payload={task_id_list:input.task_id_list};}
   }
   const auth=process.env.ACESTEP_API_KEY?'Bearer '+process.env.ACESTEP_API_KEY:req.headers.authorization;
   const upstream=await fetch('http://127.0.0.1:'+acePort+path+(path==='/v1/audio'?url.search:''),{method:req.method,redirect:'error',headers:{...(payload?{'Content-Type':'application/json'}:{}),...(auth?{Authorization:auth}:{})},...(payload?{body:JSON.stringify(payload)}:{})});
   if(path==='/query_result'&&upstream.ok){
    const result=await upstream.json();
    if(Array.isArray(result.data))for(const job of result.data)if(job.status===1){
      try{const rows=typeof job.result==='string'?JSON.parse(job.result):job.result;
        if(Array.isArray(rows))for(const row of rows){const u=new URL(row.file,'http://127.0.0.1:'+acePort);if(u.pathname==='/v1/audio'&&u.searchParams.has('path'))audioPaths.add(u.searchParams.get('path'));}
      }catch{}
    }
    res.writeHead(upstream.status,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify(result));
   }
   res.writeHead(upstream.status,{'Content-Type':upstream.headers.get('content-type')||'application/octet-stream','Cache-Control':'no-store'});
   if(upstream.body)Readable.fromWeb(upstream.body).pipe(res);else res.end();return;
  }
  if(req.method!=='GET'&&req.method!=='HEAD')return fail(res,405,'Method not allowed');
  const name=resolve(dist,'.'+decodeURIComponent(url.pathname));
  if(name!==dist&&!name.startsWith(dist+sep))return fail(res,403,'Path denied');
  let file=name;
  if(existsSync(file)&&statSync(file).isDirectory())file=resolve(file,'index.html');
  if(!existsSync(file)||!statSync(file).isFile())return fail(res,404,'Not found');
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
  if(req.method==='HEAD')res.end();else createReadStream(file).pipe(res);
 }catch(err){if(!res.headersSent)fail(res,502,'ACE-Step unavailable: '+String(err.message||err).slice(0,150));else res.destroy();}
});
server.listen(port,'127.0.0.1',()=>console.log('SHENG JIA MUSIC LAB — '+origin+' (ACE-Step port '+acePort+')'));
