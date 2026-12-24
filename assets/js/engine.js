/* Retrace · engine — locating photos in the design, aligning and comparing them */
import { $, $$, clamp, RM, frame, esc, pct, fmtB, store, mulberry, toast, cv, ctx, draw, pix, gray, blur, corr, sub, mul, sobel, HOT, COOL, ramp, mapImg, fft1, power2, radial, grayCanvas } from './util.js';

/* ================= state ================= */
const S={photos:[],design:null,res:null,lastCard:null,zone:'P',busy:false};
const set0=store.get('retrace.settings',{});
const ST=Object.assign({sens:55,prec:'balanced',colr:true,mirr:true},set0);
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
  for(let k=0;k<K;k++){const s=k<K*.6?strong:c,p=s[Math.floor(r()*s.length)];out.push([(p[0]+.5)/w,(p[1]+.5)/h])}return out}
function makeEval(D,dw,dh,Dg,P,pts){
  // robust sparse correlation: points are split into a 3×3 grid, correlation is computed per cell and the worst cells are dropped,
  // so a local edit (an added object, a removed building) can't hide the true position
  const K=pts.length,cache=new Map(),src=srcOf(P),G=3,NC=G*G,cell=Uint8Array.from(pts,p=>Math.min(G-1,p[1]*G|0)*G+Math.min(G-1,p[0]*G|0));
  const sd=new Float64Array(NC),sd2=new Float64Array(NC),st=new Float64Array(NC),cn=new Float64Array(NC),vals=new Float64Array(NC);
  for(let i=0;i<K;i++)cn[cell[i]]++;
  function tmpl(tw,th){const k=tw+'x'+th;if(cache.has(k))return cache.get(k);
    const c=draw(src,tw,th),g=blur(gray(pix(c),tw*th),tw,th,1),t=new Float32Array(K),off=new Int32Array(K),m=new Float64Array(NC),ts=new Float64Array(NC);
    for(let i=0;i<K;i++){const x=Math.min(tw-1,pts[i][0]*tw|0),y=Math.min(th-1,pts[i][1]*th|0);t[i]=g[y*tw+x];off[i]=y*dw+x;m[cell[i]]+=t[i]}
    for(let c2=0;c2<NC;c2++)m[c2]/=cn[c2]||1;for(let i=0;i<K;i++){t[i]-=m[cell[i]];ts[cell[i]]+=t[i]*t[i]}
    let tot=0;for(let c2=0;c2<NC;c2++){ts[c2]=Math.sqrt(ts[c2]);tot+=ts[c2]}
    const o={t,off,ts,ok:Uint8Array.from(ts,v=>v>tot/NC*.15&&v>4?1:0)};if(cache.size>400)cache.clear();cache.set(k,o);return o}
  function at(o,x,y){const b=y*dw+x,t=o.t,off=o.off;sd.fill(0);sd2.fill(0);st.fill(0);
    for(let i=0;i<K;i++){const d=Dg[b+off[i]],c2=cell[i];sd[c2]+=d;sd2[c2]+=d*d;st[c2]+=t[i]*d}
    let nv=0;for(let c2=0;c2<NC;c2++){if(!o.ok[c2])continue;const v=sd2[c2]-sd[c2]*sd[c2]/cn[c2];vals[nv++]=v>1e-6?st[c2]/(o.ts[c2]*Math.sqrt(v)):0}
    if(!nv)return 0;const a=vals.subarray(0,nv).sort(),drop=nv>=6?2:nv>=4?1:0;let s=0;for(let i=drop;i<nv;i++)s+=a[i];return s/(nv-drop)}
  function score(x,y,w,h){const tw=Math.round(w),th=Math.round(h),X=Math.round(x),Y=Math.round(y);if(tw<6||th<6||X<0||Y<0||X+tw>dw||Y+th>dh)return-2;return at(tmpl(tw,th),X,Y)}
  return{tmpl,at,score}}
async function locate(P,D,prog){
  // coarse
  const cs=Math.min(1,220/Math.max(D.w,D.h)),dw=Math.max(8,Math.round(D.w*cs)),dh=Math.max(8,Math.round(D.h*cs));
  const Dg=blur(gray(pix(draw(D.img,dw,dh)),dw*dh),dw,dh,1);
  const ps=Math.min(1,200/Math.max(P.w,P.h)),pw=Math.max(8,Math.round(P.w*ps)),ph=Math.max(8,Math.round(P.h*ps));
  const pts=pickPts(blur(gray(pix(draw(srcOf(P),pw,ph)),pw*ph),pw,ph,1),pw,ph,360,11);
  const E=makeEval(D,dw,dh,Dg,P,pts),asp=P.h/P.w;
  const maxW=Math.min(dw,dh/asp),minW=Math.max(12,Math.min(maxW*.9,dw*.07)),N=34,ratio=Math.pow(maxW/minW,1/(N-1));
  const cands=[];
  for(let s=0;s<N;s++){const tw=Math.round(minW*Math.pow(ratio,s)),th=Math.round(tw*asp);if(th<8||tw>dw||th>dh)continue;
    const o=E.tmpl(tw,th),stp=tw>70?2:1;let best=-2,bx=0,by=0;
    for(let y=0;y<=dh-th;y+=stp)for(let x=0;x<=dw-tw;x+=stp){const v=E.at(o,x,y);if(v>best){best=v;bx=x;by=y}}
    cands.push({x:bx,y:by,w:tw,h:th,s:best});if(s%3===0){prog&&prog(s/N*.6);await frame()}}
  cands.sort((a,b)=>b.s-a.s);
  // fine
  const fs=Math.min(1,720/Math.max(D.w,D.h)),fw=Math.max(8,Math.round(D.w*fs)),fh=Math.max(8,Math.round(D.h*fs));
  const Fg=blur(gray(pix(draw(D.img,fw,fh)),fw*fh),fw,fh,1);
  const ps2=Math.min(1,420/Math.max(P.w,P.h)),qw=Math.round(P.w*ps2),qh=Math.round(P.h*ps2);
  const pts2=pickPts(blur(gray(pix(draw(srcOf(P),qw,qh)),qw*qh),qw,qh,1),qw,qh,900,23);
  const F=makeEval(D,fw,fh,Fg,P,pts2),k=fw/dw;
  let top=null;
  // verify every scale's best at fine resolution (with a small local search), keep the strongest few
  const ver=[];for(const c of cands){let best=null;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const r={x:(c.x+dx*.5)*k,y:(c.y+dy*.5)*k,w:c.w*k,h:c.w*k*asp},v=F.score(r.x,r.y,r.w,r.h);if(!best||v>best.v)best={r,v}}ver.push(best)}
  ver.sort((a,b)=>b.v-a.v);await frame();
  for(const cc of ver.slice(0,4)){let r=cc.r,b=cc.v;
    for(const st of[6,3,2,1,.5]){let imp=true,guard=0;while(imp&&guard++<12){imp=false;
      const sw=Math.max(1,r.w*st*.004);
      for(const d of[[st,0,0,0],[-st,0,0,0],[0,st,0,0],[0,-st,0,0],[0,0,sw,sw*asp],[0,0,-sw,-sw*asp],[-st,-st*asp,2*st,2*st*asp],[st,st*asp,-2*st,-2*st*asp],[0,0,sw,0],[0,0,-sw,0],[0,0,0,sw],[0,0,0,-sw]]){
        const n={x:r.x+d[0],y:r.y+d[1],w:r.w+d[2],h:r.h+d[3]};if(Math.abs(n.h/n.w/asp-1)>.06)continue;const v=F.score(n.x,n.y,n.w,n.h);if(v>b+1e-4){b=v;r=n;imp=true}}}}
    if(!top||b>top.s)top={...r,s:b};await frame()}
  prog&&prog(.9);
  return{x:top.x/fs,y:top.y/fs,w:top.w/fs,h:top.h/fs,conf:top.s}}

/* sub-pixel polish at comparison resolution */
function polish(P,D,rect,W,H){
  const B=blur(gray(pix(draw(srcOf(P),W,H)),W*H),W,H,1),idx=[];for(let y=2;y<H-2;y+=3)for(let x=2;x<W-2;x+=3)idx.push(y*W+x);
  const bv=Float32Array.from(idx,i=>B[i]);
  const sc=r=>{const a=pix(draw(D.img,W,H,r.x,r.y,r.w,r.h)),g=new Float32Array(W*H);for(let i=0;i<W*H;i++)g[i]=.299*a[i*4]+.587*a[i*4+1]+.114*a[i*4+2];
    const gb=blur(g,W,H,1),av=Float32Array.from(idx,i=>gb[i]),m=Uint8Array.from(idx,i=>a[i*4+3]>200?1:0);return corr(av,bv,m)};
  let r={...rect},b=sc(r);const px=rect.w/W;
  for(const st of[1,.5,.25]){let imp=true,g=0;while(imp&&g++<10){imp=false;const d=st*px;
    for(const m of[[d,0,0,0],[-d,0,0,0],[0,d,0,0],[0,-d,0,0],[-d/2,-d/2*r.h/r.w,d,d*r.h/r.w],[d/2,d/2*r.h/r.w,-d,-d*r.h/r.w],[0,0,d,0],[0,0,-d,0],[0,0,0,d],[0,0,0,-d]]){const n={x:r.x+m[0],y:r.y+m[1],w:r.w+m[2],h:r.h+m[3]},v=sc(n);if(v>b+1e-5){b=v;r=n;imp=true}}}}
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
async function compare(P,D,rect){
  const maxR={fast:340,balanced:540,precise:860}[ST.prec];
  const W=Math.round(Math.min(maxR,Math.max(64,rect.w))),H=Math.max(24,Math.round(W*rect.h/rect.w));
  rect=polish(P,D,rect,W,H);await frame();
  const cA=draw(D.img,W,H,rect.x,rect.y,rect.w,rect.h),cB=draw(srcOf(P),W,H),n=W*H,a=pix(cA),b=pix(cB);
  const mask=new Uint8Array(n);let mc=0;for(let i=0;i<n;i++)if(a[i*4+3]>200){mask[i]=1;mc++}
  const bn=ST.colr?histMatch(a,b,mask,n):Uint8ClampedArray.from(b);
  // colour shift (raw)
  let shift=0;for(let ch=0;ch<3;ch++){let ma=0,mb=0,va=0,vb=0;for(let i=0;i<n;i++)if(mask[i]){ma+=a[i*4+ch];mb+=b[i*4+ch]}ma/=mc;mb/=mc;
    for(let i=0;i<n;i++)if(mask[i]){va+=(a[i*4+ch]-ma)**2;vb+=(b[i*4+ch]-mb)**2}shift+=Math.abs(ma-mb)/255+Math.abs(Math.log((Math.sqrt(va)+1)/(Math.sqrt(vb)+1)))*.5}
  shift/=3;
  const gA=gray(a,n),gB=gray(bn,n);
  // per-channel blurred diff
  const diff=new Float32Array(n);
  for(let ch=0;ch<3;ch++){const ca=new Float32Array(n),cb=new Float32Array(n);for(let i=0;i<n;i++){ca[i]=a[i*4+ch];cb[i]=bn[i*4+ch]}
    const ba=blur(ca,W,H,1),bb=blur(cb,W,H,1);for(let i=0;i<n;i++){const d=Math.abs(ba[i]-bb[i])/255;if(d>diff[i])diff[i]=d}}
  const dif=blur(diff,W,H,2);await frame();
  // SSIM
  const r=3,m1=blur(gA,W,H,r),m2=blur(gB,W,H,r),s11=blur(mul(gA,gA),W,H,r),s22=blur(mul(gB,gB),W,H,r),s12=blur(mul(gA,gB),W,H,r);
  const C1=6.5025,C2=58.5225,ss=new Float32Array(n);let ssm=0;
  for(let i=0;i<n;i++){const u1=m1[i],u2=m2[i],v1=Math.max(0,s11[i]-u1*u1),v2=Math.max(0,s22[i]-u2*u2),cv_=s12[i]-u1*u2;ss[i]=((2*u1*u2+C1)*(2*cv_+C2))/((u1*u1+u2*u2+C1)*(v1+v2+C2));if(mask[i])ssm+=ss[i]}
  ssm/=mc;
  // texture / grain
  const bA1=blur(gA,W,H,1),bB1=blur(gB,W,H,1),bA4=blur(gA,W,H,4),bB4=blur(gB,W,H,4);
  const midA=sub(bA1,bA4),midB=sub(bB1,bB4),fineA=sub(gA,bA1),fineB=sub(gB,bB1);
  const lr=6,lab=blur(mul(midA,midB),W,H,lr),laa=blur(mul(midA,midA),W,H,lr),lbb=blur(mul(midB,midB),W,H,lr);
  const lc=new Float32Array(n),tex=new Uint8Array(n);let texN=0;
  for(let i=0;i<n;i++){lc[i]=laa[i]>1e-6&&lbb[i]>1e-6?lab[i]/Math.sqrt(laa[i]*lbb[i]):0;if(mask[i]&&laa[i]>2.5&&lbb[i]>2.5){tex[i]=1;texN++}}
  const eA=sobel(bA1,W,H),eB=sobel(bB1,W,H);await frame();
  const hA=phash(cA),pB=cv(W,H);ctx(pB).putImageData(new ImageData(bn,W,H),0,0);const hB=phash(pB);
  let ham=0;for(let i=0;i<63;i++)ham+=hA[i]!==hB[i];
  // spectrum
  const N=128,pA=power2(grayCanvas(cA,N),N),pBp=power2(grayCanvas(pB,N),N),rA=radial(pA,N,48),rB=radial(pBp,N,48);
  const hf=arr=>arr.slice(24).reduce((s,v)=>s+v,0)/arr.slice(4,24).reduce((s,v)=>s+v,1e-9);
  const detail=hf(rA)/(hf(rB)||1);
  return{W,H,rect,mask,mc,a,bn,b,cB,gA,gB,dif,ss,ssm,midA,midB,fineA,fineB,lc,tex,texN,eA,eB,ham,rA,rB,detail,shift,
    midCorr:corr(midA,midB,mask),fineCorr:corr(fineA,fineB,mask),edgeCorr:corr(eA,eB,mask)}}

/* ================= scoring ================= */
const VL={
  original:{t:'Original photo used',short:'Original',cls:'v-original'},
  local:{t:'Locally altered',short:'Altered',cls:'v-local'},
  regen:{t:'Regenerated',short:'Regenerated',cls:'v-regen'},
  edited:{t:'Heavily edited',short:'Edited',cls:'v-edited'},
  missing:{t:'Not found in design',short:'Not found',cls:'v-missing'}};
function score(c,conf){
  const {W,H,mask,dif,tex,lc,mc}=c,n=W*H,thr=.30-ST.sens/100*.22;
  const raw=new Uint8Array(n);for(let i=0;i<n;i++)raw[i]=mask[i]&&dif[i]>thr?1:0;
  const sm=blur(Float32Array.from(raw),W,H,2),ch=new Uint8Array(n);let cn=0;for(let i=0;i<n;i++)if(sm[i]>.45&&mask[i]){ch[i]=1;cn++}
  // regions via cell grid
  const cs=4,gw=Math.ceil(W/cs),gh=Math.ceil(H/cs),cell=new Uint8Array(gw*gh);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(ch[y*W+x])cell[(y/cs|0)*gw+(x/cs|0)]++;
  const seen=new Uint8Array(gw*gh),regs=[];
  for(let i=0;i<gw*gh;i++){if(cell[i]<3||seen[i])continue;const q=[i];seen[i]=1;let x0=1e9,y0=1e9,x1=-1,y1=-1,cnt=0;
    while(q.length){const j=q.pop(),x=j%gw,y=j/gw|0;cnt+=cell[j];x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
      for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=gw||ny>=gh)continue;const k=ny*gw+nx;if(!seen[k]&&cell[k]>=3){seen[k]=1;q.push(k)}}}
    if(cnt>=n*.0015&&(x1-x0)>=1&&(y1-y0)>=1){let sd=0,sc=0;const X0=x0*cs,Y0=y0*cs,X1=Math.min(W,(x1+1)*cs),Y1=Math.min(H,(y1+1)*cs);for(let y=Y0;y<Y1;y+=2)for(let x=X0;x<X1;x+=2){sd+=dif[y*W+x];sc++}
      regs.push({x:X0,y:Y0,w:X1-X0,h:Y1-Y0,area:cnt/n,str:sd/sc})}}
  regs.sort((a,b)=>b.area-a.area);
  const chPct=cn/mc;
  // texture coherence outside changed areas
  const clean=new Uint8Array(n);for(let i=0;i<n;i++)clean[i]=mask[i]&&!ch[i]?1:0;
  const midClean=corr(c.midA,c.midB,clean);
  let tl=0,tt=0;for(let i=0;i<n;i++)if(tex[i]&&!ch[i]){tt++;if(lc[i]<.35)tl++}
  const texLoss=tt?tl/tt:0;
  const s1=clamp((c.ssm-.45)/.5),s2=clamp((midClean-.55)/.4),s3=clamp((c.edgeCorr-.35)/.55),s4=1-clamp(chPct/.25),s5=1-clamp((texLoss-.05)/.5);
  const integ=.2*s1+.4*s2+.1*s3+.2*s4+.1*s5;
  let ai=Math.round((1-integ)*100);
  let v;
  if(conf<.42||(c.ham>=18&&c.edgeCorr<.4&&c.ssm<.45)){v='missing';ai=null}
  else if(ai<24&&chPct<.02)v='original';
  else if(midClean<.7||(texLoss>.45&&midClean<.8)){v='regen';ai=Math.max(ai,55)}
  else if(chPct>=.012&&regs.length){v='local';ai=Math.max(ai,35)}
  else if(ai<30)v='original';
  else v='edited';
  return{ai,v,thr,ch,chPct,regs,midClean,texLoss}}
function explain(it){const s=it.sc,c=it.c;switch(s.v){
  case'original':return`The photo's own grain and micro-texture are still there (texture match ${pct(s.midClean)}%), and edges line up. What changed is limited to scaling, compression${c.shift>.04?' and colour grading':''}.`;
  case'local':return`The photo is used, but ${s.regs.length} region${s.regs.length>1?'s':''} covering ${(s.chPct*100).toFixed(1)}% of it were replaced. The rest still carries the original texture, which is the typical trace of retouching, object removal or AI generative fill in the marked areas.`;
  case'regen':return`The composition matches but the fine texture does not: ${pct(s.texLoss)}% of the detailed areas lost the original grain (texture match only ${pct(s.midClean)}%). This is typical of an AI re-render (image-to-image), AI upscaling or very heavy denoising.`;
  case'edited':return`Changes go beyond colour grading: filters, sharpening, warping or partial regeneration. Look at the structure and texture maps to see where.`;
  default:return`Couldn't confidently find this photo in the design (the best candidate shares only ${pct(Math.max(0,it.c.edgeCorr))}% of its edges). It may be unused, heavily cropped, rotated or regenerated beyond recognition. Use Adjust placement to position it by hand.`}}

export { S, ST, loadAsset, srcOf, pickPts, makeEval, locate, polish, histMatch, phash, compare, VL, score, explain };
