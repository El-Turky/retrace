/* Retrace · ui — workspace, results, viewers, logo marks, exports and history */
import { $, $$, clamp, RM, frame, esc, pct, fmtB, store, toast, cv, ctx, draw, pix, gray, blur, corr, ramp, HOT } from './util.js?v=11';
import { S, ST, loadAsset, srcOf, locate, compare, VL, TYPES, MARKS, score, explain } from './engine.js?v=11';
import { grain, mkLand, mkShop, mkCan, logoNova } from './demo.js?v=11';
import { countTo, scramble, typeText, observe } from './fx.js?v=11';

/* ================= settings ================= */
$('#sens').value=ST.sens;$('#sensV').textContent=ST.sens;$('#prec').value=ST.prec;$('#recol').checked=ST.recol;$('#mirr').checked=ST.mirr;
function saveSet(){ST.sens=+$('#sens').value;ST.prec=$('#prec').value;ST.recol=$('#recol').checked;ST.mirr=$('#mirr').checked;store.set('retrace.settings',ST)}
$('#sens').addEventListener('input',()=>{$('#sensV').textContent=$('#sens').value;saveSet()});
$('#sens').addEventListener('change',()=>{if(S.res&&!S.busy)rescoreAll()});
$('#recol').addEventListener('change',()=>{saveSet();if(S.res&&!S.busy)rescoreAll()});
['#prec','#mirr'].forEach(s=>$(s).addEventListener('change',saveSet));

/* ================= loading ================= */
async function addPhotos(files){
  S.sample=false;dispatchEvent(new Event('retrace:reset'));let n=0;for(const f of files){if(!/^image\//.test(f.type)&&!/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name))continue;
    try{const p=await loadAsset(f);p.marks=[];S.photos.push(p);n++}catch(e){toast(`Couldn't read ${f.name}. Try JPEG or PNG.`)}}
  if(n)toast(`${n} photo${n>1?'s':''} added · use the target button to mark logos`);renderThumbs()}
async function setDesign(f){S.sample=false;dispatchEvent(new Event('retrace:reset'));try{S.design=await loadAsset(f);S.photos.forEach(p=>{p.manual=false;p.rect=null});renderDesign()}catch(e){toast(`Couldn't read ${f.name}. Try JPEG or PNG.`)}}
function renderThumbs(){
  $('#thumbs').innerHTML=S.photos.map((p,i)=>{const it=S.res?.items.find(t=>t.id===p.id);
    return`<div class="th" data-id="${p.id}"><img src="${p.url}" alt=""><span class="idx">${i+1}</span>${it?`<span class="st ${VL[it.sc.v].cls}">${esc(VL[it.sc.v].short)}</span>`:''}<span class="n">${esc(p.name)}</span><button class="x" aria-label="Remove ${esc(p.name)}">×</button><button class="mk" aria-label="Mark logos in ${esc(p.name)}" title="Mark logos to check"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/></svg>${p.marks?.length?`<b>${p.marks.length}</b>`:''}</button></div>`}).join('');
  countTo($('#stA'),S.photos.length);countTo($('#stM'),S.photos.reduce((s,p)=>s+(p.marks?.length||0),0));
}
$('#thumbs').addEventListener('click',e=>{const th=e.target.closest('.th');if(!th)return;const id=th.dataset.id,P=S.photos.find(p=>p.id===id);
  if(e.target.closest('.x')){S.photos=S.photos.filter(p=>p.id!==id);if(S.res)S.res.items=S.res.items.filter(i=>i.id!==id);renderThumbs()}
  else if(e.target.closest('.mk'))openMarks(P)});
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
  if(S.busy)return;if(!S.design)return toast('Add a design first');if(!S.photos.length)return toast('Add at least one original photo');
  S.busy=true;$('#go').disabled=true;P_.classList.add('on');$('#dprev').classList.add('scanning');saveSet();
  const t0=performance.now(),D=S.design,items=[],np=S.photos.length;
  try{
    for(let i=0;i<np;i++){const P=S.photos[i],b0=i/np,span=1/np;
      setP(b0+span*.05,`Finding photo ${i+1} of ${np} in the design`);
      if(!P.manual||!P.rect){P.flip=false;P.flipC=null;P.rect=await locate(P,D,v=>setP(b0+span*(.05+v*.6)),ST.mirr)}
      setP(b0+span*.75,`Cancelling colour grading and filters, then comparing content of photo ${i+1}`);await frame();
      items.push(await runItem(P))}
    S.res={at:Date.now(),items,ms:performance.now()-t0};
    setP(1,`Done in ${((performance.now()-t0)/1000).toFixed(1)} s`);
    renderAll();saveHistory();dispatchEvent(new Event('retrace:done'));
    setTimeout(()=>$('#results').scrollIntoView({behavior:RM?'auto':'smooth'}),250);
  }catch(e){console.error(e);toast('Analysis failed: '+e.message)}
  finally{S.busy=false;$('#go').disabled=false;$('#dprev').classList.remove('scanning');setTimeout(()=>P_.classList.remove('on'),2500)}}
async function runItem(P){const c=await compare(P,S.design,P.rect);if(P.rect.inl)P.rect.conf=Math.max(.43,c.rect.pc);c.rect.conf=P.rect.conf;
  return{id:P.id,name:P.name,P,rect:c.rect,c,sc:score(c,P.rect.conf,P.marks,P.flip,P.manual)}}
function rescoreItem(it){it.sc=score(it.c,it.rect.conf,it.P.marks,it.P.flip,it.P.manual);it._im=null}
function rescoreAll(){S.res.items.forEach(rescoreItem);renderAll()}
function overall(){const R=S.res,found=R.items.filter(i=>i.sc.v!=='missing');
  const n=found.reduce((s,i)=>s+i.sc.regs.length,0),counts={removed:0,changed:0,added:0,recoloured:0};found.forEach(i=>Object.keys(counts).forEach(k=>counts[k]+=i.sc.counts[k]));
  const marks=found.flatMap(i=>i.sc.marks),badMarks=marks.filter(m=>m.status!=='intact'&&m.status!=='hidden').length,changedPh=found.filter(i=>i.sc.v==='changed').length;
  let title,cls,sub;
  if(!found.length){title='The design uses a different picture';cls='v-missing';sub='That is fine: the objects in both pictures are compared one by one above. Only the pixel comparison is skipped, because it needs the exact same photo.'}
  else if(!changedPh){title='No content changes found';cls='v-original';sub=`Everything in ${found.length>1?'the photos':'the photo'} is still there. Differences are only colour grading, filters, scaling or compression.${marks.length?` All ${marks.length} marked logo${marks.length>1?'s are':' is'} intact.`:''}`}
  else{title=`${n||badMarks} content change${(n||badMarks)===1?'':'s'} found`;cls='v-local';
    sub=`${Object.entries(counts).filter(e=>e[1]).map(([k,v])=>`${v} ${TYPES[k].t.toLowerCase()}`).join(' · ')||'Marked logos differ'} in ${changedPh} of ${found.length} photo${found.length>1?'s':''}. Colour grading and filters are ignored.${marks.length?` Marked logos: ${marks.length-badMarks} intact, ${badMarks} not.`:''}`}
  let cover=0;{const D=S.design,g=60,gh=Math.round(g*D.h/D.w),m=new Uint8Array(g*gh);for(const i of found){const r=i.c.vrect;for(let y=Math.max(0,r.y/D.h*gh|0);y<Math.min(gh,(r.y+r.h)/D.h*gh);y++)for(let x=Math.max(0,r.x/D.w*g|0);x<Math.min(g,(r.x+r.w)/D.w*g);x++)m[y*g+x]=1}cover=m.reduce((s,v)=>s+v,0)/(g*gh)}
  return{n,counts,title,cls,sub,found:found.length,changedPh,cover,marks:marks.length,badMarks}}

/* ================= rendering ================= */
const lvl=s=>s<.04?'None':s<.1?'Light':s<.22?'Moderate':'Strong';
function renderAll(){
  const R=S.res,O=overall();R.O=O;const arc=2*Math.PI*88,frac=O.found?O.changedPh/O.found:0,ringCol=O.found?(O.changedPh?'var(--acc)':'var(--ok)'):'var(--mute)';
  $('#resBody').classList.toggle('nofind',!O.found);   // nothing to compare: drop the empty dial, counters and map
  $('#resBody').innerHTML=`
  <div class="card reveal">
    <div class="over">
      <div class="gauge"><svg viewBox="0 0 200 200"><circle class="trk" cx="100" cy="100" r="88" fill="none" stroke-width="14"/><circle class="val" id="gv" cx="100" cy="100" r="88" fill="none" stroke-width="14" stroke-linecap="round" stroke="${ringCol}" stroke-dasharray="${arc}" stroke-dashoffset="${arc}"/></svg>
        <div class="ctr"><div><div class="num" id="gn" style="color:${ringCol}">0</div><div class="lab">${O.found?`content change${O.n===1?'':'s'} · ${O.changedPh} of ${O.found} photo${O.found===1?'':'s'} affected`:'photos found in this design'}</div></div></div></div>
      <div>
        <h2 class="verdict ${O.cls}" id="vt"></h2>
        <p class="muted" style="font-size:17px;max-width:62ch">${esc(O.sub)}</p>
        <div class="tiles">${Object.entries(TYPES).map(([k,t])=>`<div class="tile" style="--c:${t.c}"><b data-n="${O.counts[k]}">0</b><span>${t.t}</span></div>`).join('')}</div>
        <div>${R.items.map((it,i)=>{const s=it.sc,k=s.v==='missing'?'–':s.regs.length;return`<div class="prow" data-go="pc-${it.id}"><span class="pn">${i+1}. ${esc(it.name)}</span><span class="small ${VL[s.v].cls}">${VL[s.v].t}${s.marks.length?` · logos ${s.marks.filter(m=>m.status==='intact').length}/${s.marks.length} intact`:''}</span><span class="pv ${VL[s.v].cls}">${k}</span></div>`}).join('')}</div>
      </div>
    </div>
    <div class="mapwrap">
      <div class="stack2" id="map"><canvas id="mapA"></canvas><canvas id="mapB"></canvas></div>
      <div class="legend"><h3>Where your photos sit</h3><p class="small muted">Dashed outlines show where each photo was found. Filled marks are content changes, coloured by type. Anything outside the outlines is the designer's own layout: text, graphics, backgrounds.</p>
        ${Object.values(TYPES).map(t=>`<div class="lg"><i style="background:${t.c}"></i><span><b>${t.t}</b><br><span class="small muted">${t.d}</span></span></div>`).join('')}
        <p class="small muted">${pct(O.cover)}% of the design is made of your photos.</p>
      </div>
    </div>
  </div>
  ${R.items.map((it,i)=>photoCard(it,i)).join('')}`;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{$('#gv').style.strokeDashoffset=arc*(1-(O.changedPh?Math.max(.06,frac):O.found?1:0))}));
  countTo($('#gn'),O.n,1400);$$('.tile b[data-n]').forEach(b=>countTo(b,+b.dataset.n,1200));scramble($('#vt'),O.title,1000);
  $$('.prow').forEach(r=>r.addEventListener('click',()=>$('#'+r.dataset.go).scrollIntoView({behavior:'smooth',block:'start'})));
  drawMap();R.items.forEach(it=>mountCard(it));
  renderExports();renderThumbs();observe();
}
const MODES=[['heat','Changes'],['side','Side by side'],['swipe','Swipe'],['onion','Onion skin'],['blink','Blink'],['struct','Shape map'],['colour','Colour map'],['diff','Difference'],['edges','Edges']];
const MLAB={heat:'Content changes highlighted on the design · boxes are numbered as in the list',side:'Design (left) · original photo (right)',swipe:'Drag: original photo on the left, design on the right',onion:'Slide to fade between original and design',blink:'Alternates between original and design',
  struct:'Shape changes · bright = shapes differ from the original',colour:'Local colour changes after cancelling filters · bright = recoloured',diff:'Difference ×3 after cancelling colour grading and filters',edges:'Edges · red = only in design · blue = only in photo · white = both'};
function stat(lab,val,hint){return`<div class="m"><div class="top"><span>${lab}</span><b>${val}</b></div>${hint?`<div class="hint">${hint}</div>`:''}</div>`}
function photoCard(it,i){const s=it.sc,c=it.c,miss=s.v==='missing';
  return`<div class="card pc reveal" id="pc-${it.id}">
   <div class="pch"><img src="${it.P.url}" alt=""><div class="tt"><h3>${i+1}. ${esc(it.name)}</h3><div class="small muted">${it.P.w}×${it.P.h} · ${miss?'no confident match · showing the closest candidate':`found at ${Math.round(it.rect.w)}×${Math.round(it.rect.h)} px in the design (${(it.rect.w/it.P.w*100).toFixed(0)}% scale)${it.c.visible<.985?` · ${pct(it.c.visible)}% of the photo is visible`:''}${it.P.flip?' · mirrored':''}${it.P.manual?' · placed by hand':''}`}</div></div>
     <span class="badge ${VL[s.v].cls}">${VL[s.v].t}</span></div>
   <div class="pgrid">
     <div>
       <div class="modes" role="tablist">${MODES.map((m,k)=>`<button data-m="${m[0]}" class="${k===0?'on':''}" title="Key ${k+1}">${m[1]}</button>`).join('')}</div>
       <div class="view"><canvas></canvas></div>
       <div class="vbar"><span class="lbl vlab"></span><input type="range" class="vsl hide" min="0" max="100" value="50" aria-label="Blend"><button class="btn sm lp">Loupe</button></div>
     </div>
     <div>
       <div class="tiles sm">${Object.entries(TYPES).map(([k,t])=>`<div class="tile" style="--c:${t.c}"><b>${s.counts[k]}</b><span>${t.t}</span></div>`).join('')}</div>
       <div class="metrics" style="margin-top:14px">
        ${stat('Changed area',miss?'–':(s.chPct*100).toFixed(1)+'%','Share of the visible photo whose content differs.')}
        ${stat('Shape match',miss?'–':pct(c.smatch)+'%','How closely shapes and details match after cancelling filters.')}
        ${stat('Colour grading and filters',lvl(c.shift),'Detected and ignored. Only local differences count.')}
        ${stat('Placement match',pct(Math.max(0,it.rect.conf))+'%','How confidently the photo was located.')}
       </div>
       <div class="explain ${s.v==='unchanged'?'good':''}">${esc(explain(it))}</div>
     </div>
   </div>
   ${s.marks.length?`<h3 class="gh">Marked logos</h3><div class="gal">${s.marks.map((m,k)=>gcard(m,k,'m')).join('')}</div>`:''}
   ${!miss&&s.regs.length?`<h3 class="gh">Changes found <span class="small muted">(${s.regs.length})</span></h3><div class="gal">${s.regs.slice(0,24).map((r,k)=>gcard(r,k,'r')).join('')}</div>${s.regs.length>24?`<p class="small muted">${s.regs.length-24} smaller changes are marked in the viewer.</p>`:''}`:''}
   ${!miss&&!s.regs.length&&!s.marks.length?`<div class="allgood"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>Nothing was removed, added or changed in this photo.</div>`:''}
   <div class="pcact"><button class="btn sm mkb">Mark logos${it.P.marks?.length?` (${it.P.marks.length})`:''}</button><button class="btn sm adj">Adjust placement</button><button class="btn sm svc">Save this view</button></div>
  </div>`}
function gcard(r,k,kind){const isM=kind==='m',t=isM?MARKS[r.status]:TYPES[r.type];
  return`<div class="gcard" data-kind="${kind}" data-k="${k}" style="--c:${t.c}"><div class="gtop"><span class="tchip">${isM?esc(r.name):'#'+(k+1)} · ${t.t}</span>${isM?`<span class="small muted">${r.status==='hidden'?'cropped out or covered':pct(r.frac)+'% differs'}</span>`:`<span class="small muted">${(r.area*100).toFixed(r.area<.01?2:1)}% of photo</span>`}</div>
    <div class="pair"><figure><canvas data-src="B"></canvas><figcaption>Original</figcaption></figure><figure><canvas data-src="A"></canvas><figcaption>Design</figcaption></figure></div></div>`}

/* per-photo images */
function imgs(it){if(it._im)return it._im;const c=it.c,s=it.sc,{W,H}=c,n=W*H;
  const toC=(d,w=W,h=H)=>{const k=cv(w,h);ctx(k).putImageData(new ImageData(d,w,h),0,0);return k};
  const A=Uint8ClampedArray.from(c.a);for(let i=0;i<n;i++)A[i*4+3]=c.mask[i]?255:0;
  const heat=new Uint8ClampedArray(n*4),st=new Uint8ClampedArray(n*4),co=new Uint8ClampedArray(n*4),df=new Uint8ClampedArray(n*4),ed=new Uint8ClampedArray(n*4);
  let em=0;for(let i=0;i<n;i++)em=Math.max(em,c.edA[i],c.edB[i]);em=em*.3||1;
  for(let i=0;i<n;i++){const o=i*4,g=c.gA[i],al=c.mask[i]?255:40;
    if(s.ch[i]){heat[o]=g*.25+255*.75;heat[o+1]=g*.25+91*.75;heat[o+2]=g*.25+58*.75}else{heat[o]=heat[o+1]=heat[o+2]=g*.5+20}heat[o+3]=al;
    const h1=ramp(HOT,clamp(c.sc[i]*1.3));st[o]=h1[0];st[o+1]=h1[1];st[o+2]=h1[2];st[o+3]=al;
    const h2=ramp(HOT,clamp(c.dcol[i]*3));co[o]=h2[0];co[o+1]=h2[1];co[o+2]=h2[2];co[o+3]=al;
    for(let k=0;k<3;k++)df[o+k]=Math.min(255,Math.abs(c.a[o+k]-c.bf[o+k])*3);df[o+3]=255;
    const p=clamp(c.edA[i]/em),q=clamp(c.edB[i]/em);ed[o]=255*p*.98+40*q;ed[o+1]=91*p+150*q;ed[o+2]=58*p+255*q;ed[o+3]=255}
  return it._im={A:toC(A),B:toC(Uint8ClampedArray.from(c.b)),heat:toC(heat),struct:toC(st),colour:toC(co),diff:toC(df),edges:toC(ed)}}
function drawBoxes(x,it,hi){const s=it.sc;
  s.regs.forEach((r,k)=>{const c=TYPES[r.type].c,on=hi&&hi.kind==='r'&&hi.k===k;x.strokeStyle=on?'#fff':c;x.lineWidth=on?3.5:2;x.strokeRect(r.x+.5,r.y+.5,r.w,r.h);
    const ty=r.y-18<0?r.y:r.y-18;x.fillStyle=c;x.fillRect(r.x,ty,24,18);x.fillStyle='#111';x.font='700 12px Inter,sans-serif';x.fillText(k+1,r.x+5,ty+13)});
  s.marks.forEach((m,k)=>{const c=MARKS[m.status].c,on=hi&&hi.kind==='m'&&hi.k===k;x.setLineDash([7,5]);x.strokeStyle=on?'#fff':c;x.lineWidth=on?3.5:2.5;x.strokeRect(m.x+.5,m.y+.5,m.w,m.h);x.setLineDash([]);
    x.font='700 12px Inter,sans-serif';const tw=x.measureText(m.name).width+10,ty=m.y+m.h+18>it.c.H?m.y+m.h-18:m.y+m.h;x.fillStyle=c;x.fillRect(m.x,ty,tw,18);x.fillStyle='#111';x.fillText(m.name,m.x+5,ty+13)})}
function cropTo(canvas,src,r){const pad=Math.max(8,Math.round(Math.max(r.w,r.h)*.25)),x0=Math.max(0,r.x-pad),y0=Math.max(0,r.y-pad),x1=Math.min(src.width,r.x+r.w+pad),y1=Math.min(src.height,r.y+r.h+pad),w=x1-x0,h=y1-y0,
  k=Math.min(3,260/Math.max(w,h));canvas.width=Math.max(1,Math.round(w*k));canvas.height=Math.max(1,Math.round(h*k));const x=ctx(canvas);x.imageSmoothingEnabled=k<2;x.drawImage(src,x0,y0,w,h,0,0,canvas.width,canvas.height);
  x.strokeStyle='rgba(255,255,255,.85)';x.setLineDash([5,4]);x.lineWidth=1.5;x.strokeRect((r.x-x0)*k+.5,(r.y-y0)*k+.5,r.w*k,r.h*k);return canvas}

/* viewer */
function mountCard(it){const card=$('#pc-'+it.id),cvs=card.querySelector('.view canvas'),sl=card.querySelector('.vsl'),lab=card.querySelector('.vlab');
  const V={mode:'heat',t:.5,blink:0,hi:null};it.V=V;
  const render=()=>{const I=imgs(it),{W,H}=it.c,x=ctx(cvs);const w=V.mode==='side'?W*2+6:W;if(cvs.width!==w||cvs.height!==H){cvs.width=w;cvs.height=H}x.clearRect(0,0,w,H);
    switch(V.mode){case'side':x.drawImage(I.A,0,0);x.drawImage(I.B,W+6,0);break;
      case'swipe':{const sx=Math.round(W*V.t);x.drawImage(I.A,0,0);x.drawImage(I.B,0,0,sx,H,0,0,sx,H);x.fillStyle='#fff';x.fillRect(sx-1,0,2,H);x.beginPath();x.arc(sx,H/2,12,0,7);x.fill();x.fillStyle='#ff5b3a';x.beginPath();x.arc(sx,H/2,5,0,7);x.fill();break}
      case'onion':x.drawImage(I.B,0,0);x.globalAlpha=V.t;x.drawImage(I.A,0,0);x.globalAlpha=1;break;
      case'blink':x.drawImage(V.blink?I.A:I.B,0,0);x.fillStyle='rgba(0,0,0,.6)';x.fillRect(8,8,96,26);x.fillStyle='#fff';x.font='600 14px Inter,sans-serif';x.fillText(V.blink?'Design':'Original',16,26);drawBoxes(x,it,V.hi);break;
      default:x.drawImage(I[V.mode],0,0);if(V.mode!=='edges'&&V.mode!=='diff')drawBoxes(x,it,V.hi)}};
  const setMode=m=>{V.mode=m;card.querySelectorAll('.modes button').forEach(b=>b.classList.toggle('on',b.dataset.m===m));lab.textContent=MLAB[m];sl.classList.toggle('hide',!(m==='swipe'||m==='onion'));
    clearInterval(V.bi);if(m==='blink')V.bi=setInterval(()=>{if(!document.body.contains(cvs))return clearInterval(V.bi);V.blink^=1;render()},600);render()};
  it.setMode=setMode;it.render=render;
  card.querySelector('.modes').addEventListener('click',e=>{const b=e.target.closest('button');if(b){setMode(b.dataset.m);S.lastCard=it}});
  sl.addEventListener('input',()=>{V.t=sl.value/100;render()});
  let drag=false;const pos=e=>{const r=cvs.getBoundingClientRect();return clamp((e.clientX-r.left)/r.width)};
  cvs.addEventListener('pointerdown',e=>{S.lastCard=it;if(V.mode==='swipe'||V.mode==='onion'){drag=true;cvs.setPointerCapture(e.pointerId);V.t=pos(e);sl.value=V.t*100;render()}});
  cvs.addEventListener('pointermove',e=>{if(drag){V.t=pos(e);sl.value=V.t*100;render()}loupeMove(e,cvs)});
  cvs.addEventListener('pointerup',()=>drag=false);cvs.addEventListener('pointerleave',()=>{$('#loupe').style.display='none'});
  card.querySelector('.lp').addEventListener('click',e=>{LOUPE=!LOUPE;$$('.lp').forEach(b=>b.classList.toggle('pri',LOUPE));toast(LOUPE?'Loupe on: hover the image':'Loupe off')});
  // gallery crops
  const I=imgs(it);card.querySelectorAll('.gcard').forEach(g=>{const r=g.dataset.kind==='m'?it.sc.marks[+g.dataset.k]:it.sc.regs[+g.dataset.k];g.querySelectorAll('canvas').forEach(k=>cropTo(k,I[k.dataset.src],r));
    const hi={kind:g.dataset.kind,k:+g.dataset.k};
    g.addEventListener('mouseenter',()=>{V.hi=hi;render()});g.addEventListener('mouseleave',()=>{V.hi=null;render()});
    g.addEventListener('click',()=>{V.hi=hi;if(V.mode!=='blink')setMode('heat');else render();card.querySelector('.view').scrollIntoView({behavior:'smooth',block:'center'})})});
  card.querySelector('.adj').addEventListener('click',()=>openAlign(it.P));
  card.querySelector('.mkb').addEventListener('click',()=>openMarks(it.P));
  card.querySelector('.svc').addEventListener('click',async()=>save(fileBase(it.name)+'-'+V.mode+'.png',await new Promise(r=>cvs.toBlob(r,'image/png'))));
  card.addEventListener('pointerenter',()=>S.lastCard=it);
  setMode('heat')}
let LOUPE=false;
function loupeMove(e,src){const L=$('#loupe');if(!LOUPE){L.style.display='none';return}const r=src.getBoundingClientRect(),sx=(e.clientX-r.left)/r.width*src.width,sy=(e.clientY-r.top)/r.height*src.height;
  L.style.display='block';L.style.left=Math.min(innerWidth-180,e.clientX+20)+'px';L.style.top=Math.max(10,e.clientY-185)+'px';const c=L.querySelector('canvas'),x=ctx(c),z=40*src.width/r.width/3;x.imageSmoothingEnabled=false;x.fillStyle='#000';x.fillRect(0,0,170,170);x.drawImage(src,sx-z,sy-z,z*2,z*2,0,0,170,170)}

/* design map with marching outlines */
let mapRAF;
function drawMap(){const D=S.design,A=$('#mapA'),B=$('#mapB'),M=Math.min(1,1000/Math.max(D.w,D.h)),W=Math.round(D.w*M),H=Math.round(D.h*M);
  A.width=B.width=W;A.height=B.height=H;ctx(A).drawImage(D.img,0,0,W,H);
  const x=ctx(B),items=S.res.items;cancelAnimationFrame(mapRAF);let off=0;
  const tick=()=>{x.clearRect(0,0,W,H);items.forEach((it,i)=>{if(it.sc.v==='missing')return;const r=it.c.vrect,k=r.w/it.c.W,c=it.sc.v==='changed'?'#ff5b3a':'#35d0b4';
      it.sc.regs.forEach(g=>{x.fillStyle=TYPES[g.type].c+'77';x.fillRect((r.x+g.x*k)*M,(r.y+g.y*k)*M,g.w*k*M,g.h*k*M);x.strokeStyle=TYPES[g.type].c;x.lineWidth=1.5;x.strokeRect((r.x+g.x*k)*M,(r.y+g.y*k)*M,g.w*k*M,g.h*k*M)});
      x.strokeStyle=c;x.lineWidth=2.5;x.setLineDash([10,6]);x.lineDashOffset=-off;x.strokeRect(r.x*M,r.y*M,r.w*M,r.h*M);x.setLineDash([]);
      x.fillStyle=c;x.beginPath();x.arc(r.x*M+16,r.y*M+16,13,0,7);x.fill();x.fillStyle='#111';x.font='800 14px Syne,sans-serif';x.textAlign='center';x.fillText(i+1,r.x*M+16,r.y*M+21);x.textAlign='start'});
    off+=.4;if(!RM&&document.body.contains(B))mapRAF=requestAnimationFrame(tick)};tick()}

/* ================= exports ================= */
let DL=null;
const fileBase=n=>n.replace(/\.[^.]+$/,'').replace(/[^\w-]+/g,'-').slice(0,40)||'image';
async function save(name,data){
  if(DL){try{await DL.save({filename:name,data});toast('Saved '+name)}catch(e){if(e?.code!=='declined')toast("Couldn't save: "+(e?.message||e?.code||'unavailable'))}return}
  const type=/\.html$/.test(name)?'text/html':/\.json$/.test(name)?'application/json':'image/png',blob=data instanceof Blob?data:new Blob([data],{type});
  const url=URL.createObjectURL(blob),a=Object.assign(document.createElement('a'),{href:url,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);toast('Downloaded '+name)}
function summaryText(){const R=S.res,O=R.O;return[`Retrace report · ${new Date(R.at).toLocaleString()}`,`Design: ${S.design.name} (${S.design.w}×${S.design.h})`,`Result: ${O.title}`,
  ...R.items.map((it,i)=>{const s=it.sc;return[`${i+1}. ${it.name}: ${VL[s.v].t}${s.v!=='missing'?` · filters ${lvl(it.c.shift).toLowerCase()} (ignored)`:''}`,
    ...s.regs.map((r,k)=>`   #${k+1} ${TYPES[r.type].t} · ${(r.area*100).toFixed(2)}% of the photo`),...s.marks.map(m=>`   Logo "${m.name}": ${MARKS[m.status].t}`)].join('\n')})].join('\n')}
function reportData(){const R=S.res;return{tool:'Retrace',date:new Date(R.at).toISOString(),settings:{...ST},design:{name:S.design.name,w:S.design.w,h:S.design.h},result:R.O.title,
  photos:R.items.map(it=>{const R0=it.c.vrect,k=R0.w/it.c.W,tr=r=>({x:Math.round(R0.x+r.x*k),y:Math.round(R0.y+r.y*k),w:Math.round(r.w*k),h:Math.round(r.h*k)});
   return{name:it.name,result:VL[it.sc.v].t,placement:{...tr({x:0,y:0,w:it.c.W,h:it.c.H}),mirrored:it.P.flip,match:+it.rect.conf.toFixed(3)},filters:lvl(it.c.shift),changedArea:+it.sc.chPct.toFixed(4),
    changes:it.sc.regs.map(r=>({type:r.type,area:+r.area.toFixed(4),inDesign:tr(r)})),logos:it.sc.marks.map(m=>({name:m.name,status:m.status,inDesign:tr(m)}))}})}}
function htmlReport(){const R=S.res,O=R.O,map=cv($('#mapA').width,$('#mapA').height);ctx(map).drawImage($('#mapA'),0,0);ctx(map).drawImage($('#mapB'),0,0);
  const sec=R.items.map((it,i)=>{const s=it.sc;if(s.v==='missing')return`<section><h2>${i+1}. ${esc(it.name)} · Not found</h2></section>`;const I=imgs(it),v=cv(it.c.W,it.c.H),x=ctx(v);x.drawImage(I.heat,0,0);drawBoxes(x,it,null);
    const card=(r,lab,col)=>`<div class="g"><b style="color:${col}">${esc(lab)}</b><div><img src="${cropTo(cv(1,1),I.B,r).toDataURL('image/jpeg',.88)}"><img src="${cropTo(cv(1,1),I.A,r).toDataURL('image/jpeg',.88)}"></div><small>original · design</small></div>`;
    return`<section><h2>${i+1}. ${esc(it.name)} · ${VL[s.v].t}</h2><p>${esc(explain(it))}</p><img src="${v.toDataURL('image/jpeg',.85)}">
     <div class="gal">${s.marks.map(m=>card(m,`${m.name}: ${MARKS[m.status].t}`,MARKS[m.status].c)).join('')}${s.regs.map((r,k)=>card(r,`#${k+1} ${TYPES[r.type].t}`,TYPES[r.type].c)).join('')}</div></section>`}).join('');
  return`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Retrace report</title><style>body{font:16px/1.5 system-ui;max-width:960px;margin:40px auto;padding:0 20px;color:#151515}img{max-width:100%;border-radius:8px}h1{font-size:34px}pre{white-space:pre-wrap;background:#f3f1ec;padding:14px;border-radius:8px}.gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}.g{border:1px solid #ddd;border-radius:10px;padding:10px}.g div{display:grid;grid-template-columns:1fr 1fr;gap:6px}section{margin-top:36px}</style></head><body><h1>${esc(O.title)}</h1><p>${esc(O.sub)}</p><img src="${map.toDataURL('image/jpeg',.85)}"><pre>${esc(summaryText())}</pre>${sec}</body></html>`}
function renderExports(){const e=$('#exp');e.innerHTML=`<button class="btn sm" id="cp">Copy summary</button><button class="btn sm" id="dh">Download report (.html)</button><button class="btn sm" id="dj">Data (.json)</button>`;
  $('#cp').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(summaryText());toast('Summary copied')}catch(err){toast('Copy was blocked by the browser')}});
  $('#dh').addEventListener('click',()=>save('retrace-report.html',htmlReport()));$('#dj').addEventListener('click',()=>save('retrace-report.json',JSON.stringify(reportData(),null,2)))}

/* ================= history ================= */
function saveHistory(){const R=S.res,O=R.O,t=draw(S.design.img,64,64*S.design.h/S.design.w);
  const h=store.get('retrace.history2',[]);h.unshift({at:R.at,name:S.design.name,n:R.items.length,ch:O.n,title:O.title,ok:!O.changedPh&&O.found>0,th:t.toDataURL('image/jpeg',.6)});store.set('retrace.history2',h.slice(0,24));renderHistory()}
function renderHistory(){const h=store.get('retrace.history2',[]);
  $('#hBody').innerHTML=h.length?`<div class="hlist">${h.map(x=>`<div class="hi"><img src="${/^data:image\//.test(x.th)?x.th:''}" alt=""><div style="min-width:0"><b>${esc(x.name)}</b><span class="small muted">${esc(x.title)} · ${x.n} photo${x.n>1?'s':''}<br>${new Date(x.at).toLocaleString()}</span></div><span class="sc" style="color:${x.ok?'var(--ok)':'var(--acc)'}">${+x.ch||0}</span></div>`).join('')}</div>`:'<div class="empty">No checks yet.</div>'}
$('#clrH').addEventListener('click',()=>{store.set('retrace.history2',[]);renderHistory();toast('History cleared')});

/* ================= logo marks editor ================= */
const MK={P:null,list:[],sel:-1,k:1,drag:null};
function openMarks(P){MK.P=P;MK.list=(P.marks||[]).map(m=>({...m}));MK.sel=-1;const c=$('#mkCv'),M=Math.min(1060/P.w,(innerHeight*.56)/P.h);c.width=Math.round(P.w*M);c.height=Math.round(P.h*M);MK.k=M;
  $('#mkT').textContent='Mark logos: '+P.name;$('#mkDlg').showModal();drawMk();listMk()}
function drawMk(){const c=$('#mkCv'),x=ctx(c),P=MK.P;x.drawImage(P.img,0,0,c.width,c.height);x.fillStyle='rgba(0,0,0,.25)';x.fillRect(0,0,c.width,c.height);
  const rs=[...MK.list];if(MK.drag?.mode==='new'&&MK.drag.r)rs.push(MK.drag.r);
  rs.forEach((m,k)=>{const X=m.x*c.width,Y=m.y*c.height,w=m.w*c.width,h=m.h*c.height;x.drawImage(P.img,m.x*P.w,m.y*P.h,m.w*P.w,m.h*P.h,X,Y,w,h);
    x.strokeStyle=k===MK.sel?'#fff':'#ff5b3a';x.lineWidth=k===MK.sel?3:2;x.strokeRect(X+.5,Y+.5,w,h);if(k<MK.list.length){x.font='700 13px Inter,sans-serif';const nm=m.name||`Logo ${k+1}`,tw=x.measureText(nm).width+10;x.fillStyle='#ff5b3a';x.fillRect(X,Y-20<0?Y:Y-20,tw,20);x.fillStyle='#fff';x.fillText(nm,X+5,(Y-20<0?Y:Y-20)+14)}})}
function listMk(){$('#mkList').innerHTML=MK.list.length?MK.list.map((m,k)=>`<div class="mrow${k===MK.sel?' on':''}" data-k="${k}"><input value="${esc(m.name||'')}" placeholder="Logo ${k+1}" aria-label="Name for mark ${k+1}" maxlength="40"><button class="btn sm del" aria-label="Delete mark ${k+1}">Delete</button></div>`).join(''):'<p class="small muted">No marks yet. Drag a box around each logo, sign or detail you want checked.</p>';
  $$('#mkList .mrow').forEach(r=>{const k=+r.dataset.k;r.querySelector('input').addEventListener('input',e=>{MK.list[k].name=e.target.value;drawMk()});r.querySelector('input').addEventListener('focus',()=>{MK.sel=k;drawMk()});r.querySelector('.del').addEventListener('click',()=>{MK.list.splice(k,1);MK.sel=-1;drawMk();listMk()})})}
{const c=$('#mkCv'),pt=e=>{const b=c.getBoundingClientRect();return[clamp((e.clientX-b.left)/b.width),clamp((e.clientY-b.top)/b.height)]};
  c.addEventListener('pointerdown',e=>{const[x,y]=pt(e);c.setPointerCapture(e.pointerId);const hit=MK.list.findIndex(m=>x>=m.x&&x<=m.x+m.w&&y>=m.y&&y<=m.y+m.h);
    if(hit>=0){MK.sel=hit;MK.drag={mode:'move',x,y,o:{...MK.list[hit]}}}else{MK.sel=-1;MK.drag={mode:'new',x,y,r:null}}drawMk();listMk()});
  c.addEventListener('pointermove',e=>{const d=MK.drag;if(!d)return;const[x,y]=pt(e);
    if(d.mode==='new')d.r={x:Math.min(x,d.x),y:Math.min(y,d.y),w:Math.abs(x-d.x),h:Math.abs(y-d.y)};
    else{const m=MK.list[MK.sel];m.x=clamp(d.o.x+x-d.x,0,1-m.w);m.y=clamp(d.o.y+y-d.y,0,1-m.h)}drawMk()});
  c.addEventListener('pointerup',()=>{const d=MK.drag;MK.drag=null;if(d?.mode==='new'&&d.r&&d.r.w*c.width>6&&d.r.h*c.height>6){MK.list.push({...d.r,name:''});MK.sel=MK.list.length-1;listMk();$$('#mkList input')[MK.sel]?.focus()}drawMk()});
  c.addEventListener('keydown',e=>{if((e.key==='Delete'||e.key==='Backspace')&&MK.sel>=0){MK.list.splice(MK.sel,1);MK.sel=-1;drawMk();listMk();e.preventDefault()}})}
$('#mkClr').addEventListener('click',()=>{MK.list=[];MK.sel=-1;drawMk();listMk()});
$('#mkX').addEventListener('click',()=>$('#mkDlg').close());
$('#mkGo').addEventListener('click',()=>{const P=MK.P;P.marks=MK.list.map((m,k)=>({x:m.x,y:m.y,w:m.w,h:m.h,name:(m.name||'').trim()||`Logo ${k+1}`}));$('#mkDlg').close();renderThumbs();
  const it=S.res?.items.find(i=>i.id===P.id);if(it){rescoreItem(it);renderAll();$('#pc-'+P.id)?.scrollIntoView({behavior:'smooth'});toast('Logo checks updated')}else toast(`${P.marks.length} mark${P.marks.length===1?'':'s'} saved · press Analyse`)});

/* ================= alignment editor ================= */
const AL={P:null,r:null,k:1,op:.55,drag:null};
function openAlign(P){const D=S.design;AL.P=P;AL.r={...P.rect};AL.flip=P.flip;$('#alFl').checked=P.flip;
  const c=$('#alCv'),M=Math.min(1,1060/D.w,(innerHeight*.62)/D.h);c.width=Math.round(D.w*M);c.height=Math.round(D.h*M);AL.k=M;$('#alT').textContent='Adjust placement: '+P.name;
  $('#alDlg').showModal();drawAl();c.focus()}
function drawAl(){const c=$('#alCv'),x=ctx(c),k=AL.k,r=AL.r,P=AL.P;x.clearRect(0,0,c.width,c.height);x.drawImage(S.design.img,0,0,c.width,c.height);
  x.globalAlpha=AL.op;if(P.flip!==AL.flip){P.flip=AL.flip;P.flipC=null}x.drawImage(srcOf(P),r.x*k,r.y*k,r.w*k,r.h*k);x.globalAlpha=1;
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
$('#alX').addEventListener('click',()=>$('#alDlg').close());
$('#alAuto').addEventListener('click',async()=>{const b=$('#alAuto');b.disabled=true;b.textContent='Searching…';const r=await locate(AL.P,S.design,null,false);AL.r=r;b.disabled=false;b.textContent='Auto-detect again';drawAl();toast(`Best match ${pct(r.conf)}%`)});
$('#alGo').addEventListener('click',async()=>{const P=AL.P,r=AL.r,W=Math.round(Math.min(400,Math.max(64,r.w))),H=Math.max(24,Math.round(W*r.h/r.w));
  const da=pix(draw(S.design.img,W,H,r.x,r.y,r.w,r.h)),ga=gray(da,W*H),gb=gray(pix(draw(srcOf(P),W,H)),W*H),m=new Uint8Array(W*H);for(let i=0;i<W*H;i++)m[i]=da[i*4+3]>200?1:0;
  P.rect={...r,conf:Math.max(.43,corr(blur(ga,W,H,1),blur(gb,W,H,1),m))};P.manual=true;$('#alDlg').close();
  if(!S.res)return toast('Placement saved. Press Analyse.');
  toast('Re-checking…');await frame();const idx=S.res.items.findIndex(i=>i.id===P.id),it=await runItem(P);if(idx>=0)S.res.items[idx]=it;else S.res.items.push(it);renderAll();$('#pc-'+P.id)?.scrollIntoView({behavior:'smooth'})});

/* ================= sample set ================= */
async function demo(){const b=$('#demo');b.disabled=true;b.textContent='Generating…';await frame();
  const L=mkLand(),SH=mkShop(),CN=mkCan(),D=cv(1400,1900),x=ctx(D);
  x.fillStyle='#efe9df';x.fillRect(0,0,1400,1900);x.fillStyle='#1b1b1d';x.font='800 110px Syne,sans-serif';x.fillText('Weekend Market',90,170);x.font='500 32px Inter,sans-serif';x.fillStyle='#55524c';x.fillText('Coffee · Drinks · Fresh air · every Saturday',94,222);
  // 1 shop: warm filter + vignette, sign logo painted out
  const s1=cv(1200,900),y=ctx(s1);y.filter='sepia(.35) saturate(1.4) contrast(1.12) brightness(1.05)';y.drawImage(SH,0,0);y.filter='none';
  y.fillStyle=(()=>{const d=y.getImageData(370,130,4,4).data;return`rgb(${d[0]},${d[1]},${d[2]})`})();y.beginPath();y.arc(290,195,66,0,7);y.fill();grain(s1,5,301);
  const vg=y.createRadialGradient(600,450,250,600,450,760);vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(20,8,0,.55)');y.fillStyle=vg;y.fillRect(0,0,1200,900);
  x.drawImage(s1,90,260,1220,915);
  // 2 can: cool filter + slight blur; logo text changed, badge recoloured, sticker added
  const s2=cv(1000,1100),z=ctx(s2);z.filter='hue-rotate(-8deg) saturate(.85) contrast(1.15) blur(.6px)';z.drawImage(CN,0,0);z.filter='none';
  const bgc=(()=>{const d=z.getImageData(470,445,6,6).data;return`rgb(${d[0]},${d[1]},${d[2]})`})();z.fillStyle=bgc;z.fillRect(340,425,320,110);z.fillStyle='#f4f1ec';z.font='900 120px Syne,Arial,sans-serif';z.textAlign='center';z.fillText('KOLA',500,520);
  z.fillStyle='#14a44d';z.beginPath();z.arc(625,700,52,0,7);z.fill();z.fillStyle='#fff';z.font='800 30px Inter,Arial';z.fillText('ZERO',625,711);
  z.fillStyle='#ffd166';z.beginPath();z.moveTo(800,250);for(let k=1;k<24;k++){const a=k/24*Math.PI*2,rr=k%2?62:80;z.lineTo(800+Math.sin(a)*rr,330-Math.cos(a)*rr)}z.fill();z.fillStyle='#1b1b1d';z.font='800 30px Inter,Arial';z.fillText('NEW',800,341);z.textAlign='start';
  x.drawImage(s2,90,1210,560,616);
  // 3 landscape: heavy filter only, no content change
  x.filter='saturate(1.6) contrast(1.25) brightness(.92) sepia(.15)';x.drawImage(L,690,1210,620,413);x.filter='none';
  x.fillStyle='#1b1b1d';x.font='700 44px Syne,sans-serif';x.fillText('Saturdays 8–14',690,1700);x.font='500 26px Inter,sans-serif';x.fillStyle='#55524c';x.fillText('retrace sample · generated in your browser',690,1750);
  const toFile=(c,n,q)=>new Promise(r=>c.toBlob(bl=>r(new File([bl],n,{type:'image/jpeg'})),'image/jpeg',q));
  S.photos=[];S.res=null;S.sample=true;dispatchEvent(new Event('retrace:reset'));
  const ph=[[SH,'shop-front.jpg',[{x:228/1200,y:133/900,w:124/1200,h:124/900,name:'Sign logo'},{x:570/1200,y:315/900,w:60/1200,h:60/900,name:'Awning logo'}]],
    [CN,'drink-can.jpg',[{x:330/1000,y:420/1100,w:340/1000,h:120/1100,name:'KORA wordmark'},{x:570/1000,y:645/1100,w:110/1000,h:110/1100,name:'ZERO badge'}]],[L,'lake.jpg',[]]];
  for(const[c,n,mk]of ph){const p=await loadAsset(await toFile(c,n,.93));p.marks=mk;S.photos.push(p)}
  S.design=await loadAsset(await toFile(D,'market-poster.jpg',.86));renderThumbs();renderDesign();b.disabled=false;b.textContent='Try sample set';await analyse()}
$('#demo').addEventListener('click',demo);
$('#go').addEventListener('click',analyse);

/* ================= keyboard ================= */
$('#kbBtn').addEventListener('click',()=>$('#kbDlg').showModal());$('#kbX').addEventListener('click',()=>$('#kbDlg').close());
addEventListener('keydown',e=>{if(document.body.dataset.view!=='check'||e.target.closest('input,select,textarea,dialog')||e.metaKey||e.ctrlKey||e.altKey)return;const k=e.key.toLowerCase();
  if(k==='a')analyse();else if(k==='s')demo();else if(k==='?')$('#kbDlg').showModal();
  else if(k==='l'){LOUPE=!LOUPE;$$('.lp').forEach(b=>b.classList.toggle('pri',LOUPE));toast(LOUPE?'Loupe on':'Loupe off')}
  else if(/^[1-9]$/.test(k)&&S.lastCard?.setMode){const m=MODES[+k-1];if(m)S.lastCard.setMode(m[0])}
  else if(k==='b'&&S.lastCard?.setMode)S.lastCard.setMode(S.lastCard.V.mode==='blink'?'heat':'blink')});

/* ================= start ================= */
async function initCaps(){try{const u=self.claude?.use;if(!u)return;u('downloads').then(d=>{DL=d}).catch(()=>{})}catch(e){}}
renderHistory();observe();initCaps();
export { analyse, demo, save, S };
