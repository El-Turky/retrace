/* Retrace · features — keypoint matching.
   Finds a photo in the design even when the layout shows only a small part of it (split screens, tight crops, bleeds),
   and tells whether the design was made from this exact photo at all. */
import { mulberry, draw, pix, gray, blur, frame } from './util.js?v=11';

const R=5,DIM=(2*R+1)**2;
function corners(g,w,h,max){
  // Shi-Tomasi corner strength, best few per grid cell so features cover the whole image
  const ix=new Float32Array(w*h),iy=new Float32Array(w*h),xy=new Float32Array(w*h);
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,a=g[i+1]-g[i-1],b=g[i+w]-g[i-w];ix[i]=a*a;iy[i]=b*b;xy[i]=a*b}
  const A=blur(ix,w,h,2),B=blur(iy,w,h,2),C=blur(xy,w,h,2),s=new Float32Array(w*h);
  for(let i=0;i<w*h;i++){const d=(A[i]-B[i])/2;s[i]=(A[i]+B[i])/2-Math.sqrt(d*d+C[i]*C[i])}
  const cs=Math.max(16,Math.round(Math.sqrt(w*h/60))),per=Math.max(3,Math.ceil(max/60)),cells=new Map(),b=2*R+2;
  for(let y=b;y<h-b;y++)for(let x=b;x<w-b;x++){const i=y*w+x,v=s[i];if(v<6)continue;
    if(v<=s[i-1]||v<=s[i+1]||v<=s[i-w]||v<=s[i+w]||v<s[i-w-1]||v<s[i-w+1]||v<s[i+w-1]||v<s[i+w+1])continue;
    const k=(y/cs|0)*1000+(x/cs|0);let c=cells.get(k);if(!c)cells.set(k,c=[]);c.push([v,x,y])}
  const out=[];for(const c of cells.values()){c.sort((p,q)=>q[0]-p[0]);out.push(...c.slice(0,per))}
  return out.sort((p,q)=>q[0]-p[0]).slice(0,max)}
function describe(src,sw,sh,W,H,max,k){
  const g=blur(gray(pix(draw(src,W,H)),W*H),W,H,1),ks=corners(g,W,H,max),d=new Float32Array(ks.length*DIM),pts=[];let n=0;
  for(const[,x,y]of ks){let m=0,s=0,o=n*DIM,q=o;for(let j=-R;j<=R;j++)for(let i=-R;i<=R;i++){const v=g[(y+j*2)*W+x+i*2];d[q++]=v;m+=v}
    m/=DIM;for(q=o;q<o+DIM;q++){d[q]-=m;s+=d[q]*d[q]}if(s<DIM*9)continue;s=1/Math.sqrt(s);for(q=o;q<o+DIM;q++)d[q]*=s;
    pts.push([(x+.5)/W*sw,(y+.5)/H*sh,k]);n++}
  return{d:d.subarray(0,n*DIM),pts}}
const size=(w,h,L)=>{const k=Math.min(1,L/Math.max(w,h));return[Math.round(w*k),Math.round(h*k),k]};

/* returns {x,y,w,h,inl,box} in design pixels, or null when the photo's own details aren't in the design */
export async function featureLocate(src,pw,ph,D){
  const des=[];for(const[L,m]of[[1300,1500],[760,700]]){const[w,h,k]=size(D.w,D.h,L);if(des.length&&k===1)break;des.push(describe(D.img,D.w,D.h,w,h,m,k))}
  await frame();
  const M=[];
  for(let L=Math.min(2200,Math.max(pw,ph));L>=130;L/=1.22){const[w,h,k]=size(pw,ph,L);if(Math.min(w,h)<50)break;
    const p=describe(src,pw,ph,w,h,500,k);
    for(const e of des){const N=e.pts.length;for(let i=0;i<p.pts.length;i++){const a=i*DIM;let b1=-1,b2=-1,bj=0;
      for(let j=0;j<N;j++){const o=j*DIM;let s=0;for(let q=0;q<DIM;q++)s+=p.d[a+q]*e.d[o+q];
        if(s>b1){if(Math.hypot(e.pts[j][0]-e.pts[bj][0],e.pts[j][1]-e.pts[bj][1])>6)b2=b1;b1=s;bj=j}else if(s>b2&&Math.hypot(e.pts[j][0]-e.pts[bj][0],e.pts[j][1]-e.pts[bj][1])>6)b2=s}
      if(b1>.82&&(1-b1)<.72*(1-b2))M.push({px:p.pts[i][0],py:p.pts[i][1],dx:e.pts[bj][0],dy:e.pts[bj][1],s:k/e.pts[bj][2],q:b1})}}
    await frame()}
  if(M.length<8)return null;
  M.sort((a,b)=>b.q-a.q);const r=mulberry(7),tol=Math.max(2.5,Math.max(D.w,D.h)*.0028),top=Math.min(M.length,500);
  const uniq=f=>{const seen=new Set(),o=[];for(const m of M){if(!f(m))continue;const k=Math.round(m.dx/5)+'_'+Math.round(m.dy/5);if(seen.has(k))continue;seen.add(k);o.push(m)}return o};
  let best=null,bn=0;
  for(let t=0;t<6000;t++){const a=M[r()*top|0],b=M[r()*top|0],dp=Math.hypot(a.px-b.px,a.py-b.py);if(dp<pw*.02)continue;
    const s=Math.hypot(a.dx-b.dx,a.dy-b.dy)/dp;if(s<a.s*.8||s>a.s*1.25||s<b.s*.8||s>b.s*1.25)continue;
    const tx=a.dx-s*a.px,ty=a.dy-s*a.py;if(Math.abs(b.dx-s*b.px-tx)>tol||Math.abs(b.dy-s*b.py-ty)>tol)continue;
    let n=0;for(let i=0;i<M.length;i++){const m=M[i];if(Math.abs(m.dx-s*m.px-tx)<tol&&Math.abs(m.dy-s*m.py-ty)<tol)n++}
    if(n>bn){bn=n;best=[s,tx,s,ty]}}
  if(!best)return null;
  let I=[];const fit=(I,p,d)=>{let n=I.length,a=0,b=0,c=0,e=0;for(const m of I){a+=m[p];b+=m[d]}a/=n;b/=n;for(const m of I){c+=(m[p]-a)*(m[d]-b);e+=(m[p]-a)**2}return[c/(e||1),a,b]};
  for(let k=0;k<4;k++){I=uniq(m=>Math.abs(m.dx-best[0]*m.px-best[1])<tol&&Math.abs(m.dy-best[2]*m.py-best[3])<tol);if(I.length<9)return null;
    const[sx,ax,bx]=fit(I,'px','dx'),[sy,ay,by]=fit(I,'py','dy');if(!(Math.abs(sx/sy-1)<.06))break;best=[sx,bx-sx*ax,sy,by-sy*ay]}
  const xs=I.map(m=>m.dx).sort((a,b)=>a-b),ys=I.map(m=>m.dy).sort((a,b)=>a-b),q=(v,f)=>v[Math.round((v.length-1)*f)];
  return{x:best[1],y:best[3],w:best[0]*pw,h:best[2]*ph,inl:I.length,box:[q(xs,.02),q(ys,.02),q(xs,.98),q(ys,.98)]}}
