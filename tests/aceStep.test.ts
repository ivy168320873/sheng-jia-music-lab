import { describe, expect, it, vi, afterEach } from 'vitest';
import { buildAcePayload, normalizeEndpoint, audioUrl, submitAce, queryAce, checkAce } from '../src/core/aceStep';
import type { CreativeRequest } from '../src/core/aceStep';
const input:CreativeRequest={title:'Test',prompt:'Orchestral waltz with a changing emotional arc',voice:'instrumental',lyrics:'',language:'unknown',duration:60,bpm:null,key:'',meter:'',variants:1,thinking:true,seed:null};
const conn={base:'https://music.example.test/ace',token:'private-test-key'};
const sig=new AbortController().signal;
afterEach(()=>vi.unstubAllGlobals());
describe('ACE-Step actual request contract',()=>{
 it('allows free arrangement without fixed tempo/key/meter or preset lyrics',()=>{
  const p=buildAcePayload(input);
  expect(p.prompt).toContain(input.prompt);expect(p.lyrics).toBe('[Instrumental]');expect(p.use_random_seed).toBe(true);
  expect(p).not.toHaveProperty('bpm');expect(p).not.toHaveProperty('key_scale');expect(p).not.toHaveProperty('time_signature');
 });
 it('passes explicit lyrics, voice language and musical parameters',()=>{
  expect(buildAcePayload({...input,voice:'lyrics',lyrics:'[Verse]\nMy song',language:'en',bpm:142,key:'D minor',meter:'3',seed:17})).toMatchObject({lyrics:'[Verse]\nMy song',vocal_language:'en',bpm:142,key_scale:'D minor',time_signature:'3',seed:17,use_random_seed:false});
  expect(()=>buildAcePayload({...input,voice:'lyrics'})).toThrow();
 });
 it('uses description-driven sample mode for AI lyrics',()=>{
  expect(buildAcePayload({...input,voice:'auto',thinking:false,language:'zh'})).toMatchObject({sample_mode:true,sample_query:expect.stringContaining(input.prompt),thinking:true,vocal_language:'zh'});
 });
 it('protects credentials and audio-download origin',()=>{
  expect(normalizeEndpoint('http://127.0.0.1:8787/ace')).toBe('http://127.0.0.1:8787/ace');
  expect(()=>normalizeEndpoint('http://example.com')).toThrow();
  expect(()=>normalizeEndpoint('https://user:pass@example.com')).toThrow();
  expect(audioUrl(conn,'/v1/audio?path=%2Ftmp%2Fsong.wav')).toBe(conn.base+'/v1/audio?path=%2Ftmp%2Fsong.wav');
  expect(()=>audioUrl(conn,'https://evil.example/v1/audio?path=x')).toThrow();
 });
 it('submits and polls documented API without simulated audio',async()=>{
  const f=vi.fn().mockResolvedValueOnce(Response.json({code:200,data:{task_id:'job'}}))
    .mockResolvedValueOnce(Response.json({code:200,data:[{task_id:'job',status:0,result:'[]'}]}))
    .mockResolvedValueOnce(Response.json({code:200,data:[{task_id:'job',status:1,result:JSON.stringify([{file:'/v1/audio?path=x',dit_model:'ace'}])}]}));
  vi.stubGlobal('fetch',f);
  expect(await submitAce(conn,input,sig)).toBe('job');
  expect(f.mock.calls[0][0]).toBe(conn.base+'/release_task');
  expect(f.mock.calls[0][1].headers.Authorization).toBe('Bearer private-test-key');
  expect(await queryAce(conn,'job',sig)).toBeNull();
  expect(await queryAce(conn,'job',sig)).toEqual([{file:'/v1/audio?path=x',dit_model:'ace'}]);
 });
 it('rejects non-ACE health or failed generation',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(Response.json({code:200,data:{status:'ok',service:'unrelated'}})).mockResolvedValueOnce(Response.json({code:200,data:[{task_id:'job',status:2}]})));
  await expect(checkAce(conn,sig)).rejects.toThrow();await expect(queryAce(conn,'job',sig)).rejects.toThrow();
 });
});
