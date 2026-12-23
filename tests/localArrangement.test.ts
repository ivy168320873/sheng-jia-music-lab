import {describe,it,expect} from 'vitest';
import {planArrangement} from '../src/core/localArrangement';
import {composeWav,sanitizeRecipe} from '../src/core/localComposer';
import {validateAndMigrateState} from '../src/core/storage';
const base=sanitizeRecipe({seconds:180,bpm:100,seed:27182,profile:'tech',arrangement:'evolving',sections:['Intro','Theme A','Build','Variation','Bridge','Climax','Outro']});
describe('V3.1 evolving composition',()=>{
 it('uses multiple full song sections with distinct harmonic paths and instrumental layers',()=>{
  const plan=planArrangement(base);
  const sections=[...new Set(plan.bars.map(b=>b.section))];
  expect(sections).toEqual(base.sections);
  const A=plan.bars.filter(x=>x.section==='Theme A');
  const B=plan.bars.filter(x=>x.section==='Variation');
  expect(A.length).toBeGreaterThan(8);
  expect(B.length).toBeGreaterThan(8);
  expect(A.slice(0,8).map(x=>x.chordDegree)).not.toEqual(B.slice(0,8).map(x=>x.chordDegree));
  expect(A.slice(0,4).map(x=>x.leadNotes)).not.toEqual(A.slice(4,8).map(x=>x.leadNotes));
  const fingerprints=new Set(plan.bars.map(b=>JSON.stringify([b.chordDegree,b.leadNotes,b.rhythm,b.instruments])));
  expect(fingerprints.size/plan.bars.length).toBeGreaterThan(.60);
  expect(plan.bars.filter(b=>b.section==='Climax').some(b=>b.instruments.includes('pluck')&&b.instruments.includes('kick'))).toBe(true);
  expect(plan.bars.filter(b=>b.section==='Intro').every(b=>!b.instruments.includes('kick'))).toBe(true);
  expect(plan.bars.at(-1)?.chordDegree).toBe(0);
 });
 it('creates repeatable arrangement with seed and distinct variation modes',()=>{
  const a=planArrangement(base),b=planArrangement(base),c=planArrangement({...base,seed:27183}),d=planArrangement({...base,arrangement:'cinematic'});
  expect(a).toEqual(b);expect(a.events).not.toEqual(c.events);expect(a.events).not.toEqual(d.events);
  expect(a.events.every(e=>e.at>=0&&e.at+e.duration<=base.seconds/a.beat+.000001&&e.velocity>0)).toBe(true);
 });
 it('respects selected sections and short preview duration',()=>{
  const score=planArrangement({...base,seconds:15,sections:['Theme A','Variation','Outro']});
  expect(score.bars.map(b=>b.section)).not.toContain('Climax');expect(score.bars.length).toBe(Math.ceil(15/(score.beat*4)));
  expect(score.events.length).toBeGreaterThan(0);
 });
 it('keeps classic engine selectable and independent of evolving synthesis',()=>{
  const classic=new Uint8Array(composeWav({...base,seconds:15,arrangement:'classic'}));
  const evolving=new Uint8Array(composeWav({...base,seconds:15,arrangement:'evolving'}));
  expect(classic.length).toBe(evolving.length);
  expect(classic.some((v,i)=>v!==evolving[i])).toBe(true);
 },20000);
 it('preserves local arrangement mode when importing old-compatible backups',()=>{
  const stored={version:2,tracks:[{id:'1',title:'Track',genre:'tech',bpm:100,duration:'3:00',structure:['motif','variation'],localRecipe:{...base,arrangement:'classic'}}],transactions:[],settings:{}};
  expect(validateAndMigrateState(stored).tracks[0].localRecipe?.arrangement).toBe('classic');
  expect(sanitizeRecipe({...base,arrangement:'invalid'}).arrangement).toBe('evolving');
 });
});
