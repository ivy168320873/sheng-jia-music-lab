import { renderEvolvingWav } from './evolvingRenderer.ts';
export type LocalProfile = 'night' | 'space' | 'lofi' | 'tech';
export type ArrangementMode = 'evolving' | 'cinematic' | 'classic';
export interface LocalRecipe { arrangement?: ArrangementMode; bpm: number; seconds: number; seed: number; sections: string[]; profile: LocalProfile }
const labels: Record<string,string> = { intro:'Intro',motif:'Theme A',build:'Build',variation:'Variation',bridge:'Bridge',climax:'Climax',outro:'Outro' };
export function localSeed(id: string): number {
  let h=2166136261; for(const c of id) h=Math.imul(h^c.charCodeAt(0),16777619);
  return (h>>>1)||1;
}
export function trackRecipe(track: {id:string;genre:string;bpm:number;duration:string;structure:string[];localRecipe?:LocalRecipe}): LocalRecipe {
  const old=track.localRecipe;
  const m=/^(\d{1,2}):(\d{2})$/.exec(track.duration);
  const preferred = ['night','space','lofi','tech'].includes(track.genre) ? track.genre as LocalProfile : 'night';
  const secs=m?Number(m[1])*60+Number(m[2]):180;
  return sanitizeRecipe({bpm:track.bpm, seconds:secs, seed:old?.seed||localSeed(track.id), profile:old?.profile||preferred, sections:track.structure.map(x=>labels[x]||x), arrangement:old?.arrangement||'evolving'});
}
export function sanitizeRecipe(r: unknown): LocalRecipe {
  const x=(r&&typeof r==='object'?r:{}) as Partial<LocalRecipe>;
  const bound=(v: unknown, fallback:number, lo:number, hi:number)=>Math.max(lo,Math.min(hi,Math.round(Number(v)||fallback)));
  const sections=Array.isArray(x.sections)?x.sections.filter(y=>Object.values(labels).includes(y)).slice(0,7):[];
  return {arrangement:x.arrangement==='classic'||x.arrangement==='cinematic'?x.arrangement:'evolving',bpm:bound(x.bpm,88,40,200),seconds:bound(x.seconds,180,15,300),seed:bound(x.seed,1,1,2147483647),profile:['night','space','lofi','tech'].includes(String(x.profile))?x.profile!:'night',sections:sections.length?sections:['Intro','Theme A','Build','Variation','Outro']};
}
/** Pure, seeded local procedural composition. No external samples or services. */
export function composeWav(recipe: LocalRecipe, onProgress: (percent:number)=>void=()=>{}): ArrayBuffer {
 const r=sanitizeRecipe(recipe);
 if(r.arrangement!=='classic')return renderEvolvingWav(r,onProgress);
 const genre=r.profile;
 const sr=44100,n=Math.floor(r.seconds*sr),L=new Float32Array(n),R=new Float32Array(n),TAU=2*Math.PI;
 let seed=r.seed>>>0;function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const beat=60/r.bpm, bar=beat*4, total=Math.ceil(r.seconds/bar);
 const profiles={night:[0.8,0.7,0.8,0.65],space:[0.5,1.0,0.3,0.16],lofi:[1,0.56,0.65,0.35],tech:[0.82,0.83,0.9,0.8]};
 const [mel,pad,bass,drums]=profiles[genre]||profiles.night;
 const root=[45,48,50,53,55][Math.floor(rand()*5)];
 const scale=[0,2,3,5,7,8,10],chords=[[0,3,7,10],[8,12,15,19],[3,7,10,14],[10,14,17,21]];
 const chordOrder=rand()<.5?[0,1,2,3]:[0,2,1,3];
 const hz=(m:number)=>440*Math.pow(2,(m-69)/12);
 function voice(time:number,dur:number,note:number,amp:number,kind:string,pan=0){
  const start=Math.max(0,Math.floor(time*sr)),count=Math.min(n-start,Math.floor(dur*sr));
  if(count<=0)return;
  const F=hz(note),step=TAU*F/sr,lg=Math.sqrt((1-pan)/2),rg=Math.sqrt((1+pan)/2);
  const envA=kind==='pad'?0.25:kind==='bass'?0.018:0.009,envR=kind==='pad'?0.5:0.12;
  const attack=Math.min(Math.floor(envA*sr),Math.floor(count/3)),release=Math.min(Math.floor(envR*sr),Math.floor(count/3));
  for(let j=0;j<count;j++){
   const t=j/sr,p=j*step,env=Math.min(1,j/Math.max(1,attack),(count-j)/Math.max(1,release));
   let x;if(kind==='pad')x=.64*Math.sin(p)+.22*Math.sin(p*1.003+0.5)+.10*Math.sin(p*2+.4*Math.sin(t*2));
   else if(kind==='bass')x=.84*Math.sin(p)+.15*Math.sin(2*p)*Math.exp(-t*4);
   else x=(.62*Math.sin(p)+.25*Math.sin(p*2)+.09*Math.sin(p*3.002))*Math.exp(-t*(genre==='lofi'?3.3:1.8));
   x*=env*amp;L[start+j]+=x*lg;R[start+j]+=x*rg;
  }
 }
 function drum(time:number,type:string,amp:number){
  const len=type==='kick'?.2:type==='snare'?.17:.07,start=Math.floor(time*sr),count=Math.min(n-start,Math.floor(len*sr));let smooth=0;
  const pan=type==='hat'?.25:0;
  for(let j=0;j<count;j++){const t=j/sr;let x;
   if(type==='kick')x=Math.sin(TAU*(43*t+55*(1-Math.exp(-t*30))/30))*Math.exp(-t*22);
   else {const noise=rand()*2-1;smooth=.87*smooth+.13*noise;x=(noise-smooth)*(type==='hat'?.8:1)*Math.exp(-t*(type==='hat'?60:25));if(type==='snare')x+=.27*Math.sin(TAU*160*t)*Math.exp(-t*30)}
   x*=amp*Math.min(1,j/45);L[start+j]+=x*(.7-pan*.2);R[start+j]+=x*(.7+pan*.2);
  }
 }
 const motif=Array.from({length:8},(_,i)=>i===0?0:Math.floor(rand()*scale.length));
 for(let b=0;b<total;b++){
  const sec=r.sections[Math.min(r.sections.length-1,Math.floor(b*r.sections.length/total))], power=({'Intro':.36,'Theme A':.72,'Build':.86,'Variation':.8,'Bridge':.4,'Climax':1,'Outro':.28})[sec]||.7;
  const time=b*bar, chord=chords[chordOrder[b%4]], outro=sec==='Outro'&&b===total-1;
  const c=outro?chords[0]:chord;
  c.forEach((v,i)=>voice(time,bar*.97,root+12+v,.05*pad*power,'pad',[-.65,-.23,.23,.65][i]));
  if(sec!=='Intro'||b>0)for(let k=0;k<4;k++)if(k===0||k===2||sec==='Climax')voice(time+k*beat,beat*.85,root+c[0]-12,.17*bass*power,'bass',0);
  const spacing=genre==='space'?4:genre==='lofi'?2:1;
  for(let k=0;k<8;k+=spacing){
   if((sec==='Intro'||sec==='Bridge'||sec==='Outro')&&k%4!==0)continue;
   const idx=(k+(sec==='Variation'?2:0)+(b%4===3?1:0))%motif.length;
   let v=scale[motif[idx]]+12; if(k%4===0)v=c[(k/4+b)%c.length]+12;
   if(sec==='Climax'&&k%4===2)v+=12;
   voice(time+k*beat/2,beat*(genre==='space'?2:1.15),root+12+v,.12*mel*power,'lead',k%2?.35:-.35);
  }
  if(!['Intro','Bridge','Outro'].includes(sec)||b%2===0){for(let k=0;k<4;k++){if(k===0||k===2||sec==='Climax')drum(time+k*beat,'kick',.22*drums*power);if(k%2===1)drum(time+k*beat,'snare',.09*drums*power);if(genre!=='space')for(let h=0;h<2;h++)drum(time+(k+h*.5)*beat,'hat',.04*drums*power)}}
  if(b%3===0)onProgress(Math.round(b/total*84));
 }
 const delay=Math.round(sr*.267);let peak=0;
 for(let i=0;i<n;i++){if(i>=delay){const a=L[i-delay],b=R[i-delay];L[i]+=.17*b;R[i]+=.17*a}const f=Math.min(1,i/(sr*.3),(n-i)/(sr*2.2));L[i]*=f;R[i]*=f;peak=Math.max(peak,Math.abs(L[i]),Math.abs(R[i]));}
 const wav=new ArrayBuffer(44+n*4),v=new DataView(wav);const str=(i:number,s:string)=>{for(let k=0;k<s.length;k++)v.setUint8(i+k,s.charCodeAt(k))};str(0,'RIFF');v.setUint32(4,36+n*4,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,sr,true);v.setUint32(28,sr*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*4,true);
 const gain=peak>0?.89/peak:1;
 for(let i=0;i<n;i++){v.setInt16(44+i*4,Math.round(L[i]*gain*32767),true);v.setInt16(46+i*4,Math.round(R[i]*gain*32767),true)}
 return wav;
}
