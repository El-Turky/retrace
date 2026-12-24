/* Retrace · demo — procedurally generated sample photos */
import { $, $$, clamp, RM, frame, esc, pct, fmtB, store, mulberry, toast, cv, ctx, draw, pix, gray, blur, corr, sub, mul, sobel, HOT, COOL, ramp, mapImg, fft1, power2, radial, grayCanvas } from './util.js';

/* ================= sample set (generated) ================= */
function grain(c,amt,seed){const x=ctx(c),id=x.getImageData(0,0,c.width,c.height),d=id.data,r=mulberry(seed);for(let i=0;i<d.length;i+=4){const n=(r()+r()+r()-1.5)*amt,l=(r()-.5)*amt*.5;d[i]+=n+l;d[i+1]+=n;d[i+2]+=n-l}x.putImageData(id,0,0);return c}
function mkLand(){const W=1200,H=800,c=cv(W,H),x=ctx(c),r=mulberry(5);const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'#2d4f86');g.addColorStop(.45,'#e9a074');g.addColorStop(.62,'#f6d29a');g.addColorStop(1,'#3b3a46');x.fillStyle=g;x.fillRect(0,0,W,H);
  const sg=x.createRadialGradient(820,420,10,820,420,180);sg.addColorStop(0,'rgba(255,245,210,1)');sg.addColorStop(.25,'rgba(255,220,150,.7)');sg.addColorStop(1,'rgba(255,200,120,0)');x.fillStyle=sg;x.fillRect(0,0,W,H);
  for(let k=0;k<18;k++){x.fillStyle=`rgba(255,${200+r()*40|0},${170+r()*50|0},${.25+r()*.3})`;x.beginPath();x.ellipse(r()*W,60+r()*250,60+r()*140,6+r()*12,0,0,7);x.fill()}
  const ridge=(base,amp,col,ph)=>{x.fillStyle=col;x.beginPath();x.moveTo(0,H);for(let X=0;X<=W;X+=4){const y=base-Math.abs(Math.sin(X*.004+ph))*amp-Math.sin(X*.017+ph*2)*amp*.25-Math.sin(X*.051+ph)*amp*.07;x.lineTo(X,y)}x.lineTo(W,H);x.fill()};
  ridge(470,170,'#8a6f86',1);ridge(540,140,'#5d4b66',2.2);ridge(610,110,'#3a3146',3.1);
  x.fillStyle='#4f6f86';x.fillRect(0,640,W,160);for(let k=0;k<70;k++){x.fillStyle=`rgba(255,220,170,${r()*.5})`;x.fillRect(r()*W,645+r()*150,20+r()*90,1.5)}
  for(let k=0;k<55;k++){const tx=r()*W,ty=600+r()*60,th=30+r()*60;x.fillStyle='#1d1a24';x.beginPath();x.moveTo(tx,ty-th);x.lineTo(tx-th*.22,ty);x.lineTo(tx+th*.22,ty);x.fill()}
  x.fillStyle='#e8e4dc';x.fillRect(250,560,26,50);x.fillStyle='#1d1a24';x.fillRect(244,552,38,10);
  return grain(c,22,7)}
function mkCity(){const W=900,H=1200,c=cv(W,H),x=ctx(c),r=mulberry(9);const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'#141b33');g.addColorStop(.55,'#6b3a5a');g.addColorStop(1,'#e07a4a');x.fillStyle=g;x.fillRect(0,0,W,H);
  for(let k=0;k<120;k++){x.fillStyle=`rgba(255,255,255,${r()*.8})`;x.fillRect(r()*W,r()*500,1.5,1.5)}
  let X=-20;while(X<W){const bw=70+r()*120,bh=300+r()*650;x.fillStyle=`hsl(${230+r()*30},${15+r()*15}%,${8+r()*10}%)`;x.fillRect(X,H-bh,bw,bh);
    for(let wy=H-bh+20;wy<H-30;wy+=26)for(let wx=X+10;wx<X+bw-14;wx+=18)if(r()>.45){x.fillStyle=`rgba(255,${190+r()*50|0},${110+r()*60|0},${.5+r()*.5})`;x.fillRect(wx,wy,9,13)}X+=bw+4}
  x.fillStyle='#0c0d12';x.fillRect(0,H-90,W,90);for(let k=0;k<9;k++){const lx=40+k*105;x.fillStyle='#22242c';x.fillRect(lx,H-200,5,120);const lg=x.createRadialGradient(lx+2,H-205,2,lx+2,H-205,40);lg.addColorStop(0,'rgba(255,230,170,1)');lg.addColorStop(1,'rgba(255,200,120,0)');x.fillStyle=lg;x.fillRect(lx-40,H-245,84,84)}
  return grain(c,26,13)}
function mkFlower(){const W=1000,H=1000,c=cv(W,H),x=ctx(c),r=mulberry(21);x.fillStyle='#2f4a2a';x.fillRect(0,0,W,H);x.filter='blur(30px)';
  for(let k=0;k<40;k++){x.fillStyle=`hsla(${70+r()*60},${40+r()*30}%,${20+r()*40}%,.8)`;x.beginPath();x.arc(r()*W,r()*H,40+r()*120,0,7);x.fill()}x.filter='none';
  for(let k=0;k<1400;k++){x.strokeStyle=`hsla(${80+r()*40},45%,${25+r()*35}%,.5)`;x.lineWidth=1;x.beginPath();const sx=r()*W,sy=r()*H;x.moveTo(sx,sy);x.lineTo(sx+(r()-.5)*30,sy-10-r()*40);x.stroke()}
  const fl=(cx,cy,R,hue)=>{for(let p=0;p<14;p++){const a=p/14*Math.PI*2;x.save();x.translate(cx,cy);x.rotate(a);const pg=x.createLinearGradient(0,0,R,0);pg.addColorStop(0,`hsl(${hue},80%,45%)`);pg.addColorStop(1,`hsl(${hue+15},90%,75%)`);x.fillStyle=pg;x.beginPath();x.ellipse(R*.55,0,R*.5,R*.16,0,0,7);x.fill();
      x.strokeStyle='rgba(0,0,0,.18)';for(let v=0;v<5;v++){x.beginPath();x.moveTo(R*.12,0);x.lineTo(R*.95,(v-2)*R*.05);x.stroke()}x.restore()}
    x.fillStyle='#4a2a10';x.beginPath();x.arc(cx,cy,R*.2,0,7);x.fill();for(let s=0;s<160;s++){const a=r()*7,d=r()*R*.19;x.fillStyle=`hsl(40,90%,${30+r()*40}%)`;x.fillRect(cx+Math.cos(a)*d,cy+Math.sin(a)*d,2.5,2.5)}};
  fl(420,430,230,330);fl(760,700,150,20);fl(200,800,110,300);
  return grain(c,20,29)}
export { grain, mkLand, mkCity, mkFlower };
