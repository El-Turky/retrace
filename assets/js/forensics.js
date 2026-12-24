/* Retrace · forensics — error level, noise consistency and spectrum of the design */
import { $, $$, clamp, RM, frame, esc, pct, fmtB, store, mulberry, toast, cv, ctx, draw, pix, gray, blur, corr, sub, mul, sobel, HOT, COOL, ramp, mapImg, fft1, power2, radial, grayCanvas } from './util.js';

/* ================= design forensics ================= */
async function forensics(D){
  const M=Math.min(1,900/Math.max(D.w,D.h)),W=Math.round(D.w*M),H=Math.round(D.h*M),c=draw(D.img,W,H),a=pix(c),n=W*H;
  // ELA
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.9));const bm=await createImageBitmap(blob);const b=pix(draw(bm,W,H));
  const ela=new ImageData(W,H);for(let i=0;i<n;i++){for(let k=0;k<3;k++)ela.data[i*4+k]=Math.min(255,Math.abs(a[i*4+k]-b[i*4+k])*14);ela.data[i*4+3]=255}
  // noise map
  const g=gray(a,n),res=sub(g,blur(g,W,H,1)),bs=12,gw=Math.ceil(W/bs),gh=Math.ceil(H/bs),blk=new Float32Array(gw*gh),flat=new Float32Array(gw*gh);
  const lo=blur(g,W,H,4);
  for(let by=0;by<gh;by++)for(let bx=0;bx<gw;bx++){let s=0,s2=0,c2=0,t=0;for(let y=by*bs;y<Math.min(H,by*bs+bs);y++)for(let x=bx*bs;x<Math.min(W,bx*bs+bs);x++){const v=res[y*W+x];s+=v;s2+=v*v;c2++;t+=Math.abs(g[y*W+x]-lo[y*W+x])}
    blk[by*gw+bx]=Math.sqrt(Math.max(0,s2/c2-(s/c2)**2));flat[by*gw+bx]=t/c2}
  const srt=Float32Array.from(blk).sort(),med=srt[srt.length>>1]||1,p95=srt[Math.floor(srt.length*.97)]||1;
  const nm=new ImageData(W,H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const v=blk[(y/bs|0)*gw+(x/bs|0)],col=ramp(HOT,clamp(v/(p95*1.05))),i=(y*W+x)*4;nm.data[i]=col[0]*.85+a[i]*.15;nm.data[i+1]=col[1]*.85+a[i+1]*.15;nm.data[i+2]=col[2]*.85+a[i+2]*.15;nm.data[i+3]=255}
  // smooth-but-detailed share (areas with structure but almost no grain)
  let det=0,smooth=0;for(let i=0;i<blk.length;i++){if(flat[i]>3){det++;if(blk[i]<med*.35)smooth++}}
  // spectrum
  const N=256,p=power2(grayCanvas(c,N),N),sp=new ImageData(N,N);let mx=0;const lg=new Float64Array(N*N);for(let i=0;i<N*N;i++){lg[i]=Math.log10(1+p[i]);if(lg[i]>mx)mx=lg[i]}
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const sx=(x+N/2)%N,sy=(y+N/2)%N,col=ramp(HOT,Math.pow(lg[sy*N+sx]/mx,1.6)),i=(y*N+x)*4;sp.data[i]=col[0];sp.data[i+1]=col[1];sp.data[i+2]=col[2];sp.data[i+3]=255}
  // periodic peak score: compare each high-freq bin with its ring median
  const rad=radial(p,N,64);let peaks=0;for(let v=0;v<N;v++)for(let u=0;u<N;u++){const fu=u<N/2?u:u-N,fv=v<N/2?v:v-N,r=Math.sqrt(fu*fu+fv*fv)/(N/2);if(r<.25||r>=1||Math.abs(fu)<2||Math.abs(fv)<2)continue;if(lg[v*N+u]>rad[Math.floor(r*64)]+1.7)peaks++}
  return{W,H,ela,nm,sp,N,smoothShare:det?smooth/det:0,peaks}}

export { forensics };
