import type { LocalRecipe } from './localComposer.ts';
import { planArrangement } from './localArrangement.ts';
import type { ScoreEvent } from './localArrangement.ts';

const SR=44100;
const TAU=2*Math.PI;
const frequency=(m:number)=>440*Math.pow(2,(m-69)/12);
function encodeWav(left:Float32Array,right:Float32Array,peak:number):ArrayBuffer{
 const n=left.length,wav=new ArrayBuffer(44+n*4),v=new DataView(wav);
 const str=(i:number,s:string)=>{for(let k=0;k<s.length;k++)v.setUint8(i+k,s.charCodeAt(k));};
 str(0,'RIFF');v.setUint32(4,36+n*4,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,SR,true);v.setUint32(28,SR*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*4,true);
 const gain=peak>0?.88/peak:1;
 for(let i=0;i<n;i++){v.setInt16(44+i*4,Math.round(left[i]*gain*32767),true);v.setInt16(46+i*4,Math.round(right[i]*gain*32767),true);}
 return wav;
}
/** Render an original symbolic arrangement from oscillators and synthetic percussion only. */
export function renderEvolvingWav(r:LocalRecipe,onProgress:(percent:number)=>void=()=>{}):ArrayBuffer{
 const score=planArrangement(r),n=Math.floor(r.seconds*SR),L=new Float32Array(n),R=new Float32Array(n);
 let seed=(r.seed^0x9e3779b9)>>>0;
 const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;};
 function renderEvent(e:ScoreEvent){
  const start=Math.max(0,Math.round(e.at*score.beat*SR));
  const drum=['kick','snare','hat','shaker','swell'].includes(e.instrument);
  const maxSeconds=e.instrument==='swell'?e.duration*score.beat:drum?e.duration:e.duration*score.beat;
  const count=Math.min(n-start,Math.max(0,Math.floor(maxSeconds*SR)));if(count<=0)return;
  const step=TAU*frequency(e.note)/SR;const gainL=Math.sqrt((1-e.pan)/2)*e.velocity,gainR=Math.sqrt((1+e.pan)/2)*e.velocity;
  let smooth=0;
  const isPad=e.instrument==='pad',isBass=e.instrument==='bass',isKeys=e.instrument==='keys',isBell=e.instrument==='bell',isPluck=e.instrument==='pluck';
  const attack=Math.min(count*.3,SR*(isPad?.28:isBass?.018:e.instrument==='lead'?.04:.007));
  const release=Math.min(count*.42,SR*(isPad?.46:isKeys?.23:.11));
  for(let j=0;j<count;j++){
   const t=j/SR,p=j*step,env=Math.min(1,j/Math.max(1,attack),(count-j)/Math.max(1,release));let x=0;
   switch(e.instrument){
    case 'kick':x=Math.sin(TAU*(46*t+58*(1-Math.exp(-t*32))/32))*Math.exp(-t*23);break;
    case 'snare':{const z=noise();smooth=.86*smooth+.14*z;x=((z-smooth)*.8+.28*Math.sin(TAU*175*t))*Math.exp(-t*27);break;}
    case 'hat':case 'shaker':{const z=noise();smooth=.82*smooth+.18*z;x=(z-smooth)*Math.exp(-t*(e.instrument==='hat'?65:28));break;}
    case 'swell':{const z=noise();smooth=.94*smooth+.06*z;const a=j/count;x=(z-smooth)*Math.sin(Math.PI*a)*a;break;}
    default:
     if(isPad)x=(.56*Math.sin(p)+.24*Math.sin(p*1.003+.45)+.12*Math.sin(p*2+.3*Math.sin(t*2.3)))*(.93+.07*Math.sin(t*3.2));
     else if(isBass)x=(.83*Math.sin(p)+.17*Math.sin(p*2)*Math.exp(-t*4))*(.87+.13*Math.exp(-t*3));
     else if(isKeys)x=(.69*Math.sin(p)+.21*Math.sin(p*2.001)+.08*Math.sin(p*3.01))*Math.exp(-t*(r.profile==='lofi'?2.7:2.1));
     else if(isBell)x=(.62*Math.sin(p)+.20*Math.sin(p*2.01)+.08*Math.sin(p*3.82))*Math.exp(-t*4);
     else if(isPluck)x=(.68*Math.sin(p)+.19*Math.sin(p*2)+.12*Math.sin(p*3))*Math.exp(-t*6);
     else {const vibrato=.16*Math.sin(t*TAU*4.8)*Math.min(1,t*5);x=(.67*Math.sin(p+vibrato)+.19*Math.sin(p*2+vibrato)+.06*Math.sin(p*3))*Math.exp(-t*.48);}
     x*=env;break;
   }
   if(drum&&e.instrument!=='swell')x*=Math.min(1,j/40,(count-j)/55);
   L[start+j]+=x*gainL;R[start+j]+=x*gainR;
  }
 }
 const count=score.events.length;
 score.events.forEach((e,i)=>{renderEvent(e);if(i%36===0)onProgress(Math.round(i/Math.max(1,count)*84));});
 let peak=0;
 const d1=Math.floor(SR*score.beat*.75),d2=Math.floor(SR*score.beat*1.25),wet=r.profile==='space'?.22:.12;
 for(let i=0;i<n;i++){
  const a=i>=d1?R[i-d1]:0,b=i>=d2?L[i-d2]:0;
  const x=L[i]+wet*a,y=R[i]+wet*b;
  const f=Math.min(1,i/(SR*.28),(n-i)/(SR*2.1));
  L[i]=x/(1+.12*Math.abs(x))*f;R[i]=y/(1+.12*Math.abs(y))*f;peak=Math.max(peak,Math.abs(L[i]),Math.abs(R[i]));
 }
 onProgress(94);return encodeWav(L,R,peak);
}
