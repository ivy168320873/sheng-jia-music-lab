import type { LocalRecipe } from './localComposer';
export function coverArt(canvas: HTMLCanvasElement, title:string, r:LocalRecipe, video=false){
 const c=canvas.getContext('2d');if(!c)throw new Error('Canvas 無法使用');const w=canvas.width,h=canvas.height;let seed=r.seed>>>0;
 const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const hues={night:[214,184],space:[255,292],lofi:[26,340],tech:[166,205]},[hue,hue2]=hues[r.profile]||hues.night;
 const gradient=c.createLinearGradient(0,0,w,h);gradient.addColorStop(0,'#09111e');gradient.addColorStop(.55,'hsl('+hue+' 45% 19%)');gradient.addColorStop(1,'#080d15');c.fillStyle=gradient;c.fillRect(0,0,w,h);
 const cx=w*.5,cy=h*.43,R=Math.min(w,h)*.31;
 const glow=c.createRadialGradient(cx,cy,0,cx,cy,R*1.4);glow.addColorStop(0,'hsla('+hue+' 88% 65% / .38)');glow.addColorStop(1,'transparent');c.fillStyle=glow;c.fillRect(0,0,w,h);
 c.save();c.translate(cx,cy);c.rotate(-.22+rng()*.44);
 for(let i=0;i<32;i++){const a=i/32*Math.PI*2,rad=R*(.42+rng()*.58),ex=rad*Math.cos(a),ey=rad*Math.sin(a);c.strokeStyle='hsla('+hue2+' 76% 78% / '+(.07+rng()*.28)+')';c.lineWidth=Math.max(1,w*.0012);c.beginPath();c.ellipse(0,0,rad,rad*.48,a,0,Math.PI*2);c.stroke();c.fillStyle='hsla('+hue+' 86% 83% / .43)';c.beginPath();c.arc(ex,ey,Math.max(1,w*.002),0,Math.PI*2);c.fill()}c.restore();
 c.fillStyle='#e9f2f8';c.textAlign='center';let size=Math.min(w*.081,h*.10);c.font='600 '+size+'px system-ui';while(c.measureText(title).width>w*.85&&size>12){size*=.92;c.font='600 '+size+'px system-ui'}c.fillText(title,cx,h*.77,w*.85);c.fillStyle='#a4b7c9';c.font='500 '+(Math.min(w,h)*.023)+'px system-ui';c.fillText('SHENG JIA MUSIC LAB',cx,h*.85);if(video){c.fillText('INSTRUMENTAL  /  '+r.bpm+' BPM',cx,h*.91)}
}
