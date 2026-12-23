import type { LocalRecipe, LocalProfile } from './localComposer.ts';

export type Instrument = 'pad'|'bass'|'keys'|'lead'|'pluck'|'bell'|'kick'|'snare'|'hat'|'shaker'|'swell';
export interface ScoreEvent { at:number; duration:number; note:number; velocity:number; instrument:Instrument; pan:number }
export interface BarPlan { index:number; section:string; phrase:number; chordDegree:number; chord:number[]; leadNotes:number[]; rhythm:number[]; instruments:Instrument[] }
export interface Arrangement { events:ScoreEvent[]; bars:BarPlan[]; root:number; beat:number; duration:number }
const profiles:Record<LocalProfile,{minor:boolean;roots:number[];pad:number;keys:number;lead:number;rhythm:number;swing:number;space:number}>={
 night:{minor:true,roots:[45,48,50,53,55],pad:.9,keys:.9,lead:.82,rhythm:.8,swing:.02,space:1},
 space:{minor:false,roots:[43,45,48,50,53],pad:1.2,keys:.55,lead:.58,rhythm:.26,swing:.015,space:1.6},
 lofi:{minor:false,roots:[45,46,48,50,53],pad:.64,keys:1.15,lead:.76,rhythm:.67,swing:.065,space:.6},
 tech:{minor:true,roots:[43,45,48,50,53],pad:.82,keys:.78,lead:1,rhythm:1,swing:.01,space:.85}
};
const sectionWeights:Record<string,number>={'Intro':8,'Theme A':21,'Build':14,'Variation':20,'Bridge':11,'Climax':18,'Outro':8};
const progressions:Record<string,number[][]>={
 'Intro':[[0,0,5,5,3,3,0,0],[0,0,2,2,5,5,4,4]],
 'Theme A':[[0,5,2,6,0,5,3,4],[0,3,5,6,2,5,3,4]],
 'Build':[[3,5,6,4,3,5,2,4],[5,3,4,6,5,3,6,4]],
 'Variation':[[2,6,0,3,2,5,6,4],[5,2,6,0,3,5,1,4]],
 'Bridge':[[3,3,1,1,5,5,4,4],[5,5,2,2,3,3,4,4]],
 'Climax':[[0,5,2,6,3,5,4,0],[0,3,5,6,2,3,4,0]],
 'Outro':[[5,3,0,0,5,4,0,0],[2,3,5,4,0,0,0,0]]
};
const densityBySection:Record<string,number>={'Intro':.35,'Theme A':.72,'Build':.84,'Variation':.83,'Bridge':.44,'Climax':1,'Outro':.39};
function rng(seed:number){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296};}
function scalePitch(root:number,scale:number[],degree:number){const oct=Math.floor(degree/7),i=((degree%7)+7)%7;return root+12*oct+scale[i];}
function nearestChord(target:number,chord:number[]):number{
 let best=target,d=99;for(const note of chord)for(let oct=-1;oct<=3;oct++){const p=note+12*oct, dist=Math.abs(p-target);if(dist<d){best=p;d=dist;}}return best;
}
function distributeSections(sections:string[],total:number):{name:string;length:number}[]{
 const selected=sections.filter(s=>progressions[s]);
 const list=selected.length?selected:['Intro','Theme A','Variation','Outro'];
 // Retain the section boundaries on full compositions; short previews compress the form.
 const use=total>=list.length?list:list.filter((_,i)=>i===0||i===list.length-1||i%2===1).slice(0,total);
 const weights=use.map(s=>sectionWeights[s]??12),sum=weights.reduce((a,b)=>a+b,0);
 const sizes=use.map((_,i)=>1+Math.floor((total-use.length)*weights[i]/sum));
 let left=total-sizes.reduce((a,b)=>a+b,0);
 const rank=weights.map((w,i)=>({i,remainder:(total-use.length)*w/sum-Math.floor((total-use.length)*w/sum)})).sort((a,b)=>b.remainder-a.remainder);
 for(let k=0;k<left;k++)sizes[rank[k%rank.length].i]++;
 return use.map((name,i)=>({name,length:sizes[i]}));
}
const rhythms=[
 [0,1.5,2.5,3.25],[.5,1,2,3.5],[0,1,2.75],[.75,2,3],[0,.75,1.5,2.5,3.5],
 [0,2.5],[.5,2.25],[0,1.75,3.25],[0,1,2,3],[.5,1.25,2.75,3.5]
];
/**
 * Build a deterministic, phrase-level arrangement. Modifies actual chord, rhythm, counterpoint,
 * instrumentation and articulation across sections rather than merely changing oscillator loudness.
 * Events use musical beats; seconds conversion is left to the renderer.
 */
export function planArrangement(r:LocalRecipe):Arrangement{
 const p=profiles[r.profile]||profiles.night;
 const beat=60/r.bpm,durationBeats=r.seconds/beat,total=Math.ceil(durationBeats/4),random=rng(r.seed);
 const root=p.roots[Math.floor(random()*p.roots.length)];
 const scale=p.minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11];
 const cinematic=r.arrangement==='cinematic';
 // Two related but distinct eight-note melodic cells with a seeded contour/response.
 const shift=Math.floor(random()*3)-1;
 const cellA=[0,2,4,3,2,0,1,-1].map((x,i)=>x+shift+(i===3&&random()>.5?1:0));
 const cellB=[4,3,1,2,0,-1,2,5].map((x,i)=>x-shift+(i===5&&random()>.5?1:0));
 const events:ScoreEvent[]=[],bars:BarPlan[]=[];
 const form=distributeSections(r.sections,total);
 let cursor=0;
 let globalPhrase=0;
 function add(at:number,length:number,note:number,v:number,instrument:Instrument,pan=0,human=true){
  // Subtle seed-controlled performance humanization; never shift a note outside the track.
  const offset=human?(random()-.5)*.024/beat:0;
  const pos=Math.max(0,at+offset);
  if(pos>=durationBeats||length<=0)return;
  const vel=v*(human?.91+random()*.18:1);
  events.push({at:pos,duration:Math.min(length,durationBeats-pos),note,velocity:vel,instrument,pan});
 }
 for(let sectionIndex=0;sectionIndex<form.length;sectionIndex++){
  const {name,length}=form[sectionIndex];
  const options=progressions[name]||progressions['Theme A'];
  const density=densityBySection[name]||.7;
  for(let j=0;j<length;j++,cursor++){
   const phrase=Math.floor(j/8),pbar=j%8,at=cursor*4;
   // Alternate the harmonic route every 8 bars; changing sections uses different functional routes.
   const prog=options[(phrase+(r.seed%2))%options.length];
   let degree=prog[pbar];
   if(name==='Outro'&&j>=length-2)degree=0;
   else if(j===length-1&&name!=='Intro'&&name!=='Outro')degree=4;
   // Introduce occasional dominant/relative chord inversions and sevenths.
   const chord=[0,2,4,6].map(step=>scalePitch(root,scale,degree+step));
   const chordRoot=chord[0];
   const intensity=density*(cinematic?1.06:.9)*(name==='Build'?(.74+.32*(j+1)/length):1);
   const before=events.length;
   const padPan=[-.64,-.24,.27,.64];
   chord.forEach((note,k)=>{if(name!=='Bridge'||k!==3)add(at,3.9,note+12,.048*p.pad*intensity,'pad',padPan[k],false);});
   // Sparse intro/bridge, active verse groove and syncopated climax bass.
   const bassSlots=name==='Intro'||name==='Outro'?[0]:name==='Bridge'?[0,2.75]:name==='Climax'?[0,.75,1.5,2.5,3.25]:pbar%4===3?[0,1.75,3.25]:[0,2,3.5];
   if(name!=='Intro'||j>0)bassSlots.forEach((t,k)=>add(at+t,Math.min(1.45,(bassSlots[k+1]??4)-t-.07),k===bassSlots.length-1&&pbar%4===3?chord[2]-12:chordRoot-12,.145*intensity,'bass',0));
   // Theme A / B dialogue rather than replaying the same short motif each bar.
   const sparse=name==='Intro'||name==='Bridge'||name==='Outro'||r.profile==='space';
   const rid=sparse?(pbar%3===0?5:6):((pbar+phrase+sectionIndex*2)%5===4?9:(pbar+sectionIndex+phrase)%5);
   const pattern=rhythms[rid];
   const cell=name==='Variation'||name==='Bridge'?cellB:name==='Climax'&&pbar>=4?cellB:cellA;
   const transpose=name==='Variation'?2:name==='Climax'&&pbar>=4?4:name==='Outro'?-2:0;
   const leadNotes:number[]=[];
   const rhythm:number[]=[];
   if(!(name==='Intro'&&j===0)){
    for(let k=0;k<pattern.length;k++){
     const t=pattern[k];
     if(sparse&&k>1)continue;
     // Stable hook contour, varied phrase endings, chord tones on strong beats.
     const pos=(pbar*2+k+(phrase%2)*2)%cell.length;
     let target=scalePitch(root+24,scale,cell[pos]+transpose+(pbar===7?-1:0));
     if(t===0||k===pattern.length-1)target=nearestChord(target,chord);
     if(name==='Outro'&&j===length-1)target=nearestChord(root+24,chord);
     // Deliberate pauses leave space for the answering instrument.
     if(name==='Variation'&&pbar===5&&k===1)continue;
     const next=pattern[k+1]??4;
     const dur=Math.min(next-t-.04,sparse?1.65:(pbar%2?.78:1.08));
     const tone:Instrument=name==='Bridge'||r.profile==='lofi'?'keys':name==='Intro'||name==='Outro'?'bell':'lead';
     add(at+t,dur,target,.13*p.lead*intensity,tone,pbar%2?.18:-.18);
     leadNotes.push(target);rhythm.push(t);
    }
   }
   // Piano voicing or plucked arpeggio becomes prominent in different parts of the form.
   const keysOn=name==='Intro'||name==='Theme A'||name==='Bridge'||(name==='Variation'&&pbar<4)||r.profile==='lofi';
   if(keysOn){
    const slots=sparse?[1,3]:pbar%4===3?[.5,1.75,3.5]:[.5,1.5,2.75];
    slots.forEach((t,k)=>add(at+t,r.profile==='lofi'?1.2:.81,chord[(k+pbar)%4]+12,.064*p.keys*intensity,'keys',-.36));
   }
   const arpOn=name==='Build'||name==='Climax'||(name==='Variation'&&pbar>=3)||(name==='Theme A'&&pbar>=4&&cinematic);
   if(arpOn){
    const step=r.profile==='space'?1:.5;
    const order=pbar%2?[0,2,1,3]:[0,1,3,2];
    for(let t=0,k=0;t<4;t+=step,k++){
     if(pbar===7&&t>=3.5)continue;
     add(at+t+((k%2)*p.swing),step*.88,chord[order[k%4]]+24,.039*p.keys*intensity,'pluck',.43);
    }
   }
   // Answering phrase: a second timbre introduces a new line, but leaves rests.
   if((name==='Variation'||name==='Climax'||(name==='Theme A'&&pbar>=4))&&pbar%2===1){
    [1.25,3].forEach((t,k)=>add(at+t,.8,chord[(pbar+k+1)%4]+24,.058*p.lead*intensity,'bell',.5));
   }
   const percussionOn=name!=='Intro'&&name!=='Outro'&&(name!=='Bridge'||j>=length-2);
   if(percussionOn){
    const groove=name==='Climax'?[0,1.5,2,3.25]:pbar%4===3?[0,1.75,2.5]:[0,2.5];
    groove.forEach(t=>add(at+t,.22,36,.24*p.rhythm*intensity,'kick',0));
    const snareSlots=name==='Bridge'?[2]:[1,3];
    snareSlots.forEach(t=>add(at+t,.18,38,.10*p.rhythm*intensity,'snare',.08));
    const hatStep=r.profile==='space'?1:.5;
    for(let t=0,k=0;t<4;t+=hatStep,k++){
      if(name==='Bridge'&&k%2===1)continue;
      add(at+t+((k%2)*p.swing),k%4===3?.095:.053,42,(k%2?.032:.047)*p.rhythm*intensity,'hat',.32);
    }
    if(name==='Build'||name==='Climax'||pbar%4===3)add(at+3.25,.12,44,.045*p.rhythm*intensity,'shaker',-.45);
   }
   // Section endings are transitions: fills and swells instead of abrupt changes.
   if((j===length-1&&sectionIndex<form.length-1)||(pbar===7&&name!=='Outro')){
    if(name!=='Intro'&&r.profile!=='space')for(let k=0;k<4;k++)add(at+3+k*.25,.09,38,.042*(k+1)/4*p.rhythm,'snare',k%2?.18:-.18);
    add(at+2.7,1.3,0,.032*p.space,'swell',0,false);
   }
   const barEvents=events.slice(before);
   bars.push({index:cursor,section:name,phrase:globalPhrase+phrase,chordDegree:degree,chord,leadNotes,rhythm,instruments:[...new Set(barEvents.map(e=>e.instrument))]});
  }
  globalPhrase+=Math.ceil(length/8);
 }
 return {events,bars,root,beat,duration:r.seconds};
}
