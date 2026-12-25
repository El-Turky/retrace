/* Retrace · demo — procedurally generated sample photos */
import { $, $$, clamp, RM, frame, esc, pct, fmtB, store, mulberry, toast, cv, ctx, draw, pix, gray, blur, corr, sub, mul, sobel, HOT, COOL, ramp, mapImg, fft1, power2, radial, grayCanvas } from './util.js?v=11';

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
function logoNova(x,cx,cy,R,col){x.save();x.fillStyle=col;x.beginPath();x.arc(cx,cy,R,0,7);x.fill();x.fillStyle='#fff8ec';x.beginPath();x.arc(cx,cy,R*.78,0,7);x.fill();x.fillStyle=col;
  x.beginPath();x.moveTo(cx,cy-R*.55);for(let k=1;k<10;k++){const a=-Math.PI/2+k*Math.PI/5,rr=k%2?R*.24:R*.55;x.lineTo(cx+Math.cos(a)*rr,cy+Math.sin(a)*rr)}x.fill();x.restore()}
function mkShop(){const W=1200,H=900,c=cv(W,H),x=ctx(c),r=mulberry(41);
  x.fillStyle='#b9764f';x.fillRect(0,0,W,H);
  for(let y=0;y<H;y+=24)for(let X=(y/24%2)*30-30;X<W;X+=60){x.fillStyle=`hsl(${16+r()*10},${38+r()*12}%,${38+r()*12}%)`;x.fillRect(X+2,y+2,56,20)}
  x.fillStyle='#1f3b34';x.fillRect(150,110,900,170);x.fillStyle='#e9c46a';x.fillRect(150,270,900,8);
  logoNova(x,290,195,62,'#e76f51');x.fillStyle='#f4efe3';x.font='800 92px Syne,Arial,sans-serif';x.fillText('NOVA',380,228);x.font='600 34px Inter,Arial,sans-serif';x.fillStyle='#e9c46a';x.fillText('COFFEE ROASTERS',700,222);
  for(let k=0;k<12;k++){x.fillStyle=k%2?'#f4efe3':'#2a9d8f';x.beginPath();x.moveTo(150+k*75,300);x.lineTo(225+k*75,300);x.lineTo(232+k*75,390);x.lineTo(143+k*75,390);x.fill()}
  logoNova(x,600,345,30,'#e76f51');
  x.fillStyle='#2b2d31';x.fillRect(170,420,560,420);const gl=x.createLinearGradient(170,420,730,840);gl.addColorStop(0,'#6f8fa3');gl.addColorStop(.5,'#2e4452');gl.addColorStop(1,'#1b2730');x.fillStyle=gl;x.fillRect(185,435,530,390);
  x.fillStyle='rgba(255,255,255,.18)';x.beginPath();x.moveTo(250,435);x.lineTo(330,435);x.lineTo(200,825);x.lineTo(185,825);x.fill();
  x.fillStyle='#e9e2d0';x.fillRect(250,520,150,200);x.fillStyle='#264653';x.font='700 30px Inter,Arial,sans-serif';x.fillText('OPEN',282,600);x.font='500 20px Inter,Arial';x.fillText('7am – 6pm',270,640);
  x.fillStyle='#3d2a20';x.fillRect(800,420,220,440);x.fillStyle='#c9a227';x.beginPath();x.arc(990,640,9,0,7);x.fill();
  x.fillStyle='#2f6b4f';x.beginPath();x.arc(1090,790,70,0,7);x.fill();x.fillStyle='#7b4a2e';x.fillRect(1050,820,80,80);
  x.fillStyle='#55565b';x.fillRect(0,860,W,40);
  return grain(c,18,43)}
function mkCan(){const W=1000,H=1100,c=cv(W,H),x=ctx(c),r=mulberry(77);
  const bg=x.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#d9d4cb');bg.addColorStop(1,'#b7b0a4');x.fillStyle=bg;x.fillRect(0,0,W,H);
  x.fillStyle='#8a6a4a';x.fillRect(0,820,W,280);for(let k=0;k<60;k++){x.strokeStyle=`rgba(60,40,20,${r()*.3})`;x.beginPath();x.moveTo(0,830+r()*270);x.lineTo(W,830+r()*270);x.stroke()}
  x.fillStyle='rgba(0,0,0,.25)';x.beginPath();x.ellipse(500,860,230,40,0,0,7);x.fill();
  const cg=x.createLinearGradient(290,0,710,0);cg.addColorStop(0,'#8e1b1b');cg.addColorStop(.35,'#e23b3b');cg.addColorStop(.6,'#c92a2a');cg.addColorStop(1,'#6e1212');x.fillStyle=cg;x.fillRect(290,230,420,620);
  x.fillStyle='#c8c8c8';x.beginPath();x.ellipse(500,230,210,40,0,0,7);x.fill();x.fillStyle='#9a9a9a';x.beginPath();x.ellipse(500,230,170,28,0,0,7);x.fill();x.fillStyle='#bdbdbd';x.beginPath();x.ellipse(500,850,210,38,0,0,Math.PI);x.fill();
  x.fillStyle='#fff';x.font='900 120px Syne,Arial,sans-serif';x.textAlign='center';x.fillText('KORA',500,520);x.font='600 34px Inter,Arial';x.fillText('SPARKLING · CHERRY',500,580);
  x.strokeStyle='#fff';x.lineWidth=6;x.beginPath();x.arc(500,360,62,0,7);x.stroke();x.fillStyle='#fff';x.beginPath();x.moveTo(500,315);x.lineTo(540,385);x.lineTo(460,385);x.fill();
  x.fillStyle='#2563eb';x.beginPath();x.arc(625,700,52,0,7);x.fill();x.fillStyle='#fff';x.font='800 30px Inter,Arial';x.fillText('ZERO',625,711);x.textAlign='start';
  x.fillStyle='rgba(255,255,255,.22)';x.fillRect(360,240,26,600);
  x.fillStyle='#2f5d3a';x.beginPath();x.ellipse(170,700,60,150,-.3,0,7);x.fill();x.fillStyle='#3e7a4b';x.beginPath();x.ellipse(820,720,50,130,.35,0,7);x.fill();
  return grain(c,16,79)}
export { grain, mkLand, mkShop, mkCan, logoNova };
