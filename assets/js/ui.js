/* Retrace · ui — workspace, results, viewers, exports and history */
import { $, $$, clamp, RM, frame, esc, pct, fmtB, store, mulberry, toast, cv, ctx, draw, pix, gray, blur, corr, sub, mul, sobel, HOT, COOL, ramp, mapImg, fft1, power2, radial, grayCanvas } from './util.js';
import { S, ST, loadAsset, srcOf, pickPts, makeEval, locate, polish, histMatch, phash, compare, VL, score, explain } from './engine.js';
import { readMeta } from './meta.js';
import { forensics } from './forensics.js';
import { grain, mkLand, mkCity, mkFlower } from './demo.js';
import { countTo, scramble, typeText, observe } from './fx.js';

$('#sens').value=ST.sens;$('#sensV').textContent=ST.sens;$('#prec').value=ST.prec;$('#colr').checked=ST.colr;$('#mirr').checked=ST.mirr;
function saveSet(){ST.sens=+$('#sens').value;ST.prec=$('#prec').value;ST.colr=$('#colr').checked;ST.mirr=$('#mirr').checked;store.set('retrace.settings',ST)}
$('#sens').addEventListener('input',()=>{$('#sensV').textContent=$('#sens').value;saveSet()});
$('#sens').addEventListener('change',()=>{if(S.res&&!S.busy)rescoreAll()});
['#prec','#colr','#mirr'].forEach(s=>$(s).addEventListener('change',saveSet));

async function addPhotos(files){
  let n=0;for(const f of files){if(!/^image\//.test(f.type)&&!/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name))continue;
    try{S.photos.push(await loadAsset(f));n++}catch(e){toast(`Couldn't read ${f.name}. Try JPEG or PNG.`)}}
  if(n)toast(`${n} photo${n>1?'s':''} added`);renderThumbs()}
async function setDesign(f){try{S.design=await loadAsset(f);renderDesign()}catch(e){toast(`Couldn't read ${f.name}. Try JPEG or PNG.`)}}
function renderThumbs(){
  $('#thumbs').innerHTML=S.photos.map((p,i)=>{const it=S.res?.items.find(t=>t.id===p.id);
    return`<div class="th" data-id="${p.id}"><img src="${p.url}" alt=""><span class="idx">${i+1}</span>${it?`<span class="st">${esc(VL[it.sc.v].short)}</span>`:''}<span class="n">${esc(p.name)}</span><button class="x" aria-label="Remove ${esc(p.name)}">×</button></div>`}).join('');
  countTo($('#stA'),S.photos.length);
}
$('#thumbs').addEventListener('click',e=>{const b=e.target.closest('.x');if(!b)return;const id=b.closest('.th').dataset.id;S.photos=S.photos.filter(p=>p.id!==id);renderThumbs()});
function renderDesign(){const d=S.design,pv=$('#dprev');if(!d){pv.classList.remove('on');$('#dD').classList.remove('hide');return}
  $('#dimg').src=d.url;$('#dmeta').textContent=`${d.name} · ${d.w}×${d.h} · ${fmtB(d.size)}`;pv.classList.add('on');$('#dD').classList.add('hide')}
$('#fP').addEventListener('change',e=>{addPhotos([...e.target.files]);e.target.value=''});
$('#fD').addEventListener('change',e=>{if(e.target.files[0])setDesign(e.target.files[0]);e.target.value=''});
$('#clrP').addEventListener('click',()=>{S.photos=[];renderThumbs()});
$('#clrD').addEventListener('click',()=>{S.design=null;renderDesign()});
for(const[z,fn]of[['#zP',fs=>addPhotos(fs)],['#zD',fs=>fs[0]&&setDesign(fs[0])]]){const el=$(z);
  el.addEventListener('dragover',e=>{e.preventDefault();el.classList.add('drag')});
  el.addEventListener('dragleave',e=>{if(!el.contains(e.relatedTarget))el.classList.remove('drag')});
  el.addEventListener('drop',e=>{e.preventDefault();el.classList.remove('drag');fn([...e.dataTransfer.files])});
  el.addEventListener('pointerenter',()=>S.zone=z==='#zP'?'P':'D')}
addEventListener('paste',e=>{const fs=[...(e.clipboardData?.items||[])].filter(i=>i.type.startsWith('image/')).map(i=>i.getAsFile()).filter(Boolean);if(!fs.length)return;
  if(S.zone==='D'||(!S.design&&S.photos.length))setDesign(fs[0]);else addPhotos(fs)});

/* ================= analysis flow ================= */
const P_=$('#prog'),setP=(v,t)=>{$('#pbar').style.width=pct(v)+'%';$('#ppct').textContent=pct(v)+'%';if(t!=null)typeText($('#ptxt'),t)};
async function analyse(){
  if(S.busy)return;if(!S.design)return toast('Add a design first');if(!S.photos.length)return toast('Add at least one raw photo');
  S.busy=true;$('#go').disabled=true;P_.classList.add('on');$('#dprev').classList.add('scanning');saveSet();
  const t0=performance.now(),D=S.design,items=[],np=S.photos.length,tot=np+2;
  try{
    setP(.02,'Reading metadata and hidden labels');await frame();
    const dMeta=await readMeta(D);
    for(let i=0;i<np;i++){const P=S.photos[i],base=(i+1)/tot;
      setP(base-.9/tot,`Searching the design for photo ${i+1} of ${np}`);
      P.meta=P.meta||await readMeta(P);
      if(!P.manual||!P.rect){P.flip=false;P.flipC=null;let r=await locate(P,D,v=>setP(base-.9/tot+v*.8/tot));
        if(ST.mirr&&r.conf<.75){P.flip=true;const r2=await locate(P,D);if(r2.conf>r.conf+.03)r=r2;else P.flip=false}
        P.rect=r}
      setP(base-.1/tot,`Comparing grain, structure and edges of photo ${i+1}`);await frame();
      items.push(await runItem(P))}
    setP((np+1)/tot,'Running error level, noise and spectrum checks');await frame();
    const F=await forensics(D);
    S.res={at:Date.now(),items,dMeta,F,ms:performance.now()-t0};
    setP(1,`Done in ${((performance.now()-t0)/1000).toFixed(1)} s`);
    renderAll();saveHistory();
    setTimeout(()=>$('#results').scrollIntoView({behavior:RM?'auto':'smooth'}),250);
  }catch(e){console.error(e);toast('Analysis failed: '+e.message)}
  finally{S.busy=false;$('#go').disabled=false;$('#dprev').classList.remove('scanning');setTimeout(()=>P_.classList.remove('on'),2500)}}
async function runItem(P){const c=await compare(P,S.design,P.rect);c.rect.conf=P.rect.conf;
  return{id:P.id,name:P.name,P,rect:c.rect,c,sc:score(c,P.rect.conf),v:null,get ai(){return this.sc.ai}}}
function finalize(it){it.v=it.sc.v;return it}
function rescoreAll(){for(const it of S.res.items){it.sc=score(it.c,it.rect.conf);finalize(it)}renderAll(true)}
function overall(){const R=S.res,found=R.items.filter(i=>i.sc.v!=='missing');
  let sc=found.length?Math.max(...found.map(i=>i.sc.ai)):null;
  const metaAI=R.dMeta.ai,photoAI=R.items.some(i=>i.P.meta?.ai);
  if(metaAI)sc=Math.max(sc??0,92);
  let cover=0;{const D=S.design,g=60,gh=Math.round(g*D.h/D.w),m=new Uint8Array(g*gh);for(const i of found){const r=i.rect;for(let y=Math.max(0,r.y/D.h*gh|0);y<Math.min(gh,(r.y+r.h)/D.h*gh);y++)for(let x=Math.max(0,r.x/D.w*g|0);x<Math.min(g,(r.x+r.w)/D.w*g);x++)m[y*g+x]=1}cover=m.reduce((s,v)=>s+v,0)/(g*gh)}
  let title,cls,sub;
  if(sc==null){title='Photos not found';cls='v-missing';sub="None of the photos could be located in the design with confidence. The design may not use them, or they were transformed beyond recognition."}
  else if(metaAI){title='AI generation declared';cls='v-regen';sub='The design file itself carries an AI-generation label in its metadata.'}
  else if(found.some(i=>i.sc.v==='regen')){title='Likely AI-regenerated';cls='v-regen';sub='At least one photo was rebuilt: the composition survives but its original texture was replaced.'}
  else if(found.some(i=>i.sc.v==='local')){title='Altered with new content';cls='v-local';sub='Parts of the photos were replaced with content that is not in the originals, as AI generative fill or retouching would do.'}
  else if(found.some(i=>i.sc.v==='edited')){title='Edited, mostly original';cls='v-edited';sub='The photos are used but show edits beyond colour grading. Review the highlighted areas.'}
  else{title='Uses your original photos';cls='v-original';sub=found.length<R.items.length?'The photos that were found keep their original grain and structure. Some photos were not found in the design.':'The located photos keep their original grain and structure. No sign of AI regeneration.'}
  return{sc,title,cls,sub,found:found.length,cover,metaAI,photoAI}}

/* ================= rendering ================= */
const col=v=>v==null?'var(--mute)':v<25?'var(--ok)':v<45?'var(--mid)':'var(--acc)';
function renderAll(quiet){
  const R=S.res,O=overall();R.O=O;
  const arc=2*Math.PI*88;
  $('#resBody').innerHTML=`
  <div class="card reveal">
    <div class="over">
      <div class="gauge"><svg viewBox="0 0 200 200"><circle class="trk" cx="100" cy="100" r="88" fill="none" stroke-width="14"/><circle class="val" id="gv" cx="100" cy="100" r="88" fill="none" stroke-width="14" stroke-linecap="round" stroke="${col(O.sc)}" stroke-dasharray="${arc}" stroke-dashoffset="${arc}"/></svg>
        <div class="ctr"><div><div class="num" id="gn">${O.sc==null?'–':0}</div><div class="lab">AI manipulation likelihood</div></div></div></div>
      <div>
        <h2 class="verdict ${O.cls}" id="vt"></h2>
        <p class="muted" style="font-size:17px;max-width:60ch">${esc(O.sub)}</p>
        <div class="chips">
          <span class="chip">${R.items.length} photo${R.items.length>1?'s':''} checked</span>
          <span class="chip">${O.found} located in the design</span>
          <span class="chip">${pct(O.cover)}% of the design covered by your photos</span>
          ${R.dMeta.ai?'<span class="chip ai">AI label in design metadata</span>':''}
          ${O.photoAI?'<span class="chip ai">A "raw" photo carries an AI label</span>':''}
          ${R.items.some(i=>i.P.meta?.camera)?'<span class="chip okc">Camera data in raw photos</span>':''}
        </div>
        <div>${R.items.map((it,i)=>`<div class="prow" data-go="pc-${it.id}"><span class="pn">${i+1}. ${esc(it.name)}</span><div class="track"><i data-w="${it.sc.ai??0}" style="background:${col(it.sc.ai)}"></i></div><span class="pv" style="color:${col(it.sc.ai)}">${it.sc.ai??'–'}</span></div>`).join('')}</div>
      </div>
    </div>
    <div class="mapwrap">
      <div class="stack2" id="map"><canvas id="mapA"></canvas><canvas id="mapB"></canvas></div>
      <div class="legend"><h3>Where your photos sit</h3><p class="small muted">Outlines show where each photo was found. Filled marks are regions that don't match the original. Anything outside the outlines came from somewhere else: text, graphics, or content none of your photos contain.</p>
        ${R.items.map((it,i)=>`<div class="lg"><i style="background:${colHex(it.sc)}"></i><span><b>${i+1}. ${esc(it.name)}</b><br><span class="small ${VL[it.sc.v].cls}">${VL[it.sc.v].t}</span>${it.sc.v!=='missing'?` <span class="small muted">· match ${pct(it.rect.conf)}%${it.P.flip?' · mirrored':''}${it.P.manual?' · placed by hand':''}</span>`:''}</span></div>`).join('')}
      </div>
    </div>
  </div>
  ${R.items.map((it,i)=>photoCard(it,i)).join('')}`;
  // animate
  requestAnimationFrame(()=>requestAnimationFrame(()=>{$('#gv').style.strokeDashoffset=arc*(1-(O.sc??0)/100);$$('.track i').forEach(t=>t.style.width=t.dataset.w+'%')}));
  if(O.sc!=null)countTo($('#gn'),O.sc,1700);scramble($('#vt'),O.title,1100);
  $$('.prow').forEach(r=>r.addEventListener('click',()=>$('#'+r.dataset.go).scrollIntoView({behavior:'smooth',block:'start'})));
  drawMap();R.items.forEach(it=>mountCard(it));
  renderForensics();renderExports();renderThumbs();observe();
}
function colHex(sc){return sc.v==='original'?'#35d0b4':sc.v==='edited'?'#f0b35a':sc.v==='missing'?'#8a8a86':'#ff5b3a'}
const MODES=[['side','Side by side'],['swipe','Swipe'],['onion','Onion skin'],['blink','Blink'],['heat','Heatmap'],['diff','Difference ×4'],['ssim','Structure'],['texture','Texture match'],['edges','Edges'],['noise','Grain']];
function metric(lab,val,good,txt,hint){const w=pct(clamp(good));return`<div class="m"><div class="top"><span>${lab}</span><b>${txt}</b></div><div class="track" style="height:7px;margin-top:5px"><i data-w="${w}" style="background:${good>.7?'var(--ok)':good>.45?'var(--mid)':'var(--acc)'}"></i></div><div class="hint">${hint}</div></div>`}
function photoCard(it,i){const s=it.sc,c=it.c,miss=s.v==='missing';
  return`<div class="card pc reveal" id="pc-${it.id}">
   <div class="pch"><img src="${it.P.url}" alt=""><div class="tt"><h3>${i+1}. ${esc(it.name)}</h3><div class="small muted">${it.P.w}×${it.P.h} · ${miss?'no confident match · showing the closest candidate':`found at ${Math.round(it.rect.w)}×${Math.round(it.rect.h)} px in the design (${(it.rect.w/it.P.w*100).toFixed(0)}% scale)${it.P.flip?' · mirrored':''}`}</div></div>
     <span class="badge ${VL[s.v].cls}">${VL[s.v].t}</span>${!miss?`<span class="pv" style="font-family:var(--disp);font-size:34px;color:${col(s.ai)}">${s.ai}</span>`:''}</div>
   <div class="pgrid">
     <div>
       <div class="modes" role="tablist">${MODES.map((m,k)=>`<button data-m="${m[0]}" class="${k===4?'on':''}" title="Key ${(k+1)%10}">${m[1]}</button>`).join('')}</div>
       <div class="view"><canvas></canvas></div>
       <div class="vbar"><span class="lbl vlab">Heatmap of differences</span><input type="range" class="vsl hide" min="0" max="100" value="50" aria-label="Blend"><button class="btn sm lp">Loupe</button></div>
     </div>
     <div>
       <div class="metrics">
        ${metric('Structural similarity',c.ssm,(c.ssm-.45)/.5,(c.ssm*100).toFixed(1)+'%','Shapes, light and shadow (SSIM).')}
        ${metric('Grain and texture match',s.midClean,(s.midClean-.2)/.65,(s.midClean*100).toFixed(0)+'%','Does the original micro-texture survive outside edited areas?')}
        ${metric('Textured areas that lost their grain',s.texLoss,1-(s.texLoss-.05)/.5,(s.texLoss*100).toFixed(0)+'%','High values point to re-generation or heavy denoising.')}
        ${metric('Edge alignment',c.edgeCorr,(c.edgeCorr-.35)/.55,(c.edgeCorr*100).toFixed(0)+'%','Outlines in the same place.')}
        ${metric('Changed area',s.chPct,1-s.chPct/.25,(s.chPct*100).toFixed(1)+'%',`${s.regs.length} region${s.regs.length===1?'':'s'} above the sensitivity threshold.`)}
        ${metric('Perceptual hash distance',c.ham,1-c.ham/24,c.ham+' / 63 bits','Under 10 means the same picture.')}
        ${metric('Fine detail ratio',c.detail,1-Math.abs(Math.log(c.detail))/1.2,c.detail.toFixed(2)+'×','High-frequency energy in the design versus the photo. Far from 1 means smoothing or invented detail.')}
        ${metric('Colour grading',c.shift,1-c.shift/.6,c.shift<.03?'None':c.shift<.1?'Light':c.shift<.25?'Moderate':'Strong','Measured before compensation; grading alone is not manipulation.')}
       </div>
       <div><div class="speclab" style="margin-top:14px"><span>Frequency spectrum <b style="color:var(--acc)">design</b> vs <b style="color:var(--ok)">photo</b></span><span>coarse → fine</span></div><svg class="spec" viewBox="0 0 300 100" preserveAspectRatio="none">${specPath(c.rA,c.rB)}</svg></div>
     </div>
   </div>
   <div class="explain ${s.v==='original'?'good':''}">${esc(explain(it))}</div>
   ${s.regs.length&&!miss?`<div class="regions">${s.regs.slice(0,12).map((r,k)=>`<span class="rg" data-k="${k}">Region ${k+1} · ${(r.area*100).toFixed(1)}% · strength ${pct(clamp(r.str/.5))}%</span>`).join('')}</div>`:''}
   <div class="pcact"><button class="btn sm adj">Adjust placement</button><button class="btn sm sv hide">Save heatmap</button><button class="btn sm svc hide">Save comparison</button></div>
  </div>`}
function specPath(a,b){const all=[...a,...b].filter(v=>v>0),mn=Math.min(...all),mx=Math.max(...all),pts=arr=>arr.map((v,i)=>`${(i/(arr.length-1)*300).toFixed(1)},${(95-(v-mn)/(mx-mn||1)*88).toFixed(1)}`).join(' ');
  return`<polyline points="${pts(b)}" fill="none" stroke="#35d0b4" stroke-width="2" vector-effect="non-scaling-stroke"/><polyline points="${pts(a)}" fill="none" stroke="#ff5b3a" stroke-width="2" vector-effect="non-scaling-stroke"/>`}

/* per-photo viewer */
function imgs(it){if(it._im)return it._im;const c=it.c,s=it.sc,{W,H}=c,n=W*H;const A=new ImageData(Uint8ClampedArray.from(c.a),W,H);for(let i=0;i<n;i++)A.data[i*4+3]=c.mask[i]?255:0;
  const B=new ImageData(Uint8ClampedArray.from(c.bn),W,H);
  const toC=id=>{const k=cv(id.width,id.height);ctx(k).putImageData(id,0,0);return k};
  const heat=new ImageData(W,H);for(let i=0;i<n;i++){const g=c.gA[i]*.42,t=clamp((c.dif[i]-s.thr*.5)/(.45)),h=ramp(HOT,.35+t*.65),al=s.ch[i]?.9:t*.55;heat.data.set([g*(1-al)+h[0]*al,g*(1-al)+h[1]*al,g*(1-al)+h[2]*al,c.mask[i]?255:40],i*4)}
  const diff=new ImageData(W,H);for(let i=0;i<n;i++)for(let k=0;k<3;k++){diff.data[i*4+k]=Math.min(255,Math.abs(c.a[i*4+k]-c.bn[i*4+k])*4)}for(let i=0;i<n;i++)diff.data[i*4+3]=255;
  const ssim=mapImg(c.ss,W,H,v=>ramp(HOT,1-clamp(v)),c.mask);
  const tex=new ImageData(W,H);for(let i=0;i<n;i++){const g=c.gA[i]*.35;let col=[g,g,g];if(c.tex[i]){const v=clamp(c.lc[i]);col=v>.5?ramp(COOL,.3+v*.7):ramp(HOT,.4+(1-v)*.6)}tex.data.set([...col,c.mask[i]?255:40],i*4)}
  const ed=new ImageData(W,H);let em=0;for(let i=0;i<n;i++)em=Math.max(em,c.eA[i],c.eB[i]);em=em*.35||1;for(let i=0;i<n;i++){const a=clamp(c.eA[i]/em),b=clamp(c.eB[i]/em);ed.data.set([255*a*.98+40*b,91*a+208*b,58*a+180*b,255],i*4)}
  const ns=new ImageData(W*2+6,H);const amp=v=>clamp(128+v*9,0,255);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x,o1=(y*(W*2+6)+x)*4,o2=(y*(W*2+6)+x+W+6)*4,va=amp(c.fineA[i]),vb=amp(c.fineB[i]);ns.data.set([va,va,va,255],o1);ns.data.set([vb,vb,vb,255],o2)}
  return it._im={A:toC(A),B:toC(B),heat:toC(heat),diff:toC(diff),ssim:toC(ssim),tex:toC(tex),ed:toC(ed),ns:toC(ns)}}
const MLAB={side:'Design (left) · original photo (right)',swipe:'Drag to swipe: original photo on the left, design on the right',onion:'Slide to fade between original and design',blink:'Alternates between original and design',heat:'Heatmap of differences · boxes mark changed regions',diff:'Raw difference ×4 after colour matching',ssim:'Structure map · bright = structure changed',texture:'Texture match · teal = original grain kept · red = grain replaced',edges:'Edges · red = design only · teal = photo only · white = both',noise:'Grain residual: design (left) · original (right)'};
function mountCard(it){const card=$('#pc-'+it.id),cvs=card.querySelector('.view canvas'),sl=card.querySelector('.vsl'),lab=card.querySelector('.vlab');
  const V={mode:'heat',t:.5,blink:0,hi:-1};it.V=V;
  const render=()=>{const I=imgs(it),{W,H}=it.c,x=ctx(cvs);let w=W,h=H;if(V.mode==='side'||V.mode==='noise')w=W*2+6;if(cvs.width!==w||cvs.height!==h){cvs.width=w;cvs.height=h}x.clearRect(0,0,w,h);
    switch(V.mode){case'side':x.drawImage(I.A,0,0);x.drawImage(I.B,W+6,0);break;
      case'swipe':{const sx=Math.round(W*V.t);x.drawImage(I.A,0,0);x.drawImage(I.B,0,0,sx,H,0,0,sx,H);x.fillStyle='#fff';x.fillRect(sx-1,0,2,H);x.beginPath();x.arc(sx,H/2,12,0,7);x.fill();x.fillStyle='#ff5b3a';x.beginPath();x.arc(sx,H/2,5,0,7);x.fill();break}
      case'onion':x.drawImage(I.B,0,0);x.globalAlpha=V.t;x.drawImage(I.A,0,0);x.globalAlpha=1;break;
      case'blink':x.drawImage(V.blink?I.A:I.B,0,0);x.fillStyle='rgba(0,0,0,.6)';x.fillRect(8,8,96,26);x.fillStyle='#fff';x.font='600 14px Inter,sans-serif';x.fillText(V.blink?'Design':'Original',16,26);break;
      case'heat':x.drawImage(I.heat,0,0);boxes(x);break;case'diff':x.drawImage(I.diff,0,0);break;case'ssim':x.drawImage(I.ssim,0,0);boxes(x);break;
      case'texture':x.drawImage(I.tex,0,0);break;case'edges':x.drawImage(I.ed,0,0);break;case'noise':x.drawImage(I.ns,0,0);break}};
  const boxes=x=>{it.sc.regs.slice(0,12).forEach((r,k)=>{x.strokeStyle=k===V.hi?'#fff':'#ff5b3a';x.lineWidth=k===V.hi?3:2;x.setLineDash([6,4]);x.strokeRect(r.x+.5,r.y+.5,r.w,r.h);x.setLineDash([]);x.fillStyle='#ff5b3a';x.fillRect(r.x,r.y-18<0?r.y:r.y-18,22,18);x.fillStyle='#fff';x.font='700 12px Inter,sans-serif';x.fillText(k+1,r.x+6,(r.y-18<0?r.y:r.y-18)+13)})};
  const setMode=m=>{V.mode=m;card.querySelectorAll('.modes button').forEach(b=>b.classList.toggle('on',b.dataset.m===m));lab.textContent=MLAB[m];sl.classList.toggle('hide',!(m==='swipe'||m==='onion'));
    clearInterval(V.bi);if(m==='blink')V.bi=setInterval(()=>{if(!document.body.contains(cvs))return clearInterval(V.bi);V.blink^=1;render()},550);render()};
  it.setMode=setMode;
  card.querySelector('.modes').addEventListener('click',e=>{const b=e.target.closest('button');if(b){setMode(b.dataset.m);S.lastCard=it}});
  sl.addEventListener('input',()=>{V.t=sl.value/100;render()});
  let drag=false;const pos=e=>{const r=cvs.getBoundingClientRect();return clamp((e.clientX-r.left)/r.width)};
  cvs.addEventListener('pointerdown',e=>{S.lastCard=it;if(V.mode==='swipe'||V.mode==='onion'){drag=true;cvs.setPointerCapture(e.pointerId);V.t=pos(e);sl.value=V.t*100;render()}});
  cvs.addEventListener('pointermove',e=>{if(drag){V.t=pos(e);sl.value=V.t*100;render()}loupeMove(e,cvs)});
  cvs.addEventListener('pointerup',()=>drag=false);cvs.addEventListener('pointerleave',()=>{$('#loupe').style.display='none'});
  card.querySelector('.lp').addEventListener('click',e=>{LOUPE=!LOUPE;e.currentTarget.classList.toggle('pri',LOUPE);toast(LOUPE?'Loupe on: hover the image':'Loupe off')});
  card.querySelectorAll('.rg').forEach(r=>{r.addEventListener('mouseenter',()=>{V.hi=+r.dataset.k;if(V.mode!=='heat'&&V.mode!=='ssim')setMode('heat');else render()});r.addEventListener('mouseleave',()=>{V.hi=-1;render()});r.addEventListener('click',()=>{V.hi=+r.dataset.k;setMode('heat')})});
  card.querySelector('.adj').addEventListener('click',()=>openAlign(it.P));
  const sv=card.querySelector('.sv'),svc=card.querySelector('.svc');
  sv.classList.remove('hide');svc.classList.remove('hide');
  sv.addEventListener('click',async()=>{const k=cv(it.c.W,it.c.H),x=ctx(k);x.drawImage(imgs(it).heat,0,0);const m=V.mode;V.mode='heat';boxes(x);V.mode=m;save(fileBase(it.name)+'-heatmap.png',await new Promise(r=>k.toBlob(r,'image/png')))});
  svc.addEventListener('click',async()=>save(fileBase(it.name)+'-'+V.mode+'.png',await new Promise(r=>cvs.toBlob(r,'image/png'))));
  card.addEventListener('pointerenter',()=>S.lastCard=it);
  setMode('heat')}
let LOUPE=false;
function loupeMove(e,src){const L=$('#loupe');if(!LOUPE){L.style.display='none';return}const r=src.getBoundingClientRect(),sx=(e.clientX-r.left)/r.width*src.width,sy=(e.clientY-r.top)/r.height*src.height;
  L.style.display='block';L.style.left=(e.clientX+20)+'px';L.style.top=(e.clientY-185)+'px';const c=L.querySelector('canvas'),x=ctx(c),z=40*src.width/r.width/3;x.imageSmoothingEnabled=false;x.fillStyle='#000';x.fillRect(0,0,170,170);x.drawImage(src,sx-z,sy-z,z*2,z*2,0,0,170,170)}

/* design map with marching outlines */
let mapRAF;
function drawMap(){const D=S.design,box=$('#map'),A=$('#mapA'),B=$('#mapB'),M=Math.min(1,1000/Math.max(D.w,D.h)),W=Math.round(D.w*M),H=Math.round(D.h*M);
  A.width=B.width=W;A.height=B.height=H;ctx(A).drawImage(D.img,0,0,W,H);
  const x=ctx(B),items=S.res.items;cancelAnimationFrame(mapRAF);let off=0;
  const tick=()=>{x.clearRect(0,0,W,H);items.forEach((it,i)=>{if(it.sc.v==='missing')return;const r=it.rect,c=colHex(it.sc),k=r.w/it.c.W;
      x.fillStyle=c+'55';it.sc.regs.forEach(g=>x.fillRect((r.x+g.x*k)*M,(r.y+g.y*k)*M,g.w*k*M,g.h*k*M));
      x.strokeStyle=c;x.lineWidth=2.5;x.setLineDash([10,6]);x.lineDashOffset=-off;x.strokeRect(r.x*M,r.y*M,r.w*M,r.h*M);x.setLineDash([]);
      x.fillStyle=c;x.beginPath();x.arc(r.x*M+16,r.y*M+16,13,0,7);x.fill();x.fillStyle='#111';x.font='800 14px Syne,sans-serif';x.textAlign='center';x.fillText(i+1,r.x*M+16,r.y*M+21);x.textAlign='start'});
    off+=.4;if(!RM&&document.body.contains(B))mapRAF=requestAnimationFrame(tick)};tick()}

/* forensics section */
function metaBlock(A,m,role){const f=m.flags,ff=m.fields;
  return`<div class="card reveal"><h3 style="word-break:break-word">${esc(role)}: ${esc(A.name)}</h3><p class="small muted">${esc(m.format)} · ${A.w}×${A.h} · ${fmtB(A.size)}</p>
  ${f.length?f.map(x=>`<div class="flag ${x.kind}"><i></i><div><b>${esc(x.lab)}</b><br><code>${esc(x.snip.slice(0,140))}</code></div></div>`).join(''):`<div class="flag"><i></i><div>No AI or editing-software labels found.${role==='Design'?' Most platforms strip metadata, so absence proves nothing.':''}</div></div>`}
  ${m.camera?'<div class="flag ok"><i></i><div>Camera capture data present.</div></div>':''}
  ${ff.length?`<table style="margin-top:8px"><tbody>${ff.slice(0,16).map(r=>`<tr><th>${esc(r[0])}</th><td>${esc(r[1])}</td></tr>`).join('')}</tbody></table>`:''}</div>`}
function renderForensics(){const R=S.res,F=R.F,D=S.design;
  $('#forBody').innerHTML=`<div class="fgrid">
   <div class="card reveal"><h3>Error level analysis</h3><p class="small muted">The design is re-saved as JPEG and compared with itself. Pasted or generated areas often re-compress differently and glow brighter or darker than their surroundings. Text and sharp edges always glow.</p><div class="fimg"><canvas id="fEla"></canvas></div></div>
   <div class="card reveal"><h3>Noise consistency</h3><p class="small muted">Sensor grain per block. A real photo has even grain; AI-made or pasted areas are often smooth or carry a different grain. ${pct(F.smoothShare)}% of detailed blocks are unusually clean.</p><div class="fimg"><canvas id="fNm"></canvas></div></div>
   <div class="card reveal"><h3>Frequency spectrum</h3><p class="small muted">Bright dots or grid lines away from the centre point to resampling, upscaling or generator patterns. ${F.peaks>40?`<b style="color:var(--acc)">${F.peaks} strong periodic peaks found.</b>`:`${F.peaks} periodic peaks, within the normal range.`}</p><div class="fimg" style="max-width:360px"><canvas id="fSp"></canvas></div></div>
  </div>
  <h3 style="margin:28px 0 12px">Metadata and hidden labels</h3>
  <div class="fgrid">${metaBlock(D,R.dMeta,'Design')}${R.items.map((it,i)=>metaBlock(it.P,it.P.meta,'Photo '+(i+1))).join('')}</div>`;
  const put=(id,im)=>{const c=$(id);c.width=im.width;c.height=im.height;ctx(c).putImageData(im,0,0)};put('#fEla',F.ela);put('#fNm',F.nm);put('#fSp',F.sp)}

/* exports */
let DL=null,SAMPLE=null;
const fileBase=n=>n.replace(/\.[^.]+$/,'').replace(/[^\w-]+/g,'-').slice(0,40)||'image';
async function save(name,data){
  if(DL){try{await DL.save({filename:name,data});toast('Saved '+name)}catch(e){if(e?.code!=='declined')toast("Couldn't save: "+(e?.message||e?.code||'unavailable'))}return}
  // standalone website: ordinary browser download
  const type=/\.html$/.test(name)?'text/html':/\.json$/.test(name)?'application/json':'image/png',blob=data instanceof Blob?data:new Blob([data],{type});
  const url=URL.createObjectURL(blob),a=Object.assign(document.createElement('a'),{href:url,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);toast('Downloaded '+name)}
function summaryText(){const R=S.res,O=R.O;return[`Retrace report · ${new Date(R.at).toLocaleString()}`,`Design: ${S.design.name} (${S.design.w}×${S.design.h})`,`Verdict: ${O.title} · AI manipulation likelihood ${O.sc??'n/a'}/100`,`Photos located: ${O.found}/${R.items.length} · design covered by photos: ${pct(O.cover)}%`,
  ...R.items.map((it,i)=>`${i+1}. ${it.name}: ${VL[it.sc.v].t}${it.sc.ai!=null?` · score ${it.sc.ai} · SSIM ${(it.c.ssm*100).toFixed(1)}% · texture match ${pct(it.sc.midClean)}% · changed ${(it.sc.chPct*100).toFixed(1)}% in ${it.sc.regs.length} regions`:''}`),
  R.dMeta.flags.length?'Design metadata: '+R.dMeta.flags.map(f=>f.lab).join('; '):'Design metadata: no AI labels found'].join('\n')}
function reportData(){const R=S.res;return{tool:'Retrace',date:new Date(R.at).toISOString(),settings:{...ST},design:{name:S.design.name,w:S.design.w,h:S.design.h,metadata:R.dMeta.fields,flags:R.dMeta.flags},overall:{score:R.O.sc,verdict:R.O.title,coverage:R.O.cover},
  photos:R.items.map(it=>({name:it.name,verdict:VL[it.sc.v].t,score:it.sc.ai,placement:{x:Math.round(it.rect.x),y:Math.round(it.rect.y),w:Math.round(it.rect.w),h:Math.round(it.rect.h),mirrored:it.P.flip,match:+it.rect.conf.toFixed(3)},
   ssim:+it.c.ssm.toFixed(4),textureMatch:+it.sc.midClean.toFixed(4),textureLoss:+it.sc.texLoss.toFixed(4),edgeAlignment:+it.c.edgeCorr.toFixed(4),changedArea:+it.sc.chPct.toFixed(4),phashDistance:it.c.ham,detailRatio:+it.c.detail.toFixed(3),
   regions:it.sc.regs.map(r=>{const k=it.rect.w/it.c.W;return{x:Math.round(it.rect.x+r.x*k),y:Math.round(it.rect.y+r.y*k),w:Math.round(r.w*k),h:Math.round(r.h*k),area:+r.area.toFixed(4)}}),metadata:it.P.meta?.fields,flags:it.P.meta?.flags}))}}
function htmlReport(){const R=S.res,O=R.O,map=cv($('#mapA').width,$('#mapA').height);ctx(map).drawImage($('#mapA'),0,0);ctx(map).drawImage($('#mapB'),0,0);
  const rows=R.items.map((it,i)=>{const im=it.sc.v!=='missing'?imgs(it).heat.toDataURL('image/jpeg',.85):'';return`<section><h2>${i+1}. ${esc(it.name)} — ${VL[it.sc.v].t}${it.sc.ai!=null?' · '+it.sc.ai+'/100':''}</h2><p>${esc(explain(it))}</p>${im?`<img src="${im}">`:''}</section>`}).join('');
  return`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Retrace report</title><style>body{font:16px/1.5 system-ui;max-width:900px;margin:40px auto;padding:0 20px;color:#151515}img{max-width:100%;border-radius:8px}h1{font-size:34px}pre{white-space:pre-wrap;background:#f3f1ec;padding:14px;border-radius:8px}</style></head><body><h1>${esc(O.title)} · ${O.sc??'–'}/100</h1><p>${esc(O.sub)}</p><img src="${map.toDataURL('image/jpeg',.85)}"><pre>${esc(summaryText())}</pre>${rows}</body></html>`}
function renderExports(){const e=$('#exp');e.innerHTML=`<button class="btn sm" id="cp">Copy summary</button><button class="btn sm" id="dh">Download report (.html)</button><button class="btn sm" id="dj">Data (.json)</button>`;
  $('#cp').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(summaryText());toast('Summary copied')}catch(err){toast('Copy was blocked by the browser')}});
  $('#dh').addEventListener('click',()=>save('retrace-report.html',htmlReport()));$('#dj').addEventListener('click',()=>save('retrace-report.json',JSON.stringify(reportData(),null,2)))}

/* history */
function saveHistory(){const R=S.res,O=R.O,t=draw(S.design.img,64,64*S.design.h/S.design.w);
  const h=store.get('retrace.history',[]);h.unshift({at:R.at,name:S.design.name,n:R.items.length,sc:O.sc,title:O.title,th:t.toDataURL('image/jpeg',.6)});store.set('retrace.history',h.slice(0,24));renderHistory()}
function renderHistory(){const h=store.get('retrace.history',[]);
  $('#hBody').innerHTML=h.length?`<div class="hlist">${h.map(x=>`<div class="hi reveal in"><img src="${/^data:image\//.test(x.th)?x.th:''}" alt=""><div style="min-width:0"><b>${esc(x.name)}</b><span class="small muted">${esc(x.title)} · ${x.n} photo${x.n>1?'s':''}<br>${new Date(x.at).toLocaleString()}</span></div><span class="sc" style="color:${col(x.sc)}">${x.sc??'–'}</span></div>`).join('')}</div>`:'<div class="empty">No checks yet.</div>'}
$('#clrH').addEventListener('click',()=>{store.set('retrace.history',[]);renderHistory();toast('History cleared')});

/* ================= alignment editor ================= */
const AL={P:null,r:null,k:1,op:.55,drag:null};
function openAlign(P){const D=S.design;AL.P=P;AL.r={...P.rect};AL.flip=P.flip;$('#alFl').checked=P.flip;
  const c=$('#alCv'),M=Math.min(1,1060/D.w,(innerHeight*.62)/D.h);c.width=Math.round(D.w*M);c.height=Math.round(D.h*M);AL.k=M;$('#alT').textContent='Adjust placement: '+P.name;
  $('#alDlg').showModal();drawAl();c.focus()}
function drawAl(){const c=$('#alCv'),x=ctx(c),k=AL.k,r=AL.r,P=AL.P;x.clearRect(0,0,c.width,c.height);x.drawImage(S.design.img,0,0,c.width,c.height);
  x.globalAlpha=AL.op;const pf=AL.flip;P.flip=pf;x.drawImage(srcOf(P),r.x*k,r.y*k,r.w*k,r.h*k);x.globalAlpha=1;
  x.strokeStyle='#ff5b3a';x.lineWidth=2;x.strokeRect(r.x*k,r.y*k,r.w*k,r.h*k);x.fillStyle='#ff5b3a';x.fillRect((r.x+r.w)*k-9,(r.y+r.h)*k-9,18,18);
  $('#alInfo').textContent=`x ${Math.round(r.x)} · y ${Math.round(r.y)} · ${Math.round(r.w)}×${Math.round(r.h)} px`}
{const c=$('#alCv');const pt=e=>{const b=c.getBoundingClientRect();return[(e.clientX-b.left)/b.width*c.width/AL.k,(e.clientY-b.top)/b.height*c.height/AL.k]};
  c.addEventListener('pointerdown',e=>{const[x,y]=pt(e),r=AL.r,hs=14/AL.k;c.setPointerCapture(e.pointerId);
    AL.drag={mode:Math.abs(x-(r.x+r.w))<hs&&Math.abs(y-(r.y+r.h))<hs?'size':'move',x,y,r:{...r}}});
  c.addEventListener('pointermove',e=>{if(!AL.drag)return;const[x,y]=pt(e),d=AL.drag,dx=x-d.x,dy=y-d.y;
    if(d.mode==='move')AL.r={...d.r,x:d.r.x+dx,y:d.r.y+dy};else{const w=Math.max(10,d.r.w+dx);AL.r={...d.r,w,h:e.shiftKey?Math.max(10,d.r.h+dy):w*d.r.h/d.r.w}}drawAl()});
  c.addEventListener('pointerup',()=>AL.drag=null);
  c.addEventListener('keydown',e=>{const s=e.shiftKey?10:1,r=AL.r;let h=true;
    if(e.key==='ArrowLeft')r.x-=s;else if(e.key==='ArrowRight')r.x+=s;else if(e.key==='ArrowUp')r.y-=s;else if(e.key==='ArrowDown')r.y+=s;
    else if(e.key==='+'||e.key==='='){const f=1.005**s;r.x-=r.w*(f-1)/2;r.y-=r.h*(f-1)/2;r.w*=f;r.h*=f}else if(e.key==='-'){const f=1/1.005**s;r.x-=r.w*(f-1)/2;r.y-=r.h*(f-1)/2;r.w*=f;r.h*=f}else h=false;
    if(h){e.preventDefault();e.stopPropagation();drawAl()}})}
$('#alOp').addEventListener('input',e=>{AL.op=e.target.value/100;drawAl()});
$('#alFl').addEventListener('change',e=>{AL.flip=e.target.checked;drawAl()});
$('#alX').addEventListener('click',()=>{AL.P.flip=AL.P.rect?AL.P.flip:false;$('#alDlg').close()});
$('#alAuto').addEventListener('click',async()=>{const b=$('#alAuto');b.disabled=true;b.textContent='Searching…';AL.P.flip=AL.flip;const r=await locate(AL.P,S.design);AL.r=r;b.disabled=false;b.textContent='Auto-detect again';drawAl();toast(`Best match ${pct(r.conf)}%`)});
$('#alGo').addEventListener('click',async()=>{const P=AL.P;P.flip=AL.flip;P.flipC=null;
  // score the manual placement with NCC for confidence
  const r=AL.r,W=Math.round(Math.min(400,Math.max(64,r.w))),H=Math.max(24,Math.round(W*r.h/r.w));
  const ga=gray(pix(draw(S.design.img,W,H,r.x,r.y,r.w,r.h)),W*H),gb=gray(pix(draw(srcOf(P),W,H)),W*H),al=pix(draw(S.design.img,W,H,r.x,r.y,r.w,r.h)),m=new Uint8Array(W*H);for(let i=0;i<W*H;i++)m[i]=al[i*4+3]>200?1:0;
  P.rect={...r,conf:Math.max(.43,corr(blur(ga,W,H,1),blur(gb,W,H,1),m))};P.manual=true;$('#alDlg').close();
  if(!S.res)return toast('Placement saved. Press Analyse.');
  toast('Re-checking…');await frame();const idx=S.res.items.findIndex(i=>i.id===P.id),it=finalize(await runItem(P));if(idx>=0)S.res.items[idx]=it;else S.res.items.push(it);renderAll();$('#pc-'+P.id)?.scrollIntoView({behavior:'smooth'})});

/* ================= Claude second opinion ================= */
async function initCaps(){try{const u=self.claude?.use;if(!u)return;
  u('downloads').then(d=>{DL=d;if(S.res)renderAll(true)}).catch(()=>{});
  const s=await u('sample');if(s){const lim=await s.limits?.().catch(()=>null);if(lim&&lim.images){SAMPLE=s;$('#claudeSec').classList.remove('hide');observe()}}}catch(e){}}
async function blobOf(img,max){const k=Math.min(1,max/Math.max(img.width,img.height)),c=draw(img,img.width*k,img.height*k);return new Promise(r=>c.toBlob(r,'image/jpeg',.88))}
$('#askC').addEventListener('click',async()=>{if(!SAMPLE)return;if(!S.res)return toast('Run an analysis first');const b=$('#askC'),out=$('#cOut');b.disabled=true;out.textContent='Thinking…';
  try{const items=S.res.items.slice(0,4),images=[await blobOf(S.design.img,1200)];for(const it of items)images.push(await blobOf(it.P.img,800));
    const prompt=`You are an image-forensics assistant. Image 1 is a finished design. Images 2-${images.length} are the original raw photos the designer was supposed to use, in this order: ${items.map((t,i)=>`${i+2}=${t.name}`).join(', ')}.
A local tool measured the following (higher AI score = more of the original was replaced; texture match compares camera grain; changed area uses colour-compensated pixel difference):
${summaryText()}
Give a concise second opinion in plain text (no markdown headings, no tables): 1) for each photo, whether it appears to be used as-is, retouched, partly AI-filled, or re-generated by AI, citing visible clues (hands, text, repeated patterns, impossible details, smoothed textures, missing or added objects); 2) whether parts of the design look AI-generated even though they are not in any photo; 3) an overall verdict with your confidence. Be candid about uncertainty; never claim certainty you don't have. Under 300 words.`;
    const r=await SAMPLE(prompt,{images,modelTier:'default',onText:({text})=>{out.textContent=text}});out.textContent=r.text}
  catch(e){out.textContent=e?.code==='rate_limited'?'Claude is busy right now. Try again in a minute.':e?.code==='not_granted'?'Permission was not granted.':'Could not get a second opinion: '+(e?.message||e?.code)}
  finally{b.disabled=false}});

async function demo(){const b=$('#demo');b.disabled=true;b.textContent='Generating…';await frame();
  const L=mkLand(),C=mkCity(),F=mkFlower(),D=cv(1400,1800),x=ctx(D);
  x.fillStyle='#ece5d8';x.fillRect(0,0,1400,1800);x.fillStyle='#1b1b1d';x.font='800 120px Syne,sans-serif';x.fillText('Late light',100,180);x.font='500 34px Inter,sans-serif';x.fillStyle='#55524c';x.fillText('A photo series · Autumn issue',104,230);
  // 1 authentic with grading
  x.filter='saturate(1.25) contrast(1.08) brightness(1.04)';x.drawImage(L,100,260,1200,800);x.filter='none';
  // 2 local AI-style fill: object added + building removed
  const c2=cv(900,1200),y=ctx(c2);y.drawImage(C,0,0);const mg=y.createRadialGradient(610,300,10,610,300,95);mg.addColorStop(0,'#fff8e6');mg.addColorStop(.7,'#f2e2b8');mg.addColorStop(1,'rgba(242,226,184,0)');y.fillStyle=mg;y.beginPath();y.arc(610,300,95,0,7);y.fill();
  const pg=y.createLinearGradient(0,620,0,1110);pg.addColorStop(0,'#5a3456');pg.addColorStop(1,'#cf7047');y.fillStyle=pg;y.filter='blur(6px)';y.fillRect(140,640,200,470);y.filter='none';
  x.drawImage(c2,100,1100,480,640);
  // 3 regenerated: blurred, warped, new grain
  const c3=cv(1000,1000),z=ctx(c3);z.filter='blur(2.2px)';for(let s=0;s<1000;s+=4)z.drawImage(F,0,s,1000,4,Math.sin(s*.03)*3,s+Math.sin(s*.011)*2,1000,4);z.filter='none';grain(c3,9,999);
  x.drawImage(c3,640,1100,660,660);
  x.fillStyle='#1b1b1d';x.font='600 26px Inter,sans-serif';x.fillText('retrace sample · generated in your browser',100,1780);
  const toFile=(c,n,q)=>new Promise(r=>c.toBlob(bl=>r(new File([bl],n,{type:'image/jpeg'})),'image/jpeg',q));
  S.photos=[];S.res=null;
  for(const[c,n]of[[L,'lake-sunset.jpg'],[C,'city-night.jpg'],[F,'garden-bloom.jpg']])S.photos.push(await loadAsset(await toFile(c,n,.93)));
  S.design=await loadAsset(await toFile(D,'poster-design.jpg',.9));renderThumbs();renderDesign();b.disabled=false;b.textContent='Load sample set';await analyse()}
$('#demo').addEventListener('click',demo);
$('#go').addEventListener('click',analyse);

/* keyboard */
$('#kbBtn').addEventListener('click',()=>$('#kbDlg').showModal());$('#kbX').addEventListener('click',()=>$('#kbDlg').close());
addEventListener('keydown',e=>{if(e.target.closest('input,select,textarea,dialog')||e.metaKey||e.ctrlKey||e.altKey)return;const k=e.key.toLowerCase();
  if(k==='a')analyse();else if(k==='s')demo();else if(k==='?')$('#kbDlg').showModal();
  else if(k==='l'){LOUPE=!LOUPE;toast(LOUPE?'Loupe on':'Loupe off')}
  else if(/^[0-9]$/.test(k)&&S.lastCard?.setMode){const i=(+k+9)%10;if(MODES[i])S.lastCard.setMode(MODES[i][0])}
  else if(k==='b'&&S.lastCard?.setMode)S.lastCard.setMode(S.lastCard.V.mode==='blink'?'heat':'blink')});

renderHistory();observe();initCaps();
// open mid-use: generate the sample set on first load
setTimeout(()=>{if(!S.design&&!S.photos.length)demo()},900);
