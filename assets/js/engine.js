/* Retrace · engine — locating photos in the design, aligning and comparing them */
import { $, $$, clamp, RM, frame, esc, pct, fmtB, store, mulberry, toast, cv, ctx, draw, pix, gray, blur, corr, sub, mul, sobel, HOT, COOL, ramp, mapImg, fft1, power2, radial, grayCanvas } from './util.js?v=7';
import { featureLocate } from './features.js?v=7';

/* ================= state ================= */
const S={photos:[],design:null,res:null,lastCard:null,zone:'P',busy:false};
const set0=store.get('retrace.settings',{});
const ST=Object.assign({sens:55,prec:'balanced',recol:true,mirr:true},set0);delete ST.colr;
/* ================= loading ================= */
async function loadAsset(file){
  const bytes=new Uint8Array(await file.arrayBuffer());
  let img;
  try{img=await createImageBitmap(file,{imageOrientation:'from-image'})}
  catch(e){img=await new Promise((res,rej)=>{const im=new Image();im.onload=()=>res(im);im.onerror=()=>rej(new Error('Unsupported image'));im.src=URL.createObjectURL(file)})}
  const w=img.width||img.naturalWidth,h=img.height||img.naturalHeight;
  return{id:Math.random().toString(36).slice(2,9),name:file.name||'pasted-image.png',size:file.size,type:file.type,bytes,img,w,h,url:URL.createObjectURL(file),rect:null,manual:false,flip:false}
}
function srcOf(P){if(!P.flip)return P.img;if(!P.flipC){const c=cv(P.w,P.h),x=ctx(c);x.translate(P.w,0);x.scale(-1,1);x.drawImage(P.img,0,0);P.flipC=c}return P.flipC}
/* ================= locate photo inside design ================= */
function pickPts(g,w,h,K,seed){const c=[],st=Math.max(1,Math.floor(Math.sqrt(w*h/(K*3))));
  for(let y=1;y<h-1;y+=st)for(let x=1;x<w-1;x+=st){const i=y*w+x,gx=g[i+1]-g[i-1],gy=g[i+w]-g[i-w];c.push([x,y,gx*gx+gy*gy])}
  const r=mulberry(seed),strong=c.slice().sort((a,b)=>b[2]-a[2]).slice(0,Math.max(1,c.length*.3|0)),out=[];
  for(let k=0;k<K;k++){const s=k<K*.6?strong:c,p=s[Math.floor(r()*s.length)];out.push([(p[0]+.5)/w,(p[1]+.5)/h])}const m=self.INNER??.12;return m?out.map(([x,y])=>[m+x*(1-2*m),m+y*(1-2*m)]):out}
function makeEval(D,dw,dh,Dg,P,pts){
  // robust sparse correlation: points are split into a 3×3 grid, correlation is computed per cell and the worst cells are dropped,
  // so a local edit (an added object, a removed building) can't hide the true position
  const K=pts.length,cache=new Map(),src=srcOf(P),G=3,NC=G*G,cell=Uint8Array.from(pts,p=>Math.min(G-1,p[1]*G|0)*G+Math.min(G-1,p[0]*G|0));
  const sd=new Float64Array(NC),sd2=new Float64Array(NC),st=new Float64Array(NC),cn=new Float64Array(NC),vals=new Float64Array(NC);
  for(let i=0;i<K;i++)cn[cell[i]]++;
  function tmpl(tw,th){const k=tw+'x'+th;if(cache.has(k))return cache.get(k);
    const c=draw(src,tw,th),g=blur(gray(pix(c),tw*th),tw,th,1),t=new Float32Array(K),off=new Int32Array(K),px=new Int32Array(K),py=new Int32Array(K),m=new Float64Array(NC),ts=new Float64Array(NC);
    for(let i=0;i<K;i++){const x=Math.min(tw-1,pts[i][0]*tw|0),y=Math.min(th-1,pts[i][1]*th|0);px[i]=x;py[i]=y;t[i]=g[y*tw+x];off[i]=y*dw+x;m[cell[i]]+=t[i]}
    for(let c2=0;c2<NC;c2++)m[c2]/=cn[c2]||1;for(let i=0;i<K;i++){t[i]-=m[cell[i]];ts[cell[i]]+=t[i]*t[i]}
    let tot=0;for(let c2=0;c2<NC;c2++){ts[c2]=Math.sqrt(ts[c2]);tot+=ts[c2]}
    const o={t,off,px,py,tw,th,ts,ok:Uint8Array.from(ts,v=>v>tot/NC*.15&&v>4?1:0)};if(cache.size>400)cache.clear();cache.set(k,o);return o}
  const cnt=new Float64Array(NC),st2=new Float64Array(NC),stt=new Float64Array(NC);
  function at(o,x,y){const t=o.t;sd.fill(0);sd2.fill(0);st.fill(0);
    if(x>=0&&y>=0&&x+o.tw<=dw&&y+o.th<=dh){const b=y*dw+x,off=o.off;for(let i=0;i<K;i++){const d=Dg[b+off[i]],c2=cell[i];sd[c2]+=d;sd2[c2]+=d*d;st[c2]+=t[i]*d}
      let nv=0;for(let c2=0;c2<NC;c2++){if(!o.ok[c2])continue;const v=sd2[c2]-sd[c2]*sd[c2]/cn[c2];vals[nv++]=v>1e-6?st[c2]/(o.ts[c2]*Math.sqrt(v)):0}
      if(!nv)return 0;const a=vals.subarray(0,nv).sort(),drop=nv>=6?Math.max(2,Math.floor(nv*(self.DROPF??.3))):nv>=4?1:0;let s=0;for(let i=drop;i<nv;i++)s+=a[i];return s/(nv-drop)}
    // partly outside the design: use only the points that land inside, per cell, re-centred
    cnt.fill(0);st2.fill(0);stt.fill(0);let inside=0;
    for(let i=0;i<K;i++){const X=x+o.px[i],Y=y+o.py[i];if(X<0||Y<0||X>=dw||Y>=dh)continue;const d=Dg[Y*dw+X],c2=cell[i],tv=t[i];inside++;cnt[c2]++;sd[c2]+=d;sd2[c2]+=d*d;st[c2]+=tv*d;st2[c2]+=tv;stt[c2]+=tv*tv}
    if(inside<K*.55)return -1;const pen=.12*(1-inside/K)+.02;
    let nv=0;for(let c2=0;c2<NC;c2++){const k=cnt[c2];if(k<cn[c2]*.6||!o.ok[c2])continue;const vd=sd2[c2]-sd[c2]*sd[c2]/k,vt=stt[c2]-st2[c2]*st2[c2]/k,cov=st[c2]-st2[c2]*sd[c2]/k;vals[nv++]=vd>1e-6&&vt>1e-6?cov/Math.sqrt(vd*vt):0}
    if(!nv)return -1;{const a=vals.subarray(0,nv).sort(),drop=nv>=6?Math.max(2,Math.floor(nv*(self.DROPF??.3))):nv>=4?1:0;let s=0;for(let i=drop;i<nv;i++)s+=a[i];return s/(nv-drop)-pen}}
  function score(x,y,w,h,off){const sp=.06*Math.max(0,1-w/(dw*.22));const tw=Math.round(w),th=Math.round(h),X=Math.round(x),Y=Math.round(y);if(!off&&(X<0||Y<0||X+tw>dw||Y+th>dh))return-2;if(tw<6||th<6||X<-tw*.45||Y<-th*.45||X+tw>dw+tw*.45||Y+th>dh+th*.45)return-2;return at(tmpl(tw,th),X,Y)-sp}
  return{tmpl,at,score}}
async function locate(P,D,prog,mirror){
  // 1. match the photo's own details; this also works when only a small part of the photo is visible
  prog&&prog(.05);P.flip=false;let f=await featureLocate(srcOf(P),P.w,P.h,D);
  if(mirror&&(!f||f.inl<25)){P.flip=true;P.flipC=null;const g=await featureLocate(srcOf(P),P.w,P.h,D);if(g&&g.inl>(f?.inl||0)*1.3)f=g;else{P.flip=false;P.flipC=null}}
  if(f)return{...f,conf:.9};
  // 2. fall back to searching with the whole photo (small or low-detail photos)
  const r=await locateWhole(P,D,prog);
  if(mirror&&r.conf<.75){P.flip=true;P.flipC=null;const r2=await locateWhole(P,D);if(r2.conf>r.conf+.03)return r2;P.flip=false;P.flipC=null}
  return r}
async function locateWhole(P,D,prog){
  // coarse
  const cs=Math.min(1,220/Math.max(D.w,D.h)),dw=Math.max(8,Math.round(D.w*cs)),dh=Math.max(8,Math.round(D.h*cs));
  const Dg=blur(gray(pix(draw(D.img,dw,dh)),dw*dh),dw,dh,1);
  const ps=Math.min(1,200/Math.max(P.w,P.h)),pw=Math.max(8,Math.round(P.w*ps)),ph=Math.max(8,Math.round(P.h*ps));
  const pts=pickPts(blur(gray(pix(draw(srcOf(P),pw,ph)),pw*ph),pw,ph,1),pw,ph,360,11);
  const E=makeEval(D,dw,dh,Dg,P,pts),asp=P.h/P.w;
  const maxW=Math.min(dw,dh/asp),minW=Math.max(12,Math.min(maxW*.9,dw*.07)),N=34,ratio=Math.pow(maxW/minW,1/(N-1));
  const widths=[];for(let s=0;s<N;s++)widths.push(Math.round(minW*Math.pow(ratio,s)));for(const f of[1.08,1.17,1.26,1.35])widths.push(Math.round(maxW*f));
  const cands=[],offc=[];
  for(let s=0;s<widths.length;s++){const tw=widths[s],th=Math.round(tw*asp);if(th<8)continue;
    const o=E.tmpl(tw,th),stp=tw>70?2:1;let best=-2,bx=0,by=0;
    for(let y=0;y<=dh-th;y+=stp)for(let x=0;x<=dw-tw;x+=stp){const v=E.at(o,x,y);if(v>best){best=v;bx=x;by=y}}
    if(best>-2&&th<=dh&&tw<=dw)cands.push({x:bx,y:by,w:tw,h:th,s:best});
    {let ob=-2,ox=0,oy=0;const ex=Math.round(tw*.3),ey=Math.round(th*.3),s2=Math.max(2,stp*2);for(let y=-ey;y<=dh-th+ey;y+=s2)for(let x=-ex;x<=dw-tw+ex;x+=s2){if(x>=0&&y>=0&&x<=dw-tw&&y<=dh-th)continue;const v=E.at(o,x,y);if(v>ob){ob=v;ox=x;oy=y}}
     if(ob>-1)offc.push({x:ox,y:oy,w:tw,h:th,s:ob-.04,off:1})}
    if(s%3===0){prog&&prog(s/widths.length*.6);await frame()}}
  // a photo that bleeds off the design's edges is only considered when no in-bounds placement fits well
  {const inBest=cands.reduce((m,c)=>Math.max(m,c.s),-2);if(!self.NOOFF)for(const c of offc.sort((a,b)=>b.s-a.s).slice(0,4))if(c.s>inBest-.08)cands.push(c)}
  cands.sort((a,b)=>b.s-a.s);
  // fine
  const fs=Math.min(1,720/Math.max(D.w,D.h)),fw=Math.max(8,Math.round(D.w*fs)),fh=Math.max(8,Math.round(D.h*fs));
  const Fg=blur(gray(pix(draw(D.img,fw,fh)),fw*fh),fw,fh,1);
  const ps2=Math.min(1,420/Math.max(P.w,P.h)),qw=Math.round(P.w*ps2),qh=Math.round(P.h*ps2);
  const pts2=pickPts(blur(gray(pix(draw(srcOf(P),qw,qh)),qw*qh),qw,qh,1),qw,qh,900,23);
  const F=makeEval(D,fw,fh,Fg,P,pts2),k=fw/dw;
  let top=null;
  // verify every scale's best at fine resolution (with a small local search), keep the strongest few
  const ver=[];for(const c of cands){let best=null;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const r={x:(c.x+dx*.5)*k,y:(c.y+dy*.5)*k,w:c.w*k,h:c.w*k*asp},v=F.score(r.x,r.y,r.w,r.h,1);if(!best||v>best.v)best={r,v,off:c.off}}ver.push(best)}
  ver.sort((a,b)=>b.v-a.v);await frame();
  for(const cc of ver.slice(0,6)){let r=cc.r,b=cc.v-Math.abs(cc.r.h/cc.r.w/asp-1)*.8;const off=cc.off;
    for(const st of[6,3,2,1,.5]){let imp=true,guard=0;while(imp&&guard++<12){imp=false;
      const sw=Math.max(1,r.w*st*.004);
      for(const d of[[st,0,0,0],[-st,0,0,0],[0,st,0,0],[0,-st,0,0],[0,0,sw,sw*asp],[0,0,-sw,-sw*asp],[-st,-st*asp,2*st,2*st*asp],[st,st*asp,-2*st,-2*st*asp],[0,0,sw,0],[0,0,-sw,0],[0,0,0,sw],[0,0,0,-sw]]){
        const n={x:r.x+d[0],y:r.y+d[1],w:r.w+d[2],h:r.h+d[3]};const ad=Math.abs(n.h/n.w/asp-1);if(ad>.06)continue;const v=F.score(n.x,n.y,n.w,n.h,1)-ad*.8;if(v>b+1e-4){b=v;r=n;imp=true}}}}
    if(!top||b>top.s)top={...r,s:b};await frame()}
  prog&&prog(.9);
  return{x:top.x/fs,y:top.y/fs,w:top.w/fs,h:top.h/fs,conf:top.s}}

/* sub-pixel polish at comparison resolution */
function polish(P,D,rect,W,H){
  const B=blur(gray(pix(draw(srcOf(P),W,H)),W*H),W,H,1),idx=[],mx=Math.round(W*.12),my=Math.round(H*.12);for(let y=Math.max(2,my);y<H-Math.max(2,my);y+=3)for(let x=Math.max(2,mx);x<W-Math.max(2,mx);x+=3)idx.push(y*W+x);
  const bv=Float32Array.from(idx,i=>B[i]);
  const sc=r=>{const a=pix(draw(D.img,W,H,r.x,r.y,r.w,r.h)),g=new Float32Array(W*H);for(let i=0;i<W*H;i++)g[i]=.299*a[i*4]+.587*a[i*4+1]+.114*a[i*4+2];
    const gb=blur(g,W,H,1),av=Float32Array.from(idx,i=>gb[i]),m=Uint8Array.from(idx,i=>a[i*4+3]>200?1:0);return corr(av,bv,m)};
  const asp0=H/W,sc0=sc,scA=r=>sc0(r)-Math.abs(r.h/r.w/asp0-1)*.8;
  let r={...rect},b=scA(r);const px=rect.w/W;
  for(const st of[1,.5,.25]){let imp=true,g=0;while(imp&&g++<10){imp=false;const d=st*px;
    for(const m of[[d,0,0,0],[-d,0,0,0],[0,d,0,0],[0,-d,0,0],[-d/2,-d/2*r.h/r.w,d,d*r.h/r.w],[d/2,d/2*r.h/r.w,-d,-d*r.h/r.w],[0,0,d,0],[0,0,-d,0],[0,0,0,d],[0,0,0,-d]]){const n={x:r.x+m[0],y:r.y+m[1],w:r.w+m[2],h:r.h+m[3]},v=scA(n);if(v>b+1e-5){b=v;r=n;imp=true}}}}
  return{...rect,...r,pc:b}}

/* ================= compare ================= */
function histMatch(a,b,mask,n){const out=new Uint8ClampedArray(n*4);
  for(let ch=0;ch<3;ch++){const ha=new Float64Array(256),hb=new Float64Array(256);let c=0;for(let i=0;i<n;i++)if(mask[i]){ha[a[i*4+ch]]++;hb[b[i*4+ch]]++;c++}
    for(let i=1;i<256;i++){ha[i]+=ha[i-1];hb[i]+=hb[i-1]}const map=new Uint8Array(256);let u=0;
    for(let v=0;v<256;v++){while(u<255&&ha[u]<hb[v])u++;map[v]=u}
    for(let i=0;i<n;i++)out[i*4+ch]=map[b[i*4+ch]]}
  for(let i=0;i<n;i++)out[i*4+3]=255;return out}
function phash(c){const N=32,g=grayCanvas(c,N),co=[];for(let v=0;v<8;v++)for(let u=0;u<8;u++){let s=0;for(let y=0;y<N;y++)for(let x=0;x<N;x++)s+=g[y*N+x]*Math.cos((2*x+1)*u*Math.PI/64)*Math.cos((2*y+1)*v*Math.PI/64);co.push(s)}
  const ac=co.slice(1),md=ac.slice().sort((a,b)=>a-b)[31];return ac.map(v=>v>md?1:0)}
/* ---------- filter-proof comparison ----------
   1. robust colour transform (white balance, saturation, LUTs, contrast) fitted while ignoring outliers
   2. per-channel tone-curve match (curves, fades)
   3. smooth spatial correction (vignettes, gradients, light leaks)
   what's left after that is content: shapes that were removed, changed, added or locally recoloured */
function solveN(M,v){const N=v.length,a=M.map((r,i)=>[...r,v[i]]);for(let c=0;c<N;c++){let p=c;for(let r=c+1;r<N;r++)if(Math.abs(a[r][c])>Math.abs(a[p][c]))p=r;[a[c],a[p]]=[a[p],a[c]];const d=a[c][c]||1e-9;for(let r=0;r<N;r++){if(r===c)continue;const f=a[r][c]/d;for(let k=c;k<=N;k++)a[r][k]-=f*a[c][k]}}return a.map((r,i)=>r[N]/(r[i]||1e-9))}
// colour model: each design channel = smooth function of the photo's r,g,b (linear mix + curves), fitted while ignoring outliers (the edits)
const feat=(r,g,b)=>{r/=255;g/=255;b/=255;return[r,g,b,r*r,g*g,b*b,r*r*r,g*g*g,b*b*b,1]};
function colourFit(a,b,mask,n){
  // fit with and without the cross-channel penalty; a filter that really mixes channels (black & white, sepia, channel mixer)
  // fits much better without it, a single recoloured logo doesn't
  const r1=fitModel(a,b,mask,n,self.XLAM??.03),r0=fitModel(a,b,mask,n,0);const B=r1.med>r0.med*1.35+2?r0.B:r1.B,K=10;
  // apply through a cached 33³ lookup with trilinear interpolation (fast for big images)
  const G=33,lut=new Float32Array(G*G*G*3);for(let x=0;x<G;x++)for(let y=0;y<G;y++)for(let z=0;z<G;z++){const f=feat(x*255/32,y*255/32,z*255/32),o=((x*G+y)*G+z)*3;for(let ch=0;ch<3;ch++){let v=0;for(let q=0;q<K;q++)v+=B[ch][q]*f[q];lut[o+ch]=v}}
  const out=new Uint8ClampedArray(n*4);
  for(let i=0;i<n;i++){const fr=b[i*4]/255*32,fg=b[i*4+1]/255*32,fb=b[i*4+2]/255*32,x=Math.min(31,fr|0),y=Math.min(31,fg|0),z=Math.min(31,fb|0),dx=fr-x,dy=fg-y,dz=fb-z;
    for(let ch=0;ch<3;ch++){const L=(X,Y,Z)=>lut[((X*G+Y)*G+Z)*3+ch];
      const c00=L(x,y,z)*(1-dx)+L(x+1,y,z)*dx,c01=L(x,y,z+1)*(1-dx)+L(x+1,y,z+1)*dx,c10=L(x,y+1,z)*(1-dx)+L(x+1,y+1,z)*dx,c11=L(x,y+1,z+1)*(1-dx)+L(x+1,y+1,z+1)*dx;
      out[i*4+ch]=(c00*(1-dy)+c10*dy)*(1-dz)+(c01*(1-dy)+c11*dy)*dz}out[i*4+3]=255}
  return out}
function fitModel(a,b,mask,n,lamF){
  const st=Math.max(1,Math.floor(n/30000)),idx=[];for(let i=0;i<n;i+=st)if(mask[i])idx.push(i);
  const F=idx.map(i=>feat(b[i*4],b[i*4+1],b[i*4+2])),K=F[0]?.length||10;let keep=idx.map((_,k)=>k),B=null,med=0;
  for(let it=0;it<5;it++){const M=Array.from({length:K},()=>new Float64Array(K)),V=[0,1,2].map(()=>new Float64Array(K));
    for(const k of keep){const f=F[k],i=idx[k];for(let r=0;r<K;r++){const fr=f[r];for(let q=0;q<K;q++)M[r][q]+=fr*f[q];for(let ch=0;ch<3;ch++)V[ch][r]+=fr*a[i*4+ch]}}
    for(let r=0;r<K;r++)M[r][r]+=1e-4*keep.length;
    // cross-channel terms (blue feeding green, …) need support from the whole photo: a ridge penalty stops one small
    // uniquely coloured logo from teaching the model "blue becomes green"; real filters (black & white, sepia) still fit
    const lam=lamF*keep.length;
    B=[0,1,2].map(ch=>{const Mc=M.map(r=>[...r]);for(let r=0;r<9;r++)if(r%3!==ch)Mc[r][r]+=lam*(r<3?1:.5);return solveN(Mc,[...V[ch]])});
    const res=idx.map((i,k)=>{const f=F[k];let e=0;for(let ch=0;ch<3;ch++){let y=0;for(let q=0;q<K;q++)y+=B[ch][q]*f[q];e+=Math.abs(y-a[i*4+ch])}return e});
    med=res.slice().sort((x,y)=>x-y)[res.length>>1]||1;const lim=Math.max(20,med*2.5);const nk=[];res.forEach((e,k)=>{if(e<lim)nk.push(k)});if(nk.length<80)break;keep=nk}
  return{B,med}}
/* ---------- visible part ----------
   A layout often shows only part of a photo. Work out which part, then compare just that part at full detail. */
function crop(P,v){const s=srcOf(P),w=Math.max(1,Math.round((v.x1-v.x0)*P.w)),h=Math.max(1,Math.round((v.y1-v.y0)*P.h));
  return{w,h,flip:false,img:draw(s,w,h,v.x0*P.w,v.y0*P.h,(v.x1-v.x0)*P.w,(v.y1-v.y0)*P.h)}}
function visiblePart(P,D,rect){
  const V={x0:Math.max(0,rect.x),y0:Math.max(0,rect.y),x1:Math.min(D.w,rect.x+rect.w),y1:Math.min(D.h,rect.y+rect.h)};
  if(!rect.inl||V.x1-V.x0<40||V.y1-V.y0<40)return V;
  const toP=v=>({x0:(v.x0-rect.x)/rect.w,x1:(v.x1-rect.x)/rect.w,y0:(v.y0-rect.y)/rect.h,y1:(v.y1-rect.y)/rect.h});
  // how well every spot agrees with the photo: local correlation, which ignores colour grading
  const vw=V.x1-V.x0,vh=V.y1-V.y0,k=Math.min(1,700/Math.max(vw,vh)),W=Math.round(vw*k),H=Math.round(vh*k),n=W*H;
  const A=blur(gray(pix(draw(D.img,W,H,V.x0,V.y0,vw,vh)),n),W,H,1),B=blur(gray(pix(draw(crop(P,toP(V)).img,W,H)),n),W,H,1),q=5;
  const ma=blur(A,W,H,q),mb=blur(B,W,H,q),aa=blur(mul(A,A),W,H,q),bb=blur(mul(B,B),W,H,q),ab=blur(mul(A,B),W,H,q);
  // (each side is judged only across the span where the photo is known to be, so a neighbouring photo can't confuse it)
  const badness=(len,j0,j1,at)=>{const o=new Float32Array(len);for(let i=0;i<len;i++){let t=0,c=0;for(let j=j0;j<j1;j+=2){const p=at(i,j),va=aa[p]-ma[p]*ma[p],vb=bb[p]-mb[p]*mb[p];if(Math.max(va,vb)<45)continue;t++;if((ab[p]-ma[p]*mb[p])/Math.sqrt(Math.max(1,va)*Math.max(1,vb))<.5)c++}
    // only lines that differ along much of their length belong to another part of the layout; a small mismatch is an edit to report
    const L2=(j1-j0)/2;o[i]=t<L2*.04?0:c>L2*.3?c/t-.55:-.15}return o};
  const cut=(b,lim)=>{let s=0,m=0,at=0;for(let i=0;i<Math.min(b.length,lim);i++){s+=b[i];if(s>m){m=s;at=i+1}}return m>3?at:0};
  const I=rect.box,sp=(a,b,m)=>[clamp(Math.floor(a*k),0,m-1),clamp(Math.ceil(b*k),1,m)],
    bx=badness(W,...sp(I[1]-V.y0,I[3]-V.y0,H),(i,j)=>j*W+i),by=badness(H,...sp(I[0]-V.x0,I[2]-V.x0,W),(i,j)=>i*W+j);
  const l=cut(bx,(I[0]-V.x0)*k),r=cut(bx.slice().reverse(),(V.x1-I[2])*k),t=cut(by,(I[1]-V.y0)*k),b=cut(by.slice().reverse(),(V.y1-I[3])*k);
  const N={x0:V.x0+l/k,x1:V.x1-r/k,y0:V.y0+t/k,y1:V.y1-b/k};
  // settle each cut edge on the exact design pixel, so details right beside a divider are still checked
  const o={x0:Math.floor(V.x0),y0:Math.floor(V.y0)},w=Math.floor(vw),h=Math.floor(vh),d=pix(draw(D.img,w,h,o.x0,o.y0,w,h)),p=pix(draw(crop(P,toP({x0:o.x0,y0:o.y0,x1:o.x0+w,y1:o.y0+h})).img,w,h));
  const inX=[N.x0-o.x0,N.x1-o.x0],inY=[N.y0-o.y0,N.y1-o.y0],G=[0,1,2].map(c=>{let c0=0,a=0,e=0,f=0,g=0;for(let y=inY[0]+10|0;y<inY[1]-10;y+=5)for(let x=inX[0]+10|0;x<inX[1]-10;x+=5){const i=(y*w+x)*4+c;c0++;a+=p[i];e+=d[i];f+=p[i]*p[i];g+=p[i]*d[i]}const s=(g-a*e/c0)/Math.max(1,f-a*a/c0);return[s,(e-s*a)/c0]});
  const line=(vert,at)=>{const v=[],a=vert?inY:inX;for(let j=Math.max(0,a[0]|0);j<Math.min(vert?h:w,a[1]);j+=2){const i=(vert?j*w+at:at*w+j)*4;let s=0;for(let c=0;c<3;c++)s+=Math.abs(d[i+c]-G[c][0]*p[i+c]-G[c][1]);v.push(s/3)}v.sort((x,y)=>x-y);return v[v.length>>1]||0};
  const settle=(vert,pos,dir)=>{const max=vert?w:h,R0=Math.round(16/k),base=[];for(let i=R0+4;i<R0+40;i+=3){const q=Math.round(pos+dir*i);if(q>=0&&q<max)base.push(line(vert,q))}base.sort((x,y)=>x-y);const lim=Math.max(14,(base[base.length>>1]||0)*2.2);
    let q=Math.round(pos+dir*R0);for(let i=0;i<2*R0;i++){const nx=q-dir;if(nx<0||nx>=max||line(vert,nx)>lim)break;q=nx}return q};
  if(l)N.x0=o.x0+settle(true,N.x0-o.x0,1);if(r)N.x1=o.x0+settle(true,N.x1-o.x0,-1)+1;if(t)N.y0=o.y0+settle(false,N.y0-o.y0,1);if(b)N.y1=o.y0+settle(false,N.y1-o.y0,-1)+1;
  return N}
async function compare(P,D,rect){
  const v=visiblePart(P,D,rect),part=(v.x1-v.x0)*(v.y1-v.y0)/(rect.w*rect.h);
  const view={x0:clamp((v.x0-rect.x)/rect.w),x1:clamp((v.x1-rect.x)/rect.w),y0:clamp((v.y0-rect.y)/rect.h),y1:clamp((v.y1-rect.y)/rect.h)};
  if(part>.985){const c=await comparePart(P,D,rect,false);c.vrect=c.rect;c.view={x0:0,y0:0,x1:1,y1:1};c.visible=1;return c}
  const c=await comparePart(crop(P,view),D,{x:v.x0,y:v.y0,w:v.x1-v.x0,h:v.y1-v.y0},true);
  c.vrect=c.rect;c.rect={...rect,pc:c.rect.pc};c.view=view;c.visible=part;return c}
async function comparePart(P,D,rect,tight){
  const maxR={fast:380,balanced:620,precise:960}[ST.prec];
  const W=Math.round(Math.min(maxR,Math.max(64,rect.w))),H=Math.max(24,Math.round(W*rect.h/rect.w));
  rect=polish(P,D,rect,W,H);await frame();
  const cA=draw(D.img,W,H,rect.x,rect.y,rect.w,rect.h),cB=draw(srcOf(P),W,H),n=W*H,a=pix(cA),b=pix(cB);
  const mask0=new Uint8Array(n);for(let i=0;i<n;i++)if(a[i*4+3]>200)mask0[i]=1;
  // stay clear of the photo's edges, where resampling and the design's own frame create false differences
  const mg=tight?2:Math.max(3,Math.round(Math.min(W,H)*.012)),er=blur(Float32Array.from(mask0),W,H,mg),mask=new Uint8Array(n);let mc=0;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(x>=mg&&y>=mg&&x<W-mg&&y<H-mg&&er[i]>.999){mask[i]=1;mc++}}
  let raw=0;for(let i=0;i<n;i++)if(mask[i])raw+=Math.abs(a[i*4]-b[i*4])+Math.abs(a[i*4+1]-b[i*4+1])+Math.abs(a[i*4+2]-b[i*4+2]);const shift=raw/(mc*3*255);
  const bm=colourFit(a,b,mask,n);await frame();
  // local colour correction: a smooth gain and offset per channel, learnt only from pixels that already agree,
  // so vignettes, gradients and uneven lighting cancel out while the edited areas can't teach the correction anything
  const rad=Math.max(8,Math.round(Math.max(W,H)/9)),wt=new Float32Array(n),bf=new Uint8ClampedArray(n*4);
  {const e=new Float32Array(n);for(let i=0;i<n;i++){let q=0;for(let ch=0;ch<3;ch++)q+=Math.abs(a[i*4+ch]-bm[i*4+ch]);e[i]=q}
   const sm=[];for(let i=0;i<n;i+=7)if(mask0[i])sm.push(e[i]);sm.sort((x,y)=>x-y);const lim=Math.max(36,3*(sm[sm.length>>1]||10));
   for(let i=0;i<n;i++)wt[i]=mask0[i]&&e[i]<lim?1:0}
  const mw=blur(wt,W,H,rad);
  // vignettes and uneven light change all channels by about the same factor, so the channel gains are tied together:
  // a local recolour (blue badge turned green) can't be explained away as "lighting"
  const GA=[],MA=[],MB=[];
  for(let ch=0;ch<3;ch++){const A1=new Float32Array(n),B1=new Float32Array(n),bc=new Float32Array(n);for(let i=0;i<n;i++){A1[i]=a[i*4+ch]*wt[i];bc[i]=bm[i*4+ch];B1[i]=bc[i]*wt[i]}
    const mA=blur(A1,W,H,rad),mB=blur(B1,W,H,rad),cAB=blur(mul(A1,bc),W,H,rad),vB=blur(mul(B1,bc),W,H,rad);
    const ga=new Float32Array(n),ma=new Float32Array(n),mb=new Float32Array(n),lam=160;
    for(let i=0;i<n;i++){const w=mw[i];if(w<.05){ga[i]=1;ma[i]=mb[i]=0;continue}ma[i]=mA[i]/w;mb[i]=mB[i]/w;const cov=cAB[i]/w-ma[i]*mb[i],vb=vB[i]/w-mb[i]*mb[i];ga[i]=clamp((cov+lam)/(vb+lam),.4,2.5)}
    GA.push(ga);MA.push(ma);MB.push(mb)}
  for(let ch=0;ch<3;ch++){const g2=new Float32Array(n),o2=new Float32Array(n);
    for(let i=0;i<n;i++){const gm=(GA[0][i]+GA[1][i]+GA[2][i])/3,g=clamp(GA[ch][i],gm*.92,gm*1.08);g2[i]=g;o2[i]=mw[i]<.05?0:clamp(MA[ch][i]-g*MB[ch][i],-40,40)}
    const sa=blur(g2,W,H,3),sb=blur(o2,W,H,3);for(let i=0;i<n;i++)bf[i*4+ch]=sa[i]*bm[i*4+ch]+sb[i]}
  for(let i=0;i<n;i++)bf[i*4+3]=255;await frame();
  // colour difference (local recolouring)
  const dc=new Float32Array(n);
  for(let ch=0;ch<3;ch++){const ca=new Float32Array(n),cb=new Float32Array(n);for(let i=0;i<n;i++){ca[i]=a[i*4+ch];cb[i]=bf[i*4+ch]}const xa=blur(ca,W,H,1),xb=blur(cb,W,H,1);for(let i=0;i<n;i++){const d=Math.abs(xa[i]-xb[i])/255;if(d>dc[i])dc[i]=d}}
  const dcol=blur(dc,W,H,2);
  // structure change: SSIM contrast-structure term on pre-smoothed luminance (ignores blur, grain, sharpening, JPEG)
  const fA=blur(gray(a,n),W,H,1),fB=blur(gray(bf,n),W,H,1),r=4,m1=blur(fA,W,H,r),m2=blur(fB,W,H,r),s11=blur(mul(fA,fA),W,H,r),s22=blur(mul(fB,fB),W,H,r),s12=blur(mul(fA,fB),W,H,r);
  const sc=new Float32Array(n),eA=new Float32Array(n),eB=new Float32Array(n),C=90;let sm=0,sn=0;
  for(let i=0;i<n;i++){const va=Math.max(0,s11[i]-m1[i]*m1[i]),vb=Math.max(0,s22[i]-m2[i]*m2[i]),cv_=s12[i]-m1[i]*m2[i],cs=(2*cv_+C)/(va+vb+C);eA[i]=va;eB[i]=vb;
    sc[i]=Math.max(va,vb)>30?clamp(1-cs):0;if(mask[i]&&Math.max(va,vb)>30){sm+=cs;sn++}}
  const scs=blur(sc,W,H,1);
  // frame crops: bands along an edge where almost everything differs are parts of the photo the layout cut off, not edits
  const cut={t:0,b:0,l:0,r:0};{const bad=new Uint8Array(n);for(let i=0;i<n;i++)bad[i]=mask0[i]&&(scs[i]>.35||dcol[i]>.16)?1:0;
    const L=i=>.299*a[i*4]+.587*a[i*4+1]+.114*a[i*4+2];
    const gl=gray(a,n),lm=blur(gl,W,H,2),lv=blur(mul(gl,gl),W,H,2),flat=new Uint8Array(n);for(let i=0;i<n;i++)flat[i]=lv[i]-lm[i]*lm[i]<6?1:0;
    // a line is outside the layout's frame when nearly all of it differs, or when the design is one flat colour all along it (a frame or panel) and it differs somewhere
    const judge=(c2,t,s1,s2,fl)=>{if(!t)return 1;const f=c2/t,sd=Math.sqrt(Math.max(0,s2/t-(s1/t)**2));return (sd<3.5&&f>.03)||(fl/t>.93&&f>.05)?1:f};
    const row=y=>{let c2=0,t=0,s1=0,s2=0,fl=0;for(let x=0;x<W;x++){const i=y*W+x;if(mask0[i]){t++;c2+=bad[i];fl+=bad[i]||flat[i];const l=L(i);s1+=l;s2+=l*l}}return judge(c2,t,s1,s2,fl)},
          col=x=>{let c2=0,t=0,s1=0,s2=0,fl=0;for(let y=0;y<H;y++){const i=y*W+x;if(mask0[i]){t++;c2+=bad[i];fl+=bad[i]||flat[i];const l=L(i);s1+=l;s2+=l*l}}return judge(c2,t,s1,s2,fl)};
    while(cut.t<H*.45&&row(cut.t)>(self.BT??.55))cut.t++;while(cut.b<H*.45&&row(H-1-cut.b)>(self.BT??.55))cut.b++;while(cut.l<W*.45&&col(cut.l)>(self.BT??.55))cut.l++;while(cut.r<W*.45&&col(W-1-cut.r)>(self.BT??.55))cut.r++;
    for(const k of['t','b','l','r'])if(cut[k]>0)cut[k]+=mg+2;
    if(cut.t||cut.b||cut.l||cut.r){mc=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(y<cut.t||y>=H-cut.b||x<cut.l||x>=W-cut.r)mask[i]=0;if(mask[i])mc++}}}
  const cropped=1-mc/Math.max(1,mask0.reduce((q,v)=>q+v,0));
  const gA=gray(a,n),gB=gray(bf,n),edA=sobel(fA,W,H),edB=sobel(fB,W,H);
  const pB=cv(W,H);ctx(pB).putImageData(new ImageData(bf,W,H),0,0);const hA=phash(cA),hB=phash(pB);let ham=0;for(let i=0;i<63;i++)ham+=hA[i]!==hB[i];
  return{W,H,rect,mask,mc,cut,cropped,a,b,bf,gA,gB,dcol,sc:scs,eA,eB,edA,edB,ham,shift,smatch:sn?sm/sn:1,edgeCorr:corr(edA,edB,mask)}}

/* ---------- finding and classifying changes ---------- */
const TYPES={
  removed:{t:'Removed',c:'#ff5b3a',d:'Something in the original photo is missing here: a logo, text, object or detail was taken out or painted over.'},
  changed:{t:'Changed',c:'#f0b35a',d:'The content here is different from the original: replaced, reshaped, moved or redrawn.'},
  added:{t:'Added',c:'#4ea3ff',d:'New content sits here that is not in the original photo: text, graphics or an inserted object.'},
  recoloured:{t:'Recoloured',c:'#e879c6',d:'Same shapes, but this area changed colour differently from the rest of the photo.'}};
const MARKS={intact:{t:'Intact',c:'#35d0b4'},hidden:{t:'Not visible',c:'#8a8a86'},...Object.fromEntries(Object.entries(TYPES).map(([k,v])=>[k,{t:v.t,c:v.c}]))};
const VL={
  unchanged:{t:'No content changes',short:'Unchanged',cls:'v-original'},
  changed:{t:'Content changed',short:'Changed',cls:'v-local'},
  missing:{t:'Not used in this design',short:'Not used',cls:'v-missing'}};
function thresholds(){const k=ST.sens/100;return{s:.66-k*.36,c:.30-k*.17}}
function classify(c,x0,y0,x1,y1,sel,T){let n=0,st=0,co=0,ea=0,eb=0;const{W}=c;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=y*W+x;if(sel&&!sel[i])continue;if(!c.mask[i])continue;n++;st+=c.sc[i];co+=c.dcol[i];ea+=c.eA[i];eb+=c.eB[i]}
  if(!n)return null;st/=n;co/=n;ea/=n;eb/=n;
  let type;if(eb>ea*2.2+25)type='removed';else if(ea>eb*2.2+25)type='added';else if(st<T.s*.75&&co>T.c*.8)type='recoloured';else type='changed';
  return{type,st,co,ea,eb}}
function score(c,conf,marks,flip,manual){const inl=c.rect.inl||0,U=c.view;
  const{W,H,mask,mc}=c,n=W*H,T=thresholds();
  const raw=new Float32Array(n);for(let i=0;i<n;i++)raw[i]=mask[i]&&(c.sc[i]>T.s||(ST.recol&&c.dcol[i]>T.c))?1:0;
  const smv=blur(raw,W,H,2),ch=new Uint8Array(n);let cn=0;for(let i=0;i<n;i++)if(smv[i]>.42&&mask[i]){ch[i]=1;cn++}
  const cs=Math.max(3,Math.round(Math.min(W,H)/110)),gw=Math.ceil(W/cs),gh=Math.ceil(H/cs),cell=new Uint16Array(gw*gh),need=Math.ceil(cs*cs*.2);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(ch[y*W+x])cell[(y/cs|0)*gw+(x/cs|0)]++;
  const seen=new Uint8Array(gw*gh),regs=[];
  for(let i=0;i<gw*gh;i++){if(cell[i]<need||seen[i])continue;const q=[i];seen[i]=1;let x0=1e9,y0=1e9,x1=-1,y1=-1,cnt=0;
    while(q.length){const j=q.pop(),x=j%gw,y=j/gw|0;cnt+=cell[j];x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=gw||ny>=gh)continue;const k=ny*gw+nx;if(!seen[k]&&cell[k]>=need){seen[k]=1;q.push(k)}}}
    const X0=x0*cs,Y0=y0*cs,X1=Math.min(W,(x1+1)*cs),Y1=Math.min(H,(y1+1)*cs);
    regs.push({x0:X0,y0:Y0,x1:X1,y1:Y1,cnt})}
  // merge boxes that touch or nearly touch (one edited logo can break into pieces)
  const gap=Math.max(3,Math.round(Math.min(W,H)*.008));let merged=true;
  while(merged){merged=false;for(let i=0;i<regs.length&&!merged;i++)for(let j=i+1;j<regs.length;j++){const a=regs[i],b=regs[j];
    if(a.x0-gap<b.x1&&b.x0-gap<a.x1&&a.y0-gap<b.y1&&b.y0-gap<a.y1){regs[i]={x0:Math.min(a.x0,b.x0),y0:Math.min(a.y0,b.y0),x1:Math.max(a.x1,b.x1),y1:Math.max(a.y1,b.y1),cnt:a.cnt+b.cnt};regs.splice(j,1);merged=true;break}}}
  const kept=[];for(const r of regs){if(r.cnt<Math.max(n*.0006,30)||r.x1-r.x0<5||r.y1-r.y0<5)continue;const k=classify(c,r.x0,r.y0,r.x1,r.y1,ch,T);if(k)kept.push({x:r.x0,y:r.y0,w:r.x1-r.x0,h:r.y1-r.y0,area:r.cnt/mc,...k})}
  regs.length=0;regs.push(...kept);regs.sort((a,b)=>b.area-a.area);
  // user-marked areas (logos): stored in original-photo fractions
  const mk=(marks||[]).map((m,k)=>{const fx=flip?1-m.x-m.w:m.x,ux=v=>(v-U.x0)/(U.x1-U.x0)*W,uy=v=>(v-U.y0)/(U.y1-U.y0)*H,
      X0=clamp(Math.floor(ux(fx)),0,W),Y0=clamp(Math.floor(uy(m.y)),0,H),X1=clamp(Math.ceil(ux(fx+m.w)),0,W),Y1=clamp(Math.ceil(uy(m.y+m.h)),0,H),full=(ux(fx+m.w)-ux(fx))*(uy(m.y+m.h)-uy(m.y));
    let tot=0,vis=0,chg=0;for(let y=Y0;y<Y1;y++)for(let x=X0;x<X1;x++){const i=y*W+x;tot++;if(mask[i]){vis++;if(ch[i])chg++}}
    const box={x:X0,y:Y0,w:X1-X0,h:Y1-Y0,name:m.name||`Logo ${k+1}`};
    if(!tot||vis/tot<.5||vis/full<.5)return{...box,status:'hidden',frac:0};
    const frac=chg/vis;if(frac<.04)return{...box,status:'intact',frac};
    return{...box,status:classify(c,X0,Y0,X1,Y1,ch,T)?.type||'changed',frac}});
  let v;
  // a photo that shares neither matching details nor edges with its best spot was not used here: say so instead of listing nonsense differences
  if(conf<.42||(!inl&&!manual&&(c.edgeCorr<.45||c.rect.w<40))||(c.ham>=18&&c.edgeCorr<.4&&c.smatch<.45))v='missing';else v=regs.length||mk.some(m=>m.status!=='intact'&&m.status!=='hidden')?'changed':'unchanged';
  const counts={removed:0,changed:0,added:0,recoloured:0};regs.forEach(r=>counts[r.type]++);
  return{v,T,ch,chPct:cn/mc,regs,marks:mk,counts}}
function explain(it){const s=it.sc,c=it.c;
  if(s.v==='missing')return`This design doesn't contain this photo: none of the photo's own details line up with it. If it shows the same person or object, it was made from a different picture or generated, so there is nothing to compare pixel by pixel. Run the AI inspection to compare logos, text, hands and objects by eye. If you know the photo is in there, use Adjust placement.`;
  const f=c.shift<.04?'':` Colour grading and filters (${c.shift<.1?'light':c.shift<.22?'moderate':'strong'}) were detected and ignored.`;
  if(s.v==='unchanged')return`Everything in the original photo is still there with the same shapes.${f}${s.marks.length?` All ${s.marks.length} marked area${s.marks.length>1?'s are':' is'} intact.`:''}`;
  const parts=Object.entries(s.counts).filter(e=>e[1]).map(([k,v])=>`${v} ${TYPES[k].t.toLowerCase()}`);
  return`${s.regs.length} area${s.regs.length===1?'':'s'} of the photo differ in content (${parts.join(', ')||'marked areas only'}), covering ${(s.chPct*100).toFixed(1)}% of it.${f} Check each one below.`}
export { S, ST, loadAsset, srcOf, locate, compare, VL, TYPES, MARKS, score, explain, thresholds };
