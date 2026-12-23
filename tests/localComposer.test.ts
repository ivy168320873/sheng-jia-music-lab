import {describe,it,expect} from 'vitest';
import {composeWav, sanitizeRecipe, trackRecipe} from '../src/core/localComposer';
import type {LocalProfile} from '../src/core/localComposer';
import {validateAndMigrateState} from '../src/core/storage';

function checkAudio(wav:ArrayBuffer,seconds:number){
 const bytes=new Uint8Array(wav),v=new DataView(wav);
 expect(String.fromCharCode(...bytes.slice(0,4))).toBe('RIFF');
 expect(String.fromCharCode(...bytes.slice(8,12))).toBe('WAVE');
 expect(v.getUint32(24,true)).toBe(44100);
 expect(v.getUint16(22,true)).toBe(2);
 expect(v.getUint16(34,true)).toBe(16);
 expect(v.getUint32(40,true)).toBe(seconds*44100*4);
 expect(bytes.length).toBe(44+seconds*44100*4);
 let peak=0,energy=0,stereo=0;for(let i=44;i<bytes.length;i+=4){
 const l=v.getInt16(i,true),r=v.getInt16(i+2,true);peak=Math.max(peak,Math.abs(l),Math.abs(r));energy+=l*l+r*r;stereo+=Math.abs(l-r);
 }
 expect(peak).toBeGreaterThan(2000);expect(peak).toBeLessThan(32767);
 expect(Math.sqrt(energy/(seconds*44100*2))).toBeGreaterThan(200);expect(stereo).toBeGreaterThan(100000);
 expect(Math.abs(v.getInt16(bytes.length-2,true))).toBeLessThan(100);
}
describe('V3 local composer',()=>{
 const base=sanitizeRecipe({bpm:100,seconds:15,seed:27182,profile:'tech',sections:['Intro','Theme A','Build','Variation','Bridge','Climax','Outro']});
 for(const profile of ['night','space','lofi','tech'] as LocalProfile[]){
   it('produces valid stereo WAV: '+profile,()=>checkAudio(composeWav({...base,profile}),15),20000);
 }
 it('recreates a fixed seed and varies a different seed',()=>{
  const a=new Uint8Array(composeWav(base)),b=new Uint8Array(composeWav(base)),c=new Uint8Array(composeWav({...base,seed:27183}));
  expect(a.length).toEqual(b.length);
  expect(a.every((n,i)=>n===b[i])).toBe(true);
  expect(a.some((n,i)=>n!==c[i])).toBe(true);
 },30000);
 it('renders full 180 seconds',()=>checkAudio(composeWav({...base,seconds:180}),180),60000);
 it('preserves V2 fields and migrates optional local recipe',()=>{
  const old={id:'existing',title:'Midnight Drive',genre:'tech',bpm:100,duration:'3:00',structure:['intro','motif','climax','outro'],notes:'keep this',streams:50};
  const input={version:2,tracks:[old],transactions:[],settings:{},customGenres:[],releaseProjects:[],promoItems:[]};
  const v2=validateAndMigrateState(input);expect(v2.tracks[0].notes).toBe('keep this');expect(v2.tracks[0].streams).toBe(50);
  expect(trackRecipe(v2.tracks[0]).sections).toEqual(['Intro','Theme A','Climax','Outro']);
  const next=validateAndMigrateState({...input,tracks:[{...old,localRecipe:{...base,bpm:100}}]});expect(next.tracks[0].localRecipe).toEqual(base);
  expect(trackRecipe(next.tracks[0]).seed).toBe(base.seed);
 });
 it('bounds invalid recipe values and supports custom genre fallback',()=>{
  expect(sanitizeRecipe({bpm:9999,seconds:-2,seed:-1,profile:'unknown'})).toMatchObject({bpm:200,seconds:15,seed:1,profile:'night'});
  expect(trackRecipe({id:'custom',genre:'own',bpm:100,duration:'3:00',structure:['motif']})).toMatchObject({profile:'night',seconds:180,sections:['Theme A']});
 });
});
