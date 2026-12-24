/* Retrace · util — canvas, maths and colour helpers */
/* ================= utilities ================= */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v;
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const frame=()=>new Promise(r=>requestAnimationFrame(()=>r()));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=v=>Math.round(v*100);
const fmtB=b=>b>1048576?(b/1048576).toFixed(1)+' MB':Math.round(b/1024)+' KB';
const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('on'),2800)}

function cv(w,h){const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c}
function ctx(c){return c.getContext('2d',{willReadFrequently:true})}
function draw(img,w,h,sx,sy,sw,sh){const c=cv(w,h),x=ctx(c);x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';if(sw!=null)x.drawImage(img,sx,sy,sw,sh,0,0,c.width,c.height);else x.drawImage(img,0,0,c.width,c.height);return c}
function pix(c){return ctx(c).getImageData(0,0,c.width,c.height).data}
function gray(d,n){const g=new Float32Array(n);for(let i=0,j=0;i<n;i++,j+=4)g[i]=.299*d[j]+.587*d[j+1]+.114*d[j+2];return g}
function blur(src,w,h,r){
  if(r<1)return Float32Array.from(src);
  const t=new Float32Array(w*h),o=new Float32Array(w*h),k=2*r+1;
  for(let y=0;y<h;y++){const b=y*w;let s=0;for(let i=-r;i<=r;i++)s+=src[b+Math.min(w-1,Math.max(0,i))];
    for(let x=0;x<w;x++){t[b+x]=s/k;s+=src[b+Math.min(w-1,x+r+1)]-src[b+Math.max(0,x-r)]}}
  for(let x=0;x<w;x++){let s=0;for(let i=-r;i<=r;i++)s+=t[Math.min(h-1,Math.max(0,i))*w+x];
    for(let y=0;y<h;y++){o[y*w+x]=s/k;s+=t[Math.min(h-1,y+r+1)*w+x]-t[Math.max(0,y-r)*w+x]}}
  return o}
function corr(a,b,m){let n=0,sa=0,sb=0,saa=0,sbb=0,sab=0;for(let i=0;i<a.length;i++){if(m&&!m[i])continue;const x=a[i],y=b[i];n++;sa+=x;sb+=y;saa+=x*x;sbb+=y*y;sab+=x*y}
  if(n<10)return 0;const cov=sab-sa*sb/n,va=saa-sa*sa/n,vb=sbb-sb*sb/n;return va>1e-9&&vb>1e-9?cov/Math.sqrt(va*vb):0}
function sub(a,b){const o=new Float32Array(a.length);for(let i=0;i<a.length;i++)o[i]=a[i]-b[i];return o}
function mul(a,b){const o=new Float32Array(a.length);for(let i=0;i<a.length;i++)o[i]=a[i]*b[i];return o}
function sobel(g,w,h){const o=new Float32Array(w*h);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;
  const gx=g[i-w+1]+2*g[i+1]+g[i+w+1]-g[i-w-1]-2*g[i-1]-g[i+w-1],gy=g[i+w-1]+2*g[i+w]+g[i+w+1]-g[i-w-1]-2*g[i-w]-g[i-w+1];o[i]=Math.sqrt(gx*gx+gy*gy)}return o}

/* colour maps */
const HOT=[[14,14,16],[90,18,40],[200,40,40],[255,91,58],[255,190,90],[255,248,220]];
const COOL=[[10,40,46],[20,110,110],[53,208,180],[220,255,240]];
function ramp(stops,t){t=clamp(t)*(stops.length-1);const i=Math.min(stops.length-2,Math.floor(t)),f=t-i,a=stops[i],b=stops[i+1];return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f]}
function mapImg(vals,w,h,fn,mask){const id=new ImageData(w,h),d=id.data;for(let i=0;i<w*h;i++){const c=fn(vals[i]);d[i*4]=c[0];d[i*4+1]=c[1];d[i*4+2]=c[2];d[i*4+3]=mask&&!mask[i]?40:255}return id}

/* FFT */
function fft1(re,im){const n=re.length;for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
  for(let len=2;len<=n;len<<=1){const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a),h=len>>1;for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let j=0;j<h;j++){const p=i+j,q=p+h,xr=re[q]*cr-im[q]*ci,xi=re[q]*ci+im[q]*cr;re[q]=re[p]-xr;im[q]=im[p]-xi;re[p]+=xr;im[p]+=xi;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t}}}}
function power2(g,N){const re=new Float64Array(N*N),im=new Float64Array(N*N);let m=0;for(let i=0;i<N*N;i++)m+=g[i];m/=N*N;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const w=(.5-.5*Math.cos(2*Math.PI*x/(N-1)))*(.5-.5*Math.cos(2*Math.PI*y/(N-1)));re[y*N+x]=(g[y*N+x]-m)*w}
  const r=new Float64Array(N),c=new Float64Array(N);
  for(let y=0;y<N;y++){r.set(re.subarray(y*N,y*N+N));c.fill(0);c.set(im.subarray(y*N,y*N+N));fft1(r,c);re.set(r,y*N);im.set(c,y*N)}
  for(let x=0;x<N;x++){for(let y=0;y<N;y++){r[y]=re[y*N+x];c[y]=im[y*N+x]}fft1(r,c);for(let y=0;y<N;y++){re[y*N+x]=r[y];im[y*N+x]=c[y]}}
  const p=new Float64Array(N*N);for(let i=0;i<N*N;i++)p[i]=re[i]*re[i]+im[i]*im[i];return p}
function radial(p,N,B){const s=new Float64Array(B),n=new Float64Array(B);for(let v=0;v<N;v++)for(let u=0;u<N;u++){const fu=u<N/2?u:u-N,fv=v<N/2?v:v-N,r=Math.sqrt(fu*fu+fv*fv)/(N/2);if(r<=0||r>=1)continue;const b=Math.floor(r*B);s[b]+=Math.log10(1+p[v*N+u]);n[b]++}
  return[...s].map((v,i)=>n[i]?v/n[i]:0)}
function grayCanvas(c,N){const d=draw(c,N,N);return gray(pix(d),N*N)}

export { $, $$, clamp, RM, frame, esc, pct, fmtB, store, mulberry, toast, cv, ctx, draw, pix, gray, blur, corr, sub, mul, sobel, HOT, COOL, ramp, mapImg, fft1, power2, radial, grayCanvas };
